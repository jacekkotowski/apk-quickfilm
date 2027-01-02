// 0.75: the title and the notes he pastes into YouTube (his ask, 2027-01-02). ask(film) = what Gemini gets (prompts/notes.md):
// his title, what the film says, his whole text with its marks [3], his sources. read(film, answer) = the two texts, put together
// here by rules: his title stays, a number that is not in his text throws its line out, a mark [3] stays only where his text
// has it, his sources go in word for word, and both texts keep YouTube's limits. plain(film) = the same without Gemini.
// Limits and hashtag rules: ai-film-lab-v2/docs/tech/youtube-text.md. No DOM; runs in node too (youtube_test.js).
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports, F = node ? require('./film.js') : root.QFFilm, N = node ? require('./filling.js') : root.QFFilling;
  var TITLE_MAX = 100, NOTES_MAX = 5000, TITLE_TAGS = 2, TAGS = 5, POINTS = 8, SHORT_S = 180;
  function s(x) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); }
  // YouTube refuses < and > in both texts.
  function safe(t) { return String(t).replace(/</g, '‹').replace(/>/g, '›'); }
  function untitled(film) { return !s(film.title) || film.title === F.UNTITLED; }
  function spoken(film) { return film.sections.map(F.spoken).filter(function (t) { return t.trim(); }).join('\n\n'); }
  function words(t) { return (String(t).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []); }
  // His whole text as he pasted it, with its marks; only while it is still this film's text.
  function full(film) {
    var said = words(spoken(film)), has = {};
    if (!film.full || !said.length) return '';
    words(film.full).forEach(function (w) { has[w] = 1; });
    return said.filter(function (w) { return has[w]; }).length >= 0.6 * said.length ? film.full : '';
  }
  function input(film) {
    var said = spoken(film), all = full(film), src = film.sources || [];
    return 'TITLE: ' + (untitled(film) ? '(none: write one)' : s(film.title)) + '\n\nTHE FILM SAYS:\n' + said
      + (all && all.trim() !== said.trim() ? '\n\nMY FULL TEXT' + (src.length ? ' ([n] names a source)' : '') + ':\n' + all : '')
      + '\n\nSOURCES:\n' + (src.length ? src.join('\n') : '(none)');
  }
  var STR = { type: 'STRING' }, LIST = { type: 'ARRAY', items: STR };
  function obj(o) { return { type: 'OBJECT', properties: o, required: Object.keys(o), propertyOrdering: Object.keys(o) }; }
  function schema() { return obj({ lead: STR, points: { type: 'ARRAY', items: obj({ text: STR, source: STR }) }, title: STR, title_tags: LIST, tags: LIST }); }
  function ask(film) { return JSON.stringify({ input: input(film), schema: JSON.stringify(schema()) }); }

  // "#Sleep Science" -> "#SleepScience"; '' when it is no hashtag (only digits, or nothing).
  function tag(t) {
    var w = String(t == null ? '' : t).replace(/[^\p{L}\p{N}_\s-]/gu, '').trim().split(/[\s-]+/).filter(Boolean);
    var out = w.length > 1 ? w.map(function (x) { return x.charAt(0).toUpperCase() + x.slice(1); }).join('') : w.join('');
    return /\p{L}/u.test(out) ? '#' + out : '';
  }
  function tags(list, most) {
    var seen = {};
    return (Array.isArray(list) ? list : []).map(tag).filter(function (t) { var k = t.toLowerCase(); if (!t || seen[k] || k === '#shorts') return false; seen[k] = 1; return true; }).slice(0, most);
  }
  // The title with as many of the hashtags as YouTube's 100 characters hold; his title is never shortened.
  function titled(title, list) {
    var t = safe(s(title));
    for (var n = list.length; n > 0; n--) { var x = t + ' ' + list.slice(0, n).join(' '); if (x.length <= TITLE_MAX) return x; }
    return t;
  }
  function newNumbers(t, his) { return N.numbers(t).filter(function (n) { return !(Number(n) <= 2) && his.indexOf(n) < 0; }); }
  function marksOf(t) { var out = []; (String(t).match(/\[[\d\s,;–-]+\]/g) || []).forEach(function (m) { F.markNumbers(m).forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); }); }); return out; }
  // The marks a line may carry: those in the paragraph of his text that it is made from.
  function marksFor(text, asked, paras) {
    var best = null, most = 0, w = words(text);
    paras.forEach(function (p) { var has = {}, n; words(p).forEach(function (x) { has[x] = 1; }); n = w.filter(function (x) { return has[x]; }).length; if (n > most) { most = n; best = p; } });
    var may = best ? marksOf(best) : [];
    return marksOf('[' + String(asked || '').replace(/[^\d,;–-]+/g, ',').replace(/^,+|,+$/g, '') + ']').filter(function (n) { return may.indexOf(n) >= 0; });
  }
  function put(lead, points, sources, tagLine) {
    return [lead, points.join('\n'), sources.length ? 'Sources\n' + sources.join('\n') : '', tagLine].filter(function (x) { return x; }).join('\n\n');
  }
  function firstSentence(film) {
    var t = s(spoken(film)), m = /^.+?[.!?…](?=\s|$)/.exec(t.replace(/\b([ap])\.m\./g, '$1 m '));
    return m ? t.slice(0, m[0].length) : t.slice(0, 150);
  }
  // A point that only says the lead again: 7 in 10 of the shorter one's words are in the other.
  function again(a, b) {
    var x = words(a), y = words(b), has = {}; if (x.length > y.length) { var z = x; x = y; y = z; }
    y.forEach(function (w) { has[w] = 1; }); return x.length > 3 && x.filter(function (w) { return has[w]; }).length >= 0.7 * x.length;
  }
  function shorts(seconds) { return seconds > 0 && seconds <= SHORT_S ? ['#Shorts'] : []; }

  // {title, notes, out: [lines thrown out for a number that is not his], left: lines left out for the limit}, or null: unreadable.
  function read(film, answer, seconds) {
    var a; try { a = typeof answer === 'string' ? JSON.parse(answer) : answer; } catch (e) { return null; }
    if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
    var all = full(film), said = spoken(film), his = N.numbers(said + '\n' + all + '\n' + (film.title || '')), paras = (all || said).split(/\n\s*\n/), out = [], left = 0;
    function take(t) { t = s(t); if (t && newNumbers(t, his).length) { out.push(t); return ''; } return t; }
    var lead = take(a.lead) || firstSentence(film), tt = tags(a.title_tags, TITLE_TAGS), line = tags(tt.concat(Array.isArray(a.tags) ? a.tags : []), TAGS).concat(shorts(seconds)).join(' ');
    var points = (Array.isArray(a.points) ? a.points : []).map(function (p) {
      var t = take(String(p && p.text || '').replace(/^\s*[•*-]\s*/, '').replace(/\s*\[[\d\s,;–-]+\]/g, '')), m = t ? marksFor(t, p.source, paras) : [];
      return t && !again(lead, t) ? '• ' + t + (m.length ? ' [' + m.join(', ') + ']' : '') : '';
    }).filter(Boolean).slice(0, POINTS);
    var src = film.sources || [], title = untitled(film) ? take(a.title) || F.UNTITLED : film.title, notes = safe(put(lead, points, src, line));
    while (notes.length > NOTES_MAX && points.length) { points.pop(); left++; notes = safe(put(lead, points, src, line)); }
    return { title: titled(title, tt), notes: notes, out: out, left: left };
  }
  function plain(film, seconds) { return { title: titled(film.title, []), notes: safe(put(firstSentence(film), [], film.sources || [], shorts(seconds).join(' '))), out: [], left: 0 }; }

  var api = { TITLE_MAX: TITLE_MAX, NOTES_MAX: NOTES_MAX, input: input, schema: schema, ask: ask, tag: tag, tags: tags, titled: titled, read: read, plain: plain, full: full };
  if (node) module.exports = api; else root.QFYouTube = api;
})(typeof window !== 'undefined' ? window : this);
