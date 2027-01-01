// 0.73 tests of js/core/things.js: pictures of things (29 drawings, four arrangements the app places) and how scene.js reads
// them from Gemini's answer: only his words, names as he writes them, no line through a name. Plain node, a stand-in font.
'use strict';
const fs = require('fs'), path = require('path');
const K = require('../../app/assets/js/core/kit.js'), T = require('../../app/assets/js/core/things.js'), Q = require('../../app/assets/js/core/scene.js'), F = require('../../app/assets/js/core/film.js');
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
const measure = function (t, px) { return Array.from(t).length * px * 0.55; };
const has = function (list, re) { return list.some(function (p) { return re.test(p); }); };
const wrong = function (fn) { try { fn(); return ''; } catch (e) { return String(e.message); } };

// ---- the drawings ----
const java = /String\[\] THINGS = \{([^}]*)\}/.exec(fs.readFileSync(path.join(__dirname, '../../app/src/pl/quickfilm/Gemini.java'), 'utf8'))[1].match(/\w+/g);
check('Gemini may name exactly the drawings there are', JSON.stringify(java) === JSON.stringify(T.NAMES), java);
const md = fs.readFileSync(path.join(__dirname, '../../prompts/scene.md'), 'utf8'), told = /## The drawings[^\n]*\n\n([\s\S]*?)\n\n/.exec(md)[1].replace(/\([^)]*\)/g, '').split(/[,.]/).map(function (x) { return x.trim(); }).filter(Boolean);
check('the prompt names the same drawings', JSON.stringify(told.slice().sort()) === JSON.stringify(T.NAMES.slice().sort()), told);
const off = T.NAMES.filter(function (n) { const b = T.boxOf(T.fit(n, 1, 2, 2, 1.5, K.INK)); return b[0] < 0.24 || b[2] > 1.76 || b[1] < 0.99 || b[3] > 3.01 || Math.abs((b[0] + b[2]) / 2 - 1) > 0.01 || Math.abs((b[1] + b[3]) / 2 - 2) > 0.01; });
check('every drawing fits the room it is given and stands in its middle', !off.length, off);
check('a drawing there is not is refused by its name', /no drawing "dragon"/.test(wrong(function () { T.fit('dragon', 0, 0, 1, 1, K.INK); })) && /no drawing "toString"/.test(wrong(function () { T.fit('toString', 0, 0, 1, 1, K.INK); })));

// ---- the arrangements: every size of each, with and without a title, inside the frame, no line through a name ----
const slide = function (recipe, params, title) { return { kind: 'scene', idea: '', recipe: recipe, title: title || '', params: params, cues: [], shows: [] }; };
const some = function (n, label, last) { return T.NAMES.slice(3, 3 + n).map(function (x, i) { const t = { thing: x, label: label }; if (last && i === n - 1) t.off = true; return t; }); };
const titles = ['', 'Short title', 'His title on two lines'], bad = [];
titles.forEach(function (ti) {
  [1, 2, 3, 4].forEach(function (n) { [false, true].forEach(function (x) { if (n === 1 && x) return; const s = slide('T21', { from: 'phone', to: 'group', things: some(n, 'internet'.slice(0, 7), x) }, ti), p = Q.check(s, measure); if (p.length) bad.push(['T21', n, x, ti, p]); }); });
  T.HOLDERS.forEach(function (h) { [1, 2, 3].forEach(function (n) { const s = slide('T22', { holder: h, things: some(n, 'internet'.slice(0, 7), n > 1) }, ti), p = Q.check(s, measure); if (p.length) bad.push(['T22', h, n, ti, p]); }); });
  for (let n = 2; n <= 24; n++) { const p = Q.check(slide('T23', { from: 'key', n: n, holder: 'safe' }, ti), measure); if (p.length) bad.push(['T23', n, ti, p]); }
  [2, 3, 4, 5].forEach(function (n) { const p = Q.check(slide('T24', { things: some(n, 'turn on internet', true) }, ti), measure); if (p.length) bad.push(['T24', n, ti, p]); });
});
check('every number of things, with no title, a short and a long one, stays inside the frame and crosses no name', !bad.length, bad.slice(0, 4));
const t25 = []; titles.forEach(function (ti) { [1, 2, 3, 4, 5, 6].forEach(function (n) { ['', 'internet'].forEach(function (l) { const p = Q.check(slide('T25', { things: T.NAMES.slice(29, 29 + n).map(function (x) { return { thing: x, label: l }; }) }, ti), measure); if (p.length) t25.push([n, l, ti, p]); }); }); });
check('one to six symbols side by side, with words or without, stay inside the frame', !t25.length, t25.slice(0, 3));
check('every symbol stands once in the groups he picks from', JSON.stringify([].concat.apply([], T.GROUPS.map(function (g) { return g.of; })).sort()) === JSON.stringify(T.NAMES.slice().sort()));
check('a man and a woman are there as a torso and as a whole figure, the whole one tall and narrow', ['man', 'woman'].every(function (n) { const a = T.boxOf(T.fit(n, 0, 0, 2, 2, K.INK)), b = T.boxOf(T.fit('standing_' + n, 0, 0, 2, 2, K.INK)); return (a[2] - a[0]) / (a[3] - a[1]) > 0.6 && (b[2] - b[0]) / (b[3] - b[1]) < 0.56; }) && T.titleOf('standing_man') === 'standing man');
const every = T.NAMES.filter(function (n) { return ['T21', 'T24'].some(function (r) { return Q.check(slide(r, { from: n, to: n, things: [{ thing: n, label: 'name' }, { thing: n, label: 'name' }, { thing: n, label: 'name', off: true }] }), measure).length; }); });
check('every drawing can be an end, a way, a link, and crossed out', !every.length, every);
const w3 = Q.build(slide('T21', { from: 'phone', to: 'phone', things: some(3, 'radio', true) }), measure);
check('the ways come one a step after the two ends; the one that is off is crossed out in red', w3.steps.length === 4 && w3.steps[3].filter(function (s) { return s.color === K.SICK && s.t === 'path'; }).length === 2 && !w3.steps[2].some(function (s) { return s.color === K.SICK; }));
const k12 = Q.build(slide('T23', { from: 'key', n: 12, holder: 'paper' }), measure);
check('twelve parts are twelve numbered cards', k12.steps.length === 3 && k12.steps[1].filter(function (s) { return s.t === 'text'; }).map(function (s) { return s.s; }).join() === '1,2,3,4,5,6,7,8,9,10,11,12');
const through = { background: [], steps: [[K.text('internet', 0, 0), K.path([[-2, -0.5], [2, 1]], K.INK, 7)]] };
check('a line through a name is found, a filled panel behind it is none', has(T.crossed(through, measure), /runs through "internet"/) && !T.crossed({ background: [], steps: [[K.path([[-3, -1], [3, -1], [3, 1], [-3, 1]], K.INK, 1, { fill: true }), K.text('internet', 0, 0)]] }, measure).length);
check('names too long for their place are refused in words', has(Q.check(slide('T24', { things: some(2, 'turn on the internet in all the settings there are') }), measure), /two short lines/) && has(Q.check(slide('T22', { holder: 'phone', things: some(3, 'Lantern Core') }, 'His title on two lines'), measure), /shorter names/));

// ---- his words, his capitals ----
const his = 'This is Lantern: a free radio net that no phone company runs. It works over the internet, or Wi-Fi.\nInstall two small apps: Lantern Base and Lantern. Turn on Internet and join Harbour.';
check('a name of his words is his, in any form; another word is named', !Q.notHis('no company', his).length && !Q.notHis('installing apps', his).length && Q.notHis('send messages', his).join() === 'send,messages', Q.notHis('installing apps', his));
check('a name keeps the capital he gives it, a word he also writes small does not get one', Q.hisCase('lantern base', his) === 'Lantern Base' && Q.hisCase('wi-fi', his) === 'Wi-Fi' && Q.hisCase('turn on internet', his) === 'turn on internet' && Q.hisCase('install apps', his) === 'install apps', Q.hisCase('lantern base', his));

// ---- Gemini's fields ----
const said = 'Make your identity: you get twelve words. Keep them on paper, in a drawer.';
const t23 = { idea: 'x', recipe: 'T23', title: 'Twelve words', from: 'key', parts: '12', holder: 'paper', steps: [{ cue: 'identity' }, { cue: 'twelve' }, { cue: 'paper' }] };
const p23 = Q.proposal(t23, said, measure, said);
check('"twelve" in his text is the 12 on the slide', !p23.problems.length && p23.slide.params.n === 12, p23.problems);
check('a count Gemini left out is the number he says at that step (seen live)', (function (p) { return !p.problems.length && p.slide.params.n === 12; })(Q.proposal(Object.assign({}, t23, { parts: undefined }), said, measure, said)));
check('a count he does not say is refused', has(Q.proposal(Object.assign({}, t23, { parts: '9' }), said, measure, said).problems, /"9" is not in your text/));
check('a title with a word that is not his is left out, the picture stays', (function (p) { return !p.problems.length && p.slide.title === ''; })(Q.proposal(Object.assign({}, t23, { title: 'Secret phrase' }), said, measure, said)));
const t22 = { idea: 'x', recipe: 'T22', holder: 'phone', things: [{ thing: 'app', label: 'paper' }], steps: [{ cue: 'identity' }, { cue: 'paper' }] };
const five = { idea: 'x', recipe: 'T22', holder: 'phone', things: [{ thing: 'app', label: 'paper' }], steps: [{ cue: 'paper' }] }, p5 = Q.proposal(five, said, measure, said);
check('the step of the place, left out by the quick model, begins with the section\'s first word', !p5.problems.length && p5.slide.cues.length === 2 && p5.slide.cues[0] === said.split(/\W/)[0] && five.steps.length === 1, p5);
check('a place things cannot stand in is refused, and so is a drawing there is not', has(Q.proposal(Object.assign({}, t22, { holder: 'network' }), said, measure, said).problems, /phone, paper, house/) && has(Q.proposal(Object.assign({}, t22, { things: [{ thing: 'dragon', label: 'paper' }] }), said, measure, said).problems, /"dragon" is not one of the drawings/));
check('a name that is not his is refused by the word', has(Q.proposal(Object.assign({}, t22, { things: [{ thing: 'app', label: 'secret' }] }), said, measure, said).problems, /"secret" in "secret" is not one of your words/));
check('too many things, none, or only crossed out ones are refused', has(Q.proposal(Object.assign({}, t22, { things: [1, 2, 3, 4].map(function () { return { thing: 'app', label: 'paper' }; }) }), said, measure, said).problems, /1 to 3 things, the answer has 4/) && has(Q.proposal(Object.assign({}, t22, { things: undefined }), said, measure, said).problems, /has 0/)
  && has(Q.proposal(Object.assign({}, t22, { things: [{ thing: 'app', label: 'paper', off: true }] }), said, measure, said).problems, /everything is crossed out/));
check('a section without a picture says so to the page', Q.proposal({ recipe: 'none', why: 'a question' }, said, measure).none === true && !p23.none);

// ---- a whole film, an answer in Gemini's shape (the texts are invented) ----
const parts = ['Can a village talk when the power is out?', 'This is Lantern: a free radio net that no phone company runs. It works by radio, by Wi-Fi or over the internet.',
  'Get two things first: the Lantern app and a small radio.', 'Make your identity. It is eight words. Write them on paper.', 'Start the net, join Harbour and press Announce.', 'Write to us.'];
const answer = [
  { id: '1', idea: 'a', recipe: 'T21', title: 'lantern', from: 'person', to: 'person', things: [{ thing: 'radio', label: 'radio' }, { thing: 'wifi', label: 'wi-fi' }, { thing: 'server', label: 'no company', off: true }], steps: [{ cue: 'Lantern' }, { cue: 'radio' }, { cue: 'Wi-Fi' }, { cue: 'internet' }] },
  { id: '2', idea: 'b', recipe: 'T22', holder: 'phone', things: [{ thing: 'app', label: 'lantern app' }, { thing: 'radio', label: 'small radio' }], steps: [{ cue: 'Get' }, { cue: 'Lantern' }, { cue: 'radio' }] },
  { id: '3', idea: 'c', recipe: 'T23', title: 'eight words', from: 'key', holder: 'paper', steps: [{ cue: 'identity' }, { cue: 'eight' }, { cue: 'paper' }] },
  { id: '4', idea: 'd', recipe: 'T24', things: [{ thing: 'power', label: 'start the net' }, { thing: 'place', label: 'join harbour' }, { thing: 'megaphone', label: 'press announce' }], steps: [{ cue: 'Start' }, { cue: 'join' }, { cue: 'Announce' }] }];
const all = parts.join('\n'), ps = answer.map(function (s) { return Q.proposal(s, parts[Number(s.id)], measure, all); });
check('a film that explains, without a number to count, gets a picture for each of its sections', ps.every(function (p) { return p.slide && !p.problems.length; }), ps.map(function (p) { return p.problems; }));
check('a title and a link begin with a capital, his names keep theirs', ps[0].slide.title === 'Lantern' && ps[2].slide.title === 'Eight words' && ps[3].slide.params.things.map(function (t) { return t.label; }).join() === 'Start the net,Join Harbour,Press Announce' && ps[1].slide.params.things[0].label === 'Lantern app', ps[3].slide.params);
const film = F.fromText('Lantern', 180, parts.join('\n\n'), { intro: true, outro: true });
ps.forEach(function (p, i) { F.setSlide(film, i + 1, p.slide); });
const back = F.fromJSON(F.toJSON(film));
check('the film keeps them and draws them the same after it is opened again', back.sections.slice(1, 5).every(function (s, i) { return JSON.stringify(Q.build(s.slide, measure)) === JSON.stringify(ps[i].scene) && !Q.check(s.slide, measure).length && !F.slideProblems(s.slide).length; }));

console.log('things_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
process.exit(fails ? 1 : 0);
