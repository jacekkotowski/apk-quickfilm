// 0.64 tests of js/core/schemes.js: the shelves Tests (four outcomes, a cut-off, how far off) and Map (the way back, a
// compass, from A to B). The numbers are those of his films, checked there (ai-film-lab-v2: skill binary-diagnostics,
// scenes back-azimuth, obs-compass, obs-rec, obs-pol). Plain node, a stand-in font. Run by tests/run.sh.
'use strict';
const K = require('../../app/assets/js/core/kit.js');
const X = require('../../app/assets/js/core/schemes.js');
const Q = require('../../app/assets/js/core/scene.js');
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
function why(fn) { try { fn(); return ''; } catch (e) { return String(e.message); } }
const measure = function (t, px) { return Array.from(t).length * px * 0.55; };
const near = function (a, b, d) { return Math.abs(a - b) <= (d || 1e-6); };
const texts = function (list) { return list.filter(function (s) { return s.t === 'text'; }).map(function (s) { return s.s; }); };
const of = function (list, t) { return list.filter(function (s) { return s.t === t; }); };
const count = function (list) { return of(list, 'dots').reduce(function (n, d) { return n + d.points.length; }, 0); };
const faults = function (sc) { return K.problems(sc, measure).concat(Q.overlaps(sc, measure), Q.moving(sc)); };
const draw = function (name, p) { return X[name](Object.assign({ title: 'A title', measure: measure }, p)); };

// ---- four outcomes: his film "Screening - 95 Percent Accurate" ----
const film = X.crowd({ n: 10000, ill: 20, found: { value: 90, percent: true }, alarms: { value: 5, percent: true } });
check('of 10,000 people with 20 ill, 90% found and 5% false alarms make 18, 2, 499 and 9,481, as in his film', [film.tp, film.fn, film.fp, film.tn].join() === '18,2,499,9481', film);
check('a count instead of a percent is taken as it is', (function (c) { return [c.tp, c.fn, c.fp, c.tn].join(); })(X.crowd({ n: 100, ill: 10, found: { value: 8 }, alarms: { value: 9 } })) === '8,2,9,81');
check('how many are ill may be a percent of the crowd', X.crowd({ n: 1000, ill: { value: 2, percent: true }, found: { value: 90, percent: true }, alarms: { value: 5, percent: true } }).ill === 20);
check('the four always make the whole crowd again, for every kind of test', [0, 1, 33.3, 50, 99.7, 100].every(function (f) { return [0, 0.04, 5, 100].every(function (a) { return [[7, 0], [7, 7], [10000, 20], [999, 333]].every(function (g) { const c = X.crowd({ n: g[0], ill: g[1], found: { value: f, percent: true }, alarms: { value: a, percent: true } }); return c.tp + c.fn === g[1] && c.tp + c.fn + c.fp + c.tn === g[0] && Math.min(c.tp, c.fn, c.fp, c.tn) >= 0; }); }); }));
const o1 = draw('outcomes', { n: 10000, ill: 20, found: { value: 90, percent: true }, alarms: { value: 5, percent: true } });
check('five steps: the crowd in two groups, then found, missed, false alarms, no alarm', o1.steps.length === 5 && texts(o1.steps[0]).join('|') === 'ill|20|healthy|9,980' && o1.steps.slice(1).map(function (s) { return texts(s)[0]; }).join() === '18,2,499,9,481', o1.steps.map(texts));
check('one dot is one person, in every one of the four', o1.steps.slice(1).map(count).join() === '18,2,499,9481', o1.steps.map(count));
check('dots of one group have one size; when the few would be lost they are larger, and the picture says so', of(o1.steps[1], 'dots')[0].r === of(o1.steps[2], 'dots')[0].r && of(o1.steps[3], 'dots')[0].r === of(o1.steps[4], 'dots')[0].r && of(o1.steps[1], 'dots')[0].r > of(o1.steps[3], 'dots')[0].r && o1.larger === true);
const o2 = draw('outcomes', { n: 100, ill: 10, found: { value: 8 }, alarms: { value: 9 } });
check('in a small crowd every dot is alike', new Set([].concat.apply([], o2.steps.map(function (s) { return of(s, 'dots').map(function (d) { return d.r; }); }))).size === 1 && !o2.larger);
check('his own names of the two groups stand over them', texts(draw('outcomes', { n: 100, ill: 10, found: { value: 8 }, alarms: { value: 9 }, illName: 'spam', wellName: 'letters' }).steps[0]).join('|') === 'spam|10|letters|90');
[[10000, 20], [10000, 10000], [10000, 5000], [10000, 0], [1, 1], [2, 1], [500, 250]].forEach(function (g) {
  ['', 'A title', 'A long title that needs two lines'].forEach(function (t) { const f = faults(draw('outcomes', { title: t, n: g[0], ill: g[1], found: { value: 90, percent: true }, alarms: { value: 5, percent: true } })); check('four outcomes of ' + g.join(' and ') + ' stay inside the frame rules' + (t ? ' under "' + t + '"' : ''), !f.length, f); });
});
check('more ill than people is refused in words', /more than the 100 people/.test(why(function () { X.crowd({ n: 100, ill: 200, found: { value: 1 }, alarms: { value: 1 } }); })));
check('90 found of 20 ill is refused, and asks whether a percent was meant', /90%/.test(why(function () { X.crowd({ n: 1000, ill: 20, found: { value: 90 }, alarms: { value: 1 } }); })), why(function () { X.crowd({ n: 1000, ill: 20, found: { value: 90 }, alarms: { value: 1 } }); }));
check('over 100% and under 0 are refused', /100%/.test(why(function () { X.crowd({ n: 1000, ill: 20, found: { value: 120, percent: true }, alarms: { value: 1 } }); })) && /under 0/.test(why(function () { X.crowd({ n: 1000, ill: 20, found: { value: 9 }, alarms: { value: -1 } }); })));
check('half a person is refused', /whole/.test(why(function () { X.crowd({ n: 1000, ill: 20.5, found: { value: 9 }, alarms: { value: 1 } }); })) && /whole/.test(why(function () { X.crowd({ n: 1000, ill: 20, found: { value: 9.5 }, alarms: { value: 1 } }); })));
check('more people than dots can show are refused', /at most 10,000/.test(why(function () { X.crowd({ n: 20000, ill: 20, found: { value: 9 }, alarms: { value: 1 } }); })));

// ---- a cut-off between two groups ----
check('the point of a bell curve with 5% beyond it is 1.645, with 2.5% 1.96, with 10% 1.2816', near(X.beyond(0.05), 1.644854, 1e-4) && near(X.beyond(0.025), 1.959964, 1e-4) && near(X.beyond(0.1), 1.281552, 1e-4) && near(X.beyond(0.5), 0, 1e-6), [X.beyond(0.05), X.beyond(0.025), X.beyond(0.1)]);
const area = function (path, base) { let a = 0; const q = path.points; for (let i = 1; i < q.length; i++) a += (q[i][0] - q[i - 1][0]) * (q[i][1] + q[i - 1][1] - 2 * base) / 2; return a; };
[[5, 10], [0.5, 30], [20, 20], [49, 40], [1, 1]].forEach(function (e) {
  const c = draw('cutoff', { alarms: e[0], missed: e[1] }), base = c.background.filter(function (s) { return s.t === 'line'; })[0].y0, curves = of(c.steps[0], 'path'), whole = curves.map(function (q) { return area(q, base); }), fp = area(of(c.steps[2], 'path')[0], base) / whole[0], fn = area(of(c.steps[3], 'path')[0], base) / whole[1];
  check('the two coloured areas are ' + e[0] + '% of the healthy and ' + e[1] + '% of the ill', near(fp, e[0] / 100, 0.006) && near(fn, e[1] / 100, 0.006), [fp, fn]);
});
const c1 = draw('cutoff', { alarms: 5, missed: 10, alarmsText: '5%', missedText: '10%', cut: '37.5 °C' });
check('its steps: the two groups, the line with its name, the false alarms, the missed', c1.steps.map(function (s) { return texts(s).join('|'); }).join(' / ') === 'healthy|ill / 37.5 °C / false alarms 5% / missed 10%', c1.steps.map(texts));
[[5, 10], [0.04, 0.3], [49, 49], [49, 0.01], [0.01, 49], [0.01, 0.01]].forEach(function (e) { ['', '37.5 °C'].forEach(function (cut) { const f = faults(draw('cutoff', { alarms: e[0], missed: e[1], alarmsText: e[0] + '%', missedText: e[1] + '%', cut: cut })); check('a cut-off with ' + e.join('% and ') + '% stays inside the frame rules' + (cut ? ', its line named' : ''), !f.length, f); }); });
check('an error of 0% or of half the group is refused in words', /never reaches 0/.test(why(function () { draw('cutoff', { alarms: 0, missed: 10 }); })) && /under 50%/.test(why(function () { draw('cutoff', { alarms: 5, missed: 50 }); })), why(function () { draw('cutoff', { alarms: 0, missed: 10 }); }));

// ---- how far off ----
const pairs = [[11, 10], [8, 10], [12, 10], [7, 10], [20, 10]];
const m1 = X.misses(pairs);
check('misses of 1, 2, 2, 3 and 10 make a mean miss of 3.6 and an RMSE of 4.9', near(m1.mean, 3.6) && near(m1.rmse, Math.sqrt(118 / 5)) && m1.worst === 4, m1);
check('without the big one they are 2 and 2.1', near(m1.meanRest, 2) && near(m1.rmseRest, Math.sqrt(18 / 4)) && m1.big === true, m1);
check('a miss at most twice the next one is not a big one', X.misses([[12, 10], [14, 10], [11, 10]]).big === false && X.misses([[12, 10], [15, 10], [11, 10]]).big === true);
const d1 = draw('faroff', { pairs: pairs });
check('one big miss: first the others and their two measures, then the big one and what it does to them', d1.steps.length === 4 && texts(d1.steps[1]).join('|') === 'mean miss|2.0|RMSE|2.1' && texts(d1.steps[2]).join() === '10' && texts(d1.steps[3]).filter(function (t) { return /\d/.test(t); }).join() === '3.6,4.9', d1.steps.map(texts));
const d2 = draw('faroff', { pairs: [[12, 10], [9, 10], [11, 10]] });
check('no big miss: all of them, then the mean miss, then the RMSE', d2.steps.length === 3 && texts(d2.steps[1]).join('|') === 'mean miss|1.3' && texts(d2.steps[2]).join('|') === 'RMSE|1.4', d2.steps.map(texts));
const stems = [].concat.apply([], d1.steps.map(function (s) { return of(s, 'line').filter(function (l) { return l.x0 === l.x1; }); }));
check('a guess too high stands over the line of the truth, one too low under it, each as long as its miss', stems.length === 5 && stems.map(function (l) { return Math.sign(l.y1 - l.y0); }).join() === '1,-1,1,-1,1' && near((stems[4].y1 - stems[4].y0) / (stems[0].y1 - stems[0].y0), 10), stems);
[pairs, [[1, 2], [3, 4], [5, 6]], [[1200, 1000], [900, 1000], [5000, 1000]], [[0.1, 0.2], [0.3, 0.31], [0.5, 0.52], [0.7, 0.1]], pairs.concat([[1, 10], [10, 10], [13, 10]]), [[-5, 5], [5, -5], [0, 0]], [[1000000, 1], [2, 1], [3, 1]]].forEach(function (g) {
  const f = faults(draw('faroff', { pairs: g })).concat(faults(draw('faroff', { title: '', pairs: g }))); check('guesses ' + JSON.stringify(g) + ' stay inside the frame rules', !f.length, f);
});
check('guesses that are all right are refused: there is no miss', /no miss/.test(why(function () { X.misses([[1, 1], [2, 2], [3, 3]]); })));

// ---- the way back: scenes/back-azimuth ----
check('1200 mils there is 4400 back, as in his scene; 120° is 300°, 250° is 70°', X.back(1200, 6400).back === 4400 && X.back(120, 360).back === 300 && X.back(250, 360).back === 70 && X.back(250, 360).sign === '−' && X.back(120, 360).sign === '+');
check('north is 180° back and south is 0°, never 360°', X.back(0, 360).back === 180 && X.back(180, 360).back === 0 && X.back(360, 360).back === 180);
check('the way back of the way back is the way there, all around', (function () { for (let b = 0; b < 360; b += 0.5) if (!near(X.back(X.back(b, 360).back, 360).back, b)) return false; return true; })());
const w1 = draw('wayback', { there: 1200, full: 6400 }), w2 = draw('wayback', { there: 250, full: 360 });
check('it writes the way there, the sum and the way back', w1.steps.map(function (s) { return texts(s).join(); }).join('|') === 'there 1200|back 1200 + 3200|= 4400' && w2.steps.map(function (s) { return texts(s).join(); }).join('|') === 'there 250°|back 250° − 180°|= 70°', [w1.steps.map(texts), w2.steps.map(texts)]);
const dir = function (a) { return (Math.atan2(a.x1 - a.x0, a.y1 - a.y0) * 180 / Math.PI + 360) % 360; };
check('its two arrows point there and back', near(dir(of(w2.steps[0], 'arrow')[0]), 250, 1e-6) && near(dir(of(w2.steps[1], 'arrow')[0]), 70, 1e-6));
check('a bearing past the full circle is refused, and mils are offered', /0 to 360/.test(why(function () { X.back(1200, 360); })) && /mils/.test(why(function () { X.back(1200, 360); })) && /0 to 6400/.test(why(function () { X.back(7000, 6400); })) && /0 to 360/.test(why(function () { X.back(-5, 360); })));

// ---- compass and map: scenes/obs-compass, map = compass + correction, east +, west - ----
check('61° on the compass, 6° east: 67° on the map; west is taken away', X.toMap(61, 6, 'east', 360).map === 67 && X.toMap(61, 6, 'west', 360).map === 55);
check('over north the full circle is taken away or added', X.toMap(355, 10, 'east', 360).map === 5 && X.toMap(3, 10, 'west', 360).map === 353 && X.toMap(355, 10, 'east', 360).turn === '− 360°' && X.toMap(3, 10, 'west', 360).turn === '+ 360°' && X.toMap(350, 10, 'east', 360).map === 0);
check('a correction of 0 or over 45° is refused in words', /nothing to correct/.test(why(function () { X.toMap(61, 0, 'east', 360); })) && /up to 45°/.test(why(function () { X.toMap(61, 50, 'east', 360); })) && /east or west/.test(why(function () { X.toMap(61, -5, 'east', 360); })));
const n1 = draw('compass', { compass: 61, corr: 6, side: 'east', full: 360 });
check('it writes what the compass says, the correction, and the bearing on the map', n1.steps.map(function (s) { return texts(s).filter(function (t) { return /\d/.test(t); }).join(); }).join('|') === 'compass 61°|+ 6° east|= 67° on the map', n1.steps.map(texts));
const north = function (sc) { return of([].concat.apply([], sc.steps), 'arrow').map(dir).map(function (d) { return Math.round(d * 1000) / 1000; }); };
check('the direction is drawn at 67° from the map\'s north, the compass\'s north 6° east of it', north(n1).indexOf(67) >= 0 && north(n1).indexOf(6) >= 0 && north(n1).indexOf(0) >= 0, north(n1));
check('west of it the compass\'s north leans left', north(draw('compass', { compass: 61, corr: 6, side: 'west', full: 360 })).indexOf(354) >= 0);

// ---- from A to B: scenes/obs-pol and obs-rec ----
const g1 = X.way([34500, 21800], [32100, 20300], 1, 360), g2 = X.way([34500, 21800], [36675, 22814], 1, 360);
check('his film\'s target: 2,400 m west and 1,500 m south are 2,830 m at 238°', near(g1.metres, 2830.194, 0.001) && near(g1.bearing, 237.9946, 1e-4) && g1.east === -2400 && g1.north === -1500, g1);
check('and back again from the other slide: 2,400 m at 65°', near(g2.metres, 2400, 0.5) && near(g2.bearing, 65, 0.01), g2);
check('north is 0, east 90, south 180, west 270', [[0, 5], [5, 0], [0, -5], [-5, 0]].map(function (q) { return X.way([0, 0], [q[0] * 10, q[1] * 10], 1, 360).bearing; }).join() === '0,90,180,270');
const a1 = draw('points', { from: [34500, 21800], to: [32100, 20300], unit: 1, full: 360 });
check('it writes how far west, how far south, the distance and the bearing', a1.steps.map(function (s) { return texts(s).join(); }).join('|') === 'N,A,B|2,400 m west,1,500 m south|≈ 2,830 m|≈ 238°', a1.steps.map(texts));
check('in mils and in kilometres too', texts(draw('points', { from: [34.5, 21.8], to: [32.1, 20.3], unit: 1000, full: 6400 }).steps[3]).join() === '≈ 4231 mils' && texts(draw('points', { from: [34.5, 21.8], to: [32.1, 20.3], unit: 1000, full: 6400 }).steps[2]).join() === '≈ 2.83 km', draw('points', { from: [34.5, 21.8], to: [32.1, 20.3], unit: 1000, full: 6400 }).steps.map(texts));
check('a round result has no ≈: 300 east and 400 north are 500 m', texts(draw('points', { from: [0, 0], to: [300, 400], unit: 1, full: 360 }).steps[2]).join() === '500 m');
check('straight north there is no east or west to write', texts(draw('points', { from: [0, 0], to: [0, 400], unit: 1, full: 360 }).steps[1]).join() === '400 m north');
check('a bearing that rounds to the full circle is written as 0', /^≈ 0°$/.test(texts(draw('points', { from: [0, 0], to: [-1, 1000], unit: 1, full: 360 }).steps[3]).join()), texts(draw('points', { from: [0, 0], to: [-1, 1000], unit: 1, full: 360 }).steps[3]));
check('the arrow points along the bearing: the map has one scale', near(dir(of(a1.steps[2], 'arrow')[0]), 237.9946, 1e-3));
check('the same point twice, and points less than a metre apart, are refused in words', /same point/.test(why(function () { X.way([1, 1], [1, 1], 1, 360); })) && /less than a metre/.test(why(function () { X.way([21.01, 52.22], [21.05, 52.24], 1, 360); })));

// ---- every direction, with and without a title: the frame rules hold ----
const bad = [];
for (let b = 0; b < 360; b += 7) ['', 'A title', 'A long title that needs two lines'].forEach(function (t) {
  const r = b * Math.PI / 180, far = [3, 47, 812, 9994, 48321][b % 5];
  [['wayback', { there: b, full: 360 }], ['wayback', { there: Math.round(b * 6400 / 360), full: 6400 }], ['compass', { compass: b, corr: [1, 6, 12, 33, 45][b % 5], side: b % 2 ? 'east' : 'west', full: 360 }], ['compass', { compass: Math.round(b * 6400 / 360), corr: [10, 107, 800][b % 3], side: b % 2 ? 'west' : 'east', full: 6400 }],
    ['points', { from: [634500, 421800], to: [634500 + Math.round(far * Math.sin(r)), 421800 + Math.round(far * Math.cos(r))], unit: 1, full: b % 2 ? 360 : 6400, names: b % 3 ? null : ['the camp', 'the lake'] }]].forEach(function (x) {
    const f = faults(draw(x[0], Object.assign({ title: t }, x[1]))); if (f.length) bad.push([x[0], b, t, f[0]]);
  });
});
check('a bearing, a compass and two points in every direction stay inside the frame rules', !bad.length, bad.slice(0, 6));

// ---- the app's font: DejaVu Serif's digits are 0.64 of the letter's height wide, its words 0.58 (0.63's pages, measured) ----
const wideM = function (t, px) { return Array.from(t).reduce(function (w, c) { return w + (/[\d≈=+−]/.test(c) ? 0.838 - 0.2 * /\d/.test(c) : /[.,\s]/.test(c) ? 0.32 : 0.6); }, 0) * px; }, wideBad = [];
[['wayback', { there: 270, full: 360 }], ['wayback', { there: 4400, full: 6400 }], ['compass', { compass: 6390, corr: 800, side: 'east', full: 6400 }], ['compass', { compass: 5, corr: 45, side: 'west', full: 360 }], ['faroff', { pairs: pairs }], ['faroff', { pairs: [[1200, 1000], [900, 1000], [5000, 1000]] }],
  ['outcomes', { n: 10000, ill: 10000, found: { value: 50, percent: true }, alarms: { value: 0 } }], ['cutoff', { alarms: 0.04, missed: 0.3, alarmsText: '0.04%', missedText: '0.3%', cut: '37.5 °C' }], ['points', { from: [634500, 421800], to: [632100, 420300], unit: 1, full: 6400 }]].forEach(function (x) {
  const sc = X[x[0]](Object.assign({ title: 'A title', measure: wideM }, x[1])), f = K.problems(sc, wideM).concat(Q.overlaps(sc, wideM)); if (f.length) wideBad.push([x[0], f[0]]);
});
check('with the wide digits of the app\'s font everything still fits', !wideBad.length, wideBad);

console.log('schemes_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
process.exit(fails ? 1 : 0);
