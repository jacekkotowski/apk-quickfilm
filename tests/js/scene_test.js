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
check('T02 with k over n is named', has(Q.proposal(Object.assign({}, t02, { n: '20', k: '10 000' }), said, measure).problems, /k .* more than n/));
check('T02 with more than 10,000 dots is named (one dot a person, the kit draws at most 10,000)', has(Q.proposal(Object.assign({}, t02, { n: '20000' }), 'Na 20000 kobiet 20 ma.', measure).problems, /at most 10,000/));
check('T02 with n not in his text is named', has(Q.proposal(Object.assign({}, t02, { n: '5000' }), said, measure).problems, /"5000" is not in your text/));
check('a number in a label that is neither his nor computed is named', has(Q.proposal(Object.assign({}, t02, { label: '20 na 12 000' }), said, measure).problems, /"12 000" on the slide is not in your text/));
const t02c = Object.assign({}, t02, { label: '19 wykrytych', numbers: [{ name: 'found', formula: 'percent_of', inputs: ['95', '20'] }] });
check('a computed number may stand on the slide', Q.proposal(t02c, said, measure).problems.length === 0, Q.proposal(t02c, said, measure).problems);
check('a wrong count of steps for the recipe is named', has(Q.proposal(Object.assign({}, t02, { steps: [{ cue: 'kobiet' }, { cue: 'test' }] }), said, measure).problems, /T02 has 1 step, the answer 2/));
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
check('two labels so wide they run into each other are named', has(Q.proposal(Object.assign({}, t05, { a_words: ['bardzo długie słowo'] }), said5, measure).problems, /overlap|past the side/), Q.proposal(Object.assign({}, t05, { a_words: ['bardzo długie słowo'] }), said5, measure).problems);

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
check('a kept scene builds the same picture again', JSON.stringify(Q.build(kept, measure)) === JSON.stringify(p02.scene));
check('a kept scene has no problems for the film', F.slideProblems(kept).length === 0, F.slideProblems(kept));
check('a scene without cue words is named for the film', has(F.slideProblems({ kind: 'scene', idea: '', recipe: 'T02', title: '', params: {}, cues: [], shows: [] }), /no steps/));
check('a scene with an unknown recipe is refused by the film', (function () { try { F.setSlide(film, 1, { kind: 'scene', recipe: 'T99', cues: ['a'] }); return false; } catch (e) { return true; } })());
check('the film checks its picture again before drawing: a frame fault in a kept scene is named', has(Q.check(Object.assign({}, kept, { title: 'Bardzo bardzo długi tytuł który nie mieści się nigdzie' }), measure), /past the side/));

console.log('scene_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
if (fails) process.exit(1);
