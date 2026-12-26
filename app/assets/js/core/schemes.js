// 0.64: the drawings of the library's shelves Tests and Map, with the desktop's kit (js/core/kit.js) in its frame and
// colours. Tests: the four outcomes of a yes/no test counted from a crowd, a cut-off between two groups and its two errors,
// how far off guesses are. Map: the way back, a compass bearing corrected to the map, from one point to another.
// He gives the few numbers he knows; everything else on the picture is worked out here, so it cannot be false. What cannot
// be is refused in one sentence for the screen. Numbers checked in his films (tests/js/schemes_test.js).
// Each drawing returns {background, steps, says}, as plots.js. Plain JS, no DOM: the same file runs in the WebView and in node.
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var K = node ? require('./kit.js') : root.QFKit, P = node ? require('./plots.js') : root.QFPlots;
  var T = K.text, A = K.ACCENT, S = K.SECOND, D = K.DIM, G = K.HEALTHY, R = K.SICK, I = K.INK, UP = K.ASCENT, RAD = Math.PI / 180;
  function commas(v) { return String(v).replace(/^-?\d{4,}/, function (d) { return d.replace(/\B(?=(\d{3})+$)/g, ','); }); }
  function round(v, d) { var p = Math.pow(10, d); return Math.round(v * p + 1e-9) / p; }
  function clean(v) { return round(v, 9); }
  // A text as large as `size`, smaller while it is wider than `wide`.
  function sized(s, x, y, size, wide, m, o) { while (size > K.MIN_FONT && K.fits(s, size, m) > wide) size -= 4; return T(s, x, y, Object.assign({ size: size }, o)); }

  // The top of the picture; a little lower under a title of two lines.
  function topOf(p) { return P.topOf(p) - (P.head(p).length > 1 ? 0.2 : 0); }

  // ---- 1. a test on a crowd. found: of the ill, alarms: of the healthy; each {value, percent} (a count or a percent) ----
  var MOST = 10000;   // one dot a person, as in the picture People
  function crowd(p) {
    var n = p.n, sick = typeof p.ill === 'object' ? p.ill : { value: p.ill };
    function part(q, all, what, of) {
      if (q.value < 0) throw new Error(what + ' cannot be under 0.');
      if (q.percent) { if (q.value > 100) throw new Error(what + ' cannot be over 100%.'); return Math.round(all * q.value / 100 + 1e-9); }
      if (q.value > all) throw new Error(what + ': ' + commas(q.value) + ' is more than the ' + commas(all) + ' ' + of + '.' + (q.value <= 100 && of !== 'people' ? ' For a percent write ' + q.value + '%.' : ''));
      if (q.value !== Math.floor(q.value)) throw new Error(what + ': a whole number of people, or a percent with its % sign.');
      return q.value;
    }
    if (!(n >= 1) || n !== Math.floor(n)) throw new Error('The crowd is a whole number of people, 1 or more.');
    if (n > MOST) throw new Error('This picture has a dot for each person, at most 10,000 (now ' + commas(n) + ').');
    var ill = part(sick, n, 'The ill', 'people'), tp = part(p.found, ill, 'The ill it finds', 'ill'), fp = part(p.alarms, n - ill, 'The false alarms', 'healthy');
    return { n: n, ill: ill, well: n - ill, tp: tp, fn: ill - tp, fp: fp, tn: n - ill - fp };
  }
  // Two columns (the truth), two rows (what the test says). A step: the two groups, then found, missed, false alarms, no alarm.
  function outcomes(p) {
    var m = p.measure, c = crowd(p), top = topOf(p), names = [p.illName || 'ill', p.wellName || 'healthy'], mid = [-1.6, 2.05], wide = [2.9, 3.7];
    names.forEach(function (t, i) { if (K.fits(t, 56, m) > wide[i]) throw new Error('"' + t + '" is too long for its column.'); });
    var line = top - 1.68, high = (line - K.BOTTOM) / 2, tall = high - 1.45, cells = [c.tp, c.fn, c.fp, c.tn], col = [0, 0, 1, 1], row = [0, 1, 0, 1], colors = [R, R, A, G];
    var pitch = function (list) { return Math.min.apply(null, list.map(function (k) { return cells[k] ? Math.min(0.3, K.pitchFor(cells[k], wide[col[k]], tall).pitch) : 0.3; })); };
    // One size of dot for all; when that would lose the few ones, one size a column (larger: the picture's note says it).
    var all = pitch([0, 1, 2, 3]), larger = all < 0.1, by = larger ? [pitch([0, 1]), pitch([2, 3])] : [all, all]; larger = by[0] !== by[1];
    var head = function (i, n, color) { return P.group('group ' + i, [T(names[i], mid[i], top - UP, { color: color }), T(commas(n), mid[i], top - UP - 0.8, { color: color })]); };
    var side = function (t, r) { var s = T(t, -3.4, line - high * (r + 0.5), { color: D }); s.turn = true; return s; };
    var out = { larger: larger, counts: c, background: P.head(p).concat([K.line(-0.02, top, -0.02, K.BOTTOM, D, 3), K.line(-K.SIDE, line, K.SIDE, line, D, 3), K.line(-K.SIDE, line - high, K.SIDE, line - high, D, 3), side('alarm', 0), side('no alarm', 1)]),
      steps: [head(0, c.ill, R).concat(head(1, c.well, I))], says: [[names[0], String(c.ill), String(c.n)]] };
    cells.forEach(function (n, k) {
      var x = mid[col[k]], y = line - high * row[k], q = by[col[k]], cols = Math.max(1, Math.min(n, Math.floor(wide[col[k]] / q + 1e-9))), color = colors[k];
      if (cols > 6 && q === 0.3 && n <= 60) cols = 6;                                    // few: a block, not a long row
      if (Math.ceil(n / cols) * q > tall + 1e-9) cols = Math.floor(wide[col[k]] / q + 1e-9);
      var st = [sized(commas(n), x, y - 1.0, 80, wide[col[k]], m, { color: k === 3 ? I : color })];
      if (n) st.push(K.dots(K.gridPoints(n, cols, q, x - cols * q / 2, y - 1.25), q * 0.36, color));
      out.steps.push(P.group('cell ' + k, st));
    });
    out.says.push(['finds', p.foundText || '', String(c.tp)], ['missed', String(c.fn)], ['false', p.alarmsText || '', String(c.fp)], [names[1], String(c.tn)]);
    return out;
  }

  // ---- 2. a cut-off between two groups. He knows the two errors; two bell curves of the same width are set so far apart
  // that exactly these shares lie on the wrong side of the line (the curves' shape is a drawing, the shares are his) ----
  // How many standard deviations from the middle of a bell curve the share q lies beyond (P. J. Acklam's approximation, 1e-9).
  function beyond(q) {
    var a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    var c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416], x, r;
    if (q > 0.5) return -beyond(1 - q);
    if (q < 0.02425) { x = Math.sqrt(-2 * Math.log(q)); return -(((((c[0] * x + c[1]) * x + c[2]) * x + c[3]) * x + c[4]) * x + c[5]) / ((((d[0] * x + d[1]) * x + d[2]) * x + d[3]) * x + 1); }
    x = q - 0.5; r = x * x;
    return -(((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * x / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  function cutoff(p) {
    var m = p.measure, top = topOf(p), names = [p.wellName || 'healthy', p.illName || 'ill'], cut = String(p.cut || '').trim();
    [p.alarms, p.missed].forEach(function (e) {
      if (!(e > 0)) throw new Error('A bell curve never reaches 0%: each error must be over 0%.');
      if (!(e < 50)) throw new Error('Each error must be under 50%: at half the group a coin does as well.');
    });
    var za = beyond(p.alarms / 100), apart = za + beyond(p.missed / 100), sd = K.SIDE / (apart / 2 + 3), m0 = -apart / 2 * sd, m1 = -m0, xc = m0 + za * sd;
    var base = cut ? -1.35 : -2.05, row = top - UP, h = row - 0.35 - base, w = names.map(function (t) { return K.fits(t, 56, m); });
    if (w[0] + w[1] + 0.4 > 2 * K.SIDE) throw new Error('The names of the two groups are too long to stand side by side.');
    function bell(mu, from, to) { var out = []; for (var i = 0; i <= 120; i++) { var x = from + (to - from) * i / 120; out.push([x, base + h * Math.exp(-0.5 * Math.pow((x - mu) / sd, 2))]); } return out; }
    function tail(mu, from, to, color) { return K.path([[from, base]].concat(bell(mu, from, to), [[to, base]]), color, 1, { fill: true, opacity: 0.85 }); }
    // Each name over its own curve, pushed apart when the curves lie close.
    var x0 = Math.max(-K.SIDE + w[0] / 2, m0), x1 = Math.min(K.SIDE - w[1] / 2, m1), miss = x0 + w[0] / 2 + 0.4 - (x1 - w[1] / 2);
    if (miss > 0) { x0 = Math.max(-K.SIDE + w[0] / 2, x0 - miss / 2); x1 = Math.max(x1, x0 + w[0] / 2 + 0.4 + w[1] / 2); if (x1 > K.SIDE - w[1] / 2) { x1 = K.SIDE - w[1] / 2; x0 = x1 - w[1] / 2 - 0.4 - w[0] / 2; } }
    var foot = [K.line(xc, base - 0.15, xc, row - 0.25, S, 6, true)], cw = K.fits(cut, 56, m) / 2;
    if (cut) { if (cw > K.SIDE) throw new Error('"' + cut + '" is too long for the picture.'); foot.push(T(cut, Math.max(-K.SIDE + cw, Math.min(K.SIDE - cw, xc)), base - 0.85, { color: S })); }
    return { background: P.head(p).concat([K.line(-K.SIDE, base, K.SIDE, base, D, 4)]),
      steps: [P.group('well', [K.path(bell(m0, -K.SIDE, K.SIDE), G, 7), T(names[0], x0, row, { color: G })]).concat(P.group('ill', [K.path(bell(m1, -K.SIDE, K.SIDE), I, 7), T(names[1], x1, row)])), P.group('cut', foot),
        P.group('alarms', [tail(m0, xc, K.SIDE, A), T('false alarms ' + (p.alarmsText || p.alarms + '%'), 0, -3.0, { color: A })]), P.group('missed', [tail(m1, -K.SIDE, xc, R), T('missed ' + (p.missedText || p.missed + '%'), 0, -3.85, { color: R })])],
      says: [[names[0], names[1]], ['line', cut, 'limit'], ['false', p.alarmsText || ''], ['missed', p.missedText || '']] };
  }

  // ---- 3. how far off guesses are: pairs [guess, truth]. The mean miss counts every miss alike; the RMSE (the root of the
  // mean of the squares) lets a big one weigh more. A miss over twice the next one is the big one. ----
  function misses(pairs) {
    var d = pairs.map(function (q) { return clean(q[0] - q[1]); }), a = d.map(Math.abs), w = a.reduce(function (k, v, i) { return v > a[k] ? i : k; }, 0), rest = a.filter(function (v, i) { return i !== w; });
    var mean = function (l) { return l.reduce(function (s, v) { return s + v; }, 0) / l.length; }, root = function (l) { return Math.sqrt(mean(l.map(function (v) { return v * v; }))); };
    if (!a[w]) throw new Error('Every guess is right: there is no miss to show.');
    return { d: d, worst: w, big: a[w] > 2 * Math.max.apply(null, rest) + 1e-9, mean: mean(a), rmse: root(a), meanRest: mean(rest), rmseRest: root(rest) };
  }
  function faroff(p) {
    var m = p.measure, q = misses(p.pairs), n = q.d.length, a = q.d.map(Math.abs), top = topOf(p), low = -1.75, w = q.worst;
    if (n < 2 || n > 8) throw new Error('How far off: 2 to 8 guesses.');
    var dec = Math.max.apply(null, a.map(function (v) { return Math.min(3, (String(v).split('.')[1] || '').length); }));
    var name = function (v) { return v >= 1e6 ? P.tick(v, v / 100) : commas(v); };
    var stat = function (v) { return v >= 1e6 ? P.tick(v, v / 100) : v >= 100 ? commas(Math.round(v)) : round(v, Math.max(1, dec)).toFixed(Math.max(1, dec)); };
    var X = function (i) { return -3.5 + i * 5.0 / (n - 1); }, up = Math.max(0, Math.max.apply(null, q.d)), down = Math.max(0, -Math.min.apply(null, q.d));
    var over = 1.05, under = down ? 1.05 : 0.35, u = (top - low - over - under) / (up + down), y = top - over - up * u;
    var wide = Math.max.apply(null, a.map(function (v, i) { return i === w ? 0 : K.fits(name(v), 56, m); })), named = wide + 0.12 <= 5.0 / (n - 1);
    var truth = K.fits('truth', 56, m), end = K.SIDE - truth - 0.2;
    function stem(i, big) {
      var c = i === w ? A : G, t = y + q.d[i] * u, size = big ? 72 : 56, out = [K.line(X(i), y, X(i), t, c, 9), K.dots([[X(i), t]], 0.16, c)], half = K.fits(name(a[i]), size, m) / 2;
      if (named || i === w) out.push(T(name(a[i]), Math.max(-K.SIDE + half, X(i)), q.d[i] < 0 ? t - 0.27 - UP * size / 56 : t + 0.27, { color: c, size: size }));
      return out;
    }
    var bg = P.head(p).concat([K.line(-K.SIDE, y, end, y, I, 5), T('truth', K.SIDE, y - UP / 2, { align: 'right', color: D })]), rows = [['mean miss', q.meanRest, q.mean, -2.75], ['RMSE', q.rmseRest, q.rmse, -3.75]];
    var w0 = K.fits('mean miss', 56, m), v1 = Math.max(K.fits(stat(q.meanRest), 56, m), K.fits(stat(q.rmseRest), 56, m)), v2 = Math.max(K.fits(stat(q.mean), 56, m), K.fits(stat(q.rmse), 56, m));
    var others = [].concat.apply([], q.d.map(function (_, i) { return i === w ? [] : stem(i); })), told = p.pairs.map(function (g) { return String(g[0]); });
    // The big one comes last, and moves both measures: the RMSE more.
    if (q.big && w0 + v1 + v2 + 1.25 <= 2 * K.SIDE) {
      var at = -K.SIDE + w0 + 0.25 + v1;
      return { big: true, background: bg, says: [told, ['mean', stat(q.meanRest)], ['one', 'big', name(a[w])], ['RMSE', stat(q.rmse), stat(q.mean)]],
        steps: [P.group('misses', others), P.group('rest', [].concat.apply([], rows.map(function (r) { return [T(r[0], -K.SIDE, r[3], { align: 'left' }), T(stat(r[1]), at, r[3], { align: 'right' })]; }))), P.group('big', stem(w, true)),
          P.group('all', [].concat.apply([], rows.map(function (r) { return [K.arrow(at + 0.2, r[3] + UP / 2, at + 0.8, r[3] + UP / 2, D, 4, 0.2), T(stat(r[2]), at + 1.0 + v2, r[3], { align: 'right', color: A })]; })))] };
    }
    var one = function (r) { return P.group(r[0], [T(r[0], -K.SIDE, r[3], { align: 'left' }), T(stat(r[2]), K.SIDE, r[3], { align: 'right', color: A })]); };
    return { big: false, background: bg, says: [told, ['mean', stat(q.mean)], ['RMSE', stat(q.rmse)]], steps: [P.group('misses', others.concat(stem(w))), one(rows[0]), one(rows[1])] };
  }

  // ---- bearings: clockwise from north, a full circle 360 degrees or 6400 mils ----
  function sign(full) { return full === 360 ? '°' : ''; }
  function plain(v) { return String(round(v, 2)); }
  function turnOk(b, full, what) {
    if (!(b >= 0 && b <= full)) throw new Error(what + ' in ' + (full === 360 ? 'degrees goes from 0 to 360' : 'mils goes from 0 to 6400') + ', not ' + plain(b) + '.' + (full === 360 && b > 360 && b <= 6400 ? ' Is it in mils? Choose mils.' : ''));
    return b === full ? 0 : b;
  }
  function toward(b, full) { var a = 2 * Math.PI * b / full; return [Math.sin(a), Math.cos(a)]; }
  // The arc from direction `from`, clockwise by `by`.
  function sweep(c, r, from, by, full, color, width) { return K.arc(c[0], c[1], r, Math.PI / 2 - 2 * Math.PI * (from + by) / full, 2 * Math.PI * by / full, color, width); }

  // ---- 4. the way back: half the circle more, or less when the way there is past the half ----
  function back(there, full) {
    var b = turnOk(there, full, 'A bearing'), plus = b < full / 2;
    return { there: b, back: clean(b + (plus ? 1 : -1) * full / 2), sign: plus ? '+' : '−' };
  }
  function wayback(p) {
    var full = p.full, q = back(p.there, full), g = sign(full), top = topOf(p), r = Math.min(2.05, K.SIDE - 0.2 - K.fits(full / 4 * 3 + g, 56, p.measure)), c = [0, (top + 0.05) / 2 - 0.24], v = toward(q.there, full), L = r * 0.93, off = [v[1] * 0.26, -v[0] * 0.26], tip = [c[0] + v[0] * L, c[1] + v[1] * L];
    var ring = K.arc(c[0], c[1], r, 0, 2 * Math.PI - 1e-6, D, 6), name = function (k) { return full / 4 * k + g; };
    return { background: P.head(p).concat([ring, T('N', 0, c[1] + r + 0.2, { color: D }), T(name(1), r + 0.2, c[1] - UP / 2, { color: D, align: 'left' }), T(name(2), 0, c[1] - r - 0.2 - UP, { color: D }), T(name(3), -r - 0.2, c[1] - UP / 2, { color: D, align: 'right' })]),
      steps: [P.group('there', [K.arrow(c[0], c[1], tip[0], tip[1], A, 9, 0.35), T('there ' + plain(q.there) + g, 0, -1.95, { color: A })]),
        P.group('back', [K.arrow(tip[0] + off[0], tip[1] + off[1], c[0] + off[0], c[1] + off[1], S, 9, 0.35), T('back ' + plain(q.there) + g + ' ' + q.sign + ' ' + full / 2 + g, 0, -2.85, { color: S })]),
        [T('= ' + plain(q.back) + g, 0, -3.82, { color: S, size: 72 })]],
      says: [['there', plain(q.there)], ['back', String(full / 2)], [plain(q.back)]] };
  }

  // ---- 5. a compass bearing on the map: the needle shows magnetic north, so many degrees east (added) or west (taken away)
  // of the map's north; the number stands in the map's margin ----
  function toMap(compass, corr, side, full) {
    var b = turnOk(compass, full, 'A bearing'), most = full / 8, g = sign(full);
    if (corr < 0) throw new Error('Write the correction without a minus and choose east or west.');
    if (!corr) throw new Error('A correction of 0: there is nothing to correct.');
    if (corr > most) throw new Error('This picture shows a correction up to ' + most + g + ', not ' + plain(corr) + g + '.');
    var s = side === 'west' ? -1 : 1, v = clean(b + s * corr), turn = v >= full ? '− ' + full + g : v < 0 ? '+ ' + full + g : '';
    return { compass: b, lean: s * corr, map: clean(v >= full ? v - full : v < 0 ? v + full : v), turn: turn };
  }
  function compass(p) {
    var m = p.measure, full = p.full, q = toMap(p.compass, p.corr, p.side, full), g = sign(full), top = topOf(p), go = toward(q.map, full), lean = toward(q.lean, full), s = q.lean < 0 ? -1 : 1;
    // As large as the place over the three lines lets it be: the norths go up, the direction and its arcs may go down.
    var roof = top - UP - 0.2, low = Math.max(0.05, q.map > full / 4 ? 0.54 : 0, -0.85 * go[1]), L = Math.min(3.6, (roof + 1.15) / (1 + low)), c = [0, roof - L - (roof + 1.15 - L * (1 + low)) / 2];
    var tip = [lean[0] * L, c[1] + lean[1] * L], w = K.fits('compass', 56, m), at = Math.min(Math.max(0.18, Math.abs(tip[0]) - 0.3), K.SIDE - w), part = [plain(q.compass) + g, (s > 0 ? '+ ' : '− ') + plain(Math.abs(q.lean)) + g + (s > 0 ? ' east' : ' west') + (q.turn ? ' ' + q.turn : ''), '= ' + plain(q.map) + g + ' on the map'];
    var said = [K.arrow(c[0], c[1], tip[0], tip[1], S, 6, 0.28), T('compass', s * at, tip[1] + 0.2, { color: S, align: s > 0 ? 'left' : 'right' }), K.arrow(c[0], c[1], go[0] * 0.85 * L, c[1] + go[1] * 0.85 * L, A, 9, 0.35), T('compass ' + part[0], 0, -1.95, { color: S })];
    if (q.compass) said.splice(2, 0, sweep(c, 0.35 * L, q.lean, q.compass, full, S, 6));
    var last = [sized(part[2], 0, -3.82, 72, 2 * K.SIDE, m, { color: A })]; if (q.map) last.push(sweep(c, 0.54 * L, 0, q.map, full, A, 6));
    return { background: P.head(p).concat([K.dots([c], 0.1, I)]), steps: [P.group('compass', said), P.group('map', [K.arrow(c[0], c[1], 0, c[1] + L, I, 6, 0.28), T('map', -s * 0.18, c[1] + L + 0.2, { align: s > 0 ? 'right' : 'left' }), T(part[1], 0, -2.85)]), P.group('result', last)],
      says: [['compass', plain(q.compass)], ['correction', plain(Math.abs(q.lean)), 'north'], ['map', plain(q.map)]] };
  }

  // ---- 6. from A to B on the map's grid: [east, north] each, `unit` metres in one of his numbers ----
  function way(from, to, unit, full) {
    var e = clean((to[0] - from[0]) * unit), n = clean((to[1] - from[1]) * unit), far = Math.sqrt(e * e + n * n);
    if (!far) throw new Error('This is the same point twice: there is no way to go.');
    if (far < 1) throw new Error('These points are less than a metre apart. Are they degrees? The map\'s grid is in metres or kilometres.');
    return { east: e, north: n, metres: far, bearing: (Math.atan2(e, n) / (2 * Math.PI) * full + full) % full };
  }
  // Whole metres up to 10 km, then kilometres with 2 decimals; ≈ when it is rounded.
  function long(v, unit) {
    var km = unit === 1000 || v >= 10000, x = km ? v / 1000 : v, r = round(x, km ? 2 : 0); if (!r) r = Number(x.toPrecision(1));
    return (Math.abs(r - x) > 1e-7 ? '≈ ' : '') + commas(r) + (km ? ' km' : ' m');
  }
  function points(p) {
    var m = p.measure, full = p.full, q = way(p.from, p.to, p.unit, full), top = topOf(p), low = -0.5, names = p.names || ['A', 'B'], NORTH = 1.95, EDGE = 0.8;
    // One scale both ways; room for the names around, and over A for the line to the north.
    var roof = q.north > 0 ? top - EDGE : top - NORTH, high = roof - (low + EDGE), k = Math.min(6.2 / Math.max(Math.abs(q.east), 1e-9), high / Math.max(Math.abs(q.north), 1e-9));
    var dx = q.east * k, dy = q.north * k, a = [-dx / 2, (top + low) / 2 - dy / 2]; a[1] = Math.min(a[1], top - NORTH);
    if (dy < 0) a[1] = Math.max(a[1], low + EDGE - dy);
    var b = [a[0] + dx, a[1] + dy], deg = q.bearing / full * 360, near = deg < 20 ? -1 : deg > 340 ? 1 : 0, bg = P.head(p), step = P.nice(2 * K.SIDE / k / 5.5), i;
    var gx = function (v) { return a[0] + (v - p.from[0] * p.unit) * k; }, gy = function (v) { return a[1] + (v - p.from[1] * p.unit) * k; };
    // The map's grid, its lines at round numbers.
    for (i = Math.ceil((p.from[0] * p.unit + (-K.SIDE - a[0]) / k) / step - 1e-9); gx(i * step) <= K.SIDE + 1e-6; i++) bg.push(K.line(gx(i * step), low, gx(i * step), top, D, 1.5));
    for (i = Math.ceil((p.from[1] * p.unit + (low - a[1]) / k) / step - 1e-9); gy(i * step) <= top + 1e-6; i++) bg.push(K.line(-K.SIDE, gy(i * step), K.SIDE, gy(i * step), D, 1.5));
    var N = T('N', a[0] + near * 0.5, a[1] + (near ? 0.85 : 1.35), { color: I }), taken = [[a[0] - 0.05, a[1], a[0] + 0.05, a[1] + 1.25], K.bounds(N, m)];
    [[a, b], [a, [b[0], a[1]]], [[b[0], a[1]], b]].forEach(function (l) { for (var j = 0; j <= 40; j++) { var x = l[0][0] + (l[1][0] - l[0][0]) * j / 40, y = l[0][1] + (l[1][1] - l[0][1]) * j / 40; taken.push([x - 0.06, y - 0.06, x + 0.06, y + 0.06]); } });
    // A name may touch a line when there is no other place, never a point, the N or the other name: those weigh 50 times.
    function heavy(q) { for (var j = 0; j < 50; j++) taken.push(q); }
    [a, b].forEach(function (c) { heavy([c[0] - 0.18, c[1] - 0.18, c[0] + 0.18, c[1] + 0.18]); }); heavy(K.bounds(N, m));
    // Its name beside each point where nothing is drawn; the page's ground behind it, so that no grid line runs through.
    function named(c, t, color) {
      if (K.fits(t, 56, m) > 2 * K.SIDE) throw new Error('"' + t + '" is too long for the picture.');
      var s = P.beside(t, c[0], c[1], 0.16, taken, [-K.SIDE, low, K.SIDE, top], m, 56); if (!s) throw new Error('"' + t + '" is too long for the picture.');
      heavy(s.box); return [K.box(s.box[0] - 0.05, s.box[1], s.box[2] + 0.05, s.box[3] + 0.05, K.BACKGROUND, 0.85), K.dots([c], 0.16, color), T(t, s.x, s.y, { align: s.align, color: color })];
    }
    var nb = K.bounds(N, m), legs = [], said = [], y = -1.25;
    if (q.east) { said.push(long(Math.abs(q.east), p.unit) + (q.east > 0 ? ' east' : ' west')); legs.push(K.line(a[0], a[1], b[0], a[1], S, 8)); }
    if (q.north) { said.push(long(Math.abs(q.north), p.unit) + (q.north > 0 ? ' north' : ' south')); legs.push(K.line(b[0], a[1], b[0], b[1], S, 8)); }
    var bearing = round(q.bearing, 0), exact = Math.abs(bearing - q.bearing) < 1e-6, len = Math.hypot(dx, dy), cut = Math.max(0, 1 - 0.16 / len);
    var turn = (exact ? '' : '≈ ') + bearing % full + (full === 360 ? '°' : ' mils');
    var first = [K.box(nb[0] - 0.05, nb[1], nb[2] + 0.05, nb[3] + 0.05, K.BACKGROUND, 0.85), K.line(a[0], a[1], a[0], a[1] + 1.25, I, 5, true), N];
    return { background: bg, steps: [P.group('from', first.concat(named(a, names[0], I))).concat(P.group('to', named(b, names[1], I))),
      P.group('legs', legs.concat(said.map(function (t, j) { return T(t, 0, y - 0.85 * j, { color: S }); }))),
      P.group('way', [K.arrow(a[0], a[1], a[0] + dx * cut, a[1] + dy * cut, A, 9, 0.35), T(long(q.metres, p.unit), 0, -2.95, { color: A })]),
      P.group('turn', (q.bearing ? [sweep(a, 0.75, 0, q.bearing, full, A, 6)] : []).concat([T(turn, 0, -3.8, { color: A })]))],
      says: [names.slice(), said, [long(q.metres, p.unit)], ['bearing', turn]] };
  }

  var api = { crowd: crowd, outcomes: outcomes, beyond: beyond, cutoff: cutoff, misses: misses, faroff: faroff, back: back, wayback: wayback, toMap: toMap, compass: compass, way: way, long: long, points: points };
  if (node) module.exports = api; else root.QFSchemes = api;
})(this);
