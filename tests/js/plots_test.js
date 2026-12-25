// 0.63 tests of js/core/plots.js: the library's four plots on the kit (bars, histogram, bubbles, curve). Every number on a
// plot is his or counted from his; the frame rules hold for awkward data too; what is said a step is what it shows.
// Plain node, a stand-in font (as kit_test). Test names are sentences. Run by tests/run.sh.
'use strict';
const K = require('../../app/assets/js/core/kit.js');
const P = require('../../app/assets/js/core/plots.js');
const Q = require('../../app/assets/js/core/scene.js');
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
function why(fn) { try { fn(); return ''; } catch (e) { return String(e.message); } }
const measure = function (t, px) { return Array.from(t).length * px * 0.55; };
const near = function (a, b, d) { return Math.abs(a - b) <= (d || 1e-6); };
const all = function (sc) { return [].concat.apply(sc.background.slice(), sc.steps); };
const texts = function (list) { return list.filter(function (s) { return s.t === 'text'; }).map(function (s) { return s.s; }); };
const boxes = function (list) { return list.filter(function (s) { return s.t === 'box'; }); };
// the frame rules, nothing overlapping, at most 3 things moving a step: as the app checks a picture before it is shown
const faults = function (sc) { return K.problems(sc, measure).concat(Q.overlaps(sc, measure), Q.moving(sc)); };

// ---- a number as he types it in a blank ----
const v = function (t) { const x = P.num(t); return x && x.value; };
check('a point is a decimal: 0.125 is an eighth, never 125', v('0.125') === 0.125 && v('2.5') === 2.5 && v('12.500') === 12.5);
check('a comma is a decimal, unless exactly three digits follow it', v('3,5') === 3.5 && v('0,125') === 0.125 && v('1,200') === 1200 && v('1,234,567') === 1234567 && v('1234,567') === 1234.567, [v('3,5'), v('0,125'), v('1,200'), v('1,234,567'), v('1234,567')]);
check('a space between thousands makes one number, two numbers are none', v('10 000') === 10000 && v('10 000,5') === 10000.5 && v('10 20') === null && v('5-10') === null && v('1/3') === null);
check('a sign, a percent, a unit may stand with it, and the text stays as he typed it', v('-3') === -3 && v('−3') === -3 && v('30%') === 30 && v('12 zł') === 12 && v('$5') === 5 && P.num(' 1,200 kg ').text === '1,200 kg');
check('words are no number', v('') === null && v('many') === null && v('abc 5') === null);

// ---- bars ----
const reck = { title: 'Points for a post', rows: [{ label: 'like', value: 1, text: '1' }, { label: 'emoji', value: 5, text: '5' }, { label: 'comment', value: 30, text: '30' }], mark: 2, measure: measure };
const b1 = P.bars(reck);
check('three short names make three columns, one a step, as long as their numbers', b1.steps.length === 3 && b1.steps.every(function (s) { return boxes(s).length === 1; })
  && near((boxes(b1.steps[2])[0].y1 - boxes(b1.steps[2])[0].y0) / (boxes(b1.steps[0])[0].y1 - boxes(b1.steps[0])[0].y0), 30), b1.steps.map(boxes));
check('only the marked bar is in ACCENT, its number larger', b1.steps.map(function (s) { return boxes(s)[0].color === K.ACCENT; }).join() === 'false,false,true' && b1.steps[2].filter(function (s) { return s.s === '30'; })[0].size > b1.steps[0].filter(function (s) { return s.s === '1'; })[0].size);
check('a bar\'s number is the text he typed, and the step says its name and its number', texts(b1.steps[2]).join() === '30,comment' && JSON.stringify(b1.says) === '[["like","1"],["emoji","5"],["comment","30"]]', b1.says);
check('bars inside the frame rules', faults(b1).length === 0, faults(b1));
const longRows = ['Women with a test', 'Women without it', 'Men over sixty', 'Everybody else', 'Not asked', 'Nobody knows'].map(function (n, i) { return { label: n, value: 10 + i * 7, text: String(10 + i * 7) + '%' }; });
const b2 = P.bars({ title: 'Who was tested in 2025?', rows: longRows, mark: 5, measure: measure }), lying = b2.steps.map(function (s) { return boxes(s)[0]; });
check('long names lay the bars down, each name above its bar, all starting at the same place', lying.every(function (b) { return near(b.x0, -4); }) && near((lying[5].x1 + 4) / (lying[0].x1 + 4), 45 / 10) && faults(b2).length === 0, faults(b2));
check('six bars with long names and a title still fit the frame, and without a title too', faults(P.bars({ title: '', rows: longRows, mark: 0, measure: measure })).length === 0);
const two = P.bars({ title: 'Two lines', rows: longRows.slice(0, 4).map(function (r) { return Object.assign({}, r, { label: r.label + ' a year ago' }); }), mark: 1, measure: measure });
check('a name too long for one line takes two, its bar under it', faults(two).length === 0 && two.steps.every(function (s) { return texts(s).length === 3; }), two.steps.map(texts));
check('no bar marked: all alike', P.bars(Object.assign({}, reck, { mark: -1 })).steps.every(function (s) { return boxes(s)[0].color === K.HEALTHY; }));
check('a bar of 0 is drawn as its number alone, on the line', faults(P.bars(Object.assign({}, reck, { rows: [{ label: 'a', value: 0, text: '0' }, { label: 'b', value: 3, text: '3' }] }))).length === 0);
check('a number under 0 is refused in words: a bar starts at 0', /Bars start at 0/.test(why(function () { P.bars(Object.assign({}, reck, { rows: [{ label: 'a', value: -3, text: '-3' }, { label: 'b', value: 3, text: '3' }] })); })));
check('names that cannot fit are refused, so the old chart can draw them', /too long/.test(why(function () { P.bars({ rows: longRows.map(function (r) { return Object.assign({}, r, { label: r.label + ' and many more words beside it' }); }), mark: 0, measure: measure }); })));

// ---- histogram: the lengths of his 38 films in minutes (projects of ai-film-lab-v2, measured 2026-12-25) ----
const mins = [0.98, 1.02, 1.2, 1.5, 1.61, 1.7, 1.75, 1.9, 2.02, 2.1, 2.2, 2.25, 2.3, 2.31, 2.35, 2.4, 2.41, 2.45, 2.48, 2.5, 2.52, 2.55, 2.6, 2.61, 2.65, 2.7, 2.72, 2.75, 2.8, 2.85, 2.9, 2.93, 2.95, 3, 3.6, 4.1, 5.2, 6.3];
const h1 = P.histogram({ title: 'My films, in minutes', values: mins, limit: { value: 3, text: '3' }, limitName: 'a Short', side: 'up to', measure: measure });
check('a histogram shows one box a value: 38 films, 38 boxes', boxes(h1.steps[0]).length === 38, boxes(h1.steps[0]).length);
check('it has three steps: the values, the limit, how many are within it', h1.steps.length === 3 && texts(h1.steps[1]).join() === 'a Short' && texts(h1.steps[2]).join() === '34 of 38', h1.steps.map(texts));
check('a value exactly at the limit is within it (3 of "up to 3")', boxes(h1.steps[2]).length === 34 && boxes(h1.steps[2]).every(function (b) { return b.color === K.ACCENT; }));
const lineX = h1.steps[1].filter(function (s) { return s.t === 'line'; })[0].x0;
check('the limit stands on the edge between two bars: every counted box left of it', boxes(h1.steps[2]).every(function (b) { return b.x1 <= lineX + 1e-6; }) && boxes(h1.steps[0]).filter(function (b) { return b.x0 >= lineX - 1e-6; }).length === 4);
check('"over" counts the others: 4 of 38', texts(P.histogram({ values: mins, limit: { value: 3, text: '3' }, side: 'over', measure: measure }).steps[2]).join() === '4 of 38');
check('a histogram inside the frame rules, with and without a title and an axis name', faults(h1).length === 0 && faults(P.histogram({ values: mins, axis: 'minutes', measure: measure })).length === 0 && faults(P.histogram({ values: mins, axis: 'minutes', title: 'My films', limit: { value: 5, text: '5' }, side: 'over', measure: measure })).length === 0, faults(h1));
const h2 = P.histogram({ values: [1, 2, 2, 3, 3, 3, 4, 4, 5, 9], measure: measure });
check('whole numbers get a bar each, named in its middle', near(boxes(h2.steps[0])[0].x0 + boxes(h2.steps[0])[0].x1, 2 * h2.background.filter(function (s) { return s.s === '1'; })[0].x, 1e-3) && h2.steps.length === 1, h2.background);
const many = []; for (let i = 0; i < 400; i++) many.push(50 + 40 * Math.sin(i * 7.31) * Math.cos(i * 1.7));
check('hundreds of values are bars, not boxes of a hair, inside the frame', boxes(P.histogram({ values: many, measure: measure }).steps[0]).length < 20 && faults(P.histogram({ values: many, limit: { value: 60, text: '60' }, side: 'over', measure: measure })).length === 0, faults(P.histogram({ values: many, limit: { value: 60, text: '60' }, side: 'over', measure: measure })));
check('a limit outside all the values is still drawn, and counts none or all', texts(P.histogram({ values: mins, limit: { value: 10, text: '10' }, side: 'up to', measure: measure }).steps[2]).join() === '38 of 38' && faults(P.histogram({ values: mins, limit: { value: 10, text: '10' }, side: 'up to', measure: measure })).length === 0);
check('values that are all the same are refused in words', /all the same/.test(why(function () { P.histogram({ values: [2, 2, 2, 2], measure: measure }); })));

// ---- bubbles ----
const films = [[320, 2.3, 9], [410, 2.9, 12], [250, 1.7, 7], [880, 6.3, 62], [300, 2.1, 10], [150, 1.0, 5], [510, 3.6, 21], [640, 4.1, 30]].map(function (q, i) { return { name: 'Film ' + (i + 1), x: q[0], y: q[1], size: q[2] }; });
const u1 = P.bubbles({ title: 'Words and length', xName: 'words', yName: 'min', points: films, mark: 3, measure: measure });
const dotsOf = function (st) { return st.filter(function (s) { return s.t === 'dots' && s.color !== K.BACKGROUND; }); };
check('more than six bubbles come at once, then the marked one with its name', u1.steps.length === 2 && dotsOf(u1.steps[0]).length === 7 && dotsOf(u1.steps[1]).length === 1 && texts(u1.steps[1]).join() === 'Film 4' && dotsOf(u1.steps[1])[0].color === K.ACCENT, u1.steps.map(texts));
check('a bubble\'s area is its size: 62 shots against 9 is a radius of the root of 6.9', near(dotsOf(u1.steps[1])[0].r / dotsOf(u1.steps[0]).filter(function (d) { return near(d.r, Math.sqrt(9 / 62) * dotsOf(u1.steps[1])[0].r, 1e-6); }).map(function (d) { return d.r; })[0], Math.sqrt(62 / 9), 1e-6), dotsOf(u1.steps[0]).map(function (d) { return d.r; }));
check('further right is more across, further up is more up', (function () { const d = dotsOf(u1.steps[1])[0].points[0]; return dotsOf(u1.steps[0]).every(function (o) { return o.points[0][0] < d[0] && o.points[0][1] < d[1]; }); })());
check('bubbles inside the frame rules', faults(u1).length === 0, faults(u1));
const u2 = P.bubbles({ xName: 'age', yName: 'risk', points: films.slice(0, 4).map(function (f) { return { name: f.name, x: f.x, y: f.y, size: null }; }), mark: 0, measure: measure });
check('up to six bubbles come one a step, each with its name', u2.steps.length === 4 && u2.steps.every(function (s, i) { return texts(s).join() === 'Film ' + (i + 1); }) && JSON.stringify(u2.says[1]) === '["Film 2","410","2.9"]', u2.says);
check('bubbles without sizes are points of one size', new Set([].concat.apply([], u2.steps.map(dotsOf)).map(function (d) { return d.r; })).size === 1 && faults(u2).length === 0, faults(u2));
check('bubbles at the ends of the axes stay in the frame', faults(P.bubbles({ points: [{ name: '', x: 0, y: 0, size: 50 }, { name: 'far', x: 100, y: 100, size: 60 }, { name: '', x: 100, y: 0, size: 60 }], mark: 1, measure: measure })).length === 0, faults(P.bubbles({ points: [{ name: '', x: 0, y: 0, size: 50 }, { name: 'far', x: 100, y: 100, size: 60 }, { name: '', x: 100, y: 0, size: 60 }], mark: 1, measure: measure })));

// ---- curve ----
const years = [[2019, 12], [2020, 9], [2021, 14], [2022, 21], [2023, 19], [2024, 31]].map(function (q) { return { x: q[0], xText: String(q[0]), y: q[1], yText: q[1] + '%' }; });
const c1 = P.curve({ title: 'People who tried it', points: years, mark: 5, measure: measure });
check('a curve goes straight from point to point, through every one', c1.steps[0].filter(function (s) { return s.t === 'path'; })[0].points.length === 6);
check('its first step names the start, its second the marked point, as he typed them', texts(c1.steps[0]).join() === '12%' && texts(c1.steps[1]).join() === '31%' && c1.steps[1].filter(function (s) { return s.s === '31%'; })[0].color === K.ACCENT, c1.steps.map(texts));
check('years stand under their points, never as 2,019', c1.background.some(function (s) { return s.s === '2019'; }) && c1.background.some(function (s) { return s.s === '2024'; }), texts(c1.background));
check('a curve inside the frame rules', faults(c1).length === 0, faults(c1));
check('uneven times are drawn to scale', (function () { const pts = P.curve({ points: [[2000, 1], [2010, 2], [2015, 3]].map(function (q) { return { x: q[0], xText: String(q[0]), y: q[1], yText: String(q[1]) }; }), mark: 2, measure: measure }).steps[0].filter(function (s) { return s.t === 'path'; })[0].points; return near((pts[1][0] - pts[0][0]) / (pts[2][0] - pts[1][0]), 2); })());
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(function (d, i) { return { x: null, xText: d, y: [3, 8, 5, 9, 2][i], yText: String([3, 8, 5, 9, 2][i]) }; });
const cd = P.curve({ points: days, mark: 3, measure: measure }), under = texts(cd.background).filter(function (t) { return /^[A-Z]/.test(t); });
check('words instead of numbers stand at equal steps, the marked one and the first are named', faults(cd).length === 0 && under.indexOf('Thu') >= 0 && under.indexOf('Mon') >= 0 && (function (q) { return near(q[1][0] - q[0][0], q[4][0] - q[3][0]); })(cd.steps[0].filter(function (x) { return x.t === 'path'; })[0].points), under);
check('whole numbers get whole numbers on the axis (0 2 4 6 8 10, never 2.5)', texts(cd.background).filter(function (t) { return /^\d/.test(t); }).join() === '0,2,4,6,8,10', texts(cd.background));
check('a curve whose numbers all lie high does not start at 0, and its axis says so', texts(P.curve({ points: [[1, 990], [2, 1010], [3, 1004]].map(function (q) { return { x: q[0], xText: String(q[0]), y: q[1], yText: String(q[1]) }; }), mark: 1, measure: measure }).background).indexOf('0') < 0);
check('a curve under 0 is drawn', faults(P.curve({ points: [[1, -5], [2, 3], [3, -1]].map(function (q) { return { x: q[0], xText: String(q[0]), y: q[1], yText: String(q[1]) }; }), mark: 0, measure: measure })).length === 0);

// ---- awkward numbers in every plot: the frame rules hold ----
[[0.001, 0.0032, 0.0021], [12000, 98000, 45000], [1500000, 2400000, 800000], [1, 1, 1]].forEach(function (y) {
  const rows = y.map(function (n, i) { return { label: 'Part ' + (i + 1), value: n, text: String(n) }; });
  const f = faults(P.bars({ title: 'Numbers', rows: rows, mark: 1, measure: measure })).concat(faults(P.curve({ title: 'Numbers', points: y.map(function (n, i) { return { x: i + 1, xText: String(i + 1), y: n, yText: String(n) }; }), mark: 1, measure: measure })),
    faults(P.bubbles({ title: 'Numbers', xName: 'across', yName: 'up', points: y.map(function (n, i) { return { name: 'P' + i, x: n, y: n, size: n }; }), mark: 1, measure: measure })));
  check('bars, a curve and bubbles of ' + y.join(', ') + ' stay inside the frame rules', f.length === 0, f);
});

console.log('plots_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
process.exit(fails ? 1 : 0);
