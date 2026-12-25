// Slide recipes (0.39, plan 2026-12-20 step 0): the desktop's tasks (ai-film-lab-v2 slides/docs/patterns/tasks.md)
// as functions, params -> steps, each step a list of kit shapes (js/core/kit.js), with the desktop's numbers.
// T02 a share "k of n" (seen: scr-accuracy), T05 two values side by side (scr-accuracy's gauges), T07 a calculation
// in steps (kit.chain: mil-man, zero-clicks), T08 a formula with its numbers (0.41), T11 a common answer vs the truth (0.42), T12 a count becomes people (0.43), T10 a sequence in time (0.44). Every number shown is given by the caller; a recipe computes none.
(function (root) {
  'use strict';
  var K = typeof module !== 'undefined' && module.exports ? require('./kit.js') : root.QFKit;

  // T02: n dots in a grid, k of them the cases. One dot is one person, always. cases = their places (0-based,
  // "hidden among"; the desktop's diagnostic.scatter) or none: the first k ("a proportion"). The grid is
  // pitch_for(n, width, height) from x -cols*pitch/2 at `top` unless cols / pitch are given (scr-cost: 36 columns,
  // pitch 0.222 x 0.286). One dot size for all (I13) unless caseDot says so. One step: both appear together.
  function T02(o) {
    if (!(o.n > 0) || !(o.k >= 0) || o.k > o.n) throw new Error('T02 needs 0 <= k <= n, got k ' + o.k + ' of ' + o.n);
    var g = o.cols ? { pitch: o.pitch, cols: o.cols } : K.pitchFor(o.n, o.width || 2 * K.SIDE, o.height);
    var left = o.left == null ? -g.cols * g.pitch / 2 : o.left;
    var pts = K.gridPoints(o.n, g.cols, g.pitch, left, o.top, o.pitchY);
    var picked = o.cases ? o.cases.slice() : Array.apply(null, Array(o.k)).map(function (_, i) { return i; });
    if (picked.length !== o.k || picked.some(function (i) { return i < 0 || i >= o.n; })) throw new Error('T02: ' + picked.length + ' cases given for k ' + o.k);
    var set = {}; picked.forEach(function (i) { set[i] = true; });
    var dot = o.dot || g.pitch / 3;
    return [[K.dots(pts.filter(function (_, i) { return !set[i]; }), dot, o.color || K.HEALTHY),
      K.dots(picked.sort(function (a, b) { return a - b; }).map(function (i) { return pts[i]; }), o.caseDot || dot, o.caseColor || K.SICK)]];
  }

  // T05: two half dials on one scale, A (ACCENT) then B (SECOND), each on its own word. scr-accuracy's gauge():
  // centres x -+2.05 at y 2.6, radius 1.2, two label rows 5.25 / 4.45, the scale's ends at 1.9, the value at 0.95 in 64.
  // Zoom the scale when both values are near one end (90-100 % shows 95 vs 99.8; 0-100 % does not).
  var G = { x: 2.05, y: 2.6, r: 1.2, labels: [5.25, 4.45], tick: 1.9, value: 0.95, valueFont: 64, stroke: 8, decimals: 1, unit: '%' };
  // 0.52: a side of T05 and T11 is COL units wide (3.7: 0.15 from the middle, 0.15 inside SIDE; my numbers). A label wider
  // than that wraps at its spaces (kit.wrap) instead of running off; one word wider than COL still does not fit.
  var COL = 3.7;
  function lines(s, measure) { return measure ? K.wrap(String(s), COL, K.MIN_FONT, measure) : [String(s)]; }
  function gauge(x, v, color, words, scale, o) {
    var lo = scale[0], hi = scale[1];
    if (!(v >= lo && v <= hi)) throw new Error('T05: ' + v + ' is off the scale ' + lo + '..' + hi);
    var a = Math.PI * (hi - v) / (hi - lo), out = [];
    // his 1-2 label lines, each wrapped; the last line stays at the lower row, more lines go up a row (0.8) each
    var ls = [];
    (words || []).slice(0, 2).forEach(function (w) { ls = ls.concat(lines(w, o.measure)); });
    var gap = G.labels[0] - G.labels[1];
    ls.forEach(function (w, i) { out.push(K.text(w, x, G.labels[1] + (ls.length - 1 - i) * gap)); });
    out.push(K.arc(x, G.y, G.r, 0, Math.PI, K.DIM, G.stroke));
    out.push(K.text(String(lo), x - G.r, G.tick, { color: K.DIM }), K.text(String(hi), x + G.r, G.tick, { color: K.DIM }));
    out.push(K.line(x, G.y, x + 0.9 * G.r * Math.cos(a), G.y + 0.9 * G.r * Math.sin(a), color, G.stroke));
    var t = o.texts ? o.texts[x < 0 ? 0 : 1] : v.toFixed(o.decimals == null ? G.decimals : o.decimals) + (o.unit == null ? G.unit : o.unit);   // 0.63: as he typed it
    out.push(K.text(t, x, G.value, { color: color, size: G.valueFont }));
    out.forEach(function (s) { s.group = 'gauge'; });   // one VGroup on the desktop: one thing moving
    return out;
  }
  function T05(o) {
    var scale = o.scale || [0, 100];
    return [gauge(-G.x, o.a.value, K.ACCENT, o.a.words, scale, o), gauge(G.x, o.b.value, K.SECOND, o.b.words, scale, o)];
  }

  // T07: kit.chain, rows one under the other (1.25 apart at 56), a short arrow between each, placed from the
  // baselines so all are equally long; one step a row (one row per cue word). Colours ACCENT, SECOND, INK, ACCENT.
  var CHAIN_COLORS = [K.ACCENT, K.SECOND, K.INK, K.ACCENT];
  function T07(o) {
    if (!o.rows || !o.rows.length) throw new Error('T07 needs at least one row');
    var size = o.size || K.MIN_FONT, step = o.step || 1.25, x = o.x || 0, colors = o.colors || CHAIN_COLORS, kk = size / K.MIN_FONT;
    var below = K.DESCENT * kk + 0.06, above = K.ASCENT * kk + 0.08;
    return o.rows.map(function (s, i) {
      var b = o.top - i * step, t = K.text(s, x, b, { color: colors[i % colors.length], size: size });
      return i === 0 ? [t] : [K.arrow(x, b + step - below, x, b + above, K.DIM, 4, 0.15), t];
    });
  }

  // T08 (0.41): a formula with its numbers (tasks.md T08; seen: scr-rarity "LR+ = 0.90 / 0.05" at 0.2 in INK, "= 18" at
  // -0.75 in ACCENT at 72, so the result 0.95 under the formula; mil-drop, mil-wind). Unicode signs (* -> ×, ~ -> ≈). A
  // formula wider than 8.0 at 56 splits after its first "=" (I01), the rows one row_step apart. Two steps: the formula,
  // then the result on its own row, "= " before it unless it has "=" or "≈". The numbers are the caller's.
  var FORMULA = { size: K.MIN_FONT, resultSize: 72, resultGap: 0.95, width: 2 * K.SIDE };
  function unicode(s) { return String(s).replace(/\s*\*\s*/g, ' × ').replace(/(^|\s)~\s*/g, '$1≈ ').trim(); }
  function T08(o) {
    var f = unicode(o.formula || ''), r = unicode(o.result || ''), rows = [f];
    if (!f || !r) throw new Error('T08 needs a formula and a result');
    if (!/^[=≈]/.test(r)) r = '= ' + r;
    var cut = f.indexOf('=');
    if (o.measure && K.fits(f, FORMULA.size, o.measure) > FORMULA.width && cut > 0 && cut < f.length - 1) rows = [f.slice(0, cut + 1).trim(), f.slice(cut + 1).trim()];
    var step = K.rowStep(FORMULA.size), x = o.x || 0;
    var formula = rows.map(function (s, i) { return K.text(s, x, o.top - i * step, { color: K.INK, size: FORMULA.size }); });
    var last = o.top - (rows.length - 1) * step, big = FORMULA.resultSize;
    while (o.measure && big > K.MIN_FONT && K.fits(r, big, o.measure) > FORMULA.width) big -= 4;   // 0.63: a long result smaller
    return [formula, [K.text(r, x, last - FORMULA.resultGap, { color: K.ACCENT, size: big })]];
  }

  // T11 (0.42): a common answer vs the truth (tasks.md T11; seen: scr-meaning, doctors "9 in 10" vs truth "1 in 10"):
  // the said answer at x -2 in DIM, struck through in SICK (kit.strike), who said it 0.85 under it in DIM; then the truth
  // at x 2 in ACCENT with its label. Two steps, each side one group (one thing moving). Labels are optional.
  var TRUTH = { x: 2.0, labelGap: 0.85 };
  function T11(o) {
    var said = String(o.said || '').trim(), truth = String(o.truth || '').trim();
    if (!said || !truth) throw new Error('T11 needs what is said and the truth');
    function side(x, s, by, color, group) {
      // 0.52: the answer and its label each wrap to the side's width (COL), a row step a line; a struck answer every line
      var out = [], y = o.top, step = K.rowStep(K.MIN_FONT);
      lines(s, o.measure).forEach(function (l, i) {
        if (i) y -= step;
        var t = K.text(l, x, y, { color: color }); out.push(t);
        if (color === K.DIM) out.push(K.strike(t, o.measure, K.SICK));
      });
      if (String(by || '').trim()) lines(String(by).trim(), o.measure).forEach(function (l, i) {
        y -= i ? step : TRUTH.labelGap; out.push(K.text(l, x, y, { color: color }));
      });
      out.forEach(function (q) { q.group = group; });
      return out;
    }
    return [side(-TRUTH.x, said, o.saidBy, K.DIM, 'said'), side(TRUTH.x, truth, o.truthBy, K.ACCENT, 'truth')];
  }

  // T12 (0.43): a count becomes people (tasks.md T12; seen: scr-cost, 499 false alarms, 1.5 lost). The n start as dots
  // (the background, as the desktop's), step 1 turns each into a figure at the same place (kit.people), step 2 recolours
  // the k it is about in ACCENT, a fraction of a person at half opacity; those are separate objects from the start (I12),
  // their grey figures go when they turn (`until`). scr-cost's grid: 36 columns, pitch 0.222 x 0.286, figures 0.26 high,
  // dots 0.03. For a few people the grid grows, at most 4 times (my number, reasoned: 10 figures 0.26 high are lost on
  // a phone); `figures` says the size, null when n does not fit even at the desktop's size.
  var PEOPLE = { cols: 36, px: 0.222, py: 0.286, h: 0.26, dot: 0.03, grow: 4, width: 2 * K.SIDE };
  function figures(n, height) {
    for (var f = PEOPLE.grow; f >= 1 - 1e-9; f -= 0.05) {
      var px = PEOPLE.px * f, cols = Math.min(n, PEOPLE.cols, Math.floor(PEOPLE.width / px + 1e-9)), rows = Math.ceil(n / cols);
      if (rows * PEOPLE.py * f <= height + 1e-9) return { grow: Math.round(f * 100) / 100, cols: cols, rows: rows };
    }
    return null;
  }
  function T12(o) {
    var fit = figures(o.n, o.height), whole = Math.floor(o.k + 1e-9), part = o.k - whole > 1e-9 ? 1 : 0;
    if (!fit) throw new Error('T12: ' + o.n + ' people do not fit as figures');
    if (!o.places || o.places.length !== whole + part || whole + part > o.n) throw new Error('T12 needs ' + (whole + part) + ' places for k ' + o.k);
    var f = fit.grow, px = PEOPLE.px * f, pts = K.gridPoints(o.n, fit.cols, px, -fit.cols * px / 2, o.top, PEOPLE.py * f), h = PEOPLE.h * f;
    var mine = {}; o.places.forEach(function (i) { mine[i] = true; });
    var them = o.places.map(function (i) { return pts[i]; }), rest = pts.filter(function (_, i) { return !mine[i]; });
    var dots = K.dots(pts, PEOPLE.dot * f); dots.until = 0;
    var grey = K.people(them, h); grey.until = 1; grey.group = 'people';
    var all = K.people(rest, h); all.group = 'people';
    var turned = [K.people(them.slice(0, whole), h, K.ACCENT, 1)];
    if (part) turned.push(K.people(them.slice(whole), h, K.ACCENT, 0.5));
    turned.forEach(function (q) { q.group = 'turned'; });
    return { background: [dots], steps: [[all, grey], turned] };
  }

  // T10 (0.44): a sequence in time (tasks.md T10; seen: scr-cost's week(): weeks 12, 15, 17). Vertical, to scale: a dot
  // (0.09, ACCENT) a time on a line at x -3.6 (DIM, 5) from the event before, the label left-aligned at x -3.1, its
  // baseline 0.3 under the dot. `top` is the first dot; `per` units a time unit, by default the smallest that keeps the
  // closest two events one row_step apart (scr-cost chose 0.41 for its 2 weeks). One step an event, each one group.
  var TIMELINE = { lineX: -3.6, textX: -3.1, dot: 0.09, below: 0.3, width: 5 };
  function T10(o) {
    var t = o.times || [], labels = o.labels || [];
    if (!t.length || labels.length !== t.length) throw new Error('T10 needs one label a time');
    for (var i = 1; i < t.length; i++) if (!(t[i] > t[i - 1])) throw new Error('T10: the times must rise');
    var gap = Infinity; for (i = 1; i < t.length; i++) gap = Math.min(gap, t[i] - t[i - 1]);
    var rows = labels.map(function (l) { return String(l).split('\n'); }), most = Math.max.apply(null, rows.map(function (r) { return r.length; }));   // 0.63: the date, his words under it
    var per = o.per || (t.length > 1 ? most * K.rowStep() / gap : 1), T = TIMELINE;
    var ys = t.map(function (v) { return o.top - (v - t[0]) * per; });
    return t.map(function (_, k) {
      var st = [];
      if (k) st.push(K.line(T.lineX, ys[k - 1], T.lineX, ys[k], K.DIM, T.width));
      st.push(K.dots([[T.lineX, ys[k]]], T.dot, K.ACCENT));
      rows[k].forEach(function (l, j) { st.push(K.text(l, T.textX, ys[k] - T.below - j * K.rowStep(), { align: 'left', color: rows[k].length > 1 && !j ? K.ACCENT : K.INK })); });
      st.forEach(function (q) { q.group = 'event ' + k; });
      return st;
    });
  }

  var api = { T02: T02, T05: T05, T07: T07, T08: T08, T10: T10, TIMELINE: TIMELINE, T11: T11, T12: T12, figures: figures, CHAIN_COLORS: CHAIN_COLORS, GAUGE: G, FORMULA: FORMULA, TRUTH: TRUTH, COL: COL, PEOPLE: PEOPLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFRecipes = api;
})(this);
