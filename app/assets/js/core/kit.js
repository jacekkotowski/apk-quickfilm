// The slide kit (0.39, plan 2026-12-20 step 0): the desktop's frame rules (ai-film-lab-v2 slides/aimanim/frame.py) and
// the drawing names of its kit (aimanim/kit.py, layout.py), for Canvas 2D. A slide is a scene of shapes in the desktop's
// units: 9 x 16, centre (0, 0), y up, so a recipe's numbers can be copied from a desktop scene as they are.
// scene = { background: [shape], steps: [[shape], ...] }; a shape is a plain object ({t: 'text' | 'dots' | 'people' |
// 'line' | 'arc' | 'arrow', ...}). layout needs no DOM (node: require); draw() and measureFrames() need a browser.
// Not ported yet (no recipe uses them): box, ring, card, keys, code, man, compass, map grid, kit.check overlaps.
(function (root) {
  'use strict';

  // ---- frame rules: frame.py ----
  var W = 1080, H = 1920, FPS = 24, FRAME_W = 9, FRAME_H = 16, UNIT = W / FRAME_W;   // 120 px a unit
  var TOP = FRAME_H / 2 - 1, BOTTOM = -FRAME_H / 2 + FRAME_H / 4, SIDE = FRAME_W / 2 - 0.5;
  var MIN_FONT = 56, TITLE_FONT = 80;
  var BACKGROUND = '#101418', INK = '#E8E6E3', ACCENT = '#F2B33D', SECOND = '#5DADE2', DIM = '#6B7178',
    SICK = '#E5534B', HEALTHY = '#8A9097';
  // layout.py: a line's ink above and below its baseline at MIN_FONT, and the gap between rows.
  var ASCENT = 0.59, DESCENT = 0.17, ROW_GAP = 0.04;
  // A desktop font size in pixels: 1.657 px a point, measured on its stills (Linux Manim, DejaVu Serif): "healthy
  // pregnancies" at 56 is 956 px wide, DejaVu Serif's advance for it 10.30 em. DejaVu Serif first (the PC tests, as
  // the desktop's stills), then Noto Serif (Android's serif; narrower, so a label that fits here fits there), then serif.
  var PX_PER_PT = 1.657, FONT = '"DejaVu Serif", "Noto Serif", serif';
  var STROKE = 0.01;   // Manim: a stroke width of 1 is 0.01 units (its needle at 8 is 10 px on the still)
  var EDGE = 0.05;     // the frame check's slack in units (ink is a little narrower than the advance measured)

  function fontPx(size) { return size * PX_PER_PT; }
  function k(size) { return size / MIN_FONT; }
  function px(x, y) { return [Math.round((x + FRAME_W / 2) * UNIT * 1e6) / 1e6, Math.round((FRAME_H / 2 - y) * UNIT * 1e6) / 1e6]; }
  function rowStep(size, below) {
    size = size || MIN_FONT; below = below == null ? size : below;
    return Math.round((DESCENT * k(size) + ROW_GAP + ASCENT * k(below)) * 1000) / 1000;
  }

  // ---- text: kit.text, title, fits, wrap. measure(text, px) gives a line's width in pixels. ----
  function text(s, x, baseline, o) {
    o = o || {};
    return { t: 'text', s: String(s), x: x, baseline: baseline, color: o.color || INK, size: o.size || MIN_FONT, align: o.align || 'center' };
  }
  function fits(s, size, measure) { return measure(String(s), fontPx(size || MIN_FONT)) / UNIT; }
  function title(s, measure, color) {
    var size = TITLE_FONT;
    while (fits(s, size, measure) > 2 * SIDE && size > MIN_FONT) size -= 4;
    return text(s, 0, TOP - ASCENT * k(size), { color: color, size: size });
  }
  function wrap(s, width, size, measure) {
    var out = [];
    String(s).split('\n').forEach(function (part) {
      var line = '';
      part.split(' ').forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (line && fits(t, size, measure) > width) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }

  // ---- geometry: layout.py, exact ports ----
  function columns(widths, left, right, gap) {
    left = left == null ? -SIDE : left; right = right == null ? SIDE : right; gap = gap == null ? 0.3 : gap;
    var ws = typeof widths === 'number' ? Array.apply(null, Array(widths)).map(function () { return 1; }) : widths.slice();
    var free = right - left - gap * (ws.length - 1), scale = free / ws.reduce(function (a, b) { return a + b; }, 0), out = [], x = left;
    var r3 = function (v) { return Math.round(v * 1000) / 1000; };
    ws.forEach(function (w) { var r = x + w * scale; out.push([r3(x), r3(r), r3((x + r) / 2)]); x = r + gap; });
    return out;
  }
  function pitchFor(n, width, height) {
    var p = Math.sqrt(width * height / n);
    for (;;) {
      var cols = Math.max(1, Math.floor(width / p + 1e-9)), rows = Math.ceil(n / cols);
      if (rows * p <= height + 1e-9) return { pitch: p, cols: cols, rows: rows };
      p *= 0.995;
    }
  }
  function gridPoints(n, cols, pitch, left, top, pitchY) {
    var py = pitchY == null ? pitch : pitchY, out = [];
    for (var i = 0; i < n; i++) out.push([left + (i % cols + 0.5) * pitch, top - (Math.floor(i / cols) + 0.5) * py]);
    return out;
  }

  // ---- shapes: kit.dots, people, chain's parts; a Manim stroke width in `width` ----
  function dots(points, radius, color, opacity) { return { t: 'dots', points: points, r: radius, color: color || HEALTHY, opacity: opacity == null ? 1 : opacity }; }
  function people(points, height, color, opacity) { return { t: 'people', points: points, h: height, color: color || HEALTHY, opacity: opacity == null ? 1 : opacity }; }
  function line(x0, y0, x1, y1, color, width) { return { t: 'line', x0: x0, y0: y0, x1: x1, y1: y1, color: color || INK, width: width || 4 }; }
  function arc(cx, cy, r, start, angle, color, width) { return { t: 'arc', cx: cx, cy: cy, r: r, start: start, angle: angle, color: color || DIM, width: width || 4 }; }
  function arrow(x0, y0, x1, y1, color, width, tip) { return { t: 'arrow', x0: x0, y0: y0, x1: x1, y1: y1, color: color || DIM, width: width || 4, tip: tip || 0.15 }; }

  // kit.strike (0.42): a line through a text, corner to corner of its middle band, 0.1 past each end, rising 0.24:
  // "9 in 10" crossed out. The desktop takes the middle from the ink's box; here the middle of the band from the
  // baseline to ASCENT (a line without descenders, as "9 in 10"; reasoned, not measured).
  function strike(t, measure, color, width) {
    var b = bounds(t, measure), y = t.baseline + ASCENT * k(t.size) / 2;
    var s = line(b[0] - 0.1, y - 0.12, b[2] + 0.1, y + 0.12, color || SECOND, width || 6);
    s.strikes = t; return s;
  }

  // The shape's box in units [left, bottom, right, top].
  function bounds(s, measure) {
    if (s.t === 'text') {
      var w = fits(s.s, s.size, measure), l = s.align === 'left' ? s.x : s.align === 'right' ? s.x - w : s.x - w / 2;
      return [l, s.baseline - DESCENT * k(s.size), l + w, s.baseline + ASCENT * k(s.size)];
    }
    if (s.t === 'dots' || s.t === 'people') {
      var rx = s.t === 'dots' ? s.r : 0.3 * s.h, ry = s.t === 'dots' ? s.r : s.h / 2, b = [Infinity, Infinity, -Infinity, -Infinity];
      s.points.forEach(function (q) { b[0] = Math.min(b[0], q[0] - rx); b[1] = Math.min(b[1], q[1] - ry); b[2] = Math.max(b[2], q[0] + rx); b[3] = Math.max(b[3], q[1] + ry); });
      return b;
    }
    if (s.t === 'arc') return [s.cx - s.r, s.cy - (s.angle > Math.PI ? s.r : 0), s.cx + s.r, s.cy + s.r];
    return [Math.min(s.x0, s.x1), Math.min(s.y0, s.y1), Math.max(s.x0, s.x1), Math.max(s.y0, s.y1)];
  }
  // The frame rules as words, one line a fault: text under MIN_FONT, anything in the bottom quarter, past a side or
  // above TOP, with its step. [] = inside the rules.
  function problems(scene, measure) {
    var out = [];
    function look(where, s) {
      var b = bounds(s, measure), name = s.t === 'text' ? '"' + s.s + '"' : s.t;
      if (s.t === 'text' && s.size < MIN_FONT) out.push(where + ': ' + name + ' at ' + s.size + ' is under MIN_FONT ' + MIN_FONT);
      if (b[1] < BOTTOM - EDGE) out.push(where + ': ' + name + ' reaches ' + b[1].toFixed(2) + ', into the bottom quarter (captions)');
      if (b[0] < -SIDE - EDGE || b[2] > SIDE + EDGE) out.push(where + ': ' + name + ' runs past the side (' + b[0].toFixed(2) + ' .. ' + b[2].toFixed(2) + ')');
      if (b[3] > TOP + EDGE) out.push(where + ': ' + name + ' is above TOP (' + b[3].toFixed(2) + ')');
    }
    (scene.background || []).forEach(function (s) { look('background', s); });
    scene.steps.forEach(function (st, i) { st.forEach(function (s) { look('step ' + (i + 1), s); }); });
    return out;
  }

  // ---- drawing (a browser) ----
  function canvasMeasure() {
    var c = document.createElement('canvas').getContext('2d');
    return function (t, p) { c.font = p + 'px ' + FONT; return c.measureText(t).width; };
  }
  function ellipse(g, x, y, rx, ry) { g.moveTo(x + rx, y); g.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI); }
  function shape(g, s) {
    var a, b;
    g.fillStyle = s.color; g.strokeStyle = s.color;
    if (s.t === 'text') {
      g.font = fontPx(s.size) + 'px ' + FONT; g.textAlign = s.align; g.textBaseline = 'alphabetic';
      a = px(s.x, s.baseline); g.fillText(s.s, a[0], a[1]); return;
    }
    if (s.t === 'dots' || s.t === 'people') {
      var save = g.globalAlpha; g.globalAlpha = save * s.opacity; g.beginPath();
      s.points.forEach(function (q) {
        if (s.t === 'dots') { a = px(q[0], q[1]); ellipse(g, a[0], a[1], s.r * UNIT, s.r * UNIT); return; }
        // kit.people: head 0.2 of the height, body 1.5 heads wide, 0.06 of the height between them
        var hr = 0.2 * s.h, bh = s.h - 2 * hr - 0.06 * s.h;
        a = px(q[0], q[1] + s.h / 2 - hr); ellipse(g, a[0], a[1], hr * UNIT, hr * UNIT);
        b = px(q[0], q[1] - s.h / 2 + bh / 2); ellipse(g, b[0], b[1], 1.5 * hr * UNIT, bh / 2 * UNIT);
      });
      g.fill(); g.globalAlpha = save; return;
    }
    g.lineWidth = s.width * STROKE * UNIT; g.lineCap = 'butt'; g.beginPath();
    if (s.t === 'arc') {   // Manim's angles run counter-clockwise with y up; the canvas's clockwise with y down
      a = px(s.cx, s.cy); g.arc(a[0], a[1], s.r * UNIT, -s.start, -(s.start + s.angle), true); g.stroke(); return;
    }
    a = px(s.x0, s.y0); b = px(s.x1, s.y1);
    if (s.t === 'arrow') {
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]), tip = Math.min(s.tip * UNIT, len * 0.5), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
      g.moveTo(a[0], a[1]); g.lineTo(b[0] - ux * tip, b[1] - uy * tip); g.stroke();
      g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(b[0] - ux * tip - uy * tip / 2, b[1] - uy * tip + ux * tip / 2);
      g.lineTo(b[0] - ux * tip + uy * tip / 2, b[1] - uy * tip - ux * tip / 2); g.closePath(); g.fill(); return;
    }
    g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  // The frame at step `upto` (0-based), that step's shapes faded in to t (0..1; the desktop's FadeIn), the earlier
  // steps whole. 0.43: a shape with `until` = k is not drawn from step k on (T12's dots that become figures; way A's
  // Transform comes later, so for now it goes at once).
  function draw(g, scene, upto, t) {
    var on = function (s) { if (!(s.until != null && upto >= s.until)) shape(g, s); };
    g.globalAlpha = 1; g.fillStyle = BACKGROUND; g.fillRect(0, 0, W, H);
    (scene.background || []).forEach(on);
    for (var i = 0; i < upto; i++) scene.steps[i].forEach(on);
    g.globalAlpha = Math.max(0, Math.min(1, t)); (scene.steps[upto] || []).forEach(function (s) { shape(g, s); }); g.globalAlpha = 1;
  }
  // Way A (plan §4): step `step`'s fade as n PNG frames 1080x1920 (n = 24: 1 s). Returns the count, their bytes and
  // the milliseconds to draw and encode them; firstDiffers / lastIsStill check the ends.
  function measureFrames(scene, step, n) {
    var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
    var bytes = 0, first = '', last = '', t0 = performance.now();
    for (var i = 0; i < n; i++) {
      draw(g, scene, step, n === 1 ? 1 : i / (n - 1));
      var u = c.toDataURL('image/png'); bytes += Math.floor((u.length - u.indexOf(',') - 1) * 3 / 4);
      if (i === 0) first = u; last = u;
    }
    var ms = performance.now() - t0;
    draw(g, scene, step, 1);
    return { frames: n, bytes: bytes, ms: ms, firstDiffers: first !== last, lastIsStill: c.toDataURL('image/png') === last };
  }

  var api = {
    W: W, H: H, FPS: FPS, FRAME_W: FRAME_W, FRAME_H: FRAME_H, UNIT: UNIT, TOP: TOP, BOTTOM: BOTTOM, SIDE: SIDE,
    MIN_FONT: MIN_FONT, TITLE_FONT: TITLE_FONT, BACKGROUND: BACKGROUND, INK: INK, ACCENT: ACCENT, SECOND: SECOND,
    DIM: DIM, SICK: SICK, HEALTHY: HEALTHY, ASCENT: ASCENT, DESCENT: DESCENT, PX_PER_PT: PX_PER_PT, FONT: FONT,
    fontPx: fontPx, px: px, rowStep: rowStep, text: text, fits: fits, title: title, wrap: wrap, columns: columns,
    pitchFor: pitchFor, gridPoints: gridPoints, dots: dots, people: people, line: line, arc: arc, arrow: arrow, strike: strike,
    bounds: bounds, problems: problems, canvasMeasure: canvasMeasure, draw: draw, measureFrames: measureFrames
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFKit = api;
})(this);
