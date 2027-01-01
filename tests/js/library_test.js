// 0.63 tests of js/core/library.js: the pictures he can choose, their blanks, what fits his text, what a tap on one of his
// words does. Plain node, a stand-in font. Test names are sentences. Run by tests/run.sh.
'use strict';
const F = require('../../app/assets/js/core/film.js');
const Q = require('../../app/assets/js/core/scene.js');
const C = require('../../app/assets/js/core/codes.js');
const L = require('../../app/assets/js/core/library.js');
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
const measure = function (t, px) { return Array.from(t).length * px * 0.5; };
const st = function (id, v) { return L.state(id, Object.assign(L.empty(id), v), measure); };

// ---- 0.74: symbols ----
(function () {
  const two = { title: '', rows: [['man', 'Jan'], ['-standing_woman', ''], ['', '']] }, a = L.state('symbols', two, measure);
  check('a symbol is a drawing\'s name, "-" crosses it out, its words may stay empty', a.slide && JSON.stringify(a.slide.params.things) === JSON.stringify([{ thing: 'man', label: 'Jan' }, { thing: 'standing_woman', off: true, label: '' }]), a);
  check('words without a symbol ask for the symbol', L.missing('symbols', { title: '', rows: [['', 'Jan']] }).join() === 'rows.0.0');
  const made = L.onShelf('symbols').map(function (p) { const sl = L.state(p.id, L.example(p.id), measure).slide; delete sl.form; return [p.id, JSON.stringify(L.state(p.id, L.read(sl).v, measure).slide.params) === JSON.stringify(sl.params), L.read(sl).pic]; });
  check('a picture ☢️ Slides made opens as a form and comes out the same', made.every(function (m) { return m[1] && m[0] === m[2]; }), made);
  const t = L.tokens('Jan writes'), r = L.put('symbols', L.empty('symbols'), 'rows.0.0', t, 0, null, true);
  check('a word he taps goes beside the symbol, never into its place', r.v.rows[0].join('|') === '|Jan' && r.ring !== 'rows.0.0', r);
  check('his rows go over from one picture of symbols to another', L.carry('symbols', two, 'steps').rows.map(function (x) { return x.join('|'); }).join() === 'man|Jan,-standing_woman|,|');
})();

// ---- the shelves ----
check('the pictures stand on eight shelves, each name used once', L.SHELVES.map(function (s) { return s.id; }).join() === 'plots,numbers,tests,map,words,symbols,code,photo' && L.PICS.every(function (p) { return L.SHELVES.some(function (s) { return s.id === p.shelf; }); })
  && new Set(L.PICS.map(function (p) { return p.name; })).size === L.PICS.length, L.PICS.map(function (p) { return p.name; }));
check('plots, numbers and words show 14 pictures, tests and map three each; code has the 12 ideas and his own code, symbols five', L.onShelf('symbols').length === 5 && ['plots', 'numbers', 'words'].reduce(function (n, s) { return n + L.onShelf(s).length; }, 0) === 14 && L.onShelf('tests').length === 3 && L.onShelf('map').length === 3 && L.onShelf('code').length === 13);
check('a name is short enough for a card, and every picture says when to use it', L.PICS.filter(function (p) { return p.shelf !== 'code'; }).every(function (p) { return p.name.length <= 13 && p.when && p.when.length <= 60; }), L.PICS.map(function (p) { return [p.name, (p.when || '').length]; }));
L.PICS.forEach(function (p) {
  if (p.id === 'photo') return;
  const e = L.state(p.id, L.example(p.id), measure), b = L.state(p.id, L.empty(p.id), measure);
  check('the example of "' + p.name + '" is a whole picture inside the frame rules', e.slide && !e.problem && !e.missing.length, e);
  if (p.shelf === 'code' && p.id !== 'code') check('"' + p.name + '" is whole from the start: an empty blank shows the example\'s name', b.slide && !b.missing.length, b);
  else check('"' + p.name + '" with nothing filled in is no picture, and says what is missing', !b.slide && b.missing.length > 0, b);
  if (e.slide) { const back = L.read(F.fromJSON(F.toJSON(film(e.slide))).sections[1].slide); check('"' + p.name + '" opens again with what he filled in', back && back.pic === p.id && JSON.stringify(L.state(p.id, back.v, measure).slide) === JSON.stringify(e.slide), back); }
});
function film(slide) { return F.fromJSON({ version: 1, id: 'lb1', title: 't', length: 60, sections: [{ kind: 'intro', text: '' }, { kind: 'middle', text: 'a', key: 'sa', slide: slide }, { kind: 'outro', text: '' }] }); }

// ---- plots ----
const b1 = st('bars', { rows: [['like', '1'], ['emoji', '5'], ['comment', '30'], ['', '']] });
check('bars: the largest is the one that matters, unless he taps another', b1.slide.recipe === 'P01' && b1.slide.params.mark === 2 && st('bars', { rows: [['like', '1'], ['emoji', '5'], ['comment', '30']], star: 0 }).slide.params.mark === 0, b1);
check('one row alone: the next blanks are asked for, first the name', st('bars', { rows: [['like', '1'], ['', '']] }).missing.join() === 'rows.1.0,rows.1.1' && st('bars', { rows: [['like', ''], ['emoji', '5']] }).missing.join() === 'rows.0.1', st('bars', { rows: [['like', '1'], ['', '']] }));
check('a word where a number belongs is named, not guessed', /"many" is not a number/.test(st('bars', { rows: [['like', 'many'], ['emoji', '5']] }).problem));
const b7 = st('bars', { rows: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(function (n, i) { return [n, (i + 1) + '%']; }) });
check('seven bars become the smaller chart, with his numbers as he typed them', b7.slide.kind === 'chart' && b7.slide.rows[6].text === '7%' && b7.slide.form.pic === 'bars', b7);
check('a number under 0 is refused in plain words', /Bars start at 0/.test(st('bars', { rows: [['a', '-3'], ['b', '5']] }).problem));
const h1 = st('many', { values: '1.0 1.2 1,5\n1.6; 1.8 1.9 2.0 2.1 2.2 5.4', limit: '3', limitName: 'a Short' });
check('many values may be typed with spaces, lines or semicolons, a comma is a decimal', h1.slide && h1.slide.params.values.length === 10 && h1.slide.params.values[2] === 1.5 && h1.slide.params.side === 'up to', h1);
check('nine values are too few to show how they spread', /at least 10/.test(st('many', { values: '1 2 3 4 5 6 7 8 9' }).problem) && !st('many', { values: '1 2 3 4 5 6 7 8 9' }).slide);
check('a word among the values is named', /"abc" is not a number/.test(st('many', { values: '1 2 3 4 5 6 7 8 9 10 abc' }).problem));
const c1 = st('curve', { rows: [['2019', '12%'], ['2020', '9%'], ['2021', '14%']] });
check('a curve marks its last point, years keep their look', c1.slide.params.mark === 2 && c1.slide.params.points[0].xText === '2019' && c1.slide.params.points[0].x === 2019 && c1.slide.params.points[2].yText === '14%', c1);
check('a curve over days: words stand at equal steps', st('curve', { rows: [['Mon', '3'], ['Tue', '8'], ['Wed', '5']] }).slide.params.points[1].x === null);
const u1 = st('bubbles', { xName: 'words', yName: 'minutes', rows: [['A', '320', '2.3', '9'], ['B', '880', '6.3', '62'], ['C', '410', '2.9', '']] });
check('bubbles: the biggest is marked; a size left empty in one row is asked for', u1.missing.join() === 'rows.2.3' && st('bubbles', { xName: 'words', yName: 'minutes', rows: [['A', '320', '2.3', '9'], ['B', '880', '6.3', '62'], ['C', '410', '2.9', '10']] }).slide.params.mark === 1, u1);
check('bubbles without any size are points', st('bubbles', { rows: [['A', '1', '2', ''], ['B', '3', '4', ''], ['C', '5', '1', '']] }).slide.params.points[0].size === null);

// ---- numbers ----
const p1 = st('people', { k: '20', n: '1,000', label: 'women are ill' });
check('people: up to about a thousand are figures, more are dots, over 10,000 are refused in words', p1.slide.recipe === 'T12' && st('people', { k: '20', n: '10,000' }).slide.recipe === 'T02' && /at most 10,000/.test(st('people', { k: '1', n: '20,000' }).problem), [p1, st('people', { k: '20', n: '10,000' })]);
check('people: what is counted stands under them in his words', p1.slide.params.label === '20 of 1,000\nwomen are ill' && st('people', { k: '1', n: '20' }).slide.params.label === '1 of 20', p1.slide.params);
check('people: more than there are is refused', /more than/.test(st('people', { k: '30', n: '20' }).problem));
const d1 = st('dials', { rows: [['94.99%', 'the test'], ['99.8%', 'always healthy']] });
check('two dials near 100 start at 90, two small numbers end at 10, others run 0 to 100', d1.slide.params.scale.join() === '90,100' && d1.slide.params.unit === '%' && st('dials', { rows: [['4', 'a'], ['7.5', 'b']] }).slide.params.scale.join() === '0,10' && st('dials', { rows: [['20', 'a'], ['95', 'b']] }).slide.params.scale.join() === '0,100' && st('dials', { rows: [['150', 'a'], ['320', 'b']] }).slide.params.scale.join() === '0,400', d1);
check('two dials with the same number are refused: nothing to compare', /nothing to compare/.test(st('dials', { rows: [['5', 'a'], ['5', 'b']] }).problem));
const f1 = st('formula', { formula: '499 × 0.3%' });
check('the app works a formula out itself', f1.slide.recipe === 'T08' && f1.slide.params.result === '≈ 1.5' && L.worked('formula', { formula: '499 × 0.3%' }) === '≈ 1.5', f1);
check('a result he types himself is checked, a false one is refused', !st('formula', { formula: '300 * 4', result: '1,300' }).slide && /makes 1200/.test(st('formula', { formula: '300 * 4', result: '1,300' }).problem) && st('formula', { formula: '300 * 4', result: '1,200' }).slide.params.result === '1,200');
check('a formula in words needs his result', st('formula', { formula: 'speed × time' }).missing.join() === 'result' && st('formula', { formula: 'speed × time', result: 'distance' }).slide.params.result === 'distance');
check('a calculation line that is false is refused', /makes 1200/.test(st('sum', { rows: [['300 people'], ['300 × 4 = 1,300']] }).problem));
check('one number is his number slide of before', JSON.stringify(st('number', { number: '1 in 20', caption: 'tests are right' }).slide) === '{"kind":"number","number":"1 in 20","caption":"tests are right"}');

// ---- 0.64: tests ----
const crowd = { n: '10,000', ill: '20', found: '90%', alarms: '5%' }, o1 = st('outcomes', crowd);
check('four outcomes: from the crowd, the ill, 90% and 5% the picture is whole, and the note says how many alarms are true', o1.slide && o1.slide.recipe === 'P05' && o1.note === 'Of 517 alarms 18 are true: about 1 in 29. The dots of the ill are larger, so that they can be seen.', o1);
check('a number without % is a count of people', st('outcomes', { n: '100', ill: '10', found: '8', alarms: '9' }).note === 'Of 17 alarms 8 are true: about 1 in 2.', st('outcomes', { n: '100', ill: '10', found: '8', alarms: '9' }));
check('the note is right when no alarm is true, when every one is, and when there is none', /^None of the 9 alarms is true\./.test(st('outcomes', { n: '100', ill: '10', found: '0', alarms: '9' }).note) && /^Every alarm is true\./.test(st('outcomes', { n: '100', ill: '10', found: '8', alarms: '0' }).note) && /^There is no alarm at all\./.test(st('outcomes', { n: '100', ill: '10', found: '0', alarms: '0' }).note));
check('90 found of 20 ill is refused, with the way to write a percent', !st('outcomes', Object.assign({}, crowd, { found: '90' })).slide && /For a percent write 90%\./.test(st('outcomes', Object.assign({}, crowd, { found: '90' })).problem), st('outcomes', Object.assign({}, crowd, { found: '90' })));
const cu = st('cutoff', { alarms: '5%', missed: '10' });
check('a cut-off needs the two errors only; without the sign they are percent too', cu.slide && cu.slide.recipe === 'P06' && cu.slide.params.missedText === '10%' && cu.missing.length === 0 && /drawn/.test(cu.note), cu);
check('an error that counts people is refused: it must be a percent', /percent/.test(st('cutoff', { alarms: '5 people', missed: '10%' }).problem) && /never reaches 0%/.test(st('cutoff', { alarms: '0%', missed: '10%' }).problem), st('cutoff', { alarms: '5 people', missed: '10%' }));
const fo = st('faroff', { rows: [['11', '10'], ['8', '10'], ['12', '10'], ['7', '10'], ['20', '10'], ['', '']] });
check('how far off: each guess beside the truth; the note names the big miss', fo.slide && fo.slide.recipe === 'P07' && JSON.stringify(fo.slide.params.pairs[4]) === '[20,10]' && /big miss/.test(fo.note), fo);
check('a guess without its truth is asked for', st('faroff', { rows: [['11', '10'], ['8', ''], ['12', '10']] }).missing.join() === 'rows.1.1');

// ---- 0.64: map ----
check('the way back needs one number; degrees unless he says mils', st('wayback', { there: '120' }).slide.params.full === 360 && st('wayback', { there: '1200', unit: 'mils' }).slide.params.full === 6400 && st('wayback', { there: '120°' }).slide.params.there === 120);
check('1200 in degrees is refused and mils are offered', /Choose mils/.test(st('wayback', { there: '1200' }).problem), st('wayback', { there: '1200' }));
const co = st('compass', { compass: '61', corr: '6' });
check('a compass: 61° and 6° east, and where that number is found', co.slide && co.slide.recipe === 'P09' && co.slide.params.side === 'east' && /margin/.test(co.note), co);
const ab = st('atob', { e1: '34500', n1: '21800', e2: '32100', n2: '20300' });
check('from A to B: four numbers of the map\'s grid, metres and degrees unless he chooses others', ab.slide && ab.slide.recipe === 'P10' && ab.slide.params.unit === 1 && ab.slide.params.full === 360 && JSON.stringify(ab.slide.params.to) === '[32100,20300]' && !ab.slide.params.names, ab);
check('his own names of the two points', st('atob', { e1: '1', n1: '2', e2: '30', n2: '40', from: 'camp', to: 'lake' }).slide.params.names.join() === 'camp,lake' && st('atob', { e1: '1', n1: '2', e2: '30', n2: '40', from: 'camp' }).slide.params.names.join() === 'camp,B');
check('degrees of latitude are refused in words', /degrees/.test(st('atob', { e1: '21.01°', n1: '52.22°', e2: '21.05°', n2: '52.24°' }).problem) && /degrees/.test(st('atob', { e1: '21.01', n1: '52.22', e2: '21.05', n2: '52.24' }).problem), st('atob', { e1: '21.01°', n1: '52.22°', e2: '21.05°', n2: '52.24°' }));

// ---- words ----
check('title, points and arrows are his slides of before', st('title', { title: 'A' }).slide.kind === 'title' && st('points', { rows: [['a'], ['b'], ['']] }).slide.points.join() === 'a,b' && JSON.stringify(st('arrows', { rows: [['Idea', 'Text'], ['', 'Film'], ['', '']] }).slide.edges) === '[{"from":"Idea","to":"Text"},{"from":"Text","to":"Film"}]', st('arrows', { rows: [['Idea', 'Text'], ['', 'Film'], ['', '']] }));
check('said and true needs both sides, the names are optional', st('said', { said: '9 in 10' }).missing.join() === 'truth' && st('said', { said: '9 in 10', truth: '1 in 10' }).slide.recipe === 'T11');
const t1 = st('dates', { rows: [['1969', 'the Moon'], ['1989', 'the Wall falls'], ['2007', 'the iPhone']] }), t2 = st('dates', { rows: [['1410', 'Grunwald'], ['1989', 'the vote'], ['1990', 'the change']] }), t3 = st('dates', { rows: [['May', 'the idea'], ['June', 'the film']] });
check('dates stand to scale when they can, else in equal steps; long words stand under their date', t1.slide.params.labels[0] === '1969\nthe Moon' && t1.slide.params.times.join() === '1969,1989,2007' && t2.slide.params.times.join() === '0,1,2' && t2.slide.params.labels[0] === '1410 Grunwald' && t3.slide.params.times.join() === '0,1', [t1.slide.params, t2.slide.params]);
check('a line too long for the picture is told in plain words, without the kit\'s words', /too long/.test(st('said', { said: 'nineoutoftenofthemall', truth: '1 in 10' }).problem) && !/baseline|TOP|\.\./.test(st('said', { said: 'nineoutoftenofthemall', truth: '1 in 10' }).problem), st('said', { said: 'nineoutoftenofthemall', truth: '1 in 10' }));

// ---- code ----
const k1 = st('code:total', { value: 'units', langs: ['excel', 'dax'] });
check('a code picture shows the idea in the two languages he chose, with his names', k1.slide.kind === 'code' && k1.slide.langs.join() === 'excel,dax' && k1.slide.a === C.code('total', 'excel', { value: 'units' }) && k1.slide.b === C.code('total', 'dax', { value: 'units' }), k1);
check('languages it is not written in give the next one it is', L.langs('code:yesno', ['sql', 'dax']).join() === 'r,tidymodels' && L.langs('code:total', ['js', 'sql']).join() === 'r,sql' && L.langs('code:total', ['r', 'r']).join() === 'r,sql', [L.langs('code:yesno', ['sql', 'dax']), L.langs('code:total', ['js', 'sql'])]);
check('a name too long to be read is refused with the length', /too long for the code to be read/.test(st('code:total', { value: 'the_total_revenue_of_the_whole_year' }).problem));
check('his own code stays as it was: A, B and the word where the view moves', JSON.stringify(st('code', { a: 'x', b: 'y', cross: 'then' }).slide) === '{"kind":"code","a":"x","b":"y","cross":"then"}' && st('code', { a: 'x' }).missing.join() === 'b');

// ---- slides from before open in the same forms ----
const old = [[{ kind: 'points', points: ['a', 'b'] }, 'points'], [{ kind: 'number', number: '5', caption: 'x' }, 'number'], [{ kind: 'title', title: 'T', subtitle: '' }, 'title'], [{ kind: 'chart', rows: [{ label: 'a', value: 2 }, { label: 'b', value: 3.5 }] }, 'bars'], [{ kind: 'diagram', edges: [{ from: 'A', to: 'B' }] }, 'arrows'], [{ kind: 'code', a: '1', b: '2', cross: 'x' }, 'code'],
  [{ kind: 'scene', recipe: 'T02', title: '', params: { n: 1000, k: 5, label: 'are ill' }, cues: ['x'], shows: [] }, 'people'], [{ kind: 'scene', recipe: 'T12', title: 'A', params: { n: 499, k: 1.5, label: 'lost' }, cues: ['x', 'y'], shows: [] }, 'people'], [{ kind: 'scene', recipe: 'T05', title: '', params: { a: { value: 95, words: ['the', 'test'] }, b: { value: 99, words: ['healthy'] }, scale: [90, 100], unit: '%' }, cues: ['x', 'y'], shows: [] }, 'dials'],
  [{ kind: 'scene', recipe: 'T08', title: '', params: { formula: '2 × 3', result: '6' }, cues: ['x', 'y'], shows: [] }, 'formula'], [{ kind: 'scene', recipe: 'T07', title: '', params: { rows: ['2 × 3 = 6', 'six'] }, cues: ['x', 'y'], shows: [] }, 'sum'], [{ kind: 'scene', recipe: 'T11', title: '', params: { said: 'a', saidBy: 'b', truth: 'c', truthBy: '' }, cues: ['x', 'y'], shows: [] }, 'said'], [{ kind: 'scene', recipe: 'T10', title: '', params: { times: [12, 15], labels: ['week 12: test', 'week 15: result'] }, cues: ['x', 'y'], shows: [] }, 'dates']];
old.forEach(function (e) { const r = L.read(e[0]); check('a slide from before (' + (e[0].recipe || e[0].kind) + ') opens as "' + L.pic(e[1]).name + '" and is still whole', r && r.pic === e[1] && !!L.state(r.pic, r.v, measure).slide, [r, r && L.state(r.pic, r.v, measure)]); });
check('its name in the card\'s row is the picture\'s name', L.nameOf(old[3][0]) === 'Bars' && L.nameOf(k1.slide) === 'Total for each group' && L.nameOf({ kind: 'code', a: '1', b: '2', cross: '' }) === 'Your own code' && L.nameOf(null) === '');

// ---- what fits his text: with his own numbers, at most three ----
const fit = function (t, o) { return L.fits(t, Object.assign({ measure: measure }, o)); }, first = function (t) { const r = fit(t); return r.length ? r[0].pic : ''; };
check('three things with a number each: bars with his words', (function () { const r = fit('A like is worth 1 point, an emoji 5 points and a comment 30 points.')[0]; return r && r.pic === 'bars' && JSON.stringify(r.v.rows.filter(function (x) { return x[0]; })) === '[["like","1"],["emoji","5"],["comment","30"]]'; })(), fit('A like is worth 1 point, an emoji 5 points and a comment 30 points.'));
check('"30 points for a comment, 5 for an emoji": the name after the number', (function () { const r = fit('You get 30 points for a comment, 5 for an emoji and 1 for a like.')[0]; return r && r.pic === 'bars' && r.v.rows.slice(0, 3).map(function (x) { return x.join(' '); }).join() === 'comment 30,emoji 5,like 1'; })(), fit('You get 30 points for a comment, 5 for an emoji and 1 for a like.'));
check('"20 of 1,000 women": people', (function () { const r = fit('20 of 1,000 women have the illness.')[0]; return r && r.pic === 'people' && r.v.k === '20' && r.v.n === '1,000'; })(), fit('20 of 1,000 women have the illness.'));
check('"one in 1,024" is people too, a single percentage is people of a hundred', first('It happens to one in 1,024 people.') === 'people' && (function () { const r = fit('Only 9 percent of them came back.')[0]; return r.pic === 'people' && r.v.k === '9' && r.v.n === '100'; })(), [fit('It happens to one in 1,024 people.'), fit('Only 9 percent of them came back.')]);
check('two percentages: two dials', first('The test is right in 95 percent of cases, but saying healthy every time is right in 99.8 percent.') === 'dials', fit('The test is right in 95 percent of cases, but saying healthy every time is right in 99.8 percent.'));
check('years with a number each: a curve', (function () { const r = fit('In 2019 it was 12 percent, in 2020 only 9 percent, in 2022 it was 21 percent and in 2024 31 percent.')[0]; return r && r.pic === 'curve' && r.v.rows[2].join() === '2022,21%'; })(), fit('In 2019 it was 12 percent, in 2020 only 9 percent, in 2022 it was 21 percent and in 2024 31 percent.'));
check('ten numbers or more: how they spread', first('2.1 2.4 3.0 5.2 1.8 2.2 2.9 3.3 2.7 2.5 minutes') === 'many');
check('a sum in his text: a formula', first('So 499 × 0.3% of them are lost.') === 'formula' && fit('So 499 × 0.3% of them are lost.')[0].v.formula === '499 × 0.3%', fit('So 499 × 0.3% of them are lost.'));
check('lines that begin with a year: dates', first('1969: the Moon\n1989: the Wall falls\n2007: the iPhone') === 'dates', fit('1969: the Moon\n1989: the Wall falls\n2007: the iPhone'));
check('lines "name: number": bars', first('Poland: 5500\nJapan: 7000\nUSA: 4700') === 'bars');
check('a language and an idea in his text: that code, in his languages', (function () { const r = fit('In Excel you add them up with SUMIFS, in DAX a measure does it for every group.')[0]; return r && r.pic === 'code:total' && r.v.langs.join() === 'excel,dax'; })(), fit('In Excel you add them up with SUMIFS, in DAX a measure does it for every group.'));
check('plain sentences without a number or a list fit nothing', fit('It rained all day and we stayed at home.').length === 0 && fit('').length === 0, fit('It rained all day and we stayed at home.'));
check('the picture the app would choose itself is among them', fit('First\nSecond\nThird').some(function (x) { return x.pic === 'points'; }) && fit('A -> B\nB -> C')[0].pic === 'arrows');
check('at most three, every one of them can be drawn, none twice', ['Of 100 people 20 are ill, 30 percent of 50 is 15, in 2019 it was 5 and in 2020 7.', 'A 5, B 6, C 7 and 8 of 10.', '95 percent and 99 percent: 95 of 100.'].every(function (t) { const r = fit(t); return r.length <= 3 && r.every(function (x) { return !!L.state(x.pic, x.v, measure).slide; }) && new Set(r.map(function (x) { return x.pic; })).size === r.length; }));
check('numbers that count different things make no bars', !fit('We walked 8 kilometres, slept 6 hours and met 3 people.').some(function (x) { return x.pic === 'bars'; }), fit('We walked 8 kilometres, slept 6 hours and met 3 people.'));

// ---- 0.64: what fits his text, tests and map ----
const seen = function (t, id) { const r = fit(t)[0]; return r && r.pic === id ? r.v : null; };
let sv = seen('Of 10,000 women 20 are ill. The test finds 90 percent of them, but it also gives a false alarm to 5 percent of the healthy ones.', 'outcomes');
check('a crowd, its ill, what the test finds and its false alarms: four outcomes first', sv && [sv.n, sv.ill, sv.found, sv.alarms].join('|') === '10,000|20|90%|5%', fit('Of 10,000 women 20 are ill. The test finds 90 percent of them, but it also gives a false alarm to 5 percent of the healthy ones.'));
sv = seen('20 of 1,000 people have it. The test catches 18 of them and raises 49 false alarms.', 'outcomes');
check('counts instead of percents', sv && [sv.n, sv.ill, sv.found, sv.alarms].join('|') === '1,000|20|18|49', fit('20 of 1,000 people have it. The test catches 18 of them and raises 49 false alarms.'));
sv = seen('Move the line and you get 5 percent false alarms, but 10 percent of the ill are missed.', 'cutoff');
check('two errors and no crowd: a cut-off', sv && sv.alarms === '5%' && sv.missed === '10%', fit('Move the line and you get 5 percent false alarms, but 10 percent of the ill are missed.'));
sv = seen('I guessed 11, it was 10. I guessed 8, it was 10. Then I guessed 20 and it was 10.', 'faroff');
check('guesses, each with what it really was: how far off', sv && JSON.stringify(sv.rows.slice(0, 3)) === '[["11","10"],["8","10"],["20","10"]]', fit('I guessed 11, it was 10. I guessed 8, it was 10. Then I guessed 20 and it was 10.'));
sv = seen('We walked on a bearing of 120 degrees. How do we get back?', 'wayback');
check('a bearing and "back": the way back', sv && sv.there === '120' && sv.unit === 'degrees', fit('We walked on a bearing of 120 degrees. How do we get back?'));
sv = seen('A full circle is 6400 mils. From A we walk to B on a bearing of 1200 mils. To come back, add half the circle.', 'wayback');
check('in mils, the full circle is not the bearing', sv && sv.there === '1200' && sv.unit === 'mils', fit('A full circle is 6400 mils. From A we walk to B on a bearing of 1200 mils. To come back, add half the circle.'));
sv = seen('The compass says 61 degrees. Magnetic north is 6 degrees west of the north on the map.', 'compass');
check('a compass and its correction, with the side', sv && sv.compass === '61' && sv.corr === '6' && sv.side === 'west', fit('The compass says 61 degrees. Magnetic north is 6 degrees west of the north on the map.'));
sv = seen('The camp is at E 34500 N 21800, the lake at E 32100 N 20300.', 'atob');
check('two places by east and north: from A to B', sv && [sv.e1, sv.n1, sv.e2, sv.n2].join() === '34500,21800,32100,20300', fit('The camp is at E 34500 N 21800, the lake at E 32100 N 20300.'));
check('north first in his text is north in the form', (function (v) { return v && [v.e1, v.n1, v.e2, v.n2].join() === '34500,21800,32100,20300'; })(seen('From north 21800, east 34500 to north 20300, east 32100.', 'atob')));
check('a test at school, a map of sales and coming back by train bring none of them', ['The test had 20 questions and 90 percent of the class passed.', 'We came back after 120 days.', 'Sales in the north grew by 5 percent and in the east by 10 percent.', 'She guessed right 3 times.'].every(function (t) { return fit(t).every(function (r) { return ['tests', 'map'].indexOf(L.pic(r.pic).shelf) < 0; }); }), ['The test had 20 questions and 90 percent of the class passed.', 'We came back after 120 days.', 'Sales in the north grew by 5 percent and in the east by 10 percent.', 'She guessed right 3 times.'].map(function (t) { return fit(t).map(function (r) { return r.pic; }); }));

// ---- 0.64: "90 percent" in his text is 90% in a blank that may be a percent or a count ----
const tp = L.tokens('It finds 90 percent of the 20 ill.'), wp = tp.map(function (x) { return x.w; });
check('a tap on 90 of "90 percent" writes 90%, a tap on 20 writes 20', L.put('outcomes', L.empty('outcomes'), 'found', tp, wp.indexOf('90'), null, true).v.found === '90%' && L.put('outcomes', L.empty('outcomes'), 'found', tp, wp.indexOf('20'), null, true).v.found === '20' && L.put('many', L.empty('many'), 'values', tp, wp.indexOf('90'), null).v.values === '90');

// ---- a tap on one of his words ----
const said = 'A like is 1 point, an emoji 5 and a long comment 30 points in the United States.', tk = L.tokens(said), at = function (w) { return tk.map(function (x) { return x.w; }).indexOf(w); };
check('his text is cut into words he can tap, without the commas, and stays whole to read', tk.map(function (x) { return x.t; }).join(' ') === said && tk[at('30')].num && tk.some(function (x) { return x.w === 'point'; }) && !tk.some(function (x) { return /[,.]$/.test(x.w); }), tk);
check('a number with a space inside is one word to tap', L.tokens('about 10 000 people').map(function (x) { return x.w; }).join('|') === 'about|10 000|people');
let s = { v: L.empty('bars'), ring: 'rows.0.0', last: null };
const tap = function (w) { s = L.put('bars', s.v, s.ring, tk, at(w), s.last); };
tap('like'); const r1 = s.ring; tap('1'); const r2 = s.ring; tap('emoji'); tap('5'); tap('long'); tap('comment'); const three = JSON.stringify(s.v.rows.slice(0, 3)); tap('30');
check('a word fills the ringed blank and the ring moves to the next empty one', r1 === 'rows.0.1' && r2 === 'rows.1.0', [r1, r2]);
check('two words side by side make one name', /\["long comment",""\]/.test(three), three);
check('a few taps fill the bars without the keyboard', JSON.stringify(s.v.rows) === '[["like","1"],["emoji","5"],["long comment","30"],["",""]]' && L.state('bars', s.v, measure).slide.params.mark === 2, s.v.rows);
let q = L.put('bars', L.empty('bars'), 'rows.0.0', tk, at('30'), null);
check('a number tapped first finds the number\'s blank, the ring waits at the name', q.v.rows[0].join('|') === '|30' && q.ring === 'rows.0.0', q);
q = L.put('title', { title: 'Old', subtitle: 'x' }, 'title', tk, at('emoji'), null);
check('when nothing is empty a word replaces the ringed blank', q.v.title === 'emoji' && q.v.subtitle === 'x', q);
q = L.put('number', L.empty('number'), 'number', tk, at('30'), null); q = L.put('number', q.v, q.ring, tk, at('30') + 1, q.last);
check('a number and its unit side by side: "30 points"', q.v.number === '30 points', q);

// ---- rows: one empty row waits, an emptied row goes, the star stays with its row ----
check('there is always one empty row to go on with, up to the most', L.tidy('points', { rows: [['a'], ['b']] }).v.rows.length === 3 && L.tidy('points', { rows: [['a'], ['b'], ['c'], ['d'], ['e']] }).v.rows.length === 5 && L.empty('bars').rows.length === 2);
const ti = L.tidy('bars', { title: '', rows: [['a', '1'], ['', ''], ['c', '3'], ['', '']], star: 2 });
check('a row he emptied goes, and the star stays with its own row', ti.v.rows.length === 3 && ti.v.star === 1 && ti.v.rows[1][0] === 'c', ti);
check('the star goes when its row goes', L.tidy('bars', { rows: [['a', '1'], ['', '']], star: 1 }).v.star === null);
check('the next blank after the last of a row is the first of the next', L.next('bars', { rows: [['a', '1'], ['', '']], title: '' }, 'rows.0.1') === 'rows.1.0' && L.next('bars', { rows: [['a', '1'], ['b', '2'], ['', '']], title: '' }, 'rows.2.1') === 'title');

q = L.put('many', Object.assign(L.empty('many'), { values: '1 2' }), 'values', tk, at('30'), null); const q2 = L.put('many', q.v, q.ring, tk, at('emoji'), q.last);
check('a tapped number joins the many values; a word never does', q.v.values === '1 2 30' && q2.v.values === '1 2 30', [q, q2]);
q = L.put('code', L.empty('code'), 'a', tk, at('like'), null);
check('a word never goes into his code, only into the word where the view moves', q.v.a === '' && q.v.b === '' && q.v.cross === 'like', q);
// a template's code changed by hand: both sides and their languages go over, lines as long as a template's may stay
const byHand = L.carry('code:total', Object.assign(L.empty('code:total'), { value: 'points', table: 'posts', langs: ['excel', 'dax'] }), 'code'), hs = L.state('code', byHand);
check('a template changed by hand keeps its code, his names and the two languages', byHand && /posts\[points\]/.test(byHand.a) && /posts\[points\]/.test(byHand.b) && hs.slide && JSON.stringify(hs.slide.langs) === '["excel","dax"]' && !hs.slide.form, [byHand, hs]);
check('and opens again as his own code with them', L.read(hs.slide).pic === 'code' && L.read(hs.slide).v.a === byHand.a && JSON.stringify(L.read(hs.slide).v.langs) === '["excel","dax"]', L.read(hs.slide));
const wideHand = L.state('code', Object.assign({}, byHand, { a: 'x'.repeat(26) })), tooWide = L.state('code', Object.assign({}, byHand, { a: 'x'.repeat(27) })), plainWide = L.state('code', { a: 'x'.repeat(19), b: 'y', cross: '' });
check('its lines may be 26 characters, a code of his own from the start 18', !!wideHand.slide && tooWide.problem === 'Code A line 1 has 27 characters (most 26).' && plainWide.problem === 'Code A line 1 has 19 characters (most 18).', [wideHand.problem, tooWide.problem, plainWide.problem]);
const twice = L.PICS.filter(function (p) { const b = (p.parts.map(function (x) { return x.say || ''; }).join(' ').match(/\{\w+\}/g) || []); return b.some(function (x, i) { return b.indexOf(x) !== i; }); });
check('no picture asks for the same blank twice', !twice.length, twice.map(function (p) { return p.id; }));
const dr = L.drop('bars', { title: 't', rows: [['a', '1'], ['b', '2'], ['c', '3'], ['', '']], star: 2 }, 1);
check('a row taken out leaves the others and the star where they belong', JSON.stringify(dr.rows) === '[["a","1"],["c","3"],["",""]]' && dr.star === 1 && dr.title === 't', dr);

// ---- a blank he chose himself (his finger on it), and one picture's words in another ----
q = L.put('bars', { title: '', rows: [['like', '1'], ['emoji', '5'], ['', '']], star: null }, 'rows.0.0', tk, at('comment'), null, true);
check('a word replaces what stands in the blank he tapped himself, though others are empty', q.v.rows[0].join() === 'comment,1' && q.v.rows[2].join() === ',', q);
q = L.put('bars', q.v, q.ring, tk, at('30'), q.last, false);
check('after that the taps go on as before: the number to the next empty number', q.v.rows[2].join() === ',30', q);
check('from bars to a curve his rows and his title go with him; from bars to points nothing does', JSON.stringify(L.carry('bars', { title: 'T', rows: [['2019', '1'], ['2020', '5'], ['', '']], star: 0 }, 'curve')) === '{"title":"T","rows":[["2019","1"],["2020","5"],["",""]],"star":null}'
  && L.carry('bars', { title: 'T', rows: [['a', '1']], star: 0 }, 'points') === null && L.carry('points', { rows: [['a'], ['b'], ['']] }, 'sum').rows.slice(0, 2).join() === 'a,b', [L.carry('bars', { title: 'T', rows: [['2019', '1'], ['2020', '5'], ['', '']], star: 0 }, 'curve'), L.carry('points', { rows: [['a'], ['b'], ['']] }, 'sum')]);
check('nothing filled in: nothing to take along', L.carry('bars', L.empty('bars'), 'curve') === null && L.filled('bars', L.empty('bars')) === false && L.filled('people', { k: '', n: '', label: '', title: 'x' }) === true && L.filled('many', L.empty('many')) === false);
check('an unfinished form is kept without the rows that wait', JSON.stringify(L.kept('bars', { title: '', rows: [['a', ''], ['', ''], ['', '']], star: null })) === '{"title":"","rows":[["a",""]],"star":null}', L.kept('bars', { title: '', rows: [['a', ''], ['', ''], ['', '']], star: null }));
check('what may stay empty comes after what must be filled (the page puts his words between them)', L.PICS.every(function (p) { const late = p.parts.map(function (x) { return !!x.late; }); return late.indexOf(true) < 0 || late.slice(late.indexOf(true)).every(Boolean); }) && L.pic('bars').parts[1].late === true && !L.pic('number').parts[1].late);
check('a number\'s blank offers %, a formula the signs the keyboard hides', L.blanks('bars', L.empty('bars'))[1].keys.join('') === '%' && L.blanks('formula', L.empty('formula'))[0].keys.join('') === '×÷+−%' && L.blanks('bars', L.empty('bars'))[0].keys.length === 0);
const ps = st('people', { k: '20', n: '10 000', label: '20 na 10 000' });
check('people: words that hold his number already are not said twice', ps.slide && ps.slide.params.label === '20 na 10 000', ps);

console.log('library_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
process.exit(fails ? 1 : 0);
