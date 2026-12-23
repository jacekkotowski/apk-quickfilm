// 0.57: the patterns of prompts/write.md, cut.md and columns.md. Gemini copies them, so each must itself keep every rule
// it stands for: his words, the section ids, the word budget, 18 characters a line, a cross word where B begins.
'use strict';
const fs = require('fs'), path = require('path');
const F = require('../../app/assets/js/core/film.js');
const S = require('../../app/assets/js/core/slides.js');
let checks = 0, fails = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
const words = function (t) { return (String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu)) || []; };
function patterns(file) {
  const md = fs.readFileSync(path.join(__dirname, '../../prompts', file), 'utf8'), out = [], re = /### (.*)\n\nINPUT\n([\s\S]*?)\n\nANSWER\n(\{.*\})/g;
  for (let m; (m = re.exec(md));) out.push({ name: file + ' "' + m[1] + '"', input: m[2], ans: JSON.parse(m[3]) });
  check(file + ' ends with the INPUT template the app cuts off, and has a pattern for each of its cases', /\n## INPUT\n\n```\n[^`]*```\n$/.test(md) && out.length >= 2, out.length);
  return out;
}
// His sections from an INPUT: [[id, text], ...]
function his(input) {
  const out = []; let cur = null;
  input.split('\n').forEach(function (l) { const m = /^\[(intro|outro|\d+)\]$/.exec(l); if (m) { cur = [m[1], '']; out.push(cur); } else if (cur) cur[1] += (cur[1] && l ? '\n' : '') + l; });
  return out;
}
const okChange = function (c, ids, src) { return ids.indexOf(c.where) >= 0 && ['cut', 'changed', 'added'].indexOf(c.what) >= 0 && (c.what === 'added' || src.indexOf(c.was) >= 0) && words(c.why).length <= 8; };

patterns('write.md').forEach(function (p) {
  const mine = his(p.input), ids = p.ans.sections.map(function (s) { return s.id; }), txt = function (id) { return p.ans.sections.filter(function (s) { return s.id === id; })[0].text; };
  const want = ['intro'].concat(ids.slice(1, -1).map(function (x, k) { return String(k + 1); }), ['outro']);
  check(p.name + ': intro, 1..n, outro in order', JSON.stringify(ids) === JSON.stringify(want), ids);
  check(p.name + ': his intro and outro as given, empty ones empty', txt('intro') === mine[0][1] && txt('outro') === mine[mine.length - 1][1]);
  check(p.name + ': every middle section has words', p.ans.sections.slice(1, -1).every(function (s) { return words(s.text).length > 0; }));
  check(p.name + ': each change names a new section and quotes his words exactly', p.ans.changed.every(function (c) { return okChange(c, ids, p.input); }), p.ans.changed);
  // his words, in his order, but for the ones listed as changed
  let left = mine.map(function (s) { return s[1]; }).join('\n');
  p.ans.changed.forEach(function (c) { left = left.replace(c.was, ' '); });
  const got = words(p.ans.sections.map(function (s) { return s.text; }).join('\n')); let at = 0;
  check(p.name + ': every word not listed as changed is there, in his order', words(left).every(function (w) { at = got.indexOf(w, at) + 1; return at > 0; }), got.join(' '));
  if (!p.ans.changed.length) check(p.name + ': with nothing changed the texts are his exactly', JSON.stringify(p.ans.sections.map(function (s) { return s.text; })) === JSON.stringify(mine.map(function (s) { return s[1]; })));
});

patterns('cut.md').forEach(function (p) {
  const mine = his(p.input), target = Number(/= (\d+) words/.exec(p.input)[1]), before = mine.reduce(function (n, s) { return n + F.countWords(s[1]); }, 0);
  const after = Object.keys(p.ans.sections).reduce(function (n, k) { return n + F.countWords(p.ans.sections[k]); }, 0);
  check(p.name + ': the same section ids', JSON.stringify(Object.keys(p.ans.sections).sort()) === JSON.stringify(mine.map(function (s) { return s[0]; }).sort()));
  check(p.name + ': each text only from the words of its own section, in his order', mine.every(function (s) { const own = words(s[1]); let at = 0; return words(p.ans.sections[s[0]]).every(function (w) { at = own.indexOf(w, at) + 1; return at > 0; }); }));
  check(p.name + ': a section with words keeps some, an empty one stays empty', mine.every(function (s) { return !!s[1].trim() === !!p.ans.sections[s[0]].trim(); }));
  if (before > target) check(p.name + ': it ends between 90 % and 100 % of the target', after <= target && after >= 0.9 * target, [before, after, target]);
  else check(p.name + ': a script that fits comes back word for word, nothing listed', !p.ans.changed.length && mine.every(function (s) { return p.ans.sections[s[0]] === s[1]; }));
  check(p.name + ': exactly the changed sections are listed, his sentences quoted', p.ans.changed.every(function (c) { return okChange(c, mine.map(function (s) { return s[0]; }), p.input); })
    && mine.every(function (s) { return (p.ans.sections[s[0]] !== s[1]) === p.ans.changed.some(function (c) { return c.where === s[0]; }); }), p.ans.changed);
});

patterns('columns.md').forEach(function (p) {
  const said = p.input.split('MY NARRATION\n')[1], prop = F.codeProposal({ a: p.ans.a, b: p.ans.b, cross: p.ans.cross_word }, said, S.splitAt), parts = S.splitAt(said, p.ans.cross_word);
  check(p.name + ': the app accepts it (18 characters a line, the cross word in his narration)', !prop.problems.length, prop.problems);
  check(p.name + ': the camera crosses in the sentence about B, not before', !!parts && /[.?!]\s*(\S+)?$/.test(parts[0]) && !/[.?!]\s*\S/.test(parts[1].trim().replace(/[.?!]$/, '')), parts);
  check(p.name + ': at most 6 lines a column', [p.ans.a, p.ans.b].every(function (t) { return t.split('\n').length <= 6; }));
  check(p.name + ': code he gave is kept but for its line breaks', p.ans.changed.every(function (c) { return p.ans[c.where.toLowerCase()].replace(/\s/g, '') === c.was.replace(/\s/g, '') && p.input.indexOf(c.was) >= 0; }));
});

console.log('prompts_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
if (fails) process.exit(1);
