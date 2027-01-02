// 0.40 tests of js/core/scene.js: Gemini's scene spec (prompts/scene.md) checked by rules before he may accept it --
// the recipe from the closed list, every number from his text or computed by the app, every cue word in his narration
// in order, the frame rules, nothing overlapping, at most 3 things moving a step. Plain node, a stand-in font.
'use strict';
const K = require('../../app/assets/js/core/kit.js');
const Q = require('../../app/assets/js/core/scene.js');
const F = require('../../app/assets/js/core/film.js');
let fails = 0, checks = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
// DejaVu Serif's mean advance is about 0.55 em (as kit_test).
const measure = function (t, px) { return Array.from(t).length * px * 0.55; };
const has = function (list, re) { return list.some(function (p) { return re.test(p); }); };

// ---- numbers as he writes them ----
const v = function (s) { return Q.readings(s).map(function (r) { return r.value; }); };
check('a number with a percent sign is read as the number', JSON.stringify(v('95%')) === '[95]', v('95%'));
check('a decimal comma (Polish) is read as a decimal', JSON.stringify(v('3,5')) === '[3.5]', v('3,5'));
check('a space between thousands (Polish) is read as one number', JSON.stringify(v('10 000')) === '[10000]', v('10 000'));
check('"10,000" may be ten thousand or ten: both readings are kept', v('10,000').indexOf(10000) >= 0 && v('10,000').indexOf(10) >= 0, v('10,000'));
check('"1.250.000" is a million and a quarter', JSON.stringify(v('1.250.000')) === '[1250000]', v('1.250.000'));
check('every number in a text is found', JSON.stringify(Q.numbersOf('Na 10 000 kobiet 20 ma wynik, czyli 0,2%.').map(function (n) { return n.text; })) === JSON.stringify(['10 000', '20', '0,2']), Q.numbersOf('Na 10 000 kobiet 20 ma wynik, czyli 0,2%.'));

// ---- formulas: Gemini names them, the app computes ----
const said = 'Na 10 000 kobiet 20 ma zespół Downa. Test wykrywa 95% z nich, więc to 19 kobiet.';
const c = Q.compute([{ name: 'found', formula: 'percent_of', inputs: ['95', '20'] }, { name: 'missed', formula: 'difference', inputs: ['20', 'found'] }], said);
check('percent_of computes a percent of a number: 95% of 20 = 19', c.values.found === 19 && !c.problems.length, c);
check('a computed number can be the input of a later one: 20 - 19 = 1', c.values.missed === 1, c.values);
check('the other formulas compute as named', Q.FORMULAS.sum([2, 3, 4]) === 9 && Q.FORMULAS.product([2, 3]) === 6 && Q.FORMULAS.ratio([1, 4]) === 0.25 && Q.FORMULAS.percent([20, 10000]) === 0.2);
const c2 = Q.compute([{ name: 'x', formula: 'sqrt', inputs: ['20'] }, { name: 'y', formula: 'sum', inputs: ['20', '7'] }], said);
check('a formula outside the list is named and not computed', has(c2.problems, /"sqrt" is not one of/) && !('x' in c2.values), c2.problems);
check('an input that is neither in his text nor computed before is named', has(c2.problems, /"7" is not in your text/) && !('y' in c2.values), c2.problems);
check('a division by zero is named', has(Q.compute([{ name: 'z', formula: 'ratio', inputs: ['20', '0'] }], 'A 20 and a 0.').problems, /divides by zero/));

// ---- cue words ----
check('cue words found in his narration, in order, pass', Q.cueProblems(['kobiet', 'test wykrywa'], said).length === 0);
check('a cue word not in his narration is named with its step', has(Q.cueProblems(['kobiet', 'mężczyzn'], said), /^Step 2: "mężczyzn" is not in your text/), Q.cueProblems(['kobiet', 'mężczyzn'], said));
check('cue words out of his order are named', has(Q.cueProblems(['test', 'zespół'], said), /^Step 2: "zespół" .*after/), Q.cueProblems(['test', 'zespół'], said));
check('a cue matches whole words, ignoring case and punctuation', Q.cueProblems(['downa'], said).length === 0 && Q.cueProblems(['dow'], said).length === 1);
check('an empty cue is named', has(Q.cueProblems([' '], said), /no cue word/));

// ---- T02: a share "k of n" ----
const t02 = { idea: 'Only 20 of 10,000 women have it.', recipe: 'T02', title: 'Zespół Downa', n: '10 000', k: '20', label: '20 na 10 000', spread: true,
  numbers: [], steps: [{ cue: 'kobiet', show: 'all the women, the 20 in red' }] };
const p02 = Q.proposal(t02, said, measure);
check('a good T02 spec has no problems', p02.problems.length === 0, p02.problems);
check('its slide keeps the idea, the recipe, the resolved numbers and the cue words', p02.slide.kind === 'scene' && p02.slide.recipe === 'T02' && p02.slide.params.n === 10000 && p02.slide.params.k === 20 && JSON.stringify(p02.slide.cues) === '["kobiet"]', p02.slide);
check('T02 draws all n dots, the k cases in SICK, spread among them', p02.scene.steps[0][0].points.length === 9980 && p02.scene.steps[0][1].points.length === 20 && p02.scene.steps[0][1].color === K.SICK
  && (function (ys) { return Math.max.apply(null, ys) - Math.min.apply(null, ys) > 4; })(p02.scene.steps[0][1].points.map(function (q) { return q[1]; })), p02.scene.steps[0][1].points.slice(0, 3));
check('the cases are spread the same way every time (a fixed seed), so a kept slide draws the same', JSON.stringify(Q.proposal(t02, said, measure).scene) === JSON.stringify(p02.scene));
check('the title is in the background, at TITLE_FONT or smaller, under TOP', p02.scene.background[0].t === 'text' && p02.scene.background[0].size <= 80);
// 0.45, live Gemini 2026-12-22: "19 of 518", cases not spread, was closed by "dots runs past the side (-4.17 .. 3.41)":
// over 400 dots a case is drawn a pitch wide, so a case in the first or last column stuck out of the frame.
const said518 = 'Out of 518 positive results, only 19 are actually correct.';
[false, true].forEach(function (sp) {
  const p518 = Q.proposal({ recipe: 'T02', idea: 'x', n: '518', k: '19', label: '19 of 518 are ill', spread: sp, numbers: [], steps: [{ cue: '518', show: '' }] }, said518, measure);
  check('T02 with 518 dots and big case dots stays inside the frame (spread ' + sp + ')', p518.problems.length === 0, p518.problems);
});
check('T02 with k over n is named', has(Q.proposal(Object.assign({}, t02, { n: '20', k: '10 000' }), said, measure).problems, /k .* more than n/));
check('T02 with more than 10,000 dots is named (one dot a person, the kit draws at most 10,000)', has(Q.proposal(Object.assign({}, t02, { n: '20000' }), 'Na 20000 kobiet 20 ma.', measure).problems, /at most 10,000/));
// 0.51, his yes: a slide may use numbers from the whole script, not only its own section; cue words stay its own.
const ownSec = 'Each of them spends 20 euros a week.', script = 'A shop gives a free coffee to 10 000 people.\n' + ownSec;
check('a number said in another section of the script may stand on the slide (his yes, 0.51)', Q.proposal(Object.assign({}, t02, { steps: [{ cue: 'spends' }] , label: '' }), ownSec, measure, script).problems.length === 0, Q.proposal(Object.assign({}, t02, { steps: [{ cue: 'spends' }], label: '' }), ownSec, measure, script).problems);
check('a number in no section of the script is still named', has(Q.proposal(Object.assign({}, t02, { n: '5000', steps: [{ cue: 'spends' }], label: '' }), ownSec, measure, script).problems, /"5000" is not in your text/));
check('a cue word from another section is still named: the step must come on words of its own section', has(Q.proposal(Object.assign({}, t02, { steps: [{ cue: 'coffee' }], label: '' }), ownSec, measure, script).problems, /"coffee" is not in your text/));
check('a formula may take its inputs from another section', Q.compute([{ name: 'w', formula: 'product', inputs: ['10 000', '20'] }], ownSec, script).values.w === 200000);
check('T02 with n not in his text is named', has(Q.proposal(Object.assign({}, t02, { n: '5000' }), said, measure).problems, /"5000" is not in your text/));
check('a number in a label that is neither his nor computed is named', has(Q.proposal(Object.assign({}, t02, { label: '20 kobiet na 12 000' }), said, measure).problems, /"12 000" on the slide is not in your text/));
const t02c = Object.assign({}, t02, { label: '19 wykrytych', numbers: [{ name: 'found', formula: 'percent_of', inputs: ['95', '20'] }] });
check('a computed number may stand on the slide', Q.proposal(t02c, said, measure).problems.length === 0, Q.proposal(t02c, said, measure).problems);
check('a wrong count of steps for the recipe is named', has(Q.proposal({ idea: 'x', recipe: 'T25', things: [{ thing: 'sun', label: 'mild day' }, { thing: 'warning', label: 'hard frost' }], numbers: [], steps: [{ cue: 'mild' }] }, 'On a mild day, not in hard frost.', measure).problems, /T25 has 2 steps, the answer 1/));
check('a cue word problem stops the spec', has(Q.proposal(Object.assign({}, t02, { steps: [{ cue: 'mężczyzn' }] }), said, measure).problems, /"mężczyzn" is not in your text/));

// ---- T05: two values on one scale ----
const said5 = 'Test ma 95% trafności. Ale zgadywanie, że każda jest zdrowa, ma 99,8%.';
const t05 = { idea: 'Guessing "healthy" beats the test.', recipe: 'T05', title: '', a_value: '95', a_words: ['test'], b_value: '99,8', b_words: ['zawsze', 'zdrowa'],
  scale_low: '90', scale_high: '100', unit: '%', numbers: [], steps: [{ cue: 'test', show: 'the test' }, { cue: 'zgadywanie', show: 'the guess' }] };
const p05 = Q.proposal(t05, said5, measure);
check('a good T05 spec has no problems (the scale ends are not checked against his text)', p05.problems.length === 0, p05.problems);
check('T05 is two steps, values from his text', p05.scene.steps.length === 2 && p05.slide.params.a.value === 95 && p05.slide.params.b.value === 99.8, p05.slide.params);
check('T05 shows one decimal when a value has one, as the desktop: 95.0% and 99.8%', p05.scene.steps[0].some(function (s) { return s.s === '95.0%'; }) && p05.scene.steps[1].some(function (s) { return s.s === '99.8%'; }));
check('T05 with a value off its scale is named', has(Q.proposal(Object.assign({}, t05, { scale_low: '96' }), said5, measure).problems, /off the scale/));
check('a dial label of one word too wide for its side is named (wrapping cannot split a word)', has(Q.proposal(Object.assign({}, t05, { a_words: ['niezawodności'] }), said5, measure).problems, /overlap|past the side/), Q.proposal(Object.assign({}, t05, { a_words: ['niezawodności'] }), said5, measure).problems);
// 0.52 (his "Do the right thing" on the wrap question): a label of several words wraps onto lines instead of running off.
const p05w = Q.proposal(Object.assign({}, t05, { a_words: ['more likely'] }), said5, measure);
check('a dial label of two words too wide for its side is wrapped onto two lines, not run off the side', p05w.problems.length === 0 && p05w.scene.steps[0].some(function (x) { return x.s === 'more'; }) && p05w.scene.steps[0].some(function (x) { return x.s === 'likely'; }), p05w.problems);
check('a dial label that fits stays on one line', p05.scene.steps[0].some(function (x) { return x.s === 'test'; }));

// ---- T07: a calculation in steps ----
const said7 = 'Mamy 1000 osób. 95% z nich to 950. Zostaje 50.';
const t07 = { idea: 'Of 1000 people, 950 test right.', recipe: 'T07', title: '', rows: ['1000 osób', '95% z nich', '950', 'zostaje 50'], numbers: [],
  steps: [{ cue: 'mamy' }, { cue: '95' }, { cue: 'to' }, { cue: 'zostaje' }] };
const p07 = Q.proposal(t07, said7, measure);
check('a good T07 spec has no problems', p07.problems.length === 0, p07.problems);
check('T07 is one step a row', p07.scene.steps.length === 4 && p07.slide.params.rows.length === 4);
const rows9 = ['1000', '1000', '1000', '1000', '1000', '1000', '1000', '1000', '1000', '1000'];   // 10 rows: the 10th at -5.05
check('T07 with rows running into the bottom quarter is named', has(Q.proposal(Object.assign({}, t07, { rows: rows9, steps: rows9.map(function () { return { cue: 'mamy' }; }) }), said7, measure).problems, /bottom quarter/));
check('a row wider than the frame is named', has(Q.proposal(Object.assign({}, t07, { rows: ['1000 osób i jeszcze bardzo długi opis', '950', '50', '1000'] }), said7, measure).problems, /past the side/));

// ---- 0.41 T08: a formula with its numbers ----
const said8 = 'The ratio is 0.90 over 0.05. That makes a positive result eighteen times more likely.';
const t08 = { idea: 'A positive is 18 times more likely in the sick.', recipe: 'T08', title: '', formula: 'LR+ = 0.90 / 0.05', result: 'lr',
  numbers: [{ name: 'lr', formula: 'ratio', inputs: ['0.90', '0.05'] }], steps: [{ cue: 'ratio', show: 'the formula' }, { cue: 'makes', show: 'the result' }] };
const p08 = Q.proposal(t08, said8, measure);
check('a good T08 spec has no problems: the result is computed by the app (0.90 / 0.05 = 18)', p08.problems.length === 0, p08.problems);
check('T08 writes the computed result as a number, after "= ", in ACCENT at 72 on its own row', p08.scene.steps.length === 2 && p08.scene.steps[1][0].s === '= 18' && p08.scene.steps[1][0].size === 72 && p08.scene.steps[1][0].color === K.ACCENT, p08.scene.steps[1]);
check('T08 starts at the top of the picture (6.2, or 4.9 under a title), as T07', p08.scene.steps[0][0].baseline === 6.2 && Q.proposal(Object.assign({}, t08, { title: 'Ratio' }), said8, measure).scene.steps[0][0].baseline === 4.9);
check('T08 keeps its formula and result in the slide', p08.slide.params.formula === 'LR+ = 0.90 / 0.05' && p08.slide.params.result === '18', p08.slide.params);
check('a T08 result that is neither his nor computed is named', has(Q.proposal(Object.assign({}, t08, { result: '20' }), said8, measure).problems, /"20" on the slide is not in your text/), Q.proposal(Object.assign({}, t08, { result: '20' }), said8, measure).problems);
check('a number in the formula that is neither his nor computed is named', has(Q.proposal(Object.assign({}, t08, { formula: 'LR+ = 0.95 / 0.05' }), said8, measure).problems, /"0.95" on the slide/));
check('T08 without a formula or a result is named', has(Q.proposal(Object.assign({}, t08, { formula: ' ' }), said8, measure).problems, /T08 needs a formula and a result/));
check('T08 has 2 steps: a third cue is named', has(Q.proposal(Object.assign({}, t08, { steps: t08.steps.concat([{ cue: 'likely' }]) }), said8, measure).problems, /T08 has 2 steps, the answer 3/));
check('a T08 formula too wide even after its split at "=" is named', has(Q.proposal(Object.assign({}, t08, { formula: 'LR+ = 0.90 / 0.05 and then a very long tail of words' }), said8, measure).problems, /past the side/));

// ---- 0.42 T11: a common answer vs the truth ----
const said11 = 'Zapytani lekarze mówią 9 na 10. Prawda to 1 na 10.';
const t11 = { idea: 'Doctors say 9 in 10, the truth is 1 in 10.', recipe: 'T11', title: '', said: '9 na 10', said_by: 'lekarze', truth: '1 na 10', truth_by: 'prawda',
  numbers: [], steps: [{ cue: 'lekarze', show: 'their answer, struck' }, { cue: 'prawda', show: 'the truth' }] };
const p11 = Q.proposal(t11, said11, measure);
check('a good T11 spec has no problems', p11.problems.length === 0, p11.problems);
check('T11 is two steps: the said answer struck in SICK on the left, the truth in ACCENT on the right', p11.scene.steps.length === 2 && p11.scene.steps[0].some(function (s) { return s.t === 'line' && s.color === K.SICK; })
  && p11.scene.steps[0][0].x === -2 && p11.scene.steps[1][0].x === 2 && p11.scene.steps[1][0].color === K.ACCENT, p11.scene.steps);
check('T11 starts at the top of the picture (6.2, or 4.9 under a title), as T07', p11.scene.steps[0][0].baseline === 6.2 && Q.proposal(Object.assign({}, t11, { title: 'Pytanie' }), said11, measure).scene.steps[0][0].baseline === 4.9);
check('T11 keeps the four texts in the slide', JSON.stringify(p11.slide.params) === JSON.stringify({ said: '9 na 10', saidBy: 'lekarze', truth: '1 na 10', truthBy: 'prawda' }), p11.slide.params);
check('a number in the said answer that is not his is named', has(Q.proposal(Object.assign({}, t11, { said: '8 na 10' }), said11, measure).problems, /"8" on the slide/));
check('T11 without the said answer or the truth is named', has(Q.proposal(Object.assign({}, t11, { truth: '' }), said11, measure).problems, /T11 needs what is said and the truth/));
check('T11 has 2 steps: one cue is named', has(Q.proposal(Object.assign({}, t11, { steps: [{ cue: 'lekarze' }] }), said11, measure).problems, /T11 has 2 steps, the answer 1/));
check('a T11 label of one word too wide for its side is named (wrapping cannot split a word)', has(Q.proposal(Object.assign({}, t11, { said_by: 'najczęściej' }), said11, measure).problems, /overlap|past the side/));
const p11w = Q.proposal(Object.assign({}, t11, { truth_by: 'more likely' }), said11, measure);
check('a T11 label of two words too wide for its side is wrapped onto two lines, not run off the side', p11w.problems.length === 0 && p11w.scene.steps[1].some(function (x) { return x.s === 'more'; }) && p11w.scene.steps[1].some(function (x) { return x.s === 'likely'; }), p11w.problems);
const p11s = Q.proposal(Object.assign({}, t11, { said: 'mówią 9 na 10' }), said11, measure);
check('a wrapped said answer is struck through on every line', p11s.problems.length === 0 && p11s.scene.steps[0].filter(function (x) { return x.t === 'line' && x.color === K.SICK; }).length === p11s.scene.steps[0].filter(function (x) { return x.t === 'text' && x.color === K.DIM && x.strikes !== false && /mówią|9|10/.test(x.s); }).length && p11s.scene.steps[0].filter(function (x) { return x.t === 'line'; }).length >= 2, p11s.problems.concat(p11s.scene ? p11s.scene.steps[0].map(function (x) { return x.t + ':' + (x.s || ''); }) : []));

// ---- 0.43 T12: a count becomes people ----
const said12 = 'Fałszywy alarm dostaje 499 matek. Igła zabiera 0,3% ciąż, czyli 1,5 zdrowej ciąży.';
const t12 = { idea: '499 false alarms cost 1.5 healthy pregnancies.', recipe: 'T12', title: '499 alarmów', n: '499', k: 'lost', label: '1,5 zdrowej ciąży',
  numbers: [{ name: 'lost', formula: 'percent_of', inputs: ['0,3', '499'] }], steps: [{ cue: 'matek', show: 'the dots become mothers' }, { cue: 'igła', show: 'one and a half in amber' }] };
const p12 = Q.proposal(t12, said12, measure);
check('a good T12 spec has no problems: k may be computed and need not be whole (0.3% of 499 = 1.497)', p12.problems.length === 0, p12.problems);
check('T12 is two steps after its dots: the figures, then one whole and one half figure in ACCENT with the label', p12.scene.steps.length === 2 && p12.scene.background.some(function (x) { return x.t === 'dots' && x.points.length === 499; })
  && p12.scene.steps[1].filter(function (x) { return x.t === 'people' && x.color === K.ACCENT; }).map(function (x) { return x.opacity + ':' + x.points.length; }).join() === '1:1,0.5:1'
  && p12.scene.steps[1].some(function (x) { return x.t === 'text' && x.s === '1,5 zdrowej ciąży' && x.color === K.ACCENT; }), p12.scene.steps[1]);
check('T12 picks its people by the fixed seed, so a kept slide draws the same', JSON.stringify(Q.proposal(t12, said12, measure).scene) === JSON.stringify(p12.scene));
check('T12 keeps n, k and the label in the slide', p12.slide.params.n === 499 && p12.slide.params.k === 1.497 && p12.slide.params.label === '1,5 zdrowej ciąży', p12.slide.params);
check('T12 with n not whole, or k over n, is named', has(Q.proposal(Object.assign({}, t12, { n: '0,3' }), said12, measure).problems, /n is a whole number of people|k .* more than n/) && has(Q.proposal(Object.assign({}, t12, { n: '1,5', k: '499' }), said12, measure).problems, /n is a whole number|more than n/));
check('T12 with more people than fit as figures is named', has(Q.proposal(Object.assign({}, t12, { n: '10 000', numbers: [] , k: '499'}), 'Na 10 000 matek 499.', measure).problems, /at most \d+ people as figures/), Q.proposal(Object.assign({}, t12, { n: '10 000', numbers: [], k: '499' }), 'Na 10 000 matek 499.', measure).problems);
check('T12 has 2 steps: three cues are named', has(Q.proposal(Object.assign({}, t12, { steps: t12.steps.concat([{ cue: 'ciąży' }]) }), said12, measure).problems, /T12 has 2 steps, the answer 3/));

// ---- 0.44 T10: a sequence in time ----
const said10 = 'W 12 tygodniu wynik jest pozytywny. W 15 tygodniu igła. Wynik przychodzi w 17 tygodniu.';
const t10 = { idea: 'Five weeks of waiting.', recipe: 'T10', title: 'Czekanie', times: ['12', '15', '17'], labels: ['tydz. 12  alarm', 'tydz. 15  igła', 'tydz. 17  wynik'],
  numbers: [], steps: [{ cue: 'pozytywny' }, { cue: 'igła' }, { cue: 'przychodzi' }] };
const p10 = Q.proposal(t10, said10, measure);
check('a good T10 spec has no problems', p10.problems.length === 0, p10.problems);
check('T10 is one step an event, to scale (0.4 a week: the closest two one row_step apart)', p10.scene.steps.length === 3 && (function (y) { return Math.abs((y[0] - y[1]) / 3 - 0.4) < 1e-9 && Math.abs((y[1] - y[2]) / 2 - 0.4) < 1e-9; })(p10.scene.steps.map(function (st) { return st.filter(function (x) { return x.t === 'dots'; })[0].points[0][1]; })));
check('T10\'s first label stands at the top of the picture (6.2, or 4.9 under a title), as T07', p10.scene.steps[0].filter(function (x) { return x.t === 'text'; })[0].baseline === 4.9);
check('T10 keeps the times as numbers and the labels in the slide', JSON.stringify(p10.slide.params) === JSON.stringify({ times: [12, 15, 17], labels: t10.labels }), p10.slide.params);
check('T10 times that do not rise are named', has(Q.proposal(Object.assign({}, t10, { times: ['15', '12', '17'] }), said10, measure).problems, /times must rise/));
check('a T10 time not in his text is named', has(Q.proposal(Object.assign({}, t10, { times: ['12', '16', '17'] }), said10, measure).problems, /"16" is not in your text/));
check('T10 with not one label a time is named', has(Q.proposal(Object.assign({}, t10, { labels: t10.labels.slice(0, 2) }), said10, measure).problems, /one label a time/));
check('T10 events so far apart in time that the scale runs into the bottom quarter are named', has(Q.proposal(Object.assign({}, t10, { times: ['1', '2', '30'], labels: ['a', 'b', 'c'], steps: [{ cue: 'w' }, { cue: 'i' }, { cue: 'i' }] }), 'W 1 i 2 i 30 i.', measure).problems, /bottom quarter/));
check('T10 has a step an event: a missing cue is named', has(Q.proposal(Object.assign({}, t10, { steps: t10.steps.slice(0, 2) }), said10, measure).problems, /T10 has 3 steps, the answer 2/));

// ---- the recipe itself ----
const none = Q.proposal({ idea: '', recipe: 'none', steps: [] }, said, measure);
check('"none" means no picture: named, and no slide to accept', none.slide === null && has(none.problems, /no picture/), none);
check('a recipe outside the list is named', has(Q.proposal(Object.assign({}, t02, { recipe: 'T99' }), said, measure).problems, /"T99" is not one of/));
check('a scene with more than 3 things moving in one step is named', has(Q.moving({ background: [], steps: [[K.text('a', 0, 0), K.text('b', 0, 1), K.text('c', 0, 2), K.text('d', 0, 3)]] }), /4 things move/));
check('shapes of one group move as one thing', Q.moving({ background: [], steps: [[{ t: 'line', group: 'g' }, { t: 'arc', group: 'g' }, { t: 'text', group: 'g' }]] }).length === 0);

// ---- the slide in the film (film.js) ----
const film = F.fromText('Scena', null, 'Wstęp.\n\n' + said + '\n\nKoniec.', { intro: true, outro: true });
F.setSlide(film, 1, p02.slide);
const kept = film.sections[1].slide;
check('the film keeps a scene slide as it was accepted', kept.kind === 'scene' && kept.recipe === 'T02' && kept.params.n === 10000 && kept.cues[0] === 'kobiet' && kept.idea === t02.idea, kept);
F.setSlide(film, 1, p08.slide);
check('the film keeps a T08 scene slide (0.41) and builds the same picture again', film.sections[1].slide.recipe === 'T08' && JSON.stringify(Q.build(film.sections[1].slide, measure)) === JSON.stringify(p08.scene));
F.setSlide(film, 1, p02.slide);
F.setSlide(film, 1, p11.slide);
check('the film keeps a T11 scene slide (0.42)', film.sections[1].slide.recipe === 'T11' && JSON.stringify(Q.build(film.sections[1].slide, measure)) === JSON.stringify(p11.scene));
F.setSlide(film, 1, p02.slide);
F.setSlide(film, 1, p12.slide);
check('the film keeps a T12 scene slide (0.43)', film.sections[1].slide.recipe === 'T12' && JSON.stringify(Q.build(film.sections[1].slide, measure)) === JSON.stringify(p12.scene));
F.setSlide(film, 1, p02.slide);
F.setSlide(film, 1, p10.slide);
check('the film keeps a T10 scene slide (0.44)', film.sections[1].slide.recipe === 'T10' && JSON.stringify(Q.build(film.sections[1].slide, measure)) === JSON.stringify(p10.scene));
F.setSlide(film, 1, p02.slide);
check('a kept scene builds the same picture again', JSON.stringify(Q.build(kept, measure)) === JSON.stringify(p02.scene));
check('a kept scene has no problems for the film', F.slideProblems(kept).length === 0, F.slideProblems(kept));
check('a scene without cue words is named for the film', has(F.slideProblems({ kind: 'scene', idea: '', recipe: 'T02', title: '', params: {}, cues: [], shows: [] }), /no steps/));
check('a scene with an unknown recipe is refused by the film', (function () { try { F.setSlide(film, 1, { kind: 'scene', recipe: 'T99', cues: ['a'] }); return false; } catch (e) { return true; } })());
check('the film checks its picture again before drawing: a frame fault in a kept scene is named', has(Q.check(Object.assign({}, kept, { title: 'Bardzo bardzo długi tytuł który nie mieści się nigdzie' }), measure), /past the side/));

// ---- 0.56: a false slide is refused (his ask, after "1 / 1,024 = 1,024" could be accepted live) ----
const tr = function (formula, result) { return Q.untrue({ recipe: 'T08', params: { formula: formula, result: result } }); };
const saidCoin = 'The chance is one half times itself ten times, one in 1,024.';
const pCoin = Q.proposal({ recipe: 'T08', idea: 'x', formula: '1 / 1,024', result: '1,024', steps: [{ cue: 'times' }, { cue: '1,024' }] }, saidCoin, measure, 'The next toss is 1 of 2.');
check('"1 / 1,024 = 1,024" cannot be accepted, and the reason gives what the formula really makes', has(pCoin.problems, /"1 \/ 1,024" makes 0\.000977, not 1,024/), pCoin.problems);
const falseOnes = [['300 × 4', '1,300'], ['0.90 / 0.05', '1.8'], ['62,400 / 500', '100'], ['20 / 10,000', '0.2'], ['1 / 1,024', '0'], ['5 % of 1,200', '600'], ['LR+ = 0,90 / 0,05', '19'], ['2 × (3 + 4)', '10'], ['0.5^10', '0.5'], ['1 / 2', '2 / 1']];
check('a formula with a result it does not make is refused', falseOnes.every(function (x) { return tr(x[0], x[1]).length === 1; }), falseOnes.filter(function (x) { return tr(x[0], x[1]).length !== 1; }));
const trueOnes = [['300 × 4', '1,200'], ['300 * 4', '= 1200'], ['LR+ = 0.90 / 0.05', '18'], ['LR+ = 0,90 / 0,05', '18'], ['62,400 / 500', '124.8'], ['62,400 / 500', '≈ 125'], ['62,400 / 500', '≈ 100'], ['499 × 0.3 %', '1.5'], ['5 % of 1,200', '60 alarms'],
  ['20 / 10,000', '0.2 %'], ['1 / 1,024', '1 in 1,024'], ['2 / 3', '0.67'], ['0.5^2', '25 %'], ['10 000 − 20', '9 980'], ['0,3 % z 1 000', '3'], ['1/2 × 1/2', '1/4'], ['200 € × 45', '9,000 €']];
check('a true formula stays open: rounding, ≈, %, units, his decimal comma', trueOnes.every(function (x) { return !tr(x[0], x[1]).length; }), trueOnes.filter(function (x) { return tr(x[0], x[1]).length; }).map(function (x) { return tr(x[0], x[1]); }));
check('a formula in words or units that cannot be worked out is not judged', !tr('drift = wind × lag', '5').length && !tr('50 cm × 10 ÷ 100 m', '5 MIL').length && !tr('a = b', '18').length);
check('a formula that already holds its result is refused (the app would write it twice)', has(tr('300 × 4 = 1,200', '1,200'), /already holds its result/) && has(tr('Cost = 500', '500'), /already holds its result/));
check('two dials with the same value are refused: there is nothing to compare', has(Q.proposal(Object.assign({}, t05, { a_value: '95', b_value: '95' }), said5, measure).problems, /Both dials show 95/));
check('a common answer that equals the truth is refused', has(Q.untrue({ recipe: 'T11', params: { said: '1 in 10', truth: '1 in 10 ' } }), /same/) && !Q.untrue({ recipe: 'T11', params: { said: '9 in 10', truth: '1 in 10' } }).length);
check('a false row of a calculation is refused, a true one stays', has(Q.untrue({ recipe: 'T07', params: { rows: ['300 people', '300 × 4 = 1,300'] } }), /makes 1200, not 1,300/) && !Q.untrue({ recipe: 'T07', params: { rows: ['300 people', '300 × 4 = 1,200', 'Mon  2 km'] } }).length);
check('a false slide he accepted before 0.56 is refused when the film draws it', has(Q.check({ kind: 'scene', recipe: 'T08', title: '', params: { formula: '1 / 1,024', result: '1,024' } }, measure), /not 1,024/));

// ---- 0.55: the prompt's own patterns (prompts/scene.md): what Gemini copies must itself pass every rule ----
const md = require('fs').readFileSync(require('path').join(__dirname, '../../prompts/scene.md'), 'utf8');
const shown = {}, re = /SCRIPT\n([\s\S]*?)\n\nANSWER\n(\{.*\})/g;
for (let m; (m = re.exec(md));) {
  const spec = JSON.parse(m[2]), own = new RegExp('^\\[' + spec.id + '\\] (.*)$', 'm').exec(m[1])[1], pr = Q.proposal(spec, own, measure, m[1].replace(/^\[\d+\] /gm, ''));
  shown[spec.recipe] = (shown[spec.recipe] || 0) + 1;
  if (spec.recipe === 'none') check('the prompt\'s "none" pattern says why and has no steps', !!spec.why && spec.steps.length === 0, spec);
  else check('the prompt\'s pattern ' + spec.recipe + ' "' + spec.idea + '" is accepted by the app\'s own rules', !pr.problems.length, pr.problems);
}
check('the prompt shows a pattern of every recipe Gemini may take, and of none', Q.RECIPE_NAMES.concat('none').every(function (r) { return shown[r]; }), shown);

// ---- 0.63: the library's pictures (js/core/library.js): four plots as recipes P01-P04, filled by hand, so without cue words ----
const N63 = function (l, v) { return { label: l, value: v, text: String(v) }; };
const bars63 = { kind: 'scene', recipe: 'P01', title: 'Points for a post', params: { rows: [N63('like', 1), N63('emoji', 5), N63('comment', 30)], mark: 2 }, cues: [], shows: [] };
check('a plot of the library is built and checked like a recipe', Q.build(bars63, measure).steps.length === 3 && Q.check(bars63, measure).length === 0, Q.check(bars63, measure));
check('a plot that cannot be drawn says why, in words', /Bars start at 0/.test(Q.check(Object.assign({}, bars63, { params: { rows: [N63('a', -1), N63('b', 2)], mark: 1 } }), measure).join()));
check('Gemini cannot choose a plot of the library: it has no pattern for it yet', Q.RECIPE_NAMES.every(function (r) { return /^T/.test(r); }) && /not one of/.test(Q.proposal({ recipe: 'P01' }, 'x', measure).problems.join()));
const long63 = { kind: 'scene', recipe: 'T02', title: 'How many of us have it now', params: { n: 1000, k: 20, label: '20 of 1,000\nwomen are ill' }, cues: ['x'], shows: [] };
check('a title of two lines and a label of two lines leave room for the picture', Q.check(long63, measure).length === 0 && Q.build(long63, measure).background.length === 2, Q.check(long63, measure));

// pieces: his text cut where each step's name or number is said; the pieces together are his text, in order
const joined = function (p) { return p.join(' ').replace(/\s+/g, ' '); }, clean = function (t) { return t.replace(/\s+/g, ' ').trim(); };
const said1 = 'A like gives you 1 point. An emoji gives 5, and a comment gives thirty points.';
const p1 = Q.pieces(said1, [['like', '1'], ['emoji', '5'], ['comment', '30']]);
check('each step waits for its name in his own words', p1.length === 3 && /^emoji/.test(p1[1]) && /^comment/.test(p1[2]) && joined(p1) === clean(said1), p1);
const p2 = Q.pieces('You get 30 points for a comment and only 5 for an emoji.', [['comment', '30'], ['emoji', '5']]);
check('a number said just before its name starts the step', /^5 for an emoji/.test(p2[1]), p2);
const p3 = Q.pieces('Nothing here names them but there are many words to share out evenly.', [['aaa', '1'], ['bbb', '2'], ['ccc', '3']]);
check('steps he does not name share his words evenly', p3.length === 3 && p3.every(function (x) { return x.split(' ').length >= 3; }) && joined(p3) === clean('Nothing here names them but there are many words to share out evenly.'), p3);
const p4 = Q.pieces('In 2019 it was 12 percent, then came 2020 and 2021, and in 2024 it is 31 percent.', [['2019', '12%'], ['2024', '31%']]);
check('a year is found as a number', /^2024 it is 31/.test(p4[1]), p4);
check('fewer words than steps: the names themselves', JSON.stringify(Q.pieces('Look here', [['like', '1'], ['emoji', '5'], ['comment', '30']])) === '["like","emoji","comment"]');
check('Polish words are found with their endings', /^kobiety|^kobiet/.test(Q.pieces('Mężczyźni chorują rzadko, a kobiety trzy razy częściej.', [['mężczyzna', '1'], ['kobieta', '3']])[1]), Q.pieces('Mężczyźni chorują rzadko, a kobiety trzy razy częściej.', [['mężczyzna', '1'], ['kobieta', '3']]));
check('no piece is empty, whatever the order he says things in', Q.pieces('comment emoji like', [['like'], ['emoji'], ['comment']]).every(function (x) { return x; }) && Q.pieces('one two three four five', [['five'], ['four'], ['three'], ['two'], ['one']]).join('|') === 'one|two|three|four|five', Q.pieces('comment emoji like', [['like'], ['emoji'], ['comment']]));
check('what a step says is told for the recipes too', JSON.stringify(Q.stepWords({ recipe: 'T08', params: { formula: '499 × 0.3%', result: '1.5' } })) === '[["499 × 0.3%"],["1.5"]]' && Q.stepWords({ recipe: 'T05', params: { a: { value: 95, words: ['test'] }, b: { value: 99, words: ['always healthy'] } } })[1].join() === 'always healthy,99');

// ---- 0.63: a formula he types: a comma and three digits are thousands, as everywhere he types a number ----
check('a typed formula has one result', Q.result('499 × 0.3%') === 1.497 && Q.result('1,200 / 4') === 300 && Q.result('(2 + 3) * 4') === 20 && Q.result('1 / 1,024') === 1 / 1024 && Q.result('0,5 * 3') === 1.5, [Q.result('499 × 0.3%'), Q.result('1,200 / 4'), Q.result('0,5 * 3')]);
check('a formula with words has none', Q.result('speed × time') === null && Q.result('') === null && Q.result('5 /') === null);
check('its result is written short, with ≈ when it is rounded', Q.writeResult(1.497) === '≈ 1.5' && Q.writeResult(300) === '300' && Q.writeResult(1 / 1024) === '≈ 0.000977' && Q.writeResult(1234567) === '1,234,567' && Q.writeResult(12.25) === '12.25' && Q.writeResult(-0.5) === '-0.5', [Q.writeResult(1.497), Q.writeResult(1 / 1024), Q.writeResult(1234567)]);
[['499 × 0.3%'], ['1 / 1,024'], ['7 / 3'], ['2 ^ 40'], ['22 / 7 * 1000']].forEach(function (f) { const r = Q.writeResult(Q.result(f[0])); check('the app\'s own result of ' + f[0] + ' passes its own truth check', Q.untrue({ recipe: 'T08', params: { formula: f[0], result: r } }).length === 0, r); });

// ---- 0.76: a share says what it is; the clock goes past midnight (texts made up) ----
const snow = 'Snow falls at 8 p.m. A third of it is still on the road at 6 a.m.', clk = { idea: 'x', recipe: 'T10', times: ['8 p.m.', '6 a.m.'], labels: ['8 p.m. snow falls', 'a third stays'], numbers: [], steps: [{ cue: 'falls' }, { cue: 'third' }] };
const pc = Q.proposal(clk, snow, measure);
check('6 a.m. after 8 p.m. is the next day', pc.problems.length === 0 && JSON.stringify(pc.slide.params.times) === '[20,30]', [pc.problems, pc.slide && pc.slide.params]);
check('each time stands over its words', JSON.stringify(pc.slide.params.labels) === '["8 p.m.\\nsnow falls","6 a.m.\\na third stays"]', pc.slide.params.labels);
const bare = Q.proposal(Object.assign({}, clk, { times: ['8', '6'], labels: ['8 p.m. snow', '6 a.m. a third'] }), snow, measure);
check('times without a.m. and p.m. take them from their labels', bare.problems.length === 0 && bare.slide.params.times[1] === 30, bare.problems);
check('a clock time he does not say is named', has(Q.proposal(Object.assign({}, clk, { times: ['8 p.m.', '6 p.m.'], labels: ['a', 'b'] }), snow, measure).problems, /"6 p\.m\." is not in your text/));
const c24 = Q.proposal({ idea: 'x', recipe: 'T10', times: ['20:00', '6:30'], labels: ['śnieg', 'lód'], numbers: [], steps: [{ cue: 'śnieg' }, { cue: 'lód' }] }, 'O 20:00 pada śnieg, a o 6:30 jest lód.', measure);
check('the 24-hour clock too', c24.problems.length === 0 && JSON.stringify(c24.slide.params.times) === '[20,30.5]', c24.problems);
const seed = { idea: 'Only 1 of 5 seeds ever sprouts.', recipe: 'T02', n: '5', k: '1', label: '1 of 5', numbers: [], steps: [{ cue: '1' }] }, soil = 'In dry soil 1 of 5 seeds sprouts.';
check('a label of numbers alone gives way to the idea, which says what they are', Q.proposal(seed, soil, measure).slide.params.label.replace('\n', ' ') === 'Only 1 of 5 seeds ever sprouts', Q.proposal(seed, soil, measure).slide.params.label);
check('a unit does not say it either', Q.proposal(Object.assign({}, seed, { label: '1 of 5 min' }), soil, measure).slide.params.label.replace('\n', ' ') === 'Only 1 of 5 seeds ever sprouts');
check('an idea without the number stands under the numbers', Q.proposal(Object.assign({}, seed, { idea: 'Few seeds grow.' }), soil, measure).slide.params.label === '1 of 5\nFew seeds grow');
check('with nothing that says it, the slide cannot be used and says why', has(Q.proposal(Object.assign({}, seed, { idea: '' }), soil, measure).problems, /It does not say what the 1 of 5 are/));
check('a label in words stays, in two lines when it is long', Q.proposal(Object.assign({}, seed, { label: '1 of 5 seeds sprouts dry' }), soil, measure).slide.params.label.split('\n').length === 2);

const ill = Q.proposal({ idea: 'x', recipe: 'T10', times: ['day one', '2', '9'], labels: ['day 1 it begins to rain', 'day 2 it peaks over town', 'day 9 the last drop falls'], numbers: [], steps: [{ cue: 'begins' }, { cue: 'two' }, { cue: 'nine' }] }, 'The rain begins on day one. It peaks on day two and can last nine.', measure);
check('"day one" as a time is 1, and a line too long for the frame goes in equal steps', ill.problems.length === 0 && JSON.stringify(ill.slide.params.times) === '[0,1,2]', [ill.problems, ill.slide && ill.slide.params]);

// ---- 0.77: cases side by side, in words where there is no number (texts made up) ----
const salt = 'Salt clears 2 to 4 centimetres of snow on a mild day, and hardly any in hard frost.', s77 = { idea: 'x', recipe: 'T25', things: [{ thing: 'sun', label: 'mild day: 2 to 4 centimetres' }, { thing: 'warning', label: 'hard frost: hardly any' }], numbers: [], steps: [{ cue: 'mild' }, { cue: 'hard' }] };
const p77 = Q.proposal(s77, salt, measure), txt77 = p77.scene && p77.scene.steps.map(function (st) { return st.filter(function (x) { return x.t === 'text'; }).map(function (x) { return x.s; }); });
check('two cases stand one under the other, the case on its own line, no arrow between', p77.problems.length === 0 && txt77[0][0] === 'Mild day' && txt77[1][0] === 'Hard frost' && !p77.scene.steps[1].some(function (x) { return x.t === 'arrow'; }), [p77.problems, txt77]);
const u77 = function (l) { const r = Q.proposal(Object.assign({}, s77, { things: [{ thing: 'sun', label: l }, s77.things[1]] }), salt, measure); return r.slide && r.slide.params.things[0].label; };
check('numbers alone take his next word, the unit', u77('mild day: 2 to 4') === 'Mild day: 2 to 4 centimetres' && u77('2 to 4') === '2 to 4 centimetres' && u77('mild day: 2 to 4 centimetres') === 'Mild day: 2 to 4 centimetres', [u77('mild day: 2 to 4'), u77('2 to 4')]);
check('a year, and words of his own, take nothing', (function (r) { return r.slide.params.things[0].label === 'Early claim: 2006' && r.slide.params.things[1].label === 'Later: no change'; })(Q.proposal({ idea: 'x', recipe: 'T25', things: [{ thing: 'paper', label: 'early claim: 2006' }, { thing: 'check', label: 'later: no change' }], numbers: [], steps: [{ cue: '2006' }, { cue: 'later' }] }, 'The early claim of 2006 scientists forgot; later there was no change.', measure)));
check('one thing alone is no comparison', has(Q.proposal(Object.assign({}, s77, { things: s77.things.slice(0, 1), steps: s77.steps.slice(0, 1) }), salt, measure).problems, /T25 shows 2 to 5 things/));
check('a second step of the dots is dropped: they come at once', Q.proposal(Object.assign({}, seed, { label: '1 of 5 seeds sprouts', steps: [{ cue: '1' }, { cue: 'seeds' }] }), soil, measure).problems.length === 0);

// ---- 0.75: what a live test showed (texts made up) ----
const d75 = { idea: 'x', recipe: 'T10', times: ['1', '2', '9'], labels: ['begins', 'peaks', 'ends'], numbers: [], steps: [{ cue: 'begins' }, { cue: 'two' }, { cue: 'nine' }] }, t75 = 'The flood begins at once. It peaks on day one or two and can last nine.';
check('"day one" is his number 1', Q.proposal(d75, t75, measure).problems.length === 0, Q.proposal(d75, t75, measure).problems);
check('"no one" is not', Q.proposal(d75, 'The flood begins and no one sleeps. It peaks on day two and can last nine.', measure).problems.length > 0);
const u75 = Q.proposal({ idea: 'x', recipe: 'T05', a_value: '5', a_words: ['shade'], b_value: '10', b_words: ['sun'], scale_low: '0', scale_high: '10', unit: 'points', numbers: [], steps: [{ cue: '5' }, { cue: '10' }] }, 'It adds 5 points in shade and 10 points in the sun.', measure);
check('a unit too long for the dial stands under both names', u75.problems.length === 0 && JSON.stringify([u75.slide.params.a.words, u75.slide.params.b.words]) === '[["shade","points"],["sun","points"]]', [u75.problems, u75.slide && u75.slide.params]);

console.log('scene_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
if (fails) process.exit(1);
