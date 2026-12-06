// Step 0 (e): how long monocular depth takes per photo in this WebView.
// Depth Anything V2 Small (Apache-2.0), onnx-community export, three files:
// fp32, fp16, int8. Pre/post-processing follows ai-film-lab film/ffilm/depth.py.
// The page never fetches the internet: on the phone Java downloads the model
// (Android.download), and the page reads it from https://appassets.local/files/.

import * as ort from '../vendor/onnxruntime-web/ort.all.min.mjs';

const HF = 'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/';
const MODELS = [
  { key: 'fp32', name: 'depth-small-fp32.onnx', url: HF + 'model.onnx', bytes: 99060839,
    sha: 'afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c' },
  { key: 'fp16', name: 'depth-small-fp16.onnx', url: HF + 'model_fp16.onnx', bytes: 49642442,
    sha: '2df6223f206b5164e21f664ace61dabeb9bb6a49b8b5a3e00510b4807d0f5b04' },
  { key: 'int8', name: 'depth-small-int8.onnx', url: HF + 'model_quantized.onnx', bytes: 27258801,
    sha: 'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d' },
];

// From film/ffilm/depth.py
const SHORT_SIDE = 518;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
const DEPTH_BLUR = 0.012;
// From film/ffilm/moves.py
const PARALLAX = 1.0;
const PARALLAX_TRAVEL = 0.1;
const BASE = 1.06;
const PAN = 0.13;
const STRENGTH = 0.5;          // film init writes `depth: 0.5`
const REPEATS = Math.max(1, +(new URLSearchParams(location.search).get('repeats') || 5));
// What each run is: the onnxruntime execution provider and the graph optimisation level.
// webgpu-noopt is webgpu with the graph left as exported (no fused nodes): v0.0 gave black or
// noisy maps on webgpu on a Mali GPU, and this tells whether the fusing is to blame.
const BACKENDS = {
  wasm: { ep: 'wasm', opt: 'all' },
  webgpu: { ep: 'webgpu', opt: 'all' },
  'webgpu-noopt': { ep: 'webgpu', opt: 'disabled' },
  webgl: { ep: 'webgl', opt: 'all' },
};

const $ = (id) => document.getElementById(id);
const A = window.Android || null;
const params = new URLSearchParams(location.search);

const state = {
  facts: {},
  models: {},        // key -> {src, present, bytesSeen, shaSeen, shaOk, readMs}
  runs: [],          // one per model x backend
  maps: {},          // 'key/backend' -> {w, h, raw, soft}
  diffs: [],
};

function log(s) {
  const line = `${(performance.now() / 1000).toFixed(1)} s  ${s}`;
  $('log').textContent += line + '\n';
  if (A && A.log) try { A.log('depth: ' + s); } catch (e) { /* ignore */ }
  console.log(line);
}
const ms = (x) => (x == null ? '' : Math.round(x));
const median = (a) => { const b = [...a].sort((x, y) => x - y); const n = b.length;
  return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; };

// ---------- what this browser offers ----------

function simdSupported() {
  // A tiny module using a v128 instruction (from wasm-feature-detect).
  return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0,
    10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
}

async function facts() {
  const f = state.facts;
  f.userAgent = navigator.userAgent;
  f.hardwareConcurrency = navigator.hardwareConcurrency || null;
  f.deviceMemoryGB = navigator.deviceMemory || null;
  f.crossOriginIsolated = !!window.crossOriginIsolated;
  f.sharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
  f.wasmSimd = simdSupported();
  f.ortVersion = ort.env.versions && ort.env.versions.web;
  f.origin = location.origin;
  if (A && A.info) { try { f.android = JSON.parse(A.info()); } catch (e) { f.android = String(e); } }
  // threads need SharedArrayBuffer, which needs crossOriginIsolated
  const want = params.get('threads');
  f.threads = want ? Math.max(1, +want)
    : (f.crossOriginIsolated && f.sharedArrayBuffer ? Math.min(4, f.hardwareConcurrency || 1) : 1);
  f.backends = { wasm: !!(window.WebAssembly && f.wasmSimd) };
  f.webgpu = null;
  if (navigator.gpu) {
    try {
      const ad = await navigator.gpu.requestAdapter();
      if (ad) {
        const i = ad.info || {};
        f.webgpu = { vendor: i.vendor, architecture: i.architecture, device: i.device, description: i.description,
                     shaderF16: ad.features.has('shader-f16') };
      } else f.webgpu = 'no adapter';
    } catch (e) { f.webgpu = 'error: ' + e.message; }
  } else f.webgpu = 'navigator.gpu missing';
  f.backends.webgpu = typeof f.webgpu === 'object' && f.webgpu !== null;
  f.backends['webgpu-noopt'] = f.backends.webgpu;
  const gl = document.createElement('canvas').getContext('webgl2');
  f.webgl2 = gl ? gl.getParameter(gl.VERSION) : null;
  if (gl) {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    f.webglRenderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  }
  f.backends.webgl = !!gl;
  if (params.get('backends')) {   // e.g. ?backends=wasm,webgpu to test fewer
    const keep = params.get('backends').split(',');
    for (const b of Object.keys(f.backends)) if (!keep.includes(b)) f.backends[b] = false;
  }
  ort.env.wasm.numThreads = f.threads;
  ort.env.wasm.wasmPaths = new URL('../vendor/onnxruntime-web/', location.href).href;
  ort.env.logLevel = 'error';
  $('facts').innerHTML =
    `onnxruntime-web ${f.ortVersion}; wasm SIMD ${f.wasmSimd}; crossOriginIsolated ${f.crossOriginIsolated} ` +
    `-> ${f.threads} thread(s) of ${f.hardwareConcurrency}; WebGPU: ${typeof f.webgpu === 'object' ? 'yes ' +
    JSON.stringify(f.webgpu) : f.webgpu}; WebGL2: ${f.webgl2 || 'no'} ${f.webglRenderer || ''}; ` +
    `Android bridge: ${A ? 'yes' : 'no (desktop browser)'}`;
  log('facts ' + JSON.stringify(f));
}

// ---------- the model files ----------

function modelRow(m) {
  const tr = document.createElement('tr');
  tr.innerHTML = `<td>${m.key}<br><span class="small">${m.name}</span></td><td>${(m.bytes / 1e6).toFixed(1)} MB</td>` +
    `<td id="st-${m.key}">?</td><td></td>`;
  const cell = tr.lastChild;
  if (A && A.download) {
    const b = document.createElement('button');
    b.textContent = 'Download';
    b.onclick = () => {
      const r = A.download(m.url, m.sha, m.name);
      $('st-' + m.key).textContent = r;
      log(`download ${m.name}: ${r}`);
    };
    cell.appendChild(b);
  }
  const path = document.createElement('input');
  path.type = 'text'; path.id = 'path-' + m.key; path.value = '/files/' + m.name;
  const use = document.createElement('button');
  use.textContent = 'Use path'; use.id = 'use-' + m.key;
  use.onclick = () => { state.models[m.key] = { src: path.value }; checkPresent(m); };
  const pick = document.createElement('input');
  pick.type = 'file'; pick.accept = '.onnx'; pick.id = 'pick-' + m.key;
  pick.onchange = () => { if (pick.files[0]) { state.models[m.key] = { src: pick.files[0] };
    $('st-' + m.key).textContent = 'picked ' + pick.files[0].name + ' ' + pick.files[0].size + ' B'; } };
  cell.append(document.createElement('br'), path, use, document.createElement('br'), pick);
  $('models').appendChild(tr);
}

async function checkPresent(m) {
  const s = state.models[m.key] || (state.models[m.key] = { src: '/files/' + m.name });
  if (typeof s.src !== 'string') return;
  try {
    const r = await fetch(s.src, { method: 'HEAD', cache: 'no-store' });
    const len = +r.headers.get('Content-Length') || null;
    s.present = r.ok;
    $('st-' + m.key).innerHTML = r.ok ? `<span class="ok">present</span> ${len || ''} B` : `<span class="bad">missing</span>`;
  } catch (e) { s.present = false; $('st-' + m.key).textContent = 'missing'; }
}

window.onDownload = (name, st, done, total) => {
  const m = MODELS.find((x) => x.name === name);
  if (!m) return;
  const el = $('st-' + m.key);
  if (st === 'progress') el.textContent = `${(done / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB`;
  else {
    el.textContent = st;
    log(`download ${name}: ${st} ${done}/${total}`);
    if (st === 'done') { state.models[m.key] = { src: '/files/' + m.name }; checkPresent(m); }
  }
};

async function sha256hex(buf) {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readModel(m) {
  const s = state.models[m.key] || { src: '/files/' + m.name };
  state.models[m.key] = s;
  const t0 = performance.now();
  let buf;
  if (typeof s.src === 'string') {
    const r = await fetch(s.src, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${s.src}: HTTP ${r.status}`);
    buf = await r.arrayBuffer();
  } else buf = await s.src.arrayBuffer();
  s.readMs = performance.now() - t0;
  s.bytesSeen = buf.byteLength;
  s.shaSeen = await sha256hex(buf);
  s.shaOk = s.shaSeen === m.sha;
  log(`read ${m.key} ${buf.byteLength} B in ${ms(s.readMs)} ms; sha256 ${s.shaOk ? 'matches' : 'DIFFERS: ' + s.shaSeen}`);
  return new Uint8Array(buf);
}

// ---------- the photo, as the model wants it ----------

let photoInput = null;
function prepare() {
  if (photoInput) return photoInput;
  const img = $('photo');
  const t0 = performance.now();
  const w = img.naturalWidth, h = img.naturalHeight;
  const s = SHORT_SIDE / Math.min(w, h);
  const nh = Math.max(14, Math.round(h * s / 14) * 14);
  const nw = Math.max(14, Math.round(w * s / 14) * 14);
  const c = document.createElement('canvas');
  c.width = nw; c.height = nh;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, nw, nh);
  const px = g.getImageData(0, 0, nw, nh).data;
  const n = nw * nh, x = new Float32Array(3 * n);
  for (let i = 0; i < n; i++)
    for (let ch = 0; ch < 3; ch++) x[ch * n + i] = (px[i * 4 + ch] / 255 - MEAN[ch]) / STD[ch];
  photoInput = { w: nw, h: nh, data: x, photoW: w, photoH: h, ms: performance.now() - t0 };
  log(`photo ${w}x${h} -> model input ${nw}x${nh} in ${ms(photoInput.ms)} ms`);
  return photoInput;
}

// ---------- the output, as depth.py normalises it ----------

function stretch(d) {
  let lo = Infinity, hi = -Infinity;
  for (const v of d) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const out = new Float32Array(d.length);
  if (hi - lo > 1e-6) for (let i = 0; i < d.length; i++) out[i] = (d[i] - lo) / (hi - lo);
  return out;
}

// cv2.GaussianBlur(d, (0,0), sigma) on float32: ksize = round(8 sigma + 1) | 1, border reflect-101.
function gaussian(d, w, h, sigma) {
  const k = (Math.round(sigma * 8 + 1)) | 1, c = (k - 1) / 2;
  const ker = new Float32Array(k); let sum = 0;
  for (let i = 0; i < k; i++) { ker[i] = Math.exp(-((i - c) ** 2) / (2 * sigma * sigma)); sum += ker[i]; }
  for (let i = 0; i < k; i++) ker[i] /= sum;
  const refl = (i, n) => { while (i < 0 || i >= n) i = i < 0 ? -i : 2 * n - 2 - i; return i; };
  const tmp = new Float32Array(d.length), out = new Float32Array(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0; for (let i = 0; i < k; i++) a += ker[i] * d[y * w + refl(x + i - c, w)];
    tmp[y * w + x] = a;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0; for (let i = 0; i < k; i++) a += ker[i] * tmp[refl(y + i - c, h) * w + x];
    out[y * w + x] = Math.min(1, Math.max(0, a));
  }
  return out;
}

function normalise(data, w, h) {
  const raw = stretch(data);
  const soft = gaussian(raw, w, h, Math.max(0.5, w * DEPTH_BLUR));
  return { raw, soft };
}

// The raw model output before any stretching: a map is broken when it holds NaN or Infinity,
// or when it has no spread (every value the same draws as black).
function outStats(d) {
  let lo = Infinity, hi = -Infinity, nan = 0, inf = 0, sum = 0, n = 0;
  for (let i = 0; i < d.length; i++) {
    const v = d[i];
    if (Number.isNaN(v)) { nan++; continue; }
    if (!Number.isFinite(v)) { inf++; continue; }
    if (v < lo) lo = v; if (v > hi) hi = v; sum += v; n++;
  }
  const s = { values: d.length, min: n ? +lo.toPrecision(5) : null, max: n ? +hi.toPrecision(5) : null,
              mean: n ? +(sum / n).toPrecision(5) : null, nan, inf };
  s.broken = nan > 0 || inf > 0 || !n || hi - lo <= 1e-6;
  return s;
}

function mad(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; }

function greyCanvas(map, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const im = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = Math.round(map[i] * 255);
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}

// ---------- one run: model x backend ----------

async function runOne(m, backend, bytes) {
  const r = { model: m.key, backend, file: m.name, fileBytes: bytes.length, sha256Ok: state.models[m.key].shaOk,
              readMs: state.models[m.key].readMs, threads: state.facts.threads };
  state.runs.push(r);
  const inp = prepare();
  r.input = `${inp.w}x${inp.h}`;
  r.prepareMs = inp.ms;
  let sess = null;
  try {
    let t0 = performance.now();
    const how = BACKENDS[backend];
    r.ep = how.ep; r.graphOptimization = how.opt;
    sess = await ort.InferenceSession.create(bytes, { executionProviders: [how.ep], graphOptimizationLevel: how.opt });
    r.createMs = performance.now() - t0;
    const feeds = { [sess.inputNames[0]]: new ort.Tensor('float32', inp.data, [1, 3, inp.h, inp.w]) };
    t0 = performance.now();
    let out = await sess.run(feeds);
    r.firstMs = performance.now() - t0;
    const times = [];
    for (let i = 0; i < REPEATS; i++) {
      t0 = performance.now();
      out = await sess.run(feeds);
      times.push(performance.now() - t0);
    }
    r.timesMs = times.map((t) => +t.toFixed(1));
    r.medianMs = median(times);
    r.minMs = Math.min(...times); r.maxMs = Math.max(...times);
    const t = out[sess.outputNames[0]];
    const dims = t.dims, oh = dims[dims.length - 2], ow = dims[dims.length - 1];
    r.output = `${ow}x${oh} ${t.type}`;
    r.out = outStats(t.data);
    t0 = performance.now();
    const nm = normalise(t.data, ow, oh);
    r.normaliseMs = performance.now() - t0;
    state.maps[`${m.key}/${backend}`] = { w: ow, h: oh, ...nm };
    showMap(m.key, backend);
    log(`${m.key}/${backend}: create ${ms(r.createMs)} first ${ms(r.firstMs)} median ${ms(r.medianMs)} ms; ` +
      `output ${r.output} min ${r.out.min} max ${r.out.max} mean ${r.out.mean} NaN ${r.out.nan} Inf ${r.out.inf}` +
      (r.out.broken ? ' -> MAP BROKEN' : ''));
  } catch (e) {
    r.error = String(e && e.message || e).slice(0, 400);
    log(`${m.key}/${backend}: ERROR ${r.error}`);
  } finally {
    if (sess) try { await sess.release(); } catch (e) { /* ignore */ }
  }
  showTimes();
  return r;
}

function showTimes() {
  const t = $('times');
  while (t.rows.length > 1) t.deleteRow(1);
  for (const r of state.runs) {
    const tr = t.insertRow();
    let note = r.error ? `<span class="bad">${r.error.slice(0, 120)}</span>` : (r.sha256Ok ? '' : 'sha256 differs');
    if (r.out && r.out.broken) note = '<span class="bad">map broken</span> ' + note;
    const o = r.out ? `${r.out.min} / ${r.out.max} / ${r.out.nan}` : '';
    tr.innerHTML = `<td>${r.model}</td><td>${r.backend}</td><td>${ms(r.readMs)}</td><td>${ms(r.createMs)}</td>` +
      `<td>${ms(r.firstMs)}</td><td>${ms(r.medianMs)}</td><td>${ms(r.minMs)}</td><td>${ms(r.maxMs)}</td>` +
      `<td>${r.input || ''}</td><td>${o}</td><td>${note}</td>`;
  }
}

function showMap(key, backend) {
  const mp = state.maps[`${key}/${backend}`];
  const id = `map-${key}-${backend}`;
  let fig = $(id);
  if (!fig) { fig = document.createElement('figure'); fig.id = id; $('pics').appendChild(fig); }
  fig.innerHTML = '';
  fig.append(greyCanvas(mp.soft, mp.w, mp.h));
  const cap = document.createElement('figcaption'); cap.textContent = `${key} / ${backend} (white = near)`;
  fig.append(cap);
  parallax.use(mp, `${key} / ${backend}`);
}

function compare() {
  state.diffs = [];
  const backends = [...new Set(Object.keys(state.maps).map((k) => k.split('/')[1]))];
  const push = (pair, backend, a, b) => {
    if (!a || !b || a.w !== b.w || a.h !== b.h) return;
    state.diffs.push({ pair, backend, madSoft: +mad(a.soft, b.soft).toFixed(4), madRaw: +mad(a.raw, b.raw).toFixed(4) });
  };
  for (const b of backends) {
    const ref = state.maps[`fp32/${b}`];
    push('fp16 vs fp32', b, state.maps[`fp16/${b}`], ref);
    push('int8 vs fp32', b, state.maps[`int8/${b}`], ref);
  }
  for (const m of MODELS) for (const b of backends) if (b !== 'wasm')
    push(`${m.key}: ${b} vs wasm`, b, state.maps[`${m.key}/${b}`], state.maps[`${m.key}/wasm`]);
  const t = $('diffs');
  while (t.rows.length > 1) t.deleteRow(1);
  for (const d of state.diffs) t.insertRow().innerHTML = `<td>${d.pair}</td><td>${d.backend}</td><td>${d.madSoft} (${d.madRaw})</td>`;
}

// ---------- results ----------

function results() {
  return { test: 'step0-depth', when: new Date().toISOString(), facts: state.facts,
           models: MODELS.map((m) => ({ key: m.key, name: m.name, url: m.url, expectedBytes: m.bytes, expectedSha256: m.sha,
             bytesSeen: state.models[m.key] && state.models[m.key].bytesSeen,
             sha256Seen: state.models[m.key] && state.models[m.key].shaSeen,
             sha256Ok: state.models[m.key] && state.models[m.key].shaOk })),
           photo: photoInput && { w: photoInput.photoW, h: photoInput.photoH, input: `${photoInput.w}x${photoInput.h}`,
             prepareMs: photoInput.ms },
           repeats: REPEATS, runs: state.runs, diffs: state.diffs };
}

function save() {
  const res = results();
  const text = JSON.stringify(res, null, 1);
  window.__depthResults = res;
  if (A && A.saveResult) {
    log('saveResult depth.json: ' + A.saveResult('depth.json', text));
    for (const k of Object.keys(state.maps)) {
      const mp = state.maps[k];
      const b64 = greyCanvas(mp.soft, mp.w, mp.h).toDataURL('image/png').split(',')[1];
      const name = `depth_${k.replace('/', '_')}.png`;
      log(`savePng ${name}: ` + A.savePng(name, b64));
    }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = 'depth.json'; a.textContent = 'depth.json'; a.click();
    log('saved depth.json as a browser download (no Android bridge)');
  }
}

let busy = false;
async function guarded(fn) {
  if (busy) return; busy = true;
  document.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try { await fn(); } catch (e) { log('ERROR ' + (e && e.message || e)); }
  finally { busy = false; document.querySelectorAll('button').forEach((b) => { b.disabled = !!b.dataset.off; }); }
}

async function runModel(m, backends) {
  $('status').textContent = `reading ${m.key}...`;
  let bytes;
  try { bytes = await readModel(m); } catch (e) {
    log(`${m.key}: cannot read: ${e.message}`);
    for (const b of backends) state.runs.push({ model: m.key, backend: b, error: 'cannot read model: ' + e.message });
    showTimes(); return;
  }
  for (const b of backends) { $('status').textContent = `running ${m.key} / ${b}...`; await runOne(m, b, bytes); }
}

async function runAll() {
  state.runs = []; state.maps = {};
  const backends = Object.keys(state.facts.backends).filter((b) => state.facts.backends[b]);
  const only = params.get('models');      // e.g. ?models=int8 to test fewer
  for (const m of MODELS) if (!only || only.split(',').includes(m.key)) await runModel(m, backends);
  compare();
  $('status').textContent = 'done';
  save();
  window.__depthDone = true;
}

// ---------- 2.5D preview: the photo bent by its depth map, camera drifting ----------

const parallax = (() => {
  const cv = $('par');
  const gl = cv.getContext('webgl', { preserveDrawingBuffer: true });
  if (!gl) return { use() { $('parnote').textContent += ' (no WebGL: no preview)'; } };
  const vs = `attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x*0.5+0.5, 0.5-p.y*0.5); gl_Position = vec4(p,0.,1.); }`;
  const fs = `precision highp float; varying vec2 uv; uniform sampler2D photo, depth;
    uniform vec4 win; uniform float k, focus, travel;
    void main(){ vec2 f = win.xy + uv*win.zw; float d = texture2D(depth, f).r;
      vec2 s = f + vec2(k*(d - focus)*travel, 0.); gl_FragColor = texture2D(photo, s); }`;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    return t; };
  const tPhoto = tex(0), tDepth = tex(1);
  gl.uniform1i(gl.getUniformLocation(pr, 'photo'), 0);
  gl.uniform1i(gl.getUniformLocation(pr, 'depth'), 1);
  const U = (n) => gl.getUniformLocation(pr, n);
  let ready = false, photoLoaded = false, map = null;
  // The window: the frame's 9:16 shape, the photo's height / BASE, in photo uv (0..1).
  function windowUV() {
    const img = $('photo');
    const hpx = img.naturalHeight / BASE, wpx = hpx * 9 / 16;
    return { w: wpx / img.naturalWidth, h: hpx / img.naturalHeight };
  }
  function use(mp, label) {
    if (!photoLoaded) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tPhoto);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, $('photo'));
      photoLoaded = true;
    }
    map = mp;
    const bytes = new Uint8Array(mp.w * mp.h);
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.round(mp.soft[i] * 255);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tDepth);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, mp.w, mp.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
    // the subject's depth: the map at the window's centre at mid-move
    const wu = windowUV();
    const fx = Math.round(0.5 * (mp.w - 1)), fy = Math.round(0.5 * (mp.h - 1));
    gl.uniform1f(U('focus'), mp.soft[fy * mp.w + fx]);
    gl.uniform1f(U('k'), PARALLAX * STRENGTH);
    $('parnote').textContent = `Preview with the depth map of ${label}: PARALLAX ${PARALLAX}, PARALLAX_TRAVEL ` +
      `${PARALLAX_TRAVEL}, strength ${STRENGTH}, pan ${PAN} of the width, window = 9:16 at 1/${BASE}.`;
    if (!ready) { ready = true; requestAnimationFrame(frame); }
    return wu;
  }
  function frame(now) {
    const wu = windowUV();
    const phase = Math.sin(now / 4000 * Math.PI * 2);          // a 4 s back-and-forth
    const mid = 0.5 - wu.w / 2;                                // window left edge at mid-move
    const off = phase * PAN / 2;                               // camera's offset from mid, in photo widths
    const cap = PARALLAX_TRAVEL * wu.w;
    gl.uniform4f(U('win'), mid + off, 0.5 - wu.h / 2, wu.w, wu.h);
    gl.uniform1f(U('travel'), Math.max(-cap, Math.min(cap, off)));
    gl.viewport(0, 0, cv.width, cv.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(frame);
  }
  return { use };
})();

// ---------- start ----------

async function start() {
  await facts();
  const img = $('photo');
  if (!img.complete) await new Promise((r) => { img.onload = r; });
  MODELS.forEach((m) => { modelRow(m); checkPresent(m); });
  const grid = $('grid');
  for (const m of MODELS) {
    for (const b of Object.keys(BACKENDS)) {
      const btn = document.createElement('button');
      btn.textContent = `Run ${m.key} ${b}`; btn.id = `run-${m.key}-${b}`;
      if (!state.facts.backends[b]) { btn.disabled = true; btn.title = 'not offered here'; btn.dataset.off = '1'; }
      btn.onclick = () => guarded(async () => { await runModel(m, [b]); compare(); });
      grid.appendChild(btn);
    }
    grid.appendChild(document.createElement('br'));
  }
  $('runall').onclick = () => guarded(runAll);
  $('save').onclick = () => guarded(async () => save());
  window.__depthReady = true;
  if (params.get('autorun')) $('runall').click();
}

start();
