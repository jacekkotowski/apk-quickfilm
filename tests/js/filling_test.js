// 0.65: what "☢️ Fill it for me" sends and what of Gemini's answer may go into the blanks (app/assets/js/core/filling.js).
// The five answers of the real Gemini (2026-12-26) are here word for word. Test names are sentences.
'use strict';
const G = require('../../app/assets/js/core/filling.js'), L = require('../../app/assets/js/core/library.js'), C = require('../live/fill.js').CASES;
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
const m = function (t, px) { return String(t).length * px * 0.45; };   // about the kit's font
const go = function (pic, text, a, v) { const r = G.read(pic, text, a); return Object.assign({ out: r.out }, G.merge(pic, v || L.empty(pic), r, m)); };
const rows = function (v) { return v.rows.filter(function (r) { return r.some(Boolean); }); }, eq = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };

// ---- what is sent ----
L.PICS.filter(function (p) { return p.id !== 'photo' && p.id !== 'code'; }).forEach(function (p) {
  const q = JSON.parse(G.ask(p.id, 'His words, "all" of them.')), sch = JSON.parse(q.schema), names = Object.keys(p.ask).concat(p.parts.some(function (x) { return x.rows; }) ? ['rows'] : []);
  check(p.id + ': every blank is asked for once and all are in the answer\'s shape, his text stands last, word for word', eq(Object.keys(sch.properties).sort(), names.sort()) && names.every(function (n) { return q.input.indexOf('\n- ' + n + ' (') > 0; }) && /\nTEXT:\nHis words, "all" of them\.$/.test(q.input), q.input);
});

// ---- the five real answers ----
let r = go('bars', C.coffee.text, '{"rows":[{"name":"Monday","number":"4"},{"name":"Tuesday","number":"2"},{"name":"Wednesday","number":"7"},{"name":"Thursday","number":"3"}],"title":""}');
check('real answer 1: "four cups" is 4, and the bars are whole', eq(rows(r.v), C.coffee.want.rows) && r.n === 8 && !!L.state('bars', r.v, m).slide, r);
const BAGS = '{"n":"20,000","ill":"40","found":"38","alarms":"","title":"A scanner checks","illName":"dangerous","wellName":"harmless"}';
r = go('outcomes', C.bags.text, BAGS);
check('real answer 2: the number he does not say stays empty and is still asked for', r.v.found === '38' && eq(L.missing('outcomes', r.v), ['alarms']) && r.n === 4 && eq(r.long, ['dangerous', 'harmless']), r);   // the names are too wide for their columns
r = go('faroff', C.jar.text, '{"rows":[{"guess":"100","truth":"120"},{"guess":"150","truth":"120"},{"guess":"125","truth":"120"},{"guess":"400","truth":"120"}],"title":"sweets"}');
check('real answer 3: the truth said once stands beside every guess', eq(rows(r.v), C.jar.want.rows) && !!L.state('faroff', r.v, m).slide);
r = go('compass', C.scouts.text, '{"compass":"1,650","unit":"mils","corr":"110","side":"west","title":"Compass bearing"}');
check('real answer 4: a title with a word he never said is thrown out, the rest goes in', r.v.title === '' && eq(r.out, ['Compass bearing']) && r.v.unit === 'mils' && r.v.side === 'west' && !r.check.length && !!L.state('compass', r.v, m).slide, r);
r = go('outcomes', C.bags.text, '{"n":"20,000","ill":"40","found":"38","alarms":"","title":"Bags at airport","illName":"","wellName":""}');
check('real answer 5: only what it gave goes in', r.v.title === 'Bags at airport' && r.v.illName === '' && r.n === 4, r);

// ---- nothing made up gets in ----
r = go('outcomes', C.bags.text, { n: '20,000', ill: '40', found: '38', alarms: '5%', title: '' });
check('a made-up 5% is thrown out', r.v.alarms === '' && eq(r.out, ['5%']), r);
r = go('outcomes', C.bags.text, { n: '20,000', ill: '40', found: '38%', alarms: '', title: '' });
check('38 bags do not become 38%', r.v.found === '', r);
r = go('compass', 'The compass says 61 degrees and the correction is 6.', { compass: '61', unit: 'degrees', corr: '6', side: 'west', title: '' });
check('west, which he does not say, is not taken: the form keeps its beginning and names it to be checked', r.v.side === 'east' && eq(r.check, ['east']) && r.v.compass === '61', r);
check('a minus he does not say is thrown out, one he says stays', eq(G.foreign('-5', 'It was 5 degrees.'), ['a minus']) && !G.foreign('-5', 'It was minus 5 degrees.').length && !G.foreign('-5', 'It was -5.').length);
[['four cups', '4'], ['twenty-five', '25'], ['a hundred and twenty sweets', '120'], ['two thousand five hundred', '2500'], ['in nineteen sixty-nine we', '1969'], ['twenty twenty', '2020'], ['ten thousand', '10000'], ['one million', '1000000'], ['1 200 ludzi', '1200'], ['1,200', '1200'], ['3,5 km', '3,5']].forEach(function (q) {
  check('"' + q[0] + '" has the number ' + q[1], G.numbers(q[0]).indexOf(q[1]) >= 0, G.numbers(q[0]));
});
check('"twenty, thirty" is two numbers, not 2030', eq(G.numbers('twenty, thirty'), ['20', '30']), G.numbers('twenty, thirty'));
check('Polish words count as his', !G.foreign('Zażółć gęślą', 'zażółć tę gęślą jaźń').length);

r = go('outcomes', 'Of 2,000 bags 40 are extraordinarily dangerous, the others harmless.', { n: '2,000', ill: '40', found: '', alarms: '', title: '', illName: 'extraordinarily dangerous', wellName: 'harmless' });
check('a name too long for its column is left out with its pair, and named; the numbers go in', r.v.illName === '' && r.v.wellName === '' && eq(r.long, ['extraordinarily dangerous', 'harmless']) && r.v.ill === '40' && r.n === 2, r);

// ---- what he filled is his ----
let v = L.empty('outcomes'); v.found = '39'; v.title = 'Mine';
r = go('outcomes', C.bags.text, BAGS, v);
check('a blank he filled is never changed', r.v.found === '39' && r.v.title === 'Mine' && r.v.n === '20,000' && r.n === 2, r);
v = L.empty('bars'); v.rows[0][0] = 'Friday';
r = go('bars', C.coffee.text, { rows: [{ name: 'Monday', number: '4' }], title: '' }, v);
check('rows he has begun stay his', eq(rows(r.v), [['Friday', '']]) && r.n === 0, r);
v = L.empty('compass'); v.side = 'west'; r = go('compass', 'The compass says 61 degrees, 6 degrees east of north.', { compass: '61', unit: 'degrees', corr: '6', side: 'east', title: '' }, v);
check('a choice he made stays', r.v.side === 'west', r);
check('the button has work on an empty form, none on a full one, none on photo and your own code', G.room('bars', L.empty('bars')) && !G.room('bars', L.example('bars')) && !G.room('photo', {}) && !G.room('code', L.empty('code')) && G.room('code:total', L.empty('code:total')) && !G.room('code:total', L.example('code:total')));
v = L.empty('bars'); v.rows[0][0] = 'Friday'; check('and none when only his own begun rows are open', !G.room('bars', v));
check('an answer that cannot be read is null, a strange one fills nothing', G.read('bars', 'x', 'no') === null && G.read('bars', 'x', '[1') === null && go('bars', 'x', { rows: 'x', title: { a: 1 } }).n === 0 && go('bars', 'x', { rows: [null, 3] }).n === 0);
r = go('points', 'Say it. Show it.', { rows: new Array(20).fill({ point: 'Say it' }) }); check('more rows than the picture holds are cut off', rows(r.v).length === 5, r.v);
console.log('filling_test: ' + (checks - fails) + ' of ' + checks + ' checks passed'); process.exit(fails ? 1 : 0);
