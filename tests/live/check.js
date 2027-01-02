// The live Gemini test's checks: the answer (as the page reads it) measured by the page's own code.
// node tests/live/check.js <task> <input.txt> <answer.json> <length>
// Write / Cut: sections, words of each, total against the allowed words, his words kept or not (word overlap).
// Slides: each section's spec through scene.js proposal (the rules that open or close "Accept slide N").
'use strict';
var fs = require('fs'), path = require('path');
var F = require(path.join(__dirname, '../../app/assets/js/core/film.js'));
var Q = require(path.join(__dirname, '../../app/assets/js/core/scene.js'));
var a = process.argv.slice(2), task = a[0], input = fs.readFileSync(a[1], 'utf8'), raw = fs.readFileSync(a[2], 'utf8'), len = Number(a[3]);
if (raw.indexOf('error:') === 0) { console.log('GEMINI ERROR: ' + raw.slice(6)); process.exit(2); }
var ans = JSON.parse(raw);
if (task === 'notes') { console.log(JSON.stringify(ans, null, 1)); console.log('SUMMARY notes: read by the page (youtube.js)'); process.exit(0); }
// His texts by marker, from the INPUT.
var his = {}, cur = null;
input.split('\n').forEach(function (l) { var m = /^\[(intro|outro|\d+)\]\s*$/.exec(l); if (m) { cur = m[1]; his[cur] = ''; } else if (cur) his[cur] += l + '\n'; });
var hisAll = Object.keys(his).map(function (k) { return his[k]; }).join(' ');
var hisWords = F.countWords(hisAll), allowed = len ? Math.round(len * F.RATE) : null;
function lower(t) { return F.wordsOf(t).map(function (w) { return w.word.toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, ''); }); }
if (task === 'scene') {
  var measure = function (t, px) { return Array.from(t).length * px * 0.55; }, ok = 0;
  (ans.sections || []).forEach(function (s) {
    var said = F.clean((his[s.id] || '').trim()), p = Q.proposal(s, said, measure, F.clean(hisAll));
    if (!p.problems.length) ok++;
    console.log('[' + s.id + '] recipe ' + s.recipe + (s.idea ? ' — idea: ' + s.idea : '') + (s.why ? ' — why: ' + s.why : ''));
    (s.steps || []).forEach(function (st, i) { console.log('    step ' + (i + 1) + ' cue "' + st.cue + '": ' + st.show); });
    console.log(p.problems.length ? '    ACCEPT CLOSED: ' + p.problems.join(' | ') : '    ACCEPT OPEN');
  });
  console.log('SUMMARY slides: ' + ok + ' of ' + (ans.sections || []).length + ' sections could be accepted');
  process.exit(0);
}
var secs = ans.sections || [], total = 0, hisSet = {};
lower(hisAll).forEach(function (w) { hisSet[w] = 1; });
console.log('changed (' + (ans.changed || []).length + '):');
(ans.changed || []).forEach(function (c) { console.log('  ' + c.where + ' ' + c.what + (c.was ? ' — was: ' + String(c.was).slice(0, 90) : '') + ' — why: ' + c.why); });
var notHis = 0, all = 0;
secs.forEach(function (s) {
  var n = F.countWords(s.text); total += n;
  lower(s.text).forEach(function (w) { all++; if (!hisSet[w]) notHis++; });
  console.log('[' + s.id + '] ' + n + ' words: ' + s.text);
});
// Words of his that are gone, and (Cut) words a section took from another section's text: texts shifted between ids.
var outSet = {}; secs.forEach(function (s) { lower(s.text).forEach(function (w) { outSet[w] = 1; }); });
var gone = lower(hisAll).filter(function (w) { return !outSet[w]; }).length, moved = 0;
if (task === 'cut') secs.forEach(function (s) {
  var own = {}; lower(his[s.id] || '').forEach(function (w) { own[w] = 1; });
  var m = lower(s.text).filter(function (w) { return !own[w] && hisSet[w]; }).length;
  if (m > 2) console.log('  MOVED? [' + s.id + '] ' + m + ' words not in its own section');
  moved += m;
});
console.log('his words gone: ' + gone + ' of ' + lower(hisAll).length + (task === 'cut' ? '; words from another section: ' + moved : ''));
var mids = secs.length - 2;
console.log('SUMMARY ' + task + ': ' + secs.length + ' sections (' + mids + ' middle), ' + total + ' words (his ' + hisWords + (allowed ? ', allowed ' + allowed + (total > allowed ? ', OVER by ' + (total - allowed) : ', fits') : '') + '), '
  + notHis + ' of ' + all + ' words not in his text');
