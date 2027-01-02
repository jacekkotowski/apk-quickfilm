// Pictures of things (0.73, his yes 2027-01-01): for a section that explains and has no numbers. THINGS = the drawings, a few
// kit shapes each, in the kit's colours. Four arrangements place them: T21 two ends joined by several ways, T22 things that
// come into one place, T23 one thing, the n parts it is written as, and where they are kept, T24 one thing after another.
// Gemini only names things, their words and the cue words (prompts/scene.md); every place and size is worked out here.
// A thing may be `off`: crossed out. layout needs no DOM (node: require).
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports, K = node ? require('./kit.js') : root.QFKit;
  var A = K.ACCENT, S = K.SECOND, D = K.DIM, I = K.INK, R = K.SICK, PANEL = '#1F2933', AMBER = '#33291A', PI = Math.PI;

  // ---- strokes: a line, a filled area, a card (area and outline), an oval, a rectangle with round corners ----
  function wire(q, c, w) { return K.path(q, c, w || 7); }
  function area(q, c) { return K.path(q, c, 1, { fill: true }); }
  function oval(x, y, rx, ry, a0, a1) { var q = [], n = 48; a0 = a0 || 0; a1 = a1 == null ? 2 * PI : a1; for (var i = 0; i <= n; i++) { var g = a0 + (a1 - a0) * i / n; q.push([x + rx * Math.cos(g), y + ry * Math.sin(g)]); } return q; }
  function round(x0, y0, x1, y1, r) {
    var q = [];
    [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180], [x1 - r, y0 + r, 270]].forEach(function (c) {
      for (var a = 0; a <= 90; a += 10) { var g = (c[2] + a) * PI / 180; q.push([c[0] + r * Math.cos(g), c[1] + r * Math.sin(g)]); } });
    q.push(q[0].slice()); return q;
  }
  function both(q, c, w, f) { return [area(q, f || PANEL), wire(q, c, w)]; }
  function card(x0, y0, x1, y1, r, c, w, f) { return both(round(x0, y0, x1, y1, r), c, w, f); }
  // 0.74: a drawing in its own measure (about -0.5 to 0.5 each way) put at x, y in the height h.
  function at(x, y, h, q) { return q.map(function (p) { return [x + h * p[0], y + h * p[1]]; }); }
  function curve(x, y, h, a, k, b, n) { var q = []; n = n || 14; for (var i = 0; i <= n; i++) { var t = i / n, u = 1 - t; q.push([x + h * (u * u * a[0] + 2 * u * t * k[0] + t * t * b[0]), y + h * (u * u * a[1] + 2 * u * t * k[1] + t * t * b[1])]); } return q; }
  function dot(x, y, r, c) { return K.dots([[x, y]], r, c); }

  // ---- the drawings: (x, y, h, c) -> shapes, centred on x, y and about h high, in the colour c ----
  var THINGS = {
    phone: function (x, y, h, c) {
      var w = h * 0.52, s = Math.min(1, h / 4), t = y + h / 2 - 0.3 * s, b = y - h / 2 + 0.26 * s;
      return card(x - w / 2, y - h / 2, x + w / 2, y + h / 2, h * (h > 5 ? 0.063 : 0.09), c).concat([wire([[x - w * 0.12, t], [x + w * 0.12, t]], D), wire([[x - w * 0.18, b], [x + w * 0.18, b]], D)]);
    },
    laptop: function (x, y, h, c) {
      var w = h * 1.2, b = y - h * 0.3;
      return card(x - w / 2, b, x + w / 2, y + h / 2, h * 0.08, c).concat(card(x - w * 0.62, y - h / 2, x + w * 0.62, b - h * 0.05, h * 0.06, c), [wire([[x - w * 0.3, y + h * 0.22], [x + w * 0.1, y + h * 0.22]], D), wire([[x - w * 0.3, y + h * 0.04], [x + w * 0.26, y + h * 0.04]], D)]);
    },
    person: function (x, y, h, c) { return [K.people([[x, y]], h, c)]; },
    group: function (x, y, h, c) { return [K.people([[x - h * 0.52, y - h * 0.08], [x + h * 0.52, y - h * 0.08]], h * 0.84, c, 0.55), K.people([[x, y]], h, c)]; },
    internet: function (x, y, h, c) {
      var r = h / 2, belt = function (s) { var q = []; for (var i = -10; i <= 10; i++) q.push([x + r * 0.85 * i / 10, y + s * r * (0.36 + 0.17 * i * i / 100)]); return wire(q, c, 5); };
      return both(oval(x, y, r, r), c).concat([wire(oval(x, y, r * 0.45, r), c, 5), wire([[x - r, y], [x + r, y]], c, 5), belt(1), belt(-1)]);
    },
    wifi: function (x, y, h, c) { var b = y - h * 0.4; return [dot(x, b, h * 0.1, c)].concat([0.34, 0.62, 0.9].map(function (k) { return wire(oval(x, b, h * k, h * k, 0.25 * PI, 0.75 * PI), c, 11); })); },
    radio: function (x, y, h, c) {
      var b = y - h / 2, t = y + h * 0.2;
      return [wire([[x - h * 0.3, b], [x, t], [x + h * 0.3, b]], c), wire([[x - h * 0.2, b + h * 0.24], [x + h * 0.2, b + h * 0.24]], c, 5), wire([[x - h * 0.1, b + h * 0.47], [x + h * 0.1, b + h * 0.47]], c, 5), dot(x, t, h * 0.09, c)]
        .concat([0.26, 0.46].reduce(function (o, k) { return o.concat([wire(oval(x, t, h * k, h * k, -0.22 * PI, 0.22 * PI), c), wire(oval(x, t, h * k, h * k, 0.78 * PI, 1.22 * PI), c)]); }, []));
    },
    server: function (x, y, h, c) {
      var w = h * 1.1, u = h / 3, o = [];
      for (var i = 0; i < 3; i++) { var b = y - h / 2 + i * u; o = o.concat(card(x - w / 2, b + h * 0.04, x + w / 2, b + u - h * 0.04, h * 0.08, c, 6), [K.dots([[x - w * 0.34, b + u / 2], [x - w * 0.2, b + u / 2]], h * 0.05, c), wire([[x + w * 0.05, b + u / 2], [x + w * 0.36, b + u / 2]], c, 5)]); }
      return o;
    },
    cloud: function (x, y, h, c) {
      // the outline of four circles on a flat base, walked from the right foot over the top to the left one
      var q = [], cs = [[0.5, -0.17, 0.28, -90, 62], [0.2, 0.12, 0.34, 8, 118], [-0.24, 0.06, 0.28, 58, 168], [-0.52, -0.2, 0.25, 92, 270]];
      cs.forEach(function (k) { for (var a = k[3]; a <= k[4]; a += 9) q.push([x + h * (k[0] + k[2] * Math.cos(a * PI / 180)), y + h * (k[1] + k[2] * Math.sin(a * PI / 180))]); });
      q.push(q[0].slice()); return both(q, c);
    },
    app: function (x, y, h, c) {
      var o = card(x - h / 2, y - h / 2, x + h / 2, y + h / 2, h * 0.22, c, 8), u = h * 0.19;
      [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (p, i) { o.push(area(round(x + p[0] * u - h * 0.13, y + p[1] * u - h * 0.13, x + p[0] * u + h * 0.13, y + p[1] * u + h * 0.13, h * 0.05), i === 1 ? I : c)); });
      return o;
    },
    network: function (x, y, h, c) {
      var r = h * 0.42, q = [90, 210, 330].map(function (g) { return [x + r * Math.cos(g * PI / 180), y - h * 0.08 + r * Math.sin(g * PI / 180)]; });
      return q.map(function (p) { return wire([[x, y - h * 0.08], p], c); }).concat([wire(q.concat([q[0]]), c, 5), K.dots(q, h * 0.12, c), dot(x, y - h * 0.08, h * 0.15, c)]);
    },
    message: function (x, y, h, c) {
      var w = h * 0.68, b = y - h * 0.24;
      return [area(round(x - w, b, x + w, y + h * 0.48, h * 0.16), c), area([[x - w * 0.6, b + 0.02], [x - w * 0.62, y - h * 0.5], [x - w * 0.05, b + 0.02]], c), K.dots([[x - w * 0.45, y + h * 0.12], [x, y + h * 0.12], [x + w * 0.45, y + h * 0.12]], h * 0.07, K.BACKGROUND)];
    },
    key: function (x, y, h, c) {   // lying, its bow to the left
      var r = h * 0.3, l = x - h * 0.75 + r, e = x + h * 0.75, w = h * 14;
      return [wire(oval(l, y, r, r), c, w), wire([[l + r, y], [e, y]], c, w), wire([[e - h * 0.04, y], [e - h * 0.04, y - h * 0.24]], c, w), wire([[e - h * 0.28, y], [e - h * 0.28, y - h * 0.19]], c, w)];
    },
    lock: function (x, y, h, c) {
      var w = h * 0.38, t = y + h * 0.06, r = h * 0.24, q = [[x - r, t]].concat(oval(x, y + h * 0.24, r, r, PI, 0), [[x + r, t]]);
      return [wire(q, c, h * 9)].concat(card(x - w, y - h / 2, x + w, t, h * 0.08, c, 8), [dot(x, y - h * 0.17, h * 0.07, c), wire([[x, y - h * 0.19], [x, y - h * 0.32]], c, 8)]);
    },
    safe: function (x, y, h, c) {
      var w = h * 1.15, r = h * 0.2, m = y + h * 0.03, o = card(x - w / 2, y - h * 0.44, x + w / 2, y + h / 2, h * 0.06, c, 9);
      o.push(wire(round(x - w * 0.42, y - h * 0.35, x + w * 0.42, y + h * 0.41, h * 0.04), D, 5), wire(oval(x, m, r, r), c, 8), dot(x, m, h * 0.035, c));
      [-1, 1].forEach(function (s) { o.push(wire([[x + s * w * 0.32 - h * 0.06, y - h * 0.48], [x + s * w * 0.32 + h * 0.06, y - h * 0.48]], c, 12)); });
      for (var i = 0; i < 4; i++) { var g = (45 + 90 * i) * PI / 180, a = Math.cos(g), b = Math.sin(g); o.push(wire([[x + r * a, m + r * b], [x + 1.5 * r * a, m + 1.5 * r * b]], c, 8)); }
      return o;
    },
    paper: function (x, y, h, c) {
      var w = h * 0.74, f = Math.min(h * 0.2, 0.7), l = x - w / 2, r = x + w / 2, t = y + h / 2, b = y - h / 2, o = both([[l, b], [r, b], [r, t - f], [r - f, t], [l, t], [l, b]], c);
      o.push(wire([[r - f, t], [r - f, t - f], [r, t - f]], c, 5));
      if (h < 5) [0.14, -0.06, -0.26].forEach(function (k, i) { o.push(wire([[l + w * 0.2, y + h * k], [r - w * (i === 2 ? 0.45 : 0.2), y + h * k]], c, 5)); });
      return o;
    },
    check: function (x, y, h, c) { return both(oval(x, y, h / 2, h / 2), c).concat([wire([[x - h * 0.22, y + h * 0.0], [x - h * 0.05, y - h * 0.17], [x + h * 0.24, y + h * 0.18]], c, h * 11)]); },
    checks: function (x, y, h, c) { return [-0.22, 0.22].map(function (k) { return wire([[x + h * (k - 0.34), y], [x + h * (k - 0.1), y - h * 0.26], [x + h * (k + 0.36), y + h * 0.3]], c, h * 12); }); },
    megaphone: function (x, y, h, c) {
      var o = both([[x - h * 0.5, y - h * 0.14], [x - h * 0.22, y - h * 0.14], [x + h * 0.22, y - h * 0.4], [x + h * 0.22, y + h * 0.4], [x - h * 0.22, y + h * 0.14], [x - h * 0.5, y + h * 0.14], [x - h * 0.5, y - h * 0.14]], c);
      o.push(wire([[x - h * 0.34, y - h * 0.16], [x - h * 0.26, y - h * 0.46], [x - h * 0.12, y - h * 0.46], [x - h * 0.16, y - h * 0.2]], c));
      [0, 1].forEach(function (k) { o.push(wire(oval(x + h * 0.22, y, h * (0.2 + 0.2 * k), h * (0.2 + 0.2 * k), -0.27 * PI, 0.27 * PI), c)); });
      return o;
    },
    power: function (x, y, h, c) { var r = h * 0.44; return [wire(oval(x, y - h * 0.05, r, r, 0.68 * PI, 2.32 * PI), c, h * 11), wire([[x, y + h * 0.48], [x, y + h * 0.02]], c, h * 11)]; },
    clock: function (x, y, h, c) { return both(oval(x, y, h / 2, h / 2), c, 8).concat([wire([[x, y + h * 0.3], [x, y], [x + h * 0.2, y - h * 0.12]], c, 8)]); },
    money: function (x, y, h, c) {
      var o = []; [-0.3, -0.07, 0.16].forEach(function (k) {   // three coins lying on each other
        var b = y + h * k, q = oval(x, b, h * 0.55, h * 0.17, PI, 2 * PI).concat(oval(x, b + h * 0.15, h * 0.55, h * 0.17, 0, PI)); q.push(q[0].slice());
        o = o.concat(both(q, c, 6), [wire(oval(x, b + h * 0.15, h * 0.55, h * 0.17), c, 6)]); });
      return o.concat([wire(oval(x, y + h * 0.31, h * 0.3, h * 0.085), c, 5)]);
    },
    house: function (x, y, h, c) {
      var w = h * 0.42, e = y + h * 0.1, o = both([[x - w, y - h / 2], [x + w, y - h / 2], [x + w, e], [x, y + h / 2], [x - w, e], [x - w, y - h / 2]], c);
      o.push(wire([[x - w * 1.25, e - h * 0.07], [x, y + h / 2], [x + w * 1.25, e - h * 0.07]], c, 9));
      if (h < 5) o.push(wire([[x - h * 0.1, y - h / 2], [x - h * 0.1, y - h * 0.18], [x + h * 0.1, y - h * 0.18], [x + h * 0.1, y - h / 2]], c, 6));
      return o;
    },
    heart: function (x, y, h, c) { var q = []; for (var i = 0; i <= 60; i++) { var t = 2 * PI * i / 60; q.push([x + h * 0.5 * Math.pow(Math.sin(t), 3) * 1.06, y + h * 0.032 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + h * 0.06]); } return [area(q, c)]; },
    place: function (x, y, h, c) { var r = h * 0.31, m = y + h * 0.19; return both([[x, y - h / 2]].concat(oval(x, m, r, r, -0.16 * PI, 1.16 * PI), [[x, y - h / 2]]), c, 8).concat([dot(x, m, h * 0.11, c)]); },
    idea: function (x, y, h, c) {
      var r = h * 0.33, m = y + h * 0.17, b = y - h * 0.2;
      return both([[x + h * 0.13, b]].concat(oval(x, m, r, r, -0.35 * PI, 1.35 * PI), [[x - h * 0.13, b], [x + h * 0.13, b]]), c, 8, AMBER).concat([wire([[x - h * 0.12, y - h * 0.3], [x + h * 0.12, y - h * 0.3]], c, 8), wire([[x - h * 0.08, y - h * 0.42], [x + h * 0.08, y - h * 0.42]], c, 8)]);
    },
    gear: function (x, y, h, c) {
      var q = [], n = 8; for (var i = 0; i < n; i++) [[-0.3, 0.37], [-0.18, 0.5], [0.18, 0.5], [0.3, 0.37]].forEach(function (k) { var g = (i + k[0]) * 2 * PI / n; q.push([x + h * k[1] * Math.cos(g), y + h * k[1] * Math.sin(g)]); });
      q.push(q[0].slice()); return both(q, c).concat([wire(oval(x, y, h * 0.16, h * 0.16), c)]);
    },
    warning: function (x, y, h, c) { var w = h * 0.56; return both([[x - w, y - h * 0.46], [x + w, y - h * 0.46], [x, y + h * 0.5], [x - w, y - h * 0.46]], c, 9).concat([wire([[x, y + h * 0.16], [x, y - h * 0.12]], c, h * 11), dot(x, y - h * 0.29, h * 0.06, c)]); },
    search: function (x, y, h, c) { var r = h * 0.32, a = x - h * 0.13, b = y + h * 0.15; return both(oval(a, b, r, r), c, 9).concat([wire([[a + r * 0.75, b - r * 0.75], [x + h * 0.42, y - h * 0.42]], c, h * 14)]); },

    // ---- 0.74: people ----
    man: function (x, y, h, c) {
      var body = at(x, y, h, [[-0.44, -0.5]]).concat(curve(x, y, h, [-0.44, -0.3], [-0.42, -0.1], [-0.14, -0.06]), curve(x, y, h, [0.14, -0.06], [0.42, -0.1], [0.44, -0.3]), at(x, y, h, [[0.44, -0.5], [-0.44, -0.5]]));
      return [area(body, c), area(at(x, y, h, [[-0.12, -0.05], [0.12, -0.05], [0, -0.3], [-0.12, -0.05]]), K.BACKGROUND), area(at(x, y, h, [[-0.07, 0.08], [0.07, 0.08], [0.07, -0.1], [0, -0.22], [-0.07, -0.1], [-0.07, 0.08]]), PANEL)].concat(both(oval(x, y + h * 0.22, h * 0.19, h * 0.22), c, 6),
        [area(curve(x, y, h, [-0.205, 0.2], [-0.25, 0.49], [-0.02, 0.49]).concat(curve(x, y, h, [-0.02, 0.49], [0.24, 0.5], [0.205, 0.2]), curve(x, y, h, [0.17, 0.27], [0.15, 0.35], [0.06, 0.34]), curve(x, y, h, [0.06, 0.34], [-0.08, 0.32], [-0.13, 0.37]), at(x, y, h, [[-0.17, 0.27], [-0.205, 0.2]])), c)]);
    },
    woman: function (x, y, h, c) {
      var hair = curve(x, y, h, [-0.31, -0.06], [-0.24, 0.02], [-0.26, 0.22]).concat(curve(x, y, h, [-0.26, 0.22], [-0.24, 0.5], [0, 0.5]), curve(x, y, h, [0, 0.5], [0.24, 0.5], [0.26, 0.22]), curve(x, y, h, [0.26, 0.22], [0.24, 0.02], [0.31, -0.06]), at(x, y, h, [[-0.31, -0.06]]));
      var body = at(x, y, h, [[-0.36, -0.5]]).concat(curve(x, y, h, [-0.36, -0.36], [-0.34, -0.17], [-0.1, -0.13]), curve(x, y, h, [0.1, -0.13], [0.34, -0.17], [0.36, -0.36]), at(x, y, h, [[0.36, -0.5], [-0.36, -0.5]]));
      return [area(hair, c), area(at(x, y, h, [[-0.3, -0.1], [0.3, -0.1], [0.3, -0.06], [-0.3, -0.06], [-0.3, -0.1]]), K.BACKGROUND), area(body, c), area(oval(x, y - h * 0.12, h * 0.1, h * 0.1), K.BACKGROUND),
        area(at(x, y, h, [[-0.06, 0.05], [0.06, 0.05], [0.06, -0.14], [-0.06, -0.14], [-0.06, 0.05]]), PANEL),
        area(curve(x, y, h, [-0.17, 0.22], [-0.17, 0], [0, -0.01]).concat(curve(x, y, h, [0, -0.01], [0.17, 0], [0.17, 0.22]), curve(x, y, h, [0.17, 0.22], [0.1, 0.33], [-0.06, 0.35]), curve(x, y, h, [-0.06, 0.35], [-0.12, 0.3], [-0.17, 0.22])), PANEL)];
    },
    standing_man: function (x, y, h, c) {
      var o = [dot(x, y + h * 0.41, h * 0.088, c), area(at(x, y, h, [[-0.14, 0.3], [0.14, 0.3], [0.2, 0.26], [0.125, 0.1], [0.14, -0.06], [-0.14, -0.06], [-0.125, 0.1], [-0.2, 0.26], [-0.14, 0.3]]), c)];
      [-1, 1].forEach(function (s) { o.push(wire(at(x, y, h, [[s * 0.185, 0.26], [s * 0.225, 0.1], [s * 0.22, -0.06]]), c, h * 7), wire(at(x, y, h, [[s * 0.075, -0.05], [s * 0.085, -0.46]]), c, h * 13)); });
      return o;
    },
    standing_woman: function (x, y, h, c) {
      var o = [dot(x, y + h * 0.4, h * 0.085, c), area(curve(x, y, h, [-0.14, 0.31], [-0.13, 0.5], [0, 0.5]).concat(curve(x, y, h, [0, 0.5], [0.13, 0.5], [0.14, 0.31]), at(x, y, h, [[0.085, 0.33], [0.075, 0.41], [-0.03, 0.445], [-0.075, 0.41], [-0.085, 0.33], [-0.14, 0.31]])), c),
        area(at(x, y, h, [[-0.085, 0.29], [0.085, 0.29], [0.075, 0.13], [0.23, -0.17], [-0.23, -0.17], [-0.075, 0.13], [-0.085, 0.29]]), c)];
      [-1, 1].forEach(function (s) { o.push(wire(at(x, y, h, [[s * 0.1, 0.26], [s * 0.245, -0.01]]), c, h * 7), wire(at(x, y, h, [[s * 0.065, -0.16], [s * 0.065, -0.47]]), c, h * 10)); });
      return o;
    },
    child: function (x, y, h, c) {
      var o = [dot(x, y + h * 0.27, h * 0.2, c), area(round(x - h * 0.14, y - h * 0.26, x + h * 0.14, y + h * 0.05, h * 0.07), c), wire(curve(x, y, h, [0, 0.46], [0.02, 0.52], [0.09, 0.49]), c, h * 4)];
      [-1, 1].forEach(function (s) { o.push(dot(x + s * h * 0.07, y + h * 0.28, h * 0.022, K.BACKGROUND), wire(at(x, y, h, [[s * 0.14, 0], [s * 0.3, 0.12]]), c, h * 9), wire(at(x, y, h, [[s * 0.075, -0.24], [s * 0.085, -0.46]]), c, h * 13)); });
      return o.concat([wire(curve(x, y, h, [-0.07, 0.2], [0, 0.13], [0.07, 0.2]), K.BACKGROUND, h * 3)]);
    },
    // ---- home and food ----
    bed: function (x, y, h, c) {
      var k = h * 1.4;
      return [wire(at(x, y, k, [[-0.5, 0.3], [-0.5, -0.34]]), c, h * 11), wire(at(x, y, k, [[0.5, 0.02], [0.5, -0.34]]), c, h * 11)].concat(card(x - k * 0.5, y - k * 0.2, x + k * 0.5, y - k * 0.02, h * 0.04, c, 7), card(x - k * 0.42, y - k * 0.01, x - k * 0.16, y + k * 0.13, h * 0.07, c, 6),
        [area(at(x, y, k, [[-0.1, -0.02]]).concat(curve(x, y, k, [-0.1, 0.06], [-0.08, 0.13], [0.06, 0.12]), curve(x, y, k, [0.06, 0.12], [0.44, 0.1], [0.46, -0.02]), at(x, y, k, [[-0.1, -0.02]])), c)]);
    },
    table: function (x, y, h, c) { return card(x - h * 0.7, y + h * 0.2, x + h * 0.7, y + h * 0.34, h * 0.04, c, 7).concat([-1, 1].map(function (s) { return wire(at(x, y, h, [[s * 0.55, 0.2], [s * 0.6, -0.42]]), c, h * 9); })); },
    pot: function (x, y, h, c) {
      var o = both(at(x, y, h, [[-0.46, 0.08], [-0.46, -0.3]]).concat(curve(x, y, h, [-0.46, -0.3], [-0.46, -0.46], [-0.3, -0.46]), curve(x, y, h, [0.3, -0.46], [0.46, -0.46], [0.46, -0.3]), at(x, y, h, [[0.46, 0.08], [-0.46, 0.08]])), c, 8);
      return o.concat(both(curve(x, y, h, [-0.5, 0.1], [-0.4, 0.33], [0, 0.34]).concat(curve(x, y, h, [0, 0.34], [0.4, 0.33], [0.5, 0.1]), at(x, y, h, [[-0.5, 0.1]])), c, 8), [dot(x, y + h * 0.41, h * 0.07, c), wire(at(x, y, h, [[-0.46, -0.08], [-0.62, -0.08], [-0.62, -0.2], [-0.46, -0.2]]), c, 8), wire(at(x, y, h, [[0.46, -0.08], [0.62, -0.08], [0.62, -0.2], [0.46, -0.2]]), c, 8)]);
    },
    oven: function (x, y, h, c) {
      return card(x - h * 0.45, y - h * 0.5, x + h * 0.45, y + h * 0.5, h * 0.06, c, 8).concat([wire(at(x, y, h, [[-0.45, 0.25], [0.45, 0.25]]), c, 6), K.dots(at(x, y, h, [[-0.27, 0.375], [0, 0.375], [0.27, 0.375]]), h * 0.05, c), wire(at(x, y, h, [[-0.28, 0.14], [0.28, 0.14]]), c, 9)],
        card(x - h * 0.31, y - h * 0.37, x + h * 0.31, y + h * 0.04, h * 0.04, c, 6, AMBER));
    },
    cup: function (x, y, h, c) {
      var o = both(at(x, y, h, [[-0.4, 0.14], [-0.4, -0.2]]).concat(curve(x, y, h, [-0.4, -0.2], [-0.4, -0.46], [-0.14, -0.46]), curve(x, y, h, [0.1, -0.46], [0.34, -0.46], [0.34, -0.2]), at(x, y, h, [[0.34, 0.14], [-0.4, 0.14]])), c, 8);
      o.push(wire(curve(x, y, h, [0.35, 0.05], [0.6, 0.05], [0.58, -0.1]).concat(curve(x, y, h, [0.58, -0.1], [0.55, -0.28], [0.32, -0.28])), c, 8));
      [-0.2, 0.02, 0.24].forEach(function (k) { o.push(wire(curve(x, y, h, [k - 0.03, 0.22], [k - 0.1, 0.3], [k - 0.03, 0.36]).concat(curve(x, y, h, [k - 0.03, 0.36], [k + 0.04, 0.42], [k - 0.03, 0.5])), c, 5)); });
      return o;
    },
    bread: function (x, y, h, c) {
      var q = curve(x, y, h, [-0.66, -0.3], [-0.72, 0.1], [-0.46, 0.24]).concat(curve(x, y, h, [-0.46, 0.24], [0, 0.42], [0.46, 0.24]), curve(x, y, h, [0.46, 0.24], [0.72, 0.1], [0.66, -0.3]), at(x, y, h, [[-0.66, -0.3]]));
      return both(q, c, 8, AMBER).concat([-0.3, 0, 0.3].map(function (k) { return wire(curve(x, y, h, [k - 0.08, 0.22], [k + 0.1, 0.14], [k + 0.06, -0.06]), c, 7); }));
    },
    apple: function (x, y, h, c) {
      var q = curve(x, y, h, [0, 0.2], [0.14, 0.3], [0.28, 0.24]).concat(curve(x, y, h, [0.28, 0.24], [0.5, 0.12], [0.4, -0.16]), curve(x, y, h, [0.4, -0.16], [0.26, -0.56], [0, -0.44]), curve(x, y, h, [0, -0.44], [-0.26, -0.56], [-0.4, -0.16]), curve(x, y, h, [-0.4, -0.16], [-0.5, 0.12], [-0.28, 0.24]), curve(x, y, h, [-0.28, 0.24], [-0.14, 0.3], [0, 0.2]));
      return both(q, c, 8).concat([wire(curve(x, y, h, [0, 0.2], [0, 0.36], [0.07, 0.46]), c, 8), area(curve(x, y, h, [0.05, 0.34], [0.14, 0.52], [0.34, 0.46]).concat(curve(x, y, h, [0.34, 0.46], [0.26, 0.28], [0.05, 0.34])), c)]);
    },
    // ---- outside ----
    sun: function (x, y, h, c) { var o = [dot(x, y, h * 0.24, c)]; for (var i = 0; i < 8; i++) { var g = i * PI / 4, a = Math.cos(g), b = Math.sin(g); o.push(wire(at(x, y, h, [[0.33 * a, 0.33 * b], [0.48 * a, 0.48 * b]]), c, h * 9)); } return o; },
    moon: function (x, y, h, c) { var q = oval(x, y, h * 0.48, h * 0.48, 0.3 * PI, 1.7 * PI), e = q[q.length - 1], b = q[0]; return [area(q.concat(oval(x + h * 0.28, y, h * 0.39, h * 0.39, 1.5 * PI, 0.5 * PI).filter(function (p) { return p[1] > e[1] && p[1] < b[1]; }), [b.slice()]), c)]; },
    tree: function (x, y, h, c) {
      var q = []; [[0.24, -0.02, 0.21, -100, 60], [0.14, 0.24, 0.22, -20, 120], [-0.14, 0.24, 0.22, 60, 200], [-0.24, -0.02, 0.21, 120, 280]].forEach(function (k) { for (var a = k[3]; a <= k[4]; a += 10) q.push([x + h * (k[0] + k[2] * Math.cos(a * PI / 180)), y + h * (k[1] + k[2] * Math.sin(a * PI / 180))]); });
      q.push(q[0].slice()); return [wire(at(x, y, h, [[0, -0.48], [0, -0.1]]), c, h * 13)].concat(both(q, c, 8), [wire(at(x, y, h, [[0, -0.2], [0, 0.08]]), c, 7), wire(at(x, y, h, [[0, -0.06], [0.11, 0.07]]), c, 6), wire(at(x, y, h, [[0, -0.12], [-0.11, 0]]), c, 6)]);
    },
    water: function (x, y, h, c) { var r = 0.31, m = -0.19; return both(at(x, y, h, [[0, 0.5]]).concat(curve(x, y, h, [0, 0.5], [0.12, 0.24], [0.265, -0.03]), oval(x, y + h * m, h * r, h * r, 0.17 * PI, -1.17 * PI), curve(x, y, h, [-0.265, -0.03], [-0.12, 0.24], [0, 0.5])), c, 9).concat([wire(oval(x, y + h * m, h * 0.17, h * 0.17, 1.05 * PI, 1.5 * PI), c, 7)]); },
    fire: function (x, y, h, c) {
      var q = curve(x, y, h, [0.02, 0.5], [0.06, 0.28], [0.24, 0.12]).concat(curve(x, y, h, [0.24, 0.12], [0.5, -0.16], [0.28, -0.4]), curve(x, y, h, [0.28, -0.4], [0, -0.58], [-0.28, -0.4]), curve(x, y, h, [-0.28, -0.4], [-0.48, -0.16], [-0.24, 0.12]), curve(x, y, h, [-0.24, 0.12], [-0.16, 0.04], [-0.14, -0.02]), curve(x, y, h, [-0.14, -0.02], [-0.16, 0.3], [0.02, 0.5]));
      return both(q, c, 8, AMBER).concat([area(curve(x, y, h, [0.02, 0.02], [0.24, -0.2], [0.14, -0.38]).concat(curve(x, y, h, [0.14, -0.38], [0, -0.48], [-0.14, -0.38]), curve(x, y, h, [-0.14, -0.38], [-0.2, -0.2], [0.02, 0.02])), c)]);
    },
    dog: function (x, y, h, c) {   // standing, its head to the right
      var o = [area(round(x - h * 0.42, y - h * 0.14, x + h * 0.3, y + h * 0.14, h * 0.12), c), area(at(x, y, h, [[0.12, 0.1], [0.3, -0.1], [0.44, 0.2], [0.26, 0.36], [0.12, 0.1]]), c), area(round(x + h * 0.2, y + h * 0.15, x + h * 0.48, y + h * 0.43, h * 0.1), c), area(round(x + h * 0.34, y + h * 0.15, x + h * 0.66, y + h * 0.31, h * 0.06), c),
        area(curve(x, y, h, [0.3, 0.42], [0.1, 0.4], [0.14, 0.14]).concat(curve(x, y, h, [0.14, 0.14], [0.26, 0.16], [0.3, 0.42])), PANEL), dot(x + h * 0.42, y + h * 0.33, h * 0.026, K.BACKGROUND), wire(curve(x, y, h, [-0.38, 0.06], [-0.56, 0.12], [-0.56, 0.34]), c, h * 9)];
      [-0.34, -0.2, 0.1, 0.23].forEach(function (k) { o.push(wire(at(x, y, h, [[k, -0.06], [k, -0.45]]), c, h * 10)); });
      return o;
    },
    // ---- on the way ----
    car: function (x, y, h, c) {
      var k = h * 1.5, q = at(x, y, k, [[-0.5, -0.17], [-0.5, 0.02]]).concat(curve(x, y, k, [-0.5, 0.02], [-0.46, 0.08], [-0.34, 0.09]), at(x, y, k, [[-0.2, 0.28], [0.14, 0.28], [0.29, 0.09]]), curve(x, y, k, [0.29, 0.09], [0.5, 0.07], [0.5, -0.04]), at(x, y, k, [[0.5, -0.17], [-0.5, -0.17]]));
      return both(q, c, 8).concat([wire(at(x, y, k, [[-0.34, 0.09], [0.29, 0.09]]), c, 6), wire(at(x, y, k, [[-0.02, 0.28], [-0.02, 0.09]]), c, 6)], [-0.27, 0.27].reduce(function (o, w) { return o.concat([dot(x + k * w, y - k * 0.18, k * 0.13, K.BACKGROUND), wire(oval(x + k * w, y - k * 0.18, k * 0.1, k * 0.1), c, 8), dot(x + k * w, y - k * 0.18, k * 0.03, c)]); }, []));
    },
    train: function (x, y, h, c) {   // from the front, on its rails
      return [wire(at(x, y, h, [[-0.16, -0.3], [-0.34, -0.5]]), c, 8), wire(at(x, y, h, [[0.16, -0.3], [0.34, -0.5]]), c, 8), wire(at(x, y, h, [[-0.26, -0.41], [0.26, -0.41]]), c, 6)].concat(card(x - h * 0.33, y - h * 0.3, x + h * 0.33, y + h * 0.5, h * 0.14, c, 8), card(x - h * 0.23, y + h * 0.04, x + h * 0.23, y + h * 0.3, h * 0.04, c, 6, AMBER),
        [K.dots(at(x, y, h, [[-0.18, -0.13], [0.18, -0.13]]), h * 0.055, c), wire(at(x, y, h, [[-0.1, 0.4], [0.1, 0.4]]), c, 6)]);
    },
    plane: function (x, y, h, c) {   // from above, flying up to the right
      var q = [[0, 0.54], [0.06, 0.44], [0.07, 0.16], [0.5, -0.1], [0.5, -0.2], [0.07, -0.08], [0.05, -0.34], [0.18, -0.44], [0.18, -0.51], [0, -0.45]], z = q.concat(q.slice(1, -1).reverse().map(function (p) { return [-p[0], p[1]]; }), [q[0]]), g = -PI / 4;
      return [area(at(x, y, h, z.map(function (p) { return [p[0] * Math.cos(g) - p[1] * Math.sin(g), p[0] * Math.sin(g) + p[1] * Math.cos(g)]; })), c)];
    },
    bicycle: function (x, y, h, c) {
      var k = h * 1.25, a = [-0.3, -0.16], b = [0.3, -0.16], m = [-0.04, -0.16], t = [-0.12, 0.16], f = [0.2, 0.16];
      return [a, b].map(function (w) { return wire(oval(x + k * w[0], y + k * w[1], k * 0.2, k * 0.2), c, 8); }).concat([wire(at(x, y, k, [a, m, f, t, a]), c, 7), wire(at(x, y, k, [m, [-0.14, 0.23]]), c, 7), wire(at(x, y, k, [[-0.21, 0.24], [-0.07, 0.24]]), c, h * 9), wire(at(x, y, k, [b, [0.17, 0.27], [0.28, 0.3]]), c, 7), dot(x + k * m[0], y + k * m[1], k * 0.035, c)]);
    },
    // ---- things and signs ----
    book: function (x, y, h, c) {   // open
      return [-1, 1].reduce(function (o, s) {
        return o.concat(both(curve(x, y, h, [0, 0.3], [s * 0.3, 0.44], [s * 0.64, 0.32]).concat(at(x, y, h, [[s * 0.64, -0.3]]), curve(x, y, h, [s * 0.64, -0.3], [s * 0.3, -0.18], [0, -0.34]), at(x, y, h, [[0, 0.3]])), c, 7),
          [0.16, 0, -0.16].map(function (k) { return wire(curve(x, y, h, [s * 0.12, k + 0.02], [s * 0.3, k + 0.07], [s * 0.52, k + 0.03]), c, 4); }));
      }, []);
    },
    pencil: function (x, y, h, c) {   // writing, its point down to the left
      var d = function (p) { return [(p[0] - p[1]) * 0.7071, (p[0] + p[1]) * 0.7071]; }, q = function (l) { return at(x, y, h, l.map(d)); };
      return both(q([[-0.34, 0.1], [0.56, 0.1], [0.56, -0.1], [-0.34, -0.1], [-0.58, 0], [-0.34, 0.1]]), c, 7).concat([area(q([[-0.58, 0], [-0.48, 0.042], [-0.48, -0.042], [-0.58, 0]]), c), wire(q([[-0.34, 0.1], [-0.34, -0.1]]), c, 5), area(q([[0.42, 0.1], [0.56, 0.1], [0.56, -0.1], [0.42, -0.1], [0.42, 0.1]]), c), wire(q([[-0.34, 0], [0.42, 0]]), c, 4)]);
    },
    calendar: function (x, y, h, c) {
      var o = card(x - h * 0.46, y - h * 0.48, x + h * 0.46, y + h * 0.4, h * 0.07, c, 8);
      o.push(area(at(x, y, h, [[-0.46, 0.18], [0.46, 0.18], [0.46, 0.36], [-0.46, 0.36], [-0.46, 0.18]]), c), K.dots([0.04, -0.14, -0.32].reduce(function (q, b, r) { return q.concat([-0.3, -0.1, 0.1, 0.3].slice(0, r === 2 ? 2 : 4).map(function (a) { return [x + h * a, y + h * b]; })); }, []), h * 0.045, c));
      return o.concat([-0.22, 0.22].map(function (k) { return wire(at(x, y, h, [[k, 0.32], [k, 0.5]]), c, 9); }));
    },
    camera: function (x, y, h, c) {
      return both(at(x, y, h, [[-0.62, -0.42], [-0.62, 0.24], [-0.26, 0.24], [-0.17, 0.42], [0.17, 0.42], [0.26, 0.24], [0.62, 0.24], [0.62, -0.42], [-0.62, -0.42]]), c, 8).concat([wire(oval(x, y - h * 0.08, h * 0.24, h * 0.24), c, 8), dot(x, y - h * 0.08, h * 0.1, c), dot(x + h * 0.47, y + h * 0.11, h * 0.04, c)]);
    },
    mail: function (x, y, h, c) { return both(at(x, y, h, [[-0.64, -0.42], [0.64, -0.42], [0.64, 0.42], [-0.64, 0.42], [-0.64, -0.42]]), c, 8).concat([wire(at(x, y, h, [[-0.64, 0.42], [0, -0.08], [0.64, 0.42]]), c, 8), wire(at(x, y, h, [[-0.64, -0.42], [-0.2, 0.06]]), c, 5), wire(at(x, y, h, [[0.64, -0.42], [0.2, 0.06]]), c, 5)]); },
    pill: function (x, y, h, c) {
      var g = PI / 4, turn = function (q) { return q.map(function (p) { var a = p[0] - x, b = p[1] - y; return [x + a * Math.cos(g) - b * Math.sin(g), y + a * Math.sin(g) + b * Math.cos(g)]; }); }, r = h * 0.2, l = h * 0.34;
      var left = oval(x - l, y, r, r, 0.5 * PI, 1.5 * PI).concat([[x, y - r], [x, y + r], [x - l, y + r]]), right = oval(x + l, y, r, r, -0.5 * PI, 0.5 * PI).concat([[x, y + r], [x, y - r], [x + l, y - r]]);
      return [area(turn(left), c)].concat(both(turn(right), c, 8), [wire(turn(left), c, 8)]);
    },
    medical: function (x, y, h, c) { var a = 0.15, b = 0.34; return card(x - h * 0.5, y - h * 0.5, x + h * 0.5, y + h * 0.5, h * 0.14, c, 8).concat([area(at(x, y, h, [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a], [-a, b]]), c)]); },
    star: function (x, y, h, c) { var q = []; for (var i = 0; i <= 10; i++) { var g = PI / 2 + i * PI / 5, r = i % 2 ? 0.22 : 0.53; q.push([x + h * r * Math.cos(g), y + h * (r * Math.sin(g) - 0.05)]); } return [area(q, c)]; },
    flag: function (x, y, h, c) { return [wire(at(x, y, h, [[-0.3, -0.5], [-0.3, 0.5]]), c, h * 8), area(at(x, y, h, [[-0.3, 0.48]]).concat(curve(x, y, h, [-0.3, 0.48], [-0.1, 0.56], [0.06, 0.45]), curve(x, y, h, [0.06, 0.45], [0.24, 0.34], [0.46, 0.44]), curve(x, y, h, [0.46, 0], [0.24, -0.1], [0.06, 0.01]), curve(x, y, h, [0.06, 0.01], [-0.1, 0.12], [-0.3, 0.04]), at(x, y, h, [[-0.3, 0.48]])), c)]; },
    question: function (x, y, h, c) { return both(oval(x, y, h / 2, h / 2), c, 8).concat([wire(oval(x, y + h * 0.12, h * 0.15, h * 0.15, 0.95 * PI, -0.28 * PI).concat(at(x, y, h, [[0, -0.07], [0, -0.14]])), c, h * 9), dot(x, y - h * 0.29, h * 0.055, c)]); },
    no: function (x, y, h, c) { return both(oval(x, y, h / 2, h / 2), c, 8).concat([wire(at(x, y, h, [[-0.19, -0.19], [0.19, 0.19]]), c, h * 11), wire(at(x, y, h, [[-0.19, 0.19], [0.19, -0.19]]), c, h * 11)]); },
    scale: function (x, y, h, c) {   // two pans in balance
      var o = [wire(at(x, y, h, [[0, 0.42], [0, -0.44]]), c, 8), wire(at(x, y, h, [[-0.24, -0.46], [0.24, -0.46]]), c, h * 9), wire(at(x, y, h, [[-0.44, 0.32], [0.44, 0.32]]), c, 8), dot(x, y + h * 0.43, h * 0.06, c)];
      [-0.44, 0.44].forEach(function (k) { o.push(wire(at(x, y, h, [[k - 0.19, -0.1], [k, 0.32], [k + 0.19, -0.1]]), c, 5), area(curve(x, y, h, [k - 0.22, -0.1], [k, -0.36], [k + 0.22, -0.1]), c)); });
      return o;
    },
    chart: function (x, y, h, c) { return [wire(at(x, y, h, [[-0.48, 0.46], [-0.48, -0.44], [0.52, -0.44]]), c, 8)].concat([[-0.27, -0.08], [0.02, 0.14], [0.31, 0.4]].map(function (k) { return area(at(x, y, h, [[k[0] - 0.1, -0.38], [k[0] + 0.1, -0.38], [k[0] + 0.1, k[1]], [k[0] - 0.1, k[1]], [k[0] - 0.1, -0.38]]), c); })); }
  };
  var NAMES = Object.keys(THINGS), HOLDERS = ['phone', 'paper', 'house'];   // what T22 can put things into: drawn large, empty inside
  // 0.74: the symbols as he finds them in the library, in groups.
  var GROUPS = [
    { name: 'People', of: ['person', 'man', 'woman', 'standing_man', 'standing_woman', 'child', 'group'] },
    { name: 'Signs', of: ['check', 'checks', 'no', 'question', 'warning', 'idea', 'star', 'heart', 'flag', 'place', 'search', 'chart', 'scale', 'money', 'clock', 'calendar'] },
    { name: 'Home and food', of: ['house', 'bed', 'table', 'oven', 'pot', 'cup', 'bread', 'apple', 'fire', 'water'] },
    { name: 'Outside', of: ['sun', 'moon', 'cloud', 'tree', 'dog', 'car', 'train', 'bicycle', 'plane'] },
    { name: 'Things', of: ['phone', 'laptop', 'camera', 'book', 'pencil', 'paper', 'mail', 'message', 'megaphone', 'key', 'lock', 'safe', 'gear', 'power', 'pill', 'medical'] },
    { name: 'Networks', of: ['internet', 'wifi', 'radio', 'server', 'network', 'app'] }];
  function titleOf(name) { return String(name).replace(/_/g, ' '); }

  // ---- placing ----
  // The drawing in a room: as high as maxH lets it, no wider than maxW, its middle on x, y.
  function fit(name, x, y, maxH, maxW, c) {
    if (!Object.prototype.hasOwnProperty.call(THINGS, name)) throw new Error('There is no drawing "' + name + '".');
    var b = boxOf(THINGS[name](0, 0, 1, c)), h = Math.min(maxH / (b[3] - b[1]), maxW / (b[2] - b[0]));
    b = boxOf(THINGS[name](0, 0, h, c));
    return THINGS[name](x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2, h, c);
  }
  function boxOf(list) { return list.reduce(function (b, s) { var q = K.bounds(s); return [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }, [Infinity, Infinity, -Infinity, -Infinity]); }
  function cross(b) { var g = 0.1; return [wire([[b[0] - g, b[1] - g], [b[2] + g, b[3] + g]], R, 14), wire([[b[0] - g, b[3] + g], [b[2] + g, b[1] - g]], R, 14)]; }
  function drawn(t, x, y, h, w, c) { var o = fit(t.thing, x, y, h, w, t.off ? D : c); return t.off ? o.concat(cross(boxOf(o))) : o; }
  function one(shapes, g) { shapes.forEach(function (s) { s.group = g; }); return shapes; }   // a thing moves as one (kit: at most 3 a step)
  function inkOf(t) { return { color: t.off ? R : I }; }
  function dashes(q, on, gap) {   // a path cut into equal dashes by its length
    var o = [], cur = [q[0]], left = on, pen = true;
    for (var i = 1; i < q.length; i++) {
      var a = q[i - 1], b = q[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = 0;
      while (l - at > left) { at += left; var z = [a[0] + (b[0] - a[0]) * at / l, a[1] + (b[1] - a[1]) * at / l]; if (pen) { cur.push(z); o.push(cur); } pen = !pen; cur = [z]; left = pen ? on : gap; }
      left -= l - at; if (pen) cur.push(b);
    }
    if (pen && cur.length > 1) o.push(cur);
    return o;
  }
  // From x0, y0 level to one steep bend at xb and level on to x1, y1: it passes beside a name, not through it.
  function bend(x0, y0, x1, y1, xb) { var q = [[x0, y0]], d = (x1 > x0 ? 1 : -1) * 0.2; for (var i = 0; i <= 30; i++) { var t = i / 30; q.push([xb - d + 2 * d * t, y0 + (y1 - y0) * t * t * (3 - 2 * t)]); } q.push([x1, y1]); return q; }

  var MOST = { ways: 4, into: 3, parts: 24, chain: 5, symbols: 6 };
  // T21: two ends joined by 1 to 4 ways, one a step; a way that is off is dashed and crossed out. o.top = the highest the picture may reach.
  function T21(o) {
    var n = o.things.length, pitch = (o.top - K.BOTTOM) / n, h = Math.min(1.9, pitch - 1.22), X = 3.2, mid = (o.top + K.BOTTOM) / 2;
    var ends = [fit(o.from, -X, mid, 2.5, 1.6, A), fit(o.to, X, mid, 2.5, 1.6, A)];
    ends.forEach(function (e, i) { one(e, 'end' + i); });
    return [ends[0].concat(ends[1])].concat(o.things.map(function (t, i) {
      var y = o.top - pitch * i - (pitch - h - 1.02) / 2 - h / 2, pic = drawn(t, 0, y, h, 2.2, S), b = boxOf(pic), far = Math.abs(i - (n - 1) / 2), st = [];
      [-1, 1].forEach(function (s) {
        var q = bend(s * 2.38, mid + ((n - 1) / 2 - i) * 0.42, s * (Math.max(-b[0], b[2]) + 0.2), y, s * Math.min(2.14, 1.72 + 0.28 * Math.max(0, far - 0.5) + (n % 2 ? 0.1 : 0)));
        if (t.off) dashes(q, 0.2, 0.16).forEach(function (z) { st.push(wire(z, D, 6)); }); else st.push(wire(q, S, 8));
      });
      return one(st.concat(pic, t.label ? [K.text(t.label, 0, y - h / 2 - 0.82, inkOf(t))] : []), 'way' + i);
    }));
  }
  function wideHouse(top) {   // a house as wide as the frame, room inside for things and their names
    var b = K.BOTTOM, e = top - 2, w = 3.4;
    return both([[-w, b], [w, b], [w, e], [0, top], [-w, e], [-w, b]], I, 7).concat([wire([[-K.SIDE + 0.05, e - 0.33], [0, top], [K.SIDE - 0.05, e - 0.33]], I, 10)]);
  }
  // T22: 1 to 3 things that come into one place (a phone, a sheet of paper, a house), one a step, each with its name.
  function T22(o) {
    var home = o.holder === 'house', out = home ? wideHouse(o.top) : fit(o.holder, 0, (o.top + K.BOTTOM) / 2, o.top - K.BOTTOM, 7.9, I), b = boxOf(out), h = b[3] - b[1], roof = home ? 2.2 : 0.75;
    var w = (home ? 0.78 : 0.86) * (b[2] - b[0]), n = o.things.length, L = o.things.map(function (t) { return t.label ? K.wrap(t.label, w, K.MIN_FONT, o.measure) : []; });
    var most = Math.max.apply(null, L.map(function (l) { return l.length; })), pitch = (h - roof - 0.55) / n, size = Math.min(2.4, pitch - (most ? 0.35 + 0.82 * most : 0.3));
    L.forEach(function (l, i) { l.forEach(function (s) { if (K.fits(s, K.MIN_FONT, o.measure) > w) throw new Error('"' + s + '" is too long to stand in the ' + o.holder + '.'); }); });
    if (size < 0.8) throw new Error(n + ' things with names of ' + most + ' lines do not fit into the ' + o.holder + ': shorter names.');
    return [one(out, 'holder')].concat(o.things.map(function (t, i) {
      var top = b[3] - roof - pitch * i - (pitch - size - 0.82 * most - (most ? 0.17 : 0)) / 2;
      return one(drawn(t, 0, top - size / 2, size, 2.6, i % 2 ? S : A).concat(L[i].map(function (s, k) { return K.text(s, 0, top - size - 0.78 - 0.82 * k, inkOf(t)); })), 'in' + i);
    }));
  }
  // T23: one thing; the n numbered cards it is written as; where they are kept. Three steps.
  function T23(o) {
    var n = o.n, cols = n <= 4 ? n : n <= 12 ? 4 : 6, rows = Math.ceil(n / cols), rh = 0.98, gap = 0.2, t0 = o.top - 1.85, cw = Math.min(1.8125, (8 - 0.25 * (cols - 1)) / cols), cards = [];
    for (var i = 0; i < n; i++) {
      var r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols), x = (i % cols - (inRow - 1) / 2) * (cw + 0.25), y = t0 - r * (rh + gap);
      cards = cards.concat(card(x - cw / 2, y - rh, x + cw / 2, y, 0.14, A, 5, AMBER), [K.text(i + 1, x, y - rh / 2 - 0.29)]);
    }
    var b = t0 - rows * (rh + gap), h = Math.min(3.2, b - 0.75 - K.BOTTOM);
    return [one(fit(o.from, 0, o.top - 0.75, 1.35, 3.4, A), 'from'), one(cards, 'cards'),
      one([K.arrow(0, b, 0, b - 0.66, A, 10, 0.34)].concat(fit(o.holder, 0, b - 0.75 - h / 2, h, 5, I)), 'kept')];
  }
  // T24: 2 to 5 things, one after another from the top, each with its words beside it; the last one, what comes of it, in ACCENT.
  // apart (0.77, T25 with longer words): no arrows, for things that do not follow from each other.
  function T24(o) {
    var n = o.things.length, pitch = Math.min(o.apart ? 4 : 2.9, (o.top - K.BOTTOM) / n), all = pitch * n, y0 = (o.top + K.BOTTOM + all) / 2, h = Math.min(1.7, pitch - 0.62), x = -3, left = -1.75, w = K.SIDE - left;
    return o.things.map(function (t, i) {
      var y = y0 - pitch * (i + 0.5), last = o.apart ? i % 2 === 0 : i === n - 1, two = o.apart && /^([^:]+):\s+(.+)$/.exec(t.label), st = [];
      var head = two ? K.wrap(two[1], w, K.MIN_FONT, o.measure) : [], l = head.concat(K.wrap(two ? two[2] : t.label, w, K.MIN_FONT, o.measure));   // "which case: what happens" in lines of their own
      if (l.length > (pitch >= 3.5 ? 4 : pitch >= 2.7 ? 3 : 2) || l.some(function (s) { return K.fits(s, K.MIN_FONT, o.measure) > w; })) throw new Error('"' + t.label + '" is too long: two short lines beside the drawing.');
      if (i && !o.apart) st.push(K.arrow(x, y + pitch - h / 2 - 0.1, x, y + h / 2 + 0.1, D, 8, 0.26));
      return one(st.concat(drawn(t, x, y, h, 1.85, last ? A : S), l.map(function (s, k) { return K.text(s, left, y - 0.24 + 0.41 * (l.length - 1) - 0.82 * k, { align: 'left', color: t.off ? R : o.apart ? (two && k >= head.length ? I : last ? A : S) : last ? A : I }); })), 'link' + i);
    });
  }

  // T25 (0.74): 1 to 6 symbols, one a step, each with its words or none: one large, more side by side in pairs.
  function T25(o) {
    var n = o.things.length, cols = n === 1 ? 1 : 2, rows = Math.ceil(n / cols), w = n === 1 ? 7.9 : 3.8, L = o.things.map(function (t) { return t.label ? K.wrap(t.label, w, K.MIN_FONT, o.measure) : []; });
    if (n > 1 && n < 6 && o.things.every(function (t) { return t.label; }) && L.some(function (l) { return l.length > 2 || l.some(function (s) { return K.fits(s, K.MIN_FONT, o.measure) > w; }); }))
      return T24({ things: o.things, top: o.top, measure: o.measure, apart: true });   // 0.77: words too long to stand under a symbol stand beside it
    var most = Math.max.apply(null, L.map(function (l) { return l.length; })), pitch = (o.top - K.BOTTOM) / rows, h = Math.min(rows === 1 ? 5.5 : 4, pitch - (most ? 0.62 + 0.82 * most : 0.4));
    L.forEach(function (l) { l.forEach(function (s) { if (K.fits(s, K.MIN_FONT, o.measure) > w) throw new Error('"' + s + '" is too long to stand under its symbol.'); }); });
    if (h < 1) throw new Error(n + ' symbols with words of ' + most + ' lines do not fit: shorter words.');
    return o.things.map(function (t, i) {
      var r = Math.floor(i / cols), x = cols === 1 || (n % 2 && i === n - 1) ? 0 : i % 2 ? 2.05 : -2.05, all = h + (most ? 0.32 + 0.82 * most : 0), top = o.top - pitch * r - (pitch - all) / 2;
      return one(drawn(t, x, top - h / 2, h, n === 1 ? 7 : 3.3, i % 2 ? S : A).concat(L[i].map(function (s, k) { return K.text(s, x, top - h - 0.94 - 0.82 * k, inkOf(t)); })), 'symbol' + i);
    });
  }

  // A line that runs through a name, in words (kit.problems looks only at the frame). [] = none.
  function crossed(scene, measure) {
    var all = [].concat.apply((scene.background || []).slice(), scene.steps), out = [];
    all.filter(function (t) { return t.t === 'text'; }).forEach(function (t) {
      var b = K.bounds(t, measure);
      if (all.some(function (s) {
        return s.t === 'path' && !s.fill && s.points.some(function (p, i) {
          if (!i) return false;
          var a = s.points[i - 1];
          for (var k = 0; k <= 20; k++) { var x = a[0] + (p[0] - a[0]) * k / 20, y = a[1] + (p[1] - a[1]) * k / 20; if (x > b[0] - 0.05 && x < b[2] + 0.05 && y > b[1] && y < b[3]) return true; }
          return false;
        });
      })) out.push('A line runs through "' + t.s + '": a shorter name.');
    });
    return out;
  }

  var api = { THINGS: THINGS, NAMES: NAMES, GROUPS: GROUPS, titleOf: titleOf, HOLDERS: HOLDERS, MOST: MOST, fit: fit, boxOf: boxOf, cross: cross, T21: T21, T22: T22, T23: T23, T24: T24, T25: T25, crossed: crossed };
  if (node) module.exports = api; else root.QFThings = api;
})(this);
