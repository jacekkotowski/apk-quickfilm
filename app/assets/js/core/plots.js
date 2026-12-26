// 0.63: the library's plots, drawn with the desktop's kit (js/core/kit.js) in its frame and colours: bars, a histogram,
// bubbles, a curve. Every number on them is his or counted from his numbers ("34 of 38"); a bar starts at 0 and is as long
// as its number, a bubble's AREA is its size, a curve goes straight from point to point (nothing is smoothed or guessed).
// Each returns {background, steps, says}: says = per step what he will probably say there (its name, its number), so the
// step can wait for those words (scene.js pieces). A plot that cannot be drawn throws a sentence for the screen.
// Plain JS, no DOM: the same file runs in the WebView and in node (tests/js/plots_test.js).
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var K = node ? require('./kit.js') : root.QFKit, T = K.text, A = K.ACCENT, S = K.SECOND, D = K.DIM, G = K.HEALTHY;
  var UP = K.ASCENT, DOWN = K.DESCENT;             // of a text at MIN_FONT, in units
  function up(size) { return UP * size / K.MIN_FONT; }
  function wholes(a) { return a.every(function (x) { return Number.isInteger(x); }); }
  function maxOf(a) { return Math.max.apply(null, a); }
  function minOf(a) { return Math.min.apply(null, a); }

  // ---- a number as he types it: "0.125", "3,5", "1,200", "10 000", "30%", "12 zł" -> {value, text}, null for no number. A
  // point is a decimal; a comma too, unless exactly three digits follow it (and no 0 stands before it): then thousands. ----
  function digits(t) {
    t = t.replace(/[ \u00a0\u202f](?=\d{3}(?!\d))/g, '');
    var c = (t.match(/,/g) || []).length, d = (t.match(/\./g) || []).length;
    if (!/^\d[\d.,]*$/.test(t) || /[.,]$/.test(t)) return null;
    if (c && d) { var last = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.'; return Number(t.split(last === ',' ? '.' : ',').join('').replace(',', '.')); }
    if (c > 1 || d > 1) return /^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(t) ? Number(t.replace(/[.,]/g, '')) : null;
    if (c) return /^[1-9]\d{0,2},\d{3}$/.test(t) ? Number(t.replace(',', '')) : Number(t.replace(',', '.'));
    return Number(t);
  }
  function num(text) {
    var t = String(text == null ? '' : text).trim(), m = /^[≈~<>≤≥]?\s*([-−+]?)\s*[$€£]?\s*(\d(?:[\d.,]|[ \u00a0\u202f](?=\d))*)([^\d]*)$/.exec(t), n = m ? digits(m[2].replace(/[.,]$/, '')) : null;
    return n === null || !isFinite(n) ? null : { value: m[1] === '-' || m[1] === '−' ? -n : n, text: t };
  }

  // ---- axes ----
  function nice(x) { var p = Math.pow(10, Math.floor(Math.log10(x) + 1e-9)), f = x / p; return (f <= 1.0001 ? 1 : f <= 2.0001 ? 2 : f <= 2.5001 ? 2.5 : f <= 5.0001 ? 5 : 10) * p; }
  // Round numbers from below lo to above hi, about `n` steps; whole ones when his are whole.
  function axis(lo, hi, n, whole) {
    if (!(hi > lo)) { hi = lo + (Math.abs(lo) || 1) * 0.5; lo = lo - (Math.abs(lo) || 1) * 0.5; if (lo < 0 && hi > 0 && lo * hi < 0 && Math.abs(lo) < 1e-12) lo = 0; }
    var step = nice((hi - lo) / n); if (whole && step % 1) step = step < 1 ? 1 : (hi - lo) / 2 <= 5.5 ? 2 : 5;
    var a = Math.floor(lo / step + 1e-6), b = Math.ceil(hi / step - 1e-6), t = [];
    for (var i = a; i <= b; i++) t.push(i * step);
    return { lo: a * step, hi: b * step, step: step, ticks: t };
  }
  // A tick's number, short: 0.25, 40, 2019, 12,000, 150k, 1.5M.
  function tick(v, step) {
    var big = Math.abs(v) >= 1e6 || step >= 2.5e5 ? 1e6 : Math.abs(step) >= 1e4 && Math.abs(v) >= 1e4 ? 1e3 : 1, x = v / big, s = step / big;
    if (Math.abs(v) < 1e-12) return '0';
    var d = Math.max(0, Math.min(6, Math.ceil(-Math.log10(s) - 1e-9))); if (Math.abs(s * Math.pow(10, d) - Math.round(s * Math.pow(10, d))) > 1e-6) d++;
    var t = String(Number(x.toFixed(d)));
    return (big === 1 && Math.abs(v) >= 10000 ? t.replace(/\B(?=(\d{3})+$)/g, ',') : t) + (big === 1e6 ? 'M' : big === 1e3 ? 'k' : '');
  }
  function head(p) {
    var t = String(p.title || '').trim(), l = t ? K.titles(t, p.measure) : [];
    if (!l) throw new Error('The title is too long for the picture (two lines at most).');
    return l;
  }
  function topOf(p) { return String(p.title || '').trim() ? 5.25 : 6.6; }   // the top of the picture; two title lines end at 5.38
  function group(name, list) { list.forEach(function (s) { s.group = name; }); return list; }

  // ---- bars: 2 to 6 things with one number each, one a step; the marked one is the point. Columns while the names fit side
  // by side, else lying bars with the name above each. p: {title, rows: [{label, value, text}], mark (-1: none), measure} ----
  function bars(p) {
    var m = p.measure, rows = p.rows, n = rows.length, max = maxOf(rows.map(function (r) { return r.value; })), top = topOf(p);
    if (n < 2 || n > 6) throw new Error('Bars: 2 to 6 rows (now ' + n + ').');
    rows.forEach(function (r) { if (r.value < 0) throw new Error('Bars start at 0, so ' + r.text + ' cannot be a bar. A curve can go under 0.'); });
    if (!(max > 0)) throw new Error('Every number is 0: there is no bar to draw.');
    var size = function (i) { return i === p.mark ? 80 : 64; }, says = rows.map(function (r) { return [r.label, r.text]; });
    var ws = rows.map(function (r, i) { return Math.max(K.fits(r.label, 56, m), K.fits(r.text, size(i), m), 1.3); });
    if (ws.reduce(function (a, b) { return a + b; }, 0) + 0.35 * (n - 1) <= 2 * K.SIDE) {
      var base = -2.9, c = K.columns(ws, -K.SIDE, K.SIDE, 0.35), bw = Math.min(0.85, minOf(c.map(function (q) { return q[1] - q[0]; })) / 2), full = top - up(80) - 0.25 - base;
      return { background: head(p).concat([K.line(-K.SIDE, base, K.SIDE, base, D, 4)]), says: says, steps: rows.map(function (r, i) {
        var h = full * r.value / max, on = i === p.mark;
        return group('bar ' + i, [K.box(c[i][2] - bw, base, c[i][2] + bw, base + h, on ? A : G), T(r.text, c[i][2], base + h + 0.25, { color: on ? A : K.INK, size: size(i) }), T(r.label, c[i][2], base - 0.75, { color: on ? A : K.INK })]);
      }) };
    }
    // Lying bars: the name, then under it the bar (0.46 thick) with its number behind it; 1.52 a row and what is left between.
    var vw = maxOf(rows.map(function (r) { return K.fits(r.text, 56, m); })), long = 2 * K.SIDE - vw - 0.2, ROW = 1.52;
    var lines = rows.map(function (r) { return K.wrap(r.label, 2 * K.SIDE, 56, m); }), hs = lines.map(function (l) { return ROW + 0.78 * (l.length - 1); });
    var free = top - K.BOTTOM - hs.reduce(function (a, b) { return a + b; }, 0), gap = Math.min(0.55, free / (n - 1));
    if (gap < -0.01 || long < 2 || lines.some(function (l) { return l.some(function (t) { return K.fits(t, 56, m) > 2 * K.SIDE; }); })) throw new Error('These names are too long for one picture.');
    var y = top - (free - gap * (n - 1)) / 2;
    return { background: head(p), says: says, steps: rows.map(function (r, i) {
      var on = i === p.mark, col = on ? A : K.INK, out = lines[i].map(function (l, j) { return T(l, -K.SIDE, y - UP - 0.78 * j, { align: 'left', color: col }); });
      y -= hs[i]; var mid = y + 0.45, x1 = -K.SIDE + Math.max(long * r.value / max, 0.02);
      out.push(K.box(-K.SIDE, mid - 0.23, x1, mid + 0.23, on ? A : G), T(r.text, x1 + 0.2, y + 0.17, { align: 'left', color: col }));
      y -= gap; return group('bar ' + i, out);
    }) };
  }

  // ---- a histogram: many values of one thing, one box a value (bars when there are too many), and a limit: how many are up
  // to it or over it. p: {title, axis (what is counted), values, limit: {value, text} | null, limitName, side, measure} ----
  function histogram(p) {
    var m = p.measure, v = p.values.slice().sort(function (a, b) { return a - b; }), lim = p.limit ? p.limit.value : null, lo = v[0], hi = v[v.length - 1], at = String(p.axis || '').trim();
    if (!(hi > lo)) throw new Error('These values are all the same: there is nothing to spread out.');
    var whole = wholes(lim === null ? v : v.concat(lim)), step = nice((hi - lo) / 13);
    if (whole) step = Math.max(1, step === 2.5 ? 5 : step);
    // The bars' edges lie on the limit, so no bar is half inside it.
    var from, count; for (;;) {
      from = lim === null ? 0 : lim; from += Math.floor((lo - from) / step + 1e-9) * step; count = Math.floor((hi - from) / step + 1e-9) + 1;
      if (count <= 13) break; step = nice(step * 1.01);
      if (whole && step === 2.5) step = 5;
    }
    var each = whole && step === 1;              // whole numbers one by one: a bar is a number, its name under its middle
    var end = each && lim !== null ? lim + 1 : lim, left = from, right = from + count * step;
    if (lim !== null) { left = Math.min(left, end - step); right = Math.max(right, end + step); }
    var bins = Math.round((right - left) / step), X = function (x) { return -3.9 + (x - left) / (right - left) * 7.8; }, w = 7.8 / bins, cnt = [], i;
    for (i = 0; i < bins; i++) cnt.push(0);
    var bin = function (x) { return Math.floor((x - left) / step + 1e-9) - (!each && lim !== null && Math.abs(x - lim) < 1e-9 ? 1 : 0); };   // exactly the limit: not over it
    v.forEach(function (x) { cnt[bin(x)]++; });
    var base = at ? -1.85 : -2.6, roof = topOf(p) - (lim === null ? 0.2 : 1.85), most = maxOf(cnt), u = Math.min(0.42, (roof - base) / most), single = u >= 0.12;
    var over = p.side === 'over', inside = function (b) { return lim !== null && (over ? left + b * step >= end - 1e-9 : left + (b + 1) * step <= end + 1e-9); };
    function draw(color, which) {
      var out = [];
      cnt.forEach(function (c, b) {
        if (!which(b) || !c) return;
        for (var k = 0; k < (single ? c : 1); k++) out.push(K.box(X(left + b * step) + 0.03, base + k * u + 0.03, X(left + (b + 1) * step) - 0.03, base + (single ? k + 1 : c) * u - 0.02, color));
      });
      return out;
    }
    var bg = head(p).concat([K.line(-K.SIDE, base, K.SIDE, base, D, 4)]), names = [], every = 1, j;
    // Numbers under the bars' edges (or middles), every one, second, fifth ... so that they do not touch.
    var edges = []; for (j = 0; j <= (each ? bins - 1 : bins); j++) edges.push(left + j * step);
    var off = lim === null || each ? 0 : Math.round((lim - left) / step), wide = maxOf(edges.map(function (e) { return K.fits(tick(e, step), 56, m); }));
    [1, 2, 4, 5, 10, 13].some(function (q) { every = q; return q * w >= wide + 0.25; });
    if (lim === null && !each) for (j = 0; j < every && Math.abs(edges[off] / (step * every) - Math.round(edges[off] / (step * every))) > 1e-6; j++) off++;   // round numbers first
    edges.forEach(function (e, q) {
      if ((q - off) % every) return;
      var s = tick(e, step), x = X(e) + (each ? w / 2 : 0), half = K.fits(s, 56, m) / 2;
      if (x - half >= -K.SIDE - 0.05 && x + half <= K.SIDE + 0.05) names.push(T(s, x, base - 0.8, { color: D }));
    });
    bg = bg.concat(names); if (at) bg.push(T(at, 0, base - 1.68, { color: D }));
    if (lim === null) return { background: bg, steps: [group('values', draw(G, function () { return true; }))], says: [[at]] };
    var first = draw(G, function (b) { return inside(b); }).map(function (s) { s.until = 2; return s; }).concat(draw(G, function (b) { return !inside(b); }));
    var name = String(p.limitName || '').trim() || p.limit.text, xl = X(end), nw = K.fits(name, 56, m) / 2, nx = Math.max(-K.SIDE + nw, Math.min(K.SIDE - nw, xl)), tall = roof + 1.1;
    var n = v.filter(function (x) { return over ? x > lim + 1e-9 : x <= lim + 1e-9; }).length, say = n + ' of ' + v.length, side = 0, size = 72;
    // The count stands beside the line, over the counted bars when there is room, else on its other side, else smaller, else
    // between the line and its name.
    [72, 56].some(function (z) { return [over ? 1 : -1, over ? -1 : 1].some(function (d) { if (d * xl + 0.3 + K.fits(say, z, m) > K.SIDE) return false; side = d; size = z; return true; }); });
    var half = K.fits(say, size, m) / 2, count = side ? T(say, xl + side * 0.3, roof + 0.2, { color: A, size: size, align: side > 0 ? 'left' : 'right' })
      : T(say, Math.max(-K.SIDE + half, Math.min(K.SIDE - half, xl)), roof + 0.2, { color: A, size: size });
    return { background: bg, says: [[at], [name, p.limit.text], [String(n), String(v.length)]],
      steps: [group('values', first), group('limit', [K.line(xl, base, xl, side ? tall : roof + 0.05, S, 5, true), T(name, nx, tall + 0.2, { color: S })]), group('count', draw(A, inside).concat([count]))] };
  }

  // The first place for a name beside a bubble or a point that is free: right, left, above, below, then further out.
  function beside(name, x, y, r, taken, area, m, size) {
    var w = K.fits(name, size, m), h = up(size), best = null, least = Infinity;
    [0.12, 0.5, 0.9].forEach(function (d) {
      [[x + r + d, y - h / 2, 'left'], [x - r - d, y - h / 2, 'right'], [x, y + r + d, 'center'], [x, y - r - d - h, 'center']].forEach(function (q) {
        var l = q[2] === 'left' ? q[0] : q[2] === 'right' ? q[0] - w : q[0] - w / 2; if (q[2] === 'center') { l = Math.max(area[0], Math.min(area[2] - w, l)); q[0] = l + w / 2; }
        var b = [l, q[1] - DOWN * size / 56, l + w, q[1] + h];
        if (b[0] < area[0] - 1e-9 || b[2] > area[2] + 1e-9 || b[1] < area[1] || b[3] > area[3]) return;
        var hit = taken.reduce(function (s, o) { var a = Math.min(b[2], o[2]) - Math.max(b[0], o[0]), c = Math.min(b[3], o[3]) - Math.max(b[1], o[1]); return s + (a > 0 && c > 0 ? a * c : 0); }, 0);
        if (hit < least - 1e-9) { least = hit; best = { x: q[0], y: q[1], align: q[2], box: b }; }
      });
    });
    return best;
  }

  // ---- bubbles: two numbers for each thing, across and up, and a third as its size. Up to six come one a step with their
  // names; more come at once, then the marked one. p: {title, xName, yName, points: [{name, x, y, size}], mark, measure} ----
  function bubbles(p) {
    var m = p.measure, pts = p.points, X0 = 3.95, xs = pts.map(function (q) { return q.x; }), ys = pts.map(function (q) { return q.y; }), top = topOf(p) - 0.2;
    if (pts.length < 2) throw new Error('Bubbles: at least 2 rows.');
    if (pts.some(function (q) { return q.size != null && q.size < 0; })) throw new Error('A bubble\'s size cannot be under 0.');
    var from0 = function (a) { var lo = minOf(a), hi = maxOf(a); return lo >= 0 && lo < 0.6 * hi ? 0 : lo; };
    var ax = axis(from0(xs), maxOf(xs), 3.4, wholes(xs)), ay = axis(from0(ys), maxOf(ys), 3.6, wholes(ys)), yw = maxOf(ay.ticks.map(function (t) { return K.fits(tick(t, ay.step), 56, m); }));
    var x0 = -K.SIDE + yw + 0.3, y0 = -2.2, big = maxOf(pts.map(function (q) { return q.size || 0; })), rmax = big ? 0.7 : 0.17;
    var r = function (q) { return big ? Math.max(0.1, rmax * Math.sqrt((q.size || 0) / big)) : rmax; };
    // Room for the largest bubble at the far ends, and at the near ends when the axis does not start under it.
    var padL = Math.max(0.1, maxOf(pts.map(function (q) { return r(q) - (q.x - ax.lo) / (ax.hi - ax.lo) * (X0 - x0); }))), padB = Math.max(0.1, maxOf(pts.map(function (q) { return r(q) - (q.y - ay.lo) / (ay.hi - ay.lo) * (top - y0); })));
    var X = function (v) { return x0 + padL + (v - ax.lo) / (ax.hi - ax.lo) * (X0 - rmax - x0 - padL); }, Y = function (v) { return y0 + padB + (v - ay.lo) / (ay.hi - ay.lo) * (top - 0.9 - rmax - y0 - padB); };
    var bg = head(p).concat([K.line(x0, y0, X0, y0, D, 4), K.line(x0, y0, x0, top, D, 4)]), lastX = -9;
    ax.ticks.forEach(function (t) { var s = tick(t, ax.step), w = K.fits(s, 56, m) / 2; if (X(t) + w <= K.SIDE && X(t) - w > lastX + 0.2) { bg.push(T(s, X(t), y0 - 0.86, { color: D })); lastX = X(t) + w; } });
    ay.ticks.forEach(function (t) { if (Y(t) + UP / 2 <= top) bg.push(T(tick(t, ay.step), x0 - 0.2, Y(t) - UP / 2 + 0.05, { color: D, align: 'right' })); });
    if (p.yName) bg.push(T(p.yName, x0 + 0.2, top - UP, { color: D, align: 'left' }));
    if (p.xName) bg.push(T(p.xName, K.SIDE, y0 - 1.62, { color: D, align: 'right' }));
    var few = pts.length <= 6, taken = pts.map(function (q) { var c = [X(q.x), Y(q.y)], a = r(q); return [c[0] - a, c[1] - a, c[0] + a, c[1] + a]; });
    if (p.yName) taken.push(K.bounds(bg[bg.length - (p.xName ? 2 : 1)], m));
    function one(q, on, named) {
      var out = [K.dots([[X(q.x), Y(q.y)]], r(q) + 0.03, K.BACKGROUND), K.dots([[X(q.x), Y(q.y)]], r(q), on ? A : G, on ? 0.95 : 0.7)], at;
      if (named && q.name) {
        at = beside(q.name, X(q.x), Y(q.y), r(q), taken, [x0 + 0.1, y0 + 0.1, K.SIDE, top], m, 56);
        if (at) { taken.push(at.box); at = T(q.name, at.x, at.y, { color: on ? A : K.INK, align: at.align }); at.over = true; out.push(at); }
      }
      return out;
    }
    var says = function (q) { return [q.name, q.xText || String(q.x), q.yText || String(q.y)]; };
    if (few) return { background: bg, steps: pts.map(function (q, i) { return group('bubble ' + i, one(q, i === p.mark, true)); }), says: pts.map(says) };
    var rest = pts.filter(function (q, i) { return i !== p.mark; }).sort(function (a, b) { return r(b) - r(a); }), marked = pts[p.mark];
    var out = { background: bg, steps: [group('others', [].concat.apply([], rest.map(function (q) { return one(q, false, false); })))], says: [[p.yName || '', p.xName || '']] };
    if (marked) { out.steps.push(group('marked', one(marked, true, true))); out.says.push(says(marked)); }
    return out;
  }

  // ---- a curve: one thing that goes up and down, point by point in his order; the start is named, then the marked point.
  // x a number (drawn to scale) or a word (equal steps). p: {title, xName, yName, points: [{x, xText, y, yText}], mark, measure} ----
  function curve(p) {
    var m = p.measure, pts = p.points, n = pts.length, top = topOf(p) - 0.2, right = 3.6;
    if (n < 3) throw new Error('A curve: at least 3 rows.');
    var scaled = pts.every(function (q, i) { return q.x != null && (!i || q.x > pts[i - 1].x); }), ys = pts.map(function (q) { return q.y; }), lo = minOf(ys), hi = maxOf(ys);
    var ay = axis(lo >= 0 && lo < 0.7 * hi ? 0 : lo, hi, 3.6, wholes(ys)), yw = maxOf(ay.ticks.map(function (t) { return K.fits(tick(t, ay.step), 56, m); }));
    var x0 = -K.SIDE + yw + 0.45, y0 = p.xName ? -1.9 : -2.7, at = function (i) { return scaled ? (pts[i].x - pts[0].x) / (pts[n - 1].x - pts[0].x) : i / (n - 1); };
    var X = function (i) { return x0 + 0.15 + at(i) * (right - x0 - 0.15); }, Y = function (v) { return y0 + (v - ay.lo) / (ay.hi - ay.lo) * (top - 1.1 - y0); }, bg = head(p);
    ay.ticks.forEach(function (t, i) { bg.push(K.line(x0, Y(t), K.SIDE, Y(t), D, i ? 1.5 : 4), T(tick(t, ay.step), x0 - 0.2, Y(t) - UP / 2 + 0.05, { color: D, align: 'right' })); });
    // Names under the line: the marked point's first, then the ends, then the others while they do not touch.
    var spans = [], order = [p.mark, 0, n - 1]; pts.forEach(function (q, i) { order.push(i); });
    order.forEach(function (i, k) {
      if (!(i >= 0) || order.indexOf(i) < k) return;
      var w = K.fits(pts[i].xText, 56, m) / 2, c = Math.max(-K.SIDE + w, Math.min(K.SIDE - w, X(i)));
      if (w > 2 || spans.some(function (s) { return c - w < s[1] + 0.25 && c + w > s[0] - 0.25; })) return;
      spans.push([c - w, c + w]); bg.push(T(pts[i].xText, c, y0 - 0.95, { color: i === p.mark ? A : D }));
    });
    if (p.xName) bg.push(T(p.xName, K.SIDE, y0 - 1.75, { color: D, align: 'right' }));
    if (p.yName) bg.push(T(p.yName, x0 + 0.1, top - UP, { color: D, align: 'left' }));
    var P2 = pts.map(function (q, i) { return [X(i), Y(q.y)]; }), other = p.mark === 0 ? n - 1 : 0;
    // A number above its point, or below it when the line is there.
    function label(i, color, size) {
      var t = pts[i].yText, w = K.fits(t, size, m), cx = Math.max(x0 + 0.1 + w / 2, Math.min(K.SIDE - w / 2, P2[i][0])), l = cx - w / 2, rr = cx + w / 2, h = up(size), hiY = -99, loY = 99;
      for (var q = 0; q <= 40; q++) { var x = l + (rr - l) * q / 40; for (var j = 1; j < n; j++) if (x >= P2[j - 1][0] && x <= P2[j][0]) { var f = (x - P2[j - 1][0]) / (P2[j][0] - P2[j - 1][0]), y = P2[j - 1][1] + f * (P2[j][1] - P2[j - 1][1]); hiY = Math.max(hiY, y); loY = Math.min(loY, y); } }
      hiY = Math.max(hiY, P2[i][1]); loY = Math.min(loY, P2[i][1]);
      var above = hiY + 0.4, below = loY - 0.4 - h, fitsUp = above + h <= top - (p.yName && l < x0 + 0.1 + K.fits(p.yName, 56, m) ? UP + 0.1 : 0) + 0.25, fitsDown = below >= y0 + 0.1;
      var use = (above - P2[i][1] <= P2[i][1] - below - h || !fitsDown) && fitsUp ? above : fitsDown ? below : above;
      var out = T(t, cx, use, { color: color, size: size }), b = K.bounds(out, m);
      return [K.box(Math.max(-K.SIDE, b[0] - 0.06), use - 0.05, Math.min(K.SIDE, b[2] + 0.06), use + h, K.BACKGROUND), out];   // no axis line runs through it
    }
    var line = [K.path(P2, K.INK, 7)]; if (n <= 14) P2.forEach(function (q) { line.push(K.dots([q], 0.09, K.INK)); });
    var steps = [group('line', line.concat(label(other, K.INK, 56)))], says = [[pts[other].xText, pts[other].yText]];
    if (p.mark >= 0 && p.mark < n) { steps.push(group('point', label(p.mark, A, 72).concat([K.dots([P2[p.mark]], 0.2, A)]))); says.push([pts[p.mark].xText, pts[p.mark].yText]); }
    return { background: bg, steps: steps, says: says };
  }

  var api = { num: num, digits: digits, nice: nice, axis: axis, tick: tick, head: head, topOf: topOf, group: group, beside: beside,   // 0.64: also for schemes.js
    bars: bars, histogram: histogram, bubbles: bubbles, curve: curve };
  if (node) module.exports = api; else root.QFPlots = api;
})(this);
