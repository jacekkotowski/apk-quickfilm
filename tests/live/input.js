// The live Gemini test's input: his pasted text made into a film by the app's own code (film.js split, aiInput).
// node tests/live/input.js <task write|cut|scene> <paste.txt or film.json> <length 60|180> [intro] [outro] [again=<answer.json>]
// again=: Cut asked once more as the page does (0.45): the film with the first answer's text and how far over it was.
'use strict';
var fs = require('fs'), path = require('path');
var F = require(path.join(__dirname, '../../app/assets/js/core/film.js'));
var a = process.argv.slice(2), src = fs.readFileSync(a[1], 'utf8'), film;
if (/\.json$/.test(a[1])) film = F.fromJSON(src);
else { film = F.newFilm('', Number(a[2])); F.pasteInto(film, src, { intro: a.indexOf('intro') > 2, outro: a.indexOf('outro') > 2 }); }   // as Paste and split (0.75)
if (a[2]) F.setLength(film, Number(a[2]));
if (a[0] === 'notes') { process.stdout.write(require(path.join(__dirname, '../../app/assets/js/core/youtube.js')).ask(film)); process.exit(0); }
var ag = a.filter(function (x) { return x.indexOf('again=') === 0; })[0], opts;
if (ag) {
  var plan = F.answerPlan(JSON.parse(fs.readFileSync(ag.slice(6), 'utf8')).sections);
  F.applyAnswer(film, plan);
  opts = { over: [plan.intro].concat(plan.mids, [plan.outro]).reduce(function (n, t) { return n + F.countWords(t); }, 0) };
}
// one=6 tried=<answer.json>: "Redo 6" (0.76), told what was given for it before
var one = a.filter(function (x) { return x.indexOf('one=') === 0; })[0], tr = a.filter(function (x) { return x.indexOf('tried=') === 0; })[0];
if (one) opts = { one: { at: Number(one.slice(4)), tried: tr ? JSON.parse(fs.readFileSync(tr.slice(6), 'utf8')).sections.filter(function (x) { return String(x.id) === one.slice(4); }).map(function (x) { return { spec: x, why: '' }; }) : [] } };
process.stdout.write(F.aiInput(film, a[0], opts));
