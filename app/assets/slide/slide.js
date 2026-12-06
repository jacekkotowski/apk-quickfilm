// QuickFilm step 0 (d): the sr-likes slide of "The Social Reckoning", rebuilt in manim-web.
// Source scene: ai-film-lab-v2/slides/scenes/sr-likes/scene.py + aimanim/kit.py (layout formulas ported
// by hand below, in the same frame units: 9 wide, 16 tall, y up, 120 px per unit at 1080 x 1920).
// Runs in the Android WebView (window.Android) and in desktop Chromium.

const Q = new URLSearchParams(location.search);

// ---- text-sharpness settings (what the experiments vary; see assets/slide/compare/) --------------
// dpr    : window.devicePixelRatio as manim-web's Text sees it (it draws its text canvas at 2 x clamp(dpr,1,2))
// exact  : choose the scene frame so that one text-canvas pixel lands on exactly one screen pixel
// mip    : keep manim-web's mipmapped texture filter (false: plain bilinear)
// snap   : put every text canvas on whole screen pixels
const PRESETS = {
  default: { dpr: 1, exact: false, mip: true,  snap: false, note: "manim-web as it comes (devicePixelRatio 1)" },
  dpr2:    { dpr: 2, exact: false, mip: true,  snap: false, note: "devicePixelRatio forced to 2 (text canvas 2x bigger)" },
  nomip:   { dpr: 1, exact: false, mip: false, snap: false, note: "default, mipmaps off" },
  snap:    { dpr: 1, exact: false, mip: true,  snap: true,  note: "default, text snapped to whole pixels" },
  exact:   { dpr: 1, exact: true,  mip: true,  snap: true,  note: "frame sized so 1 text pixel = 1 screen pixel, snapped" },
  exact2:  { dpr: 2, exact: true,  mip: true,  snap: true,  note: "as exact, with devicePixelRatio 2" },
  native:  { dpr: 0, exact: false, mip: true,  snap: false, note: "the device's own devicePixelRatio" },
};
const VARIANT = PRESETS[Q.get("v")] ? Q.get("v") : "exact";
const CFG = PRESETS[VARIANT];
if (CFG.dpr) Object.defineProperty(window, "devicePixelRatio", { get: () => CFG.dpr, configurable: true });
const TEXT_E = 2 * Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);   // manim-web's text canvas factor (read from its source)

// ---- Android bridge / logging ---------------------------------------------------------------------
const A = window.Android;
const errors = [];
const statusEl = document.getElementById("status");
function say(s) { statusEl.textContent = s; if (A && A.log) { try { A.log(String(s)); } catch (e) {} } }
function fail(where, e) { const m = `${where}: ${e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e}`; errors.push(m); say("ERROR " + m); }
window.addEventListener("error", (ev) => fail("window.onerror", ev.error || ev.message));
window.addEventListener("unhandledrejection", (ev) => fail("unhandledrejection", ev.reason));

// ---- the slide: content word for word from scene.py -----------------------------------------------
const SERIES = "THE SOCIAL RECKONING · 01";
const TAG = "2013 · Kosiński", HEAD = "The likes test";
const CODE = ["X <- likes |>", "  svd(nu = 100)", "fit <- glm(", "  dem ~ X$u,", "  binomial)"];
const NOTES = ["58,000 people × the pages they liked", "→ 100 columns", "→ logistic regression"];
const RESULT = ["Democrat or Republican?", "85 in 100 right"];
const GAP = 0.3;
// steps: BEAT_WORDS = In, likes, hundred, formula, 85 ; BEAT_LINES = 0,0,1,1,2 ; RUN_TIMES = 1.0 each.
// The real start times come from his narration (not recorded yet): here each step starts 1.0 s after the
// previous one has ended, the first at 0.5 s. This is an assumption, not his timing.
const RUN_TIMES = [1.0, 1.0, 1.0, 1.0, 1.0];
const WAITS = [0.5, 1.0, 1.0, 1.0, 1.0];
const TAIL = 1.0;

// colours: kit.py
const GROUND = "#0E1416", PAPER = "#F2F4F1", MUTED = "#A3AFAB", RULE = "#2A3633", GREEN = "#5BD394", CARD_FILL = "#151E1C";
// fonts (substitutes, see THIRD_PARTY.md): Open Sans for Segoe UI, JetBrains Mono for Consolas.
const SANS = "Open Sans", MONO = "JetBrains Mono";
// em sizes in screen px at 1080 x 1920, chosen so the text is as wide as Manim's:
//   Manim @56: Consolas char 0.4216 u = 50.6 px -> JetBrains Mono (0.6 em advance) em = 84.3 px;
//   Segoe UI widths read from the contact sheet ("→ logistic regression" 828 px) -> Open Sans 86.5 px (body), 111.2 px (72 pt bold).
const EM_MONO = 84.3, EM_SANS = 86.5, EM_HEAD = 111.2, EM_SERIES = EM_MONO * 26 / 56;
const PX = 120;                       // design px per frame unit
const CAP_MONO = 0.50, CAP_SANS = 0.537, ASC = 0.59, DESC = 0.17, ROW_GAP = 0.04;
const ROW_STEP = DESC + ROW_GAP + ASC; // 0.80
const SIDE = 4.0, BOX_W = 2 * SIDE - 0.04, MONO_W = 0.4216;
const STROKE_W = Number(Q.get("sw") || 3.6);

let M = null;                         // the manim-web module
const measureCtx = document.createElement("canvas").getContext("2d");
function textWidthPx(s, family, weight, em) { measureCtx.font = `${weight} ${em}px "${family}"`; return measureCtx.measureText(s).width; }
function wrap(s, widthUnits, family, weight, em) {
  const out = [];
  for (const part of s.split("\n")) {
    let line = "";
    for (const w of part.split(" ")) {
      const t = line ? line + " " + w : w;
      if (line && textWidthPx(t, family, weight, em) > widthUnits * PX) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

function makeBuilder(frameW) {
  const frameH = frameW * 16 / 9, ppu = 1080 / frameW;
  const toWorld = (pxX, pxY) => [(pxX - 540) / ppu, (960 - pxY) / ppu, 0];
  const texts = [];
  // a text on a BASELINE (units, y up), starting at x (units), like kit.text(align="left")
  function text(s, x, base, color, family, weight, emPx) {
    const fs = 72 * emPx * frameW / 1080;
    const t = new M.Text({ text: s, fontSize: fs, fontFamily: `"${family}"`, fontWeight: weight, color, textAlign: "left",
      // JetBrains Mono turns "<-" into an arrow and "|>" into a triangle (ligatures). Any letterSpacing > 0 makes manim-web
      // draw character by character, which switches them off; 0.001 px is invisible.
      letterSpacing: family === MONO ? 0.001 : 0 });
    const cv = t._canvas, o = 0.2 * fs * TEXT_E;                  // text canvas padding (manim-web)
    measureCtx.font = t._buildFontString(); measureCtx.textBaseline = "top";
    const baseOff = o + measureCtx.measureText("H").actualBoundingBoxDescent;   // canvas top -> baseline, canvas px
    const W = cv.width, H = cv.height;
    const scale = t.getWidth() / W;                                // world units per canvas px
    const toScreen = scale * ppu;                                  // screen px per canvas px (1.0 when "exact")
    let left = x * PX + 540 - o * toScreen, top = (8 - base) * PX - baseOff * toScreen;
    if (CFG.snap) { left = Math.round(left); top = Math.round(top); }
    t.moveTo(toWorld(left + W * toScreen / 2, top + H * toScreen / 2));
    texts.push(t);
    return t;
  }
  const code_line = (s, left, base, color) => { const n = s.length - s.trimStart().length; return text(s.trimStart(), left + n * MONO_W, base, color, MONO, 400, EM_MONO); };
  function rrect(x, top, bottom, width, fill, stroke) {          // RoundedRectangle, units
    const r = new M.RoundedRectangle({ width: width / PX * PX / ppu * ppu, height: 1, cornerRadius: 0.18 * frameW / 9, color: stroke, fillOpacity: 1, strokeWidth: STROKE_W });
    return r;
  }
  function box(cx, top, bottom, width, kind) {                   // rounded card, fill, edge; units in -> world
    const k = frameW / 9;
    const r = new M.RoundedRectangle({ width: width * k, height: (top - bottom) * k, cornerRadius: 0.18 * k, color: RULE, fillOpacity: 1, strokeWidth: STROKE_W });
    r.fillColor = CARD_FILL;
    r.moveTo([cx * k, (top + bottom) / 2 * k, 0]);
    return r;
  }
  function band(cx, top, bottom, width, color, op) {
    const k = frameW / 9;
    const r = new M.Rectangle({ width: width * k, height: (top - bottom) * k, color, fillOpacity: op, strokeWidth: 0 });
    r.fillColor = color; r.setStrokeWidth(0);
    r.moveTo([cx * k, (top + bottom) / 2 * k, 0]);
    return r;
  }
  const build = () => {
    const G = (...m) => new M.Group(...m);
    // series tag (background)
    const series = text(SERIES, -SIDE, 6.75, MUTED, MONO, 400, EM_SERIES);
    // top: step tag (56, sans) + headline (72 bold); kit: STEP_B 5.85, HEAD_B 4.85
    const tag = text(TAG, -SIDE, 5.85, MUTED, SANS, 400, EM_SANS);
    const head = text(HEAD, -SIDE, 4.85, PAPER, SANS, 700, EM_HEAD);
    const top = G(tag, head);
    // code card: kit.code, top = bottom of headline - GAP
    const ctop = 4.85 - GAP, step = ROW_STEP + 0.1, pad = 0.13, left = -BOX_W / 2 + pad;
    const bases = CODE.map((_, i) => ctop - pad - 0.1 - CAP_MONO - i * step);
    const cbottom = bases[bases.length - 1] - DESC - pad - 0.1;
    const back = box(0, ctop, cbottom, BOX_W);
    const lines = CODE.map((s, i) => code_line(s, left, bases[i], PAPER));
    // notes: under the code card, kit.below(code, 0.3) = bottom - 0.3 - cap(sans)
    const nb = cbottom - 0.3 - CAP_SANS;
    const notes = NOTES.map((s) => G(...wrap(s, 2 * SIDE, SANS, 400, EM_SANS).map((l, j) => text(l, -SIDE, nb - j * ROW_STEP, MUTED, SANS, 400, EM_SANS))));
    // result card: kit.card(RESULT, 0, hl=1) then stack_up on the floor (bottom = -4 + 0.05)
    const cw = BOX_W, cpad = 0.13, cleft = -cw / 2;
    let b = 0 - cpad - CAP_MONO; const spans = [], rows = [];
    RESULT.forEach((row, i) => {
      const w = i === 1 ? 700 : 400;
      const ls = wrap(row, cw - 2 * cpad, MONO, w, EM_MONO);
      rows.push({ ls, b0: b, w });
      const last = b - (ls.length - 1) * ROW_STEP;
      spans.push([b + CAP_MONO, last - DESC]);
      b = last - ROW_STEP - 0.15;
    });
    const rbottom = spans[spans.length - 1][1] - cpad;
    const dy = (-4 + 0.05) - rbottom;                            // stack_up: bottom on the floor
    const rtop = 0 + dy; const rbot = rbottom + dy;
    const rback = box(0, rtop, rbot, cw);
    const bt = spans[1][0] + 0.12 + dy, bb = spans[1][1] - 0.06 + dy;
    const rband = band(0, bt, bb, cw - 0.12, GREEN, 0.16);
    const rbar = band(cleft + 0.07, bt, bb, 0.04, GREEN, 1);
    const rtexts = [];
    rows.forEach((r, i) => r.ls.forEach((l, j) => rtexts.push(text(l, cleft + cpad, r.b0 - j * ROW_STEP + dy, i === 1 ? GREEN : PAPER, MONO, r.w, EM_MONO))));
    const result = G(rback, rband, rbar, ...rtexts);
    return { series, top, back, lines, notes, result, texts, frameW, frameH };
  };
  return build;
}

// ---- scene ----------------------------------------------------------------------------------------
let scene = null, container = document.getElementById("stage");
function newScene() {
  if (scene) { try { scene.dispose(); } catch (e) {} }
  container.innerHTML = "";
  const frameW = CFG.exact ? 1080 / (96 * TEXT_E) : 9;
  scene = new M.Scene(container, { width: 1080, height: 1920, frameWidth: frameW, frameHeight: frameW * 16 / 9, backgroundColor: GROUND,
    pixelRatio: 1, antialias: true, preserveDrawingBuffer: true, autoResize: false, targetFps: 60 });
  const cv = scene.getCanvas();
  cv.style.width = "100%"; cv.style.height = "auto";
  return { scene, frameW };
}
function noMip(texts) {
  if (CFG.mip) return;
  for (const t of texts) { const m = t.getTextureMesh && t.getTextureMesh(); const map = m && m.material && m.material.map; if (map) { map.generateMipmaps = false; map.minFilter = 1006; map.needsUpdate = true; } }
}
const gl = () => { const c = scene.getCanvas(); return c.getContext("webgl2") || c.getContext("webgl"); };
const px1 = new Uint8Array(4);
// wait for the GPU: reading one pixel back forces the frame to finish (gl.finish alone did not block in ANGLE/SwiftShader)
function sync() { const g = gl(); if (g) { g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px1); } }

async function renderStillCanvas() {
  const { frameW } = newScene();
  const P = makeBuilder(frameW)();
  scene.add(P.series, P.top, P.back, ...P.lines, P.notes[2], P.result);
  noMip(P.texts);
  const t0 = performance.now();
  scene.render(); sync();
  const t1 = performance.now();
  scene.render(); sync();
  const t2 = performance.now();
  return { canvas: scene.getCanvas(), firstMs: t1 - t0, secondMs: t2 - t1 };
}

const frameTimes = [];
async function play() {
  const { frameW } = newScene();
  const P = makeBuilder(frameW)();
  scene.add(P.series);
  noMip(P.texts);
  // time every drawn frame (CPU submit + GPU finish)
  const orig = scene._render.bind(scene);
  frameTimes.length = 0;
  scene._render = function () { const a = performance.now(); orig(); sync(); frameTimes.push(performance.now() - a); };
  const { FadeIn, FadeOut } = M;
  const steps = [
    () => [new FadeIn(P.top, { duration: RUN_TIMES[0] })],
    () => [new FadeIn(M_group(P.back, P.lines[0]), { duration: RUN_TIMES[1] }), new FadeIn(P.notes[0], { duration: RUN_TIMES[1] })],
    () => [new FadeIn(P.lines[1], { duration: RUN_TIMES[2] }), new FadeIn(P.notes[1], { duration: RUN_TIMES[2] }), new FadeOut(P.notes[0], { duration: RUN_TIMES[2] })],
    () => [new FadeIn(M_group(...P.lines.slice(2)), { duration: RUN_TIMES[3] }), new FadeIn(P.notes[2], { duration: RUN_TIMES[3] }), new FadeOut(P.notes[1], { duration: RUN_TIMES[3] })],
    () => [new FadeIn(P.result, { duration: RUN_TIMES[4] })],
  ];
  const tStart = performance.now();
  for (let i = 0; i < steps.length; i++) {
    if (WAITS[i]) await scene.wait(WAITS[i]);
    await scene.play(...steps[i]());
    say(`step ${i + 1} of 5`);
  }
  await scene.wait(TAIL);
  const wall = (performance.now() - tStart) / 1000;
  scene._render = orig;
  const ft = frameTimes.slice().sort((a, b) => a - b);
  const q = (p) => ft.length ? ft[Math.min(ft.length - 1, Math.floor(p * ft.length))] : null;
  const planned = WAITS.reduce((a, b) => a + b, 0) + RUN_TIMES.reduce((a, b) => a + b, 0) + TAIL;
  return { plannedSeconds: planned, wallSeconds: wall, framesDrawn: frameTimes.length, fps: frameTimes.length / wall,
    renderMsMean: frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, frameTimes.length), renderMsMedian: q(0.5), renderMsP95: q(0.95), renderMsMax: ft[ft.length - 1] };
}
function M_group(...m) { return new M.Group(...m); }

// Static cost of one frame: 120 redraws of the final frame.
async function frameBench(n = 120) {
  await renderStillCanvas();
  const ts = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); scene.render(); sync(); ts.push(performance.now() - a); }
  ts.sort((a, b) => a - b);
  const mean = ts.reduce((a, b) => a + b, 0) / n;
  return { n, msMean: mean, msMedian: ts[n >> 1], msP95: ts[Math.floor(n * 0.95)], maxFps: 1000 / mean };
}

// ---- UI -------------------------------------------------------------------------------------------
let lastStill = null, lastPlay = null, lastBench = null;
const $ = (id) => document.getElementById(id);
const sel = $("variant");
for (const [k, v] of Object.entries(PRESETS)) { const o = document.createElement("option"); o.value = k; o.textContent = `${k}: ${v.note}`; if (k === VARIANT) o.selected = true; sel.appendChild(o); }
sel.onchange = () => { const u = new URL(location.href); u.searchParams.set("v", sel.value); location.href = u.toString(); };

async function doStill() {
  const r = await renderStillCanvas();
  const url = r.canvas.toDataURL("image/png");
  lastStill = { dataUrl: url, firstMs: r.firstMs, secondMs: r.secondMs, w: r.canvas.width, h: r.canvas.height };
  $("still").hidden = false;
  const img = $("stillimg"); img.src = url;
  await img.decode();
  // 300% crop of the first code line: x 30..350, y 430..520 of the 1080 x 1920 still
  const cx = 30, cy = 430, cw = 320, ch = 90, z = 3, zc = $("zoom");
  zc.width = cw * z; zc.height = ch * z;
  const c = zc.getContext("2d"); c.imageSmoothingEnabled = false; c.drawImage(img, cx, cy, cw, ch, 0, 0, cw * z, ch * z);
  say(`still ${lastStill.w}x${lastStill.h}  variant ${VARIANT}  text canvas factor ${TEXT_E}  first draw ${r.firstMs.toFixed(1)} ms, second ${r.secondMs.toFixed(1)} ms`);
  return lastStill;
}
async function doPlay() { say("playing..."); lastPlay = await play(); say(`played ${lastPlay.plannedSeconds}s planned, ${lastPlay.wallSeconds.toFixed(2)}s wall, ${lastPlay.framesDrawn} frames, ${lastPlay.fps.toFixed(1)} fps, render ${lastPlay.renderMsMean.toFixed(1)} ms mean`); return lastPlay; }
async function doSave() {
  if (!lastStill) await doStill();
  if (!lastBench) lastBench = await frameBench();
  const info = A && A.info ? (() => { try { return A.info(); } catch (e) { return String(e); } })() : null;
  const result = { step: "0d", slide: "sr-likes", variant: VARIANT, setting: CFG, textCanvasFactor: TEXT_E, canvas: [lastStill.w, lastStill.h],
    manimWeb: "0.42.0", userAgent: navigator.userAgent, devicePixelRatioReal: CFG.dpr ? "forced " + CFG.dpr : window.devicePixelRatio,
    stillFirstDrawMs: lastStill.firstMs, stillSecondDrawMs: lastStill.secondMs, frameBench: lastBench, play: lastPlay, errors, androidInfo: info };
  const b64 = lastStill.dataUrl.split(",")[1];
  if (A && A.savePng) { A.savePng("sr-likes-still.png", b64); A.saveResult("slide.json", JSON.stringify(result, null, 2)); say("saved (Android): sr-likes-still.png, slide.json"); }
  else { say("no window.Android: result below\n" + JSON.stringify(result, null, 2)); }
  return result;
}
$("play").onclick = () => doPlay().catch((e) => fail("play", e));
$("still-btn").onclick = () => doStill().catch((e) => fail("still", e));
$("save").onclick = () => doSave().catch((e) => fail("save", e));

// ---- boot -----------------------------------------------------------------------------------------
(async () => {
  try {
    await Promise.all([
      document.fonts.load(`400 50px "${SANS}"`, "→ń×·abc"), document.fonts.load(`700 50px "${SANS}"`, "The"),
      document.fonts.load(`400 50px "${MONO}"`, "Xabc"), document.fonts.load(`700 50px "${MONO}"`, "85"),
    ]);
    M = await import("../vendor/manim-web/manim-web.browser.js");
    window.QF = { M, VARIANT, CFG, TEXT_E, doStill, doPlay, doSave, frameBench: async () => (lastBench = await frameBench()), get errors() { return errors; }, PRESETS, setBench: (b) => (lastBench = b) };
    await doStill();
    window.QF.ready = true;
  } catch (e) { fail("boot", e); window.QF = { error: String(e), errors }; }
})();
