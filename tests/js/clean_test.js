// 0.70: the room taken out from under his words (js/core/clean.js): its arithmetic, and the three real networks (they are in
// the APK) against the official program on a sound made here. clean_ref.json = the level of every 20 ms of what deep-filter
// (Rikorose/DeepFilterNet 7b14b89, built from its source, -D, all thresholds off, no limit) made of the same sound.
// A new reference: node tests/js/clean_test.js write <file.wav>, run deep-filter on it, then ... levels <its wav>.
'use strict';
const fs = require('fs'), path = require('path');
const C = require('../../app/assets/js/core/clean.js');
let n = 0, bad = 0;
function check(name, ok, extra) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }

// 4 s: a buzz with three formants that comes and goes like syllables, some hiss between them, over a steady room.
function voice() {
  const x = new Float32Array(192000), f = [[600, 80], [1300, 100], [2600, 160]].map(function (q) { const r = Math.exp(-Math.PI * q[1] / 48000); return { a: 2 * r * Math.cos(2 * Math.PI * q[0] / 48000), b: -r * r, y1: 0, y2: 0 }; });
  let seed = 1, ph = 0, last = 0;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }
  for (let i = 0; i < x.length; i++) {
    const t = i / 48000, syl = Math.max(0, Math.sin(2 * Math.PI * 1.7 * t)), hz = 120 + 25 * Math.sin(2 * Math.PI * 0.6 * t);
    ph += hz / 48000; let e = 0; if (ph >= 1) { ph -= 1; e = 1; }
    let v = 0; f.forEach(function (q, k) { const y = e + q.a * q.y1 + q.b * q.y2; q.y2 = q.y1; q.y1 = y; v += y * [1, 0.6, 0.4][k]; });
    const w = rnd(), hiss = (w - last) * (Math.sin(2 * Math.PI * 1.7 * t) < -0.8 ? 0.03 : 0); last = w;
    x[i] = 0.02 * v * syl + hiss + 0.006 * rnd();
  }
  return x;
}
function wav(x) {
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + x.length * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(48000, 24); h.writeUInt32LE(96000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(x.length * 2, 40);
  return Buffer.concat([h, Buffer.from(C.toPcm(x))]);
}
function open(b) { return C.readWav(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
function levels(x) { const o = []; for (let i = 0; i + 960 <= x.length; i += 960) { let s = 0; for (let k = i; k < i + 960; k++) s += x[k] * x[k]; o.push(Math.round(100 * Math.log10(s / 960 + 1e-9)) / 10); } return o; }
const REF = path.join(__dirname, 'clean_ref.json');
if (process.argv[2] === 'write') { fs.writeFileSync(process.argv[3], wav(voice())); process.exit(0); }
if (process.argv[2] === 'levels') { fs.writeFileSync(REF, JSON.stringify(levels(open(fs.readFileSync(process.argv[3])))) + '\n'); process.exit(0); }

(async function () {
  const p = C.plan(960), a = new Float64Array(960), z = new Float64Array(960), yr = new Float64Array(960), yi = new Float64Array(960);
  let off = 0; for (let i = 0; i < 960; i++) a[i] = Math.sin(i * i % 17);
  C.fft(p, a, z, yr, yi);
  for (let k = 0; k < 960; k += 37) { let r = 0, m = 0; for (let i = 0; i < 960; i++) { r += a[i] * Math.cos(2 * Math.PI * i * k / 960); m -= a[i] * Math.sin(2 * Math.PI * i * k / 960); } off = Math.max(off, Math.abs(r - yr[k]), Math.abs(m - yi[k])); }
  check('the 960-point transform is the sum it stands for', off < 1e-8, off);
  check('the 32 bands hold all 481 bins, at least 2 each', C.BANDS.length === 32 && C.BANDS.reduce(function (s, v) { return s + v; }, 0) === 481 && Math.min.apply(null, C.BANDS) >= 2, C.BANDS);
  const x = open(wav(voice())), same = C.build(C.analyse(x, 402), x.length);
  let worst = 0; for (let i = 0; i < x.length; i++) worst = Math.max(worst, Math.abs(same[i] - x[i]));
  check('a sound taken apart and put together is the same sound at the same place', worst < 1e-5, worst);
  let said = ''; const st = wav(voice()); st.writeUInt32LE(44100, 24); try { open(st); } catch (e) { said = e.message; }
  check('a sound that is not 48 kHz is refused', /48 kHz/.test(said), said);

  const V = path.join(__dirname, '..', '..', 'app', 'assets', 'vendor') + '/', ort = await import('file://' + V + 'onnxruntime-web/ort.all.min.mjs');
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = 'file://' + V + 'onnxruntime-web/';
  const one = function (f) { return ort.InferenceSession.create(new Uint8Array(fs.readFileSync(V + 'deepfilternet3/' + f)), { executionProviders: ['wasm'] }); };
  const net = { ort: ort, enc: await one('enc.onnx'), erb: await one('erb_dec.onnx'), df: await one('df_dec.onnx') };
  const y = await C.clean(net, x, { limit: 0 }), ref = JSON.parse(fs.readFileSync(REF)), mine = levels(y);
  let apart = 0, at = 0, counted = 0; ref.forEach(function (r, i) { if (i < mine.length && r > -60) { counted++; if (Math.abs(r - mine[i]) > apart) { apart = Math.abs(r - mine[i]); at = i; } } });
  check('every 20 ms comes out as loud as from the official program (within 0.3 dB)', counted > 50 && apart <= 0.3, [counted, apart, at]);
  const ticks = [], long = new Float32Array(x.length * 2); long.set(x); long.set(x, x.length);
  const l = await C.clean(net, long, { limit: 0, tick: function (d) { ticks.push(d); } }), first = levels(l.subarray(0, x.length));
  let jump = 0; mine.forEach(function (r, i) { if (i < mine.length - 3 && r > -50) jump = Math.max(jump, Math.abs(r - first[i])); });
  check('a longer take goes through in pieces, says how far it is, and its first half comes out the same', l.length === long.length && ticks.length === 2 && ticks[1] === 1 && jump < 0.2, [ticks, jump]);
  const kept = await C.clean(net, x, {}); let part = 0; const k = Math.pow(10, -C.LIMIT_DB / 20);
  for (let i = 0; i < x.length; i++) part = Math.max(part, Math.abs(kept[i] - (y[i] * (1 - k) + x[i] * k)));
  check('a part of the sound as it was, 24 dB under it, is always kept', C.LIMIT_DB === 24 && part < 1e-4, part);
  console.log('clean_test: ' + (n - bad) + ' of ' + n + ' checks passed'); process.exit(bad ? 1 : 0);
})();
