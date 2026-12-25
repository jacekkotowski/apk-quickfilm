// 0.39 tests of js/core/kit.js (the desktop's frame rules and drawing names) and js/core/recipes.js (T02, T05, T07; 0.41 T08; 0.42 kit.strike, T11; 0.43 T12; 0.44 T10).
// The layout part runs in plain node with a fake measure; the drawing part in headless Chrome (pixels measured), and
// writes the stills next to the desktop's (tests/out/kit-*.png) with the time and size of one step's frames.
// Needs google-chrome for the page part; skipped with a note when there is none. Run by tests/run.sh. Test names are sentences.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const K = require('../../app/assets/js/core/kit.js');
const R = require('../../app/assets/js/core/recipes.js');
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
function near(a, b, d) { return Math.abs(a - b) <= (d || 1e-9); }
function throws(fn) { try { fn(); return false; } catch (e) { return true; } }
// DejaVu Serif's mean advance is about 0.55 em: close enough for layout tests, measured for real in Chrome below.
const measure = function (t, px) { return Array.from(t).length * px * 0.55; };

// ---- frame rules: the desktop's aimanim/frame.py ----
check('the frame is 9 by 16 units on 1080 by 1920 pixels, 120 pixels a unit', K.W === 1080 && K.H === 1920 && K.FRAME_W === 9 && K.FRAME_H === 16 && K.UNIT === 120);
check('the clear zones are the desktop\'s: 1 unit at the top, the bottom quarter, half a unit at the sides', K.TOP === 7 && K.BOTTOM === -4 && K.SIDE === 4);
check('the fonts are the desktop\'s: MIN_FONT 56, TITLE_FONT 80', K.MIN_FONT === 56 && K.TITLE_FONT === 80);
check('the colours are the desktop\'s', K.BACKGROUND === '#101418' && K.INK === '#E8E6E3' && K.ACCENT === '#F2B33D' && K.SECOND === '#5DADE2' && K.DIM === '#6B7178' && K.SICK === '#E5534B' && K.HEALTHY === '#8A9097');
check('a unit point maps to pixels with y up, the centre in the middle', JSON.stringify(K.px(0, 0)) === '[540,960]' && JSON.stringify(K.px(-4.5, 8)) === '[0,0]' && JSON.stringify(K.px(4.5, -8)) === '[1080,1920]');
check('a font size is the desktop\'s size in pixels (1.657 a point, measured on its stills)', near(K.fontPx(56), 92.8, 0.1) && near(K.fontPx(80), 132.6, 0.1));
check('row_step is the desktop\'s: 0.80 at 56 over 56', near(K.rowStep(56), 0.8, 1e-9) && near(K.rowStep(80, 56), 0.17 * 80 / 56 + 0.04 + 0.59, 1e-3));

// ---- layout helpers: exact ports of aimanim/layout.py ----
const p = K.pitchFor(10000, 8.0, 4.5);
check('pitch_for puts 10,000 dots in 8 x 4.5 as the desktop: pitch 0.0597, 134 x 75', near(p.pitch, 0.0597, 5e-5) && p.cols === 134 && p.rows === 75, p);
const g = K.gridPoints(5, 2, 1, -1, 3);
check('grid_points fills row by row from the top left, the first centre half a pitch in', JSON.stringify(g) === JSON.stringify([[-0.5, 2.5], [0.5, 2.5], [-0.5, 1.5], [0.5, 1.5], [-0.5, 0.5]]), g);
const c2 = K.columns(2, -4, 4, 0.3);
check('columns splits the safe width in two with a gap, as layout.columns', JSON.stringify(c2) === JSON.stringify([[-4, -0.15, -2.075], [0.15, 4, 2.075]]), c2);
const w = K.wrap('one two three four five six seven', 4.0, 56, measure);
check('wrap gives lines no wider than the width asked', w.length > 1 && w.every(function (l) { return K.fits(l, 56, measure) <= 4.0 || l.indexOf(' ') < 0; }), w);
check('wrap keeps a word wider than the width whole, on its own line', JSON.stringify(K.wrap('a verylongword b', 1.0, 56, measure)) === JSON.stringify(['a', 'verylongword', 'b']));

// ---- shapes and the frame check ----
const t1 = K.text('hello', 0, 0, { size: 56 });
check('text sits on its baseline, centred on x, in INK at 56 by default', t1.t === 'text' && t1.baseline === 0 && t1.x === 0 && t1.align === 'center' && t1.color === K.INK && t1.size === 56);
const ti = K.title('Range by width and by height', measure);
check('a long title shrinks by 4 until it fits the safe width, never below MIN_FONT', ti.size < 80 && ti.size >= 56 && ti.size % 4 === 0 && (K.fits(ti.s, ti.size, measure) <= 8 || ti.size === 56), ti);
check('the title\'s top is on TOP (its baseline one ascent lower)', near(ti.baseline, 7 - 0.59 * ti.size / 56, 1e-9));
check('a short title keeps TITLE_FONT', K.title('Hi', measure).size === 80);
const bad = K.problems({ background: [], steps: [[K.text('small', 0, 0, { size: 40 }), K.text('low', 0, -5), K.dots([[4.4, 0]], 0.2)]] }, measure);
check('the frame check names text under MIN_FONT, a shape in the bottom quarter and one past the side, with its step',
  bad.length === 3 && /step 1.*under MIN_FONT/.test(bad[0]) && /step 1.*bottom quarter/.test(bad[1]) && /step 1.*side/.test(bad[2]), bad);
check('the frame check passes a slide inside the rules', K.problems({ background: [K.title('Hi', measure)], steps: [[K.text('fine', 0, 0)]] }, measure).length === 0);

// 0.63: four more shapes, for the library's plots (js/core/plots.js): a box, a path (a line or a filled area), a text turned
// along an axis, a dashed line
const bx1 = K.box(-1, -2, 1, 3, K.ACCENT, 0.5), pa1 = K.path([[-3, 0], [0, 2], [3, -1]], K.INK, 7), tt1 = K.text('minutes', -3.5, 1, { turn: true });
check('a box is the rectangle between two corners, HEALTHY and whole by default', bx1.t === 'box' && bx1.opacity === 0.5 && K.box(0, 0, 1, 1).color === K.HEALTHY && K.box(0, 0, 1, 1).opacity === 1 && JSON.stringify(K.bounds(bx1, measure)) === '[-1,-2,1,3]');
check('a path is as big as its points, a line by default and an area when filled', pa1.fill === false && K.path([[0, 0], [1, 1]], K.INK, 1, { fill: true }).fill === true && JSON.stringify(K.bounds(pa1, measure)) === '[-3,-1,3,2]');
const tb1 = K.bounds(tt1, measure), wide1 = K.fits('minutes', 56, measure);
check('a turned text runs up the frame: as tall as it is long, centred on its height', near(tb1[3] - tb1[1], wide1) && near((tb1[1] + tb1[3]) / 2, 1) && near(tb1[2] - tb1[0], K.ASCENT + K.DESCENT), tb1);
check('a number has nothing under its line, one with a comma a little, words the letters\' tails', near(K.bounds(K.text('30%', 0, 0), measure)[1], -0.02) && near(K.bounds(K.text('1,200', 0, 0), measure)[1], -0.12) && near(K.bounds(K.text('page', 0, 0), measure)[1], -K.DESCENT));
check('a title he wrote takes two lines when one is too short for it, and none when two are', K.titles('95% accurate?', measure).length === 1 && near(K.titles('95% accurate?', measure)[0].size, 80) && K.titles('Who was tested in Poland?', measure).length === 2
  && K.problems({ background: K.titles('Who was tested in Poland?', measure), steps: [] }, measure).length === 0 && K.titles('Who was tested last year in Poland, and who was not, and why was that so?', measure) === null, K.titles('Who was tested in Poland?', measure));
check('the frame check sees a box, a path and a turned text that leave the frame', (function (l) { return l.length === 3 && /box reaches/.test(l[0]) && /path runs past the side/.test(l[1]) && /"minutes" is above TOP/.test(l[2]); })(
  K.problems({ background: [], steps: [[K.box(0, -5, 1, 0), K.path([[0, 0], [4.5, 1]]), K.text('minutes', 0, 6, { turn: true })]] }, measure)), K.problems({ background: [], steps: [[K.box(0, -5, 1, 0), K.path([[0, 0], [4.5, 1]]), K.text('minutes', 0, 6, { turn: true })]] }, measure));

// ---- recipes: T02, T05, T07 with the desktop's numbers ----
const cases = [52, 231, 1134, 2374, 2702, 3007, 3539, 3805, 3867, 4608, 6079, 6848, 6849, 7015, 7776, 7849, 8275, 8396, 8643, 9590]; // screening.CASES (seed 21)
const s02 = R.T02({ n: 10000, k: 20, cases: cases, top: 0.5, height: 4.5, dot: 0.02, caseDot: 0.06 });
check('T02 is one step: the grey population and its cases in SICK', s02.length === 1 && s02[0].length === 2 && s02[0][0].color === K.HEALTHY && s02[0][1].color === K.SICK);
check('T02 draws every one of the n, one dot a person: 9,980 grey and 20 red', s02[0][0].points.length === 9980 && s02[0][1].points.length === 20);
check('T02 uses the desktop\'s grid: 134 columns from x -4, the first case at place 52', near(s02[0][0].points[0][0], -4 + 0.0597 / 2, 1e-3) && near(s02[0][1].points[0][0], -4 + 52.5 * 0.0597, 1e-3), s02[0][1].points[0]);
check('T02 without cases takes the first k ("a proportion")', R.T02({ n: 10, k: 3, top: 0, height: 2 })[0][1].points.length === 3);
check('T02 refuses k larger than n', throws(function () { R.T02({ n: 3, k: 4, top: 0, height: 1 }); }));
const s05 = R.T05({ a: { value: 94.99, words: ['screening', 'test'] }, b: { value: 99.8, words: ['always', 'healthy'] }, scale: [90, 100] });
check('T05 is two steps, A in ACCENT then B in SECOND', s05.length === 2 && s05[0].some(function (s) { return s.color === K.ACCENT; }) && s05[1].some(function (s) { return s.color === K.SECOND; }));
const valA = s05[0].filter(function (s) { return s.t === 'text' && /%$/.test(s.s); })[0], valB = s05[1].filter(function (s) { return s.t === 'text' && /%$/.test(s.s); })[0];
check('T05 writes each value with one decimal as the desktop: 95.0% and 99.8%', valA.s === '95.0%' && valB.s === '99.8%', [valA.s, valB.s]);
const needleA = s05[0].filter(function (s) { return s.t === 'line'; })[0], needleB = s05[1].filter(function (s) { return s.t === 'line'; })[0];
check('T05 puts both on the same scale: 95 points straight up, 99.8 almost right', near(needleA.x1, needleA.x0, 0.01) && needleA.y1 > needleA.y0 && needleB.x1 - needleB.x0 > 1.0, [needleA, needleB]);
check('T05 refuses a value off its scale', throws(function () { R.T05({ a: { value: 80, words: ['a'] }, b: { value: 99, words: ['b'] }, scale: [90, 100] }); }));
const s07 = R.T07({ rows: ['50 cm', '5 MIL', '0.50 × 1000 ÷ 5', '100 m'], top: 4 });
check('T07 is one step a row, each row after the first with its arrow', s07.length === 4 && s07[0].length === 1 && s07.slice(1).every(function (s) { return s.length === 2 && s[0].t === 'arrow'; }));
check('T07 rows are 1.25 apart in the chain colours (ACCENT, SECOND, INK, ACCENT)', near(s07[1][1].baseline, 4 - 1.25) && s07.map(function (s) { return s[s.length - 1].color; }).join() === [K.ACCENT, K.SECOND, K.INK, K.ACCENT].join());
const arr = s07[1][0];
check('T07 arrows run from under one baseline to above the next, all equally long', near(arr.y0, 4 - 0.17 - 0.06) && near(arr.y1, 4 - 1.25 + 0.59 + 0.08) && s07.slice(1).every(function (s) { return near(s[0].y0 - s[0].y1, arr.y0 - arr.y1); }));
check('T07 refuses an empty calculation', throws(function () { R.T07({ rows: [], top: 4 }); }));
// 0.41: T08 a formula with its numbers (scr-rarity: "LR+ = 0.90 / 0.05" at 0.2 in INK, "= 18" at -0.75 in ACCENT at 72)
const s08 = R.T08({ formula: 'LR+ = 0.90 / 0.05', result: '= 18', top: 0.2, measure: measure });
check('T08 is two steps: the formula in INK at 56, then the result alone in ACCENT at 72', s08.length === 2 && s08[0].length === 1 && s08[0][0].color === K.INK && s08[0][0].size === 56
  && s08[1].length === 1 && s08[1][0].color === K.ACCENT && s08[1][0].size === 72 && s08[1][0].s === '= 18', s08);
check('T08 puts the result 0.95 under the formula, as scr-rarity (0.2 and -0.75)', near(s08[0][0].baseline, 0.2) && near(s08[1][0].baseline, -0.75), s08.map(function (s) { return s[0].baseline; }));
check('T08 writes "= " before a result that has no "=" or "≈" of its own', R.T08({ formula: 'a = b', result: '18', top: 0 })[1][0].s === '= 18' && R.T08({ formula: 'a = b', result: '≈ 2,500', top: 0 })[1][0].s === '≈ 2,500');
check('T08 writes the Unicode signs: * as ×, ~ as ≈', R.T08({ formula: '499 * 0.3%', result: '~ 1.5', top: 0 }).map(function (s) { return s[0].s; }).join('|') === '499 × 0.3%|≈ 1.5');
const long08 = R.T08({ formula: 'drift = 50 cm × 10 ÷ 100 m', result: '= 5 MIL', top: 4, measure: measure });
check('T08 splits a formula wider than 8.0 at 56 after "=", the rows one row_step apart, the result 0.95 under the last', long08[0].length === 2 && long08[0][0].s === 'drift =' && long08[0][1].s === '50 cm × 10 ÷ 100 m'
  && near(long08[0][1].baseline, 4 - K.rowStep()) && near(long08[1][0].baseline, 4 - K.rowStep() - 0.95), long08);
check('T08 keeps a formula that fits on one row', R.T08({ formula: 'drift = wind × lag', result: '= 5', top: 4, measure: measure })[0].length === 1);
check('T08 refuses an empty formula or result', throws(function () { R.T08({ formula: '', result: '18', top: 0 }); }) && throws(function () { R.T08({ formula: 'a = b', result: ' ', top: 0 }); }));
// 0.42: kit.strike (aimanim/kit.py: corner to corner of the text's middle band, 0.1 past each end, rising 0.24) and
// T11 a common answer vs the truth (scr-meaning: "9 in 10" at x -2 in DIM struck in SICK, "doctors" 0.85 under it;
// "1 in 10" and "truth" at x 2 in ACCENT; two steps)
const said11 = K.text('9 in 10', -2, -2.6, { color: K.DIM }), st = K.strike(said11, measure), bx = K.bounds(said11, measure);
check('kit.strike crosses a text corner to corner of its middle band, 0.1 past each end, in SECOND at 6 unless told', st.t === 'line' && near(st.x0, bx[0] - 0.1) && near(st.x1, bx[2] + 0.1)
  && near(st.y1 - st.y0, 0.24) && near((st.y0 + st.y1) / 2, -2.6 + K.ASCENT / 2) && st.color === K.SECOND && st.width === 6 && st.strikes === said11, st);
check('kit.strike takes its colour and width', K.strike(said11, measure, K.SICK, 8).color === K.SICK && K.strike(said11, measure, K.SICK, 8).width === 8);
const s11 = R.T11({ said: '9 in 10', saidBy: 'doctors', truth: '1 in 10', truthBy: 'truth', top: -2.6, measure: measure });
const txt = function (st, s) { return st.filter(function (x) { return x.t === 'text' && x.s === s; })[0]; };
check('T11 is two steps: the said answer in DIM struck in SICK with who said it under it, then the truth in ACCENT with its label', s11.length === 2
  && txt(s11[0], '9 in 10').color === K.DIM && txt(s11[0], 'doctors').color === K.DIM && s11[0].some(function (x) { return x.t === 'line' && x.color === K.SICK && x.width === 6; })
  && txt(s11[1], '1 in 10').color === K.ACCENT && txt(s11[1], 'truth').color === K.ACCENT, s11);
check('T11 puts the said left at x -2 and the truth right at x 2, each label 0.85 under its answer (scr-meaning -2.6 / -3.45)', txt(s11[0], '9 in 10').x === -2 && txt(s11[1], '1 in 10').x === 2
  && near(txt(s11[0], 'doctors').baseline, -3.45) && near(txt(s11[1], 'truth').baseline, -3.45));
check('T11 moves one thing a step: each side is one group', s11.every(function (st) { return st.every(function (x) { return x.group === st[0].group; }); }) && s11[0][0].group !== s11[1][0].group);
check('T11 leaves out a label not given', R.T11({ said: '9 in 10', truth: '1 in 10', top: 0, measure: measure }).every(function (st) { return st.filter(function (x) { return x.t === 'text'; }).length === 1; }));
check('T11 refuses a missing answer or truth', throws(function () { R.T11({ said: '', truth: '1', top: 0, measure: measure }); }) && throws(function () { R.T11({ said: '9', truth: ' ', top: 0, measure: measure }); }));
// 0.43: T12 a count becomes people (scr-cost: 499 dots in 36 columns, pitch 0.222 x 0.286 from 5.95, dots 0.03, figures
// 0.26 high at the same places; 1.5 lost = one figure in ACCENT, one at half opacity)
const s12 = R.T12({ n: 499, k: 1.5, places: [190, 312], top: 5.95, height: 4.1 });
const fp = K.gridPoints(499, 36, 0.222, -36 * 0.222 / 2, 5.95, 0.286);
check('T12 starts as n dots in the background, in scr-cost\'s grid (36 columns, 0.222 x 0.286, dots 0.03)', s12.background.length === 1 && s12.background[0].t === 'dots' && s12.background[0].points.length === 499
  && near(s12.background[0].r, 0.03) && near(s12.background[0].points[0][0], fp[0][0]) && near(s12.background[0].points[0][1], fp[0][1]) && near(s12.background[0].points[498][1], fp[498][1]), s12.background[0].points.slice(0, 2));
check('T12 step 1 makes every dot a figure 0.26 high at its place, and the dots go (until step 1)', s12.steps.length === 2 && s12.background[0].until === 0
  && s12.steps[0].every(function (x) { return x.t === 'people' && near(x.h, 0.26); }) && s12.steps[0].reduce(function (a, x) { return a + x.points.length; }, 0) === 499, s12.steps[0].map(function (x) { return x.points.length; }));
const whole = s12.steps[1].filter(function (x) { return x.opacity === 1; })[0], half = s12.steps[1].filter(function (x) { return x.opacity === 0.5; })[0];
check('T12 step 2 recolours the people it is about in ACCENT, a fraction of a person at half opacity: 1.5 = one whole, one half', whole.color === K.ACCENT && whole.points.length === 1 && half.color === K.ACCENT && half.points.length === 1
  && near(whole.points[0][0], fp[190][0]) && near(half.points[0][1], fp[312][1]), s12.steps[1]);
check('T12\'s grey figures of those people go when they are recoloured (until step 2)', s12.steps[0].filter(function (x) { return x.until === 1; }).reduce(function (a, x) { return a + x.points.length; }, 0) === 2);
check('T12 with a whole k has no half figure', R.T12({ n: 10, k: 2, places: [3, 7], top: 5, height: 4 }).steps[1].every(function (x) { return x.opacity === 1; }));
const few = R.T12({ n: 10, k: 1, places: [4], top: 5, height: 4 });
check('T12 grows the figures for a few people (at most 4 times the desktop\'s), the row centred', near(few.steps[0][0].h, 0.26 * 4) && near(few.background[0].points[0][0], -9 * 0.222 * 4 / 2 + 0.111 * 4), few.background[0].points[0]);
check('T12 tells how many fit at the desktop\'s size: 499 in 4.1 units, not 1000', R.figures(499, 4.1) && R.figures(499, 4.1).grow === 1 && R.figures(1000, 4.1) === null);
check('T12 refuses more people than fit, or k places that are not k', throws(function () { R.T12({ n: 1000, k: 1, places: [1], top: 5.95, height: 4.1 }); }) && throws(function () { R.T12({ n: 10, k: 1.5, places: [1], top: 5, height: 4 }); }));
// 0.44: T10 a sequence in time (scr-cost's week(): dots 0.09 in ACCENT on a line at x -3.6, DIM at 5, labels at x -3.1
// left-aligned 0.3 under their dot; weeks 12, 15, 17 at 0.41 a week from 1.35)
const s10 = R.T10({ times: [12, 15, 17], labels: ['week 12  flagged', 'week 15  needle', 'week 17  result'], top: 1.35, per: 0.41 });
const dotOf = function (st) { return st.filter(function (x) { return x.t === 'dots'; })[0]; }, labOf = function (st) { return st.filter(function (x) { return x.t === 'text'; })[0]; };
check('T10 is one step an event: a dot in ACCENT at x -3.6, its label left-aligned at x -3.1, 0.3 under the dot (scr-cost)', s10.length === 3 && s10.every(function (st) {
  var d = dotOf(st), l = labOf(st); return d.color === K.ACCENT && near(d.r, 0.09) && near(d.points[0][0], -3.6) && l.align === 'left' && near(l.x, -3.1) && near(l.baseline, d.points[0][1] - 0.3) && l.color === K.INK; }), s10);
check('T10 is to scale: weeks 12, 15, 17 at 0.41 a week from 1.35 are at 1.35, 0.12 and -0.7', s10.map(function (st) { return Math.round(dotOf(st).points[0][1] * 100) / 100; }).join() === '1.35,0.12,-0.7', s10.map(function (st) { return dotOf(st).points[0][1]; }));
check('T10 joins each event to the one before with a DIM line at 5, the first has none', s10[0].every(function (x) { return x.t !== 'line'; }) && s10.slice(1).every(function (st, i) {
  var l = st.filter(function (x) { return x.t === 'line'; })[0]; return l && l.color === K.DIM && l.width === 5 && near(l.x0, -3.6) && near(l.x1, -3.6) && near(l.y0, dotOf(s10[i]).points[0][1]) && near(l.y1, dotOf(st).points[0][1]); }));
check('T10 moves one thing a step (each event one group)', s10.every(function (st) { return st.every(function (x) { return x.group === st[0].group; }); }));
check('T10 chooses its scale so the closest two events are one row_step apart: weeks 12, 15, 17 -> 0.4 a week', near(R.T10({ times: [12, 15, 17], labels: ['a', 'b', 'c'], top: 0 })[1].filter(function (x) { return x.t === 'dots'; })[0].points[0][1], -3 * K.rowStep() / 2));
check('T10 refuses times that do not rise, or labels not one a time', throws(function () { R.T10({ times: [12, 12], labels: ['a', 'b'], top: 0 }); }) && throws(function () { R.T10({ times: [1, 2], labels: ['a'], top: 0 }); }));
check('every recipe step moves at most 3 things (the desktop\'s rule)', [s02, s05, s07, s08, long08, s11, s12.steps, s10].every(function (st) { return st.every(function (x) { return x.length <= 3 || x.every(function (s) { return s.group; }); }); }));

// ---- the page part: draw the two stills, measure one step's frames ----
const chrome = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].find(function (c) {
  return cp.spawnSync('sh', ['-c', 'command -v ' + c]).status === 0; });
if (!chrome) { console.log('kit_test: ' + (checks - fails) + ' of ' + checks + ' checks passed (no Chrome here: page part skipped)'); process.exit(fails ? 1 : 0); }

const root = path.join(__dirname, '..', '..', 'app', 'assets');
const server = http.createServer(function (req, res) {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/blank.html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!DOCTYPE html><html><body></body></html>'); return; }
  const f = path.join(root, u.replace(/\.\./g, ''));
  fs.readFile(f, function (e, b) { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); res.end(b); });
});
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function main() {
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qf-chrome-'));
  const proc = cp.spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise(function (resolve, reject) {
    let buf = ''; const t = setTimeout(function () { reject(new Error('Chrome did not start')); }, 20000);
    proc.stderr.on('data', function (d) { buf += d; const m = /DevTools listening on (ws:\S+)/.exec(buf); if (m) { clearTimeout(t); resolve(m[1]); } });
  });
  const port = new URL(wsUrl).port;
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const ws = new WebSocket(targets.find(function (t) { return t.type === 'page'; }).webSocketDebuggerUrl);
  await new Promise(function (r) { ws.onopen = r; });
  let n = 0; const pending = {};
  ws.onmessage = function (e) { const m = JSON.parse(e.data); if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  function send(method, params) { return new Promise(function (r) { const id = ++n; pending[id] = r; ws.send(JSON.stringify({ id: id, method: method, params: params || {} })); }); }
  async function js(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error('page error: ' + JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails));
    return r.result.result.value;
  }
  await send('Page.enable');
  await send('Page.navigate', { url: base + 'blank.html' }); await sleep(500);
  // One after the other: recipes.js reads QFKit when it loads.
  await js('new Promise(function(ok){var l=["js/core/kit.js","js/core/recipes.js"];(function next(i){if(i===l.length)return ok();var e=document.createElement("script");e.src=l[i];e.onload=function(){next(i+1)};document.body.appendChild(e)})(0)})');

  // The desktop's text widths (its stills, Linux Manim, DejaVu Serif): "healthy pregnancies" at 56 is 956 px of ink.
  const wHP = await js('QFKit.canvasMeasure()("healthy pregnancies", QFKit.fontPx(56))');
  check('a label at 56 is as wide as on the desktop\'s still (956 px, within 2 %)', Math.abs(wHP - 956) / 956 < 0.02, wHP);

  // scr-accuracy: title, gauge A (T05), the population (T02), gauge B; scr-cost: its title, 499 dots (T02, 36 columns),
  // and its sum as a calculation (T07, the desktop's words). Each still is the last step, full size.
  const stills = await js(`(function(){
    var m = QFKit.canvasMeasure(), out = {};
    var g = QFRecipes.T05({ a: { value: 94.99, words: ['screening', 'test'] }, b: { value: 99.8, words: ['always', 'healthy'] }, scale: [90, 100] });
    var pop = QFRecipes.T02({ n: 10000, k: 20, cases: ${JSON.stringify(cases)}, top: 0.5, height: 4.5, dot: 0.02, caseDot: 0.06 });
    var acc = { background: [QFKit.title('95% accurate?', m)], steps: [g[0], pop[0], g[1]] };
    var cost = { background: [QFKit.title('499 false alarms', m)],
      steps: QFRecipes.T02({ n: 499, k: 2, cases: [190, 312], cols: 36, pitch: 0.222, pitchY: 0.286, top: 5.95, height: 4.0, dot: 0.06, caseDot: 0.06, caseColor: QFKit.ACCENT })
        .concat(QFRecipes.T07({ rows: ['499 × 0.3% ≈ 1.5', 'healthy pregnancies', 'lost per 10,000'], top: 1.0, colors: [QFKit.ACCENT, QFKit.ACCENT, QFKit.ACCENT] })) };
    [['acc', acc], ['cost', cost]].forEach(function (e) {
      var c = document.createElement('canvas'); c.width = QFKit.W; c.height = QFKit.H;
      var t0 = performance.now(); QFKit.draw(c.getContext('2d'), e[1], e[1].steps.length - 1, 1); var ms = performance.now() - t0;
      out[e[0]] = { png: c.toDataURL('image/png'), ms: ms, problems: QFKit.problems(e[1], m) };
    });
    return out; })()`);
  const outDir = path.join(__dirname, '..', 'out'); fs.mkdirSync(outDir, { recursive: true });
  ['acc', 'cost'].forEach(function (k) {
    fs.writeFileSync(path.join(outDir, 'kit-' + k + '.png'), Buffer.from(stills[k].png.split(',')[1], 'base64'));
    check('the ' + k + ' still has no frame problems', stills[k].problems.length === 0, stills[k].problems);
  });
  const px = await js(`(async function(){
    var im = new Image(); await new Promise(function (ok) { im.onload = ok; im.src = ${JSON.stringify(stills.acc.png)}; });
    var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d'); g.drawImage(im, 0, 0);
    var d = g.getImageData(0, 0, c.width, c.height).data, hex = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); };
    var want = { sick: hex(QFKit.SICK), accent: hex(QFKit.ACCENT), second: hex(QFKit.SECOND) }, n = { sick: 0, accent: 0, second: 0, low: 0 };
    for (var i = 0; i < d.length; i += 4) {
      Object.keys(want).forEach(function (k) { var w = want[k]; if (Math.abs(d[i] - w[0]) + Math.abs(d[i + 1] - w[1]) + Math.abs(d[i + 2] - w[2]) < 12) n[k]++; });
      if (Math.floor((i / 4) / c.width) > 1440 && (d[i] + d[i + 1] + d[i + 2]) > 3 * 60) n.low++;
    }
    return n; })()`);
  check('the scr-accuracy still shows the cases in SICK, gauge A in ACCENT, gauge B in SECOND', px.sick > 200 && px.accent > 2000 && px.second > 2000, px);
  check('nothing is drawn in the bottom quarter (the captions\' place)', px.low === 0, px);

  // 0.63: the four new shapes as drawn: counted pixels of each colour in its own part of the frame.
  const four = await js(`(function(){
    var K = QFKit, c = document.createElement('canvas'); c.width = K.W; c.height = K.H; var g = c.getContext('2d');
    K.draw(g, { background: [], steps: [[K.box(-4, 0, -2, 1, K.ACCENT), K.path([[-1, 0], [0, 1], [1, 0]], K.SECOND, 1, { fill: true }), K.line(-4, -2, 4, -2, K.SICK, 5, true), K.text('minutes', 3, 1, { turn: true, color: K.INK })]] }, 0, 1);
    var hex = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); };
    function ink(col) { var w = hex(col), d = g.getImageData(0, 0, K.W, K.H).data, n = 0, b = [1e9, 1e9, -1, -1], row = {};
      for (var i = 0; i < d.length; i += 4) if (Math.abs(d[i] - w[0]) + Math.abs(d[i + 1] - w[1]) + Math.abs(d[i + 2] - w[2]) < 12) { var x = i / 4 % K.W, y = Math.floor(i / 4 / K.W); n++; row[x] = 1; b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }
      return { n: n, box: b, cols: Object.keys(row).length }; }
    return { box: ink(K.ACCENT), path: ink(K.SECOND), dash: ink(K.SICK), text: ink(K.INK) }; })()`);
  check('a box is drawn as its rectangle, 240 x 120 pixels', Math.abs(four.box.n - 240 * 120) < 400 && four.box.box[0] === 60, four.box);
  check('a filled path is drawn as its area (a triangle: half its box)', Math.abs(four.path.n - 240 * 120 / 2) < 400, four.path);
  check('a dashed line has gaps: 18 pixels of line, 14 without', four.dash.cols > 960 * 0.5 && four.dash.cols < 960 * 0.63, four.dash);
  check('a turned text is drawn running up: taller than wide, centred on its height', four.text.box[3] - four.text.box[1] > 3 * (four.text.box[2] - four.text.box[0]) && Math.abs((four.text.box[1] + four.text.box[3]) / 2 - 840) < 14, four.text);

  // Way A (plan §4): one step's 1 s fade as 24 frames 1080x1920 PNG. Time and size here (PC, headless Chrome);
  // the emulator's numbers come from the app's own run (smoke).
  const fr = await js(`(function(){
    var m = QFKit.canvasMeasure();
    var g = QFRecipes.T05({ a: { value: 94.99, words: ['screening', 'test'] }, b: { value: 99.8, words: ['always', 'healthy'] }, scale: [90, 100] });
    var pop = QFRecipes.T02({ n: 10000, k: 20, cases: ${JSON.stringify(cases)}, top: 0.5, height: 4.5, dot: 0.02, caseDot: 0.06 });
    return QFKit.measureFrames({ background: [QFKit.title('95% accurate?', m)], steps: [g[0], pop[0], g[1]] }, 1, 24); })()`);
  check('a step\'s fade is 24 frames, the first without the step and the last with it whole', fr.frames === 24 && fr.bytes > 0 && fr.firstDiffers && fr.lastIsStill, fr);
  console.log('kit_test: way A on this PC, the population step: ' + fr.frames + ' frames, ' + fr.bytes + ' B (' + Math.round(fr.bytes / fr.frames) + ' B a frame), ' + Math.round(fr.ms) + ' ms');
  console.log('kit_test: stills tests/out/kit-acc.png (' + Math.round(stills.acc.ms) + ' ms to draw), tests/out/kit-cost.png (' + Math.round(stills.cost.ms) + ' ms)');

  ws.close(); proc.kill(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log('kit_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
}
main().catch(function (e) { console.log('FAIL kit_test page part: ' + e.message); process.exit(1); });
