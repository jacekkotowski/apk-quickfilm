// The film model, the word budget, the split of pasted text and the export to the desktop's files.
// Plain JS, no libraries, no DOM: the same file runs in the WebView, in desktop Chromium and in node (tests).
// It never changes his words. It only counts them and marks what is over.
(function (root) {
  'use strict';
  var N = (typeof module !== 'undefined' && module.exports) ? require('./counted.js') : root.QFCounted;

  var MODEL_VERSION = 1;
  // Words per second of a finished film, measured on his six newest (0.60, plan 2026-12-24 §1: speed 1.2 to 1.25, pauses
  // cut): 2,087 words in 973.4 s, together 2.14; the slowest 1.88, the fastest 2.40. Until 0.59 it was 1.47, his slowest
  // film at the speed he spoke, and every one of the six would have been called too long.
  var RATE = 2.14, OLD_RATE = 1.47;
  // Target lengths in seconds; null = no limit.
  var LENGTHS = [60, 180, null];
  // How the allowed words are split when nothing else is said (write-to-fit, measured on Bauhaus 37 / 116 / 63).
  var SHARE = { intro: 0.15, middle: 0.55, outro: 0.30 };
  // The desktop's file names (ai-film-lab-v2 film/ffilm/booth.py: PART_FILES, NARRATION_FILE).
  var FILES = { intro: 'script_intro.txt', middle: 'narration.txt', outro: 'script_outro.txt' };
  // A narration paragraph that is only this is a picture with no words (booth.py compose_hint).
  var NO_WORDS = '-';

  // ---- text ----

  // Line ends to \n and letters to their composed form (NFC): "a" + combining ogonek becomes "ą".
  // Neither changes a word; both make counting, captions and the desktop see the same letters.
  function clean(text) {
    var t = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/\u200b/g, '');
    return t.normalize ? t.normalize('NFC') : t;
  }

  // A word is a run of non-space characters holding at least one letter or digit (any alphabet).
  // So "się", "ŻÓŁW" and "e-mail" are one word each; a lone "-" or "—" is not a word.
  var WORD = /[\p{L}\p{N}]/u;
  function wordsOf(text) {
    var out = [], re = /\S+/g, m, t = clean(text);
    while ((m = re.exec(t)) !== null) if (WORD.test(m[0])) out.push({ word: m[0], start: m.index, end: m.index + m[0].length });
    return out;
  }
  function countWords(text) { return wordsOf(text).length; }

  // Paragraphs: split on blank lines (a line holding only spaces is blank, as on the desktop).
  // Each paragraph is trimmed at its ends; what is inside is kept exactly.
  function paragraphs(text) {
    var t = clean(text).trim();
    if (!t) return [];
    return t.split(/\n[ \t ]*\n/).map(function (p) { return p.replace(/^\s+|\s+$/g, ''); }).filter(function (p) { return p.length > 0; });
  }

  // ---- the film ----

  function newId() {
    return 'f' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
  }
  // Every section has a key that stays with it when sections move: its takes are kept under films/<id>/<key>/.
  // The intro is "intro", the outro "outro", a middle section "s" + random letters and digits.
  function newKey() { return 's' + Date.now().toString(36).slice(-4) + Math.floor(Math.random() * 1e9).toString(36); }
  function section(kind, text) { return { kind: kind, text: clean(text), key: kind === 'middle' ? newKey() : kind }; }
  // Gives a key to every section that has none (films saved before step 2) or shares one; returns the film.
  // 0.68: the first section is the intro and the last one the outro, whichever they are, so a key says nothing about the place:
  // the section that began as "outro" keeps that key, and its takes, when another one is moved behind it.
  function ensureKeys(film) {
    var seen = {}, added = false, uses = {};
    film.sections.forEach(function (s) { uses[s.key] = (uses[s.key] || 0) + 1; });
    film.sections.forEach(function (s) {
      var want = s.key, end = s.kind !== 'middle';
      if (typeof want !== 'string' || !/^[a-z0-9-]{1,64}$/.test(want) || seen[want] || want === COVER_KEY
        || (!end && (want === 'intro' || want === 'outro') && uses[want] > 1)) want = end && !seen[s.kind] && !uses[s.kind] ? s.kind : newKey();
      if (s.key !== want) added = true;
      s.key = want; seen[want] = true;
    });
    // Not saved with the film (not enumerable): tells a screen the keys are new and the film should be saved once.
    if (added) Object.defineProperty(film, 'keysAdded', { value: true, enumerable: false, configurable: true });
    return film;
  }

  // A new film: intro, one middle section, outro, all empty.
  function newFilm(title, length) {
    var now = new Date().toISOString();
    return { version: MODEL_VERSION, id: newId(), title: clean(title).trim() || UNTITLED, length: checkLength(length), rate: RATE,
      sections: [section('intro', ''), section('middle', ''), section('outro', '')], created: now, updated: now };
  }
  function checkLength(length) {
    if (length === undefined || length === null || length === '' || length === 'none') return null;
    var n = Number(length);
    if (LENGTHS.indexOf(n) < 0) throw new Error('length must be 60, 180 or null, not ' + length);
    return n;
  }

  // Pasted text -> sections. One paragraph = one section; a paste with no blank line at all is split at every line
  // break (0.45: his phone's paste of 2026-12-22 had 11 lines and no blank line, so it was one section).
  // opts.intro: the first paragraph is the intro. opts.outro: the last paragraph is the outro.
  // Without them every paragraph is a middle section and the intro / outro stay empty.
  function split(text, opts) {
    opts = opts || {};
    var ps = paragraphs(text), intro = '', outro = '';
    if (ps.length === 1) ps = ps[0].split('\n').map(function (p) { return p.trim(); }).filter(function (p) { return p.length > 0; });
    if (opts.intro && ps.length) intro = ps.shift();
    if (opts.outro && ps.length) outro = ps.pop();
    var mid = ps.length ? ps : [''];
    return [section('intro', intro)].concat(mid.map(function (p) { return section('middle', p); }), [section('outro', outro)]);
  }

  // ---- 0.75: a text with its title on top and its sources below (as he writes them): the title is the film's, the sources and
  // the marks [3] are not read out loud. They are kept for the notes on YouTube (youtube.js): film.sources = his lines as he wrote
  // them, film.full = the whole text with its marks, also what Cut takes out of the film later. ----
  var UNTITLED = 'Untitled film', TITLE_LINE = 12;
  var SOURCES = /^[#*_\s]*(?:sources?|references?|bibliography|further reading|works cited|źródł[ao]|bibliografia|literatura|przypisy)(?: (?:and|i) \p{L}+)?[*_\s]*:?[*_\s]*$/iu;
  var MARK = /[ \t\u00a0]*\[(\d{1,3}(?:\s*[,;–-]\s*\d{1,3})*)\](?:\(https?:[^)\s]*\))?/g;
  // The numbers of one mark: "[3]", "[3, 5]", "[3-5]".
  function markNumbers(m) {
    var out = [];
    String(m).replace(/[\[\]\s]/g, '').split(/[,;]/).forEach(function (x) { var r = /^(\d+)(?:[–-](\d+))?$/.exec(x); if (r) for (var n = Number(r[1]), to = Math.min(n + 30, Number(r[2] || n)); n <= to; n++) out.push(n); });
    return out;
  }
  function unmark(text, most) { var n = 0; return { text: clean(text).replace(MARK, function (all, inner) { if (!markNumbers(inner).every(function (k) { return k >= 1 && k <= most; })) return all; n++; return ''; }), n: n }; }
  // The heading on top: one short line with no full stop, and more text under it.
  function headline(text) {
    var ps = paragraphs(text), t = (ps[0] || '').replace(/^#+\s*|^\*\*|\*\*$/g, '').trim();
    return ps.length > 1 && t.indexOf('\n') < 0 && countWords(t) > 0 && countWords(t) <= TITLE_LINE && !/[.!?…,;:]["”']?$/.test(t) ? { title: t, rest: ps.slice(1).join('\n\n') } : null;
  }
  // His text cut at the line "Sources": {text, sources: his lines}. links = [{line, label, url}]: a paste loses the addresses behind
  // its words; the page finds them (write.js) and they go behind the same words again.
  function cutSources(text, links) {
    var ls = clean(text).split('\n'), at = -1;
    ls.forEach(function (l, k) { if (at < 0 && SOURCES.test(l) && ls.slice(k + 1).some(function (x) { return x.trim(); })) at = k; });
    if (at < 0) return { text: clean(text), sources: [] };
    return { text: ls.slice(0, at).join('\n').trim(), sources: ls.slice(at + 1).map(function (l) { return linked(l.trim(), links); }).filter(Boolean) };
  }
  function flat(t) { return String(t).replace(/^\s*(?:\d+[.)]|\[\d+\]|[-•*])\s*/, '').replace(/\s+/g, ' ').trim(); }
  function linked(line, links) {
    line = line.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 $2');
    (links || []).forEach(function (k) {
      if (flat(k.line) !== flat(line.replace(/ https?:\S+/g, '')) || line.indexOf(k.url) >= 0) return;
      var at = k.label ? line.lastIndexOf(k.label) : -1, end = at < 0 ? line.length : at + k.label.length;
      line = line.slice(0, end) + ' ' + k.url + line.slice(end);
    });
    return line;
  }
  function keep(film, full, sources) { if (full) film.full = full; else delete film.full; if (sources.length) film.sources = sources; else delete film.sources; }
  // Paste and split. Returns what was set aside: {title: taken from his text or '', sources: how many, marks: how many}.
  function pasteInto(film, text, opts) {
    var c = cutSources(text, opts && opts.links), h = headline(c.text), own = film.title !== UNTITLED, took = '';
    if (h && (!own || titleKey(h.title) === titleKey(film.title))) { c.text = h.rest; if (!own) { took = h.title; film.title = h.title; } }
    var u = unmark(c.text, c.sources.length);
    film.sections = split(u.text, opts); keep(film, c.text, c.sources); touch(film);
    return { title: took, sources: c.sources.length, marks: u.n };
  }
  // The same for a text that stands in the sections already (pasted into one of them). null = nothing to set aside.
  function setAside(film, links) {
    var at = -1, c = null, marks = 0, took = '';
    film.sections.forEach(function (s, i) { if (at < 0) { c = cutSources(s.text, links); if (c.sources.length) at = i; } });
    if (at < 0) return null;
    var rest = film.sections.slice(at + 1).map(function (s) { return s.text; }).join('\n').split('\n').map(function (l) { return linked(l.trim(), links); }).filter(Boolean);
    film.sections[at].text = c.text;
    film.sections.slice(at + 1).forEach(function (s) { s.text = ''; });
    var first = film.sections.filter(function (s) { return countWords(s.text); })[0], h = first && film.title === UNTITLED ? headline(first.text) : null;
    if (h) { took = h.title; film.title = h.title; first.text = h.rest; }
    var all = film.sections.map(function (s) { return s.text; }).filter(function (t) { return t.trim(); }).join('\n\n'), sources = c.sources.concat(rest);
    film.sections.forEach(function (s) { var u = unmark(s.text, sources.length); s.text = u.text; marks += u.n; });
    film.sections = film.sections.filter(function (s, i) { return i < at || s.kind !== 'middle' || countWords(s.text); });
    if (film.sections.length < 3) film.sections.splice(1, 0, section('middle', ''));
    keep(film, all, sources); touch(film);
    return { title: took, sources: sources.length, marks: marks };
  }

  // A film made from pasted text: split() with the same options.
  function fromText(title, length, text, opts) {
    var f = newFilm(title, length);
    f.sections = split(text, opts);
    return f;
  }

  // Index checks: intro is always first, outro always last, at least one middle section.
  function middleRange(film) { return [1, film.sections.length - 2]; }
  function touch(film) { film.updated = new Date().toISOString(); return film; }

  function setText(film, i, text) {
    if (!film.sections[i]) throw new Error('no section ' + i);
    film.sections[i].text = clean(text);
    return touch(film);
  }
  function setTitle(film, title) { film.title = clean(title).trim() || UNTITLED; return touch(film); }
  function setLength(film, length) { film.length = checkLength(length); return touch(film); }
  function setRate(film, rate) {
    var r = Number(rate);
    if (!(r > 0.3 && r < 5)) throw new Error('rate must be words per second between 0.3 and 5');
    film.rate = r; return touch(film);
  }

  // An AI answer's sections ({id, text}) -> intro, middles, outro. A text of "-" or only spaces is empty; an empty middle
  // section is dropped (counted in `dropped`); blank lines inside one section are made single, so it stays one section.
  function answerPlan(list) {
    list = list || [];
    var norm = function (t) { t = clean(t == null ? '' : String(t)).trim(); return t === NO_WORDS ? '' : t.replace(/\n[ \t]*\n+/g, '\n'); };
    var intro = '', outro = '', mids = [], dropped = 0, twice = 0, hasIntro = false, hasOutro = false;
    list.forEach(function (s) {
      var id = String(s && s.id != null ? s.id : '').toLowerCase(), t = norm(s && s.text);
      if (id === 'intro' && !hasIntro) { intro = t; hasIntro = true; return; }
      if (id === 'outro' && !hasOutro) { outro = t; hasOutro = true; return; }
      if (t) mids.push(t); else dropped++;
    });
    // 0.75: the quick model gave his intro once more as section 1: the same words again are left out.
    mids = mids.filter(function (t) { var k = wordKey(t), again = k.length > 20 && (k === wordKey(intro) || k === wordKey(outro)); if (again) twice++; return !again; });
    return { intro: intro, mids: mids, outro: outro, dropped: dropped, twice: twice };
  }
  // Puts a plan into the film. As many middles as the film has: each text into its own section (key, slide, takes kept).
  // Otherwise the middle sections are made again, one per answer section, never an empty one (at least one stays).
  function applyAnswer(film, plan) {
    var n = film.sections.length, hisMid = n - 2;
    if (!film.full) film.full = film.sections.map(function (s) { return s.text; }).filter(function (t) { return t.trim(); }).join('\n\n');   // 0.75: what Cut takes out can still stand in the notes
    film.sections[0].text = clean(plan.intro); film.sections[n - 1].text = clean(plan.outro);
    if (plan.mids.length === hisMid) plan.mids.forEach(function (t, k) { film.sections[k + 1].text = clean(t); });
    else {
      var mids = plan.mids.length ? plan.mids : [''];
      film.sections = [film.sections[0]].concat(mids.map(function (t) { return section('middle', t); }), [film.sections[n - 1]]);
    }
    return touch(film);
  }

  // A new empty middle section at index `at` (1 .. sections.length-1); default: just before the outro.
  function addSection(film, at, text) {
    var n = film.sections.length;
    if (at === undefined || at === null) at = n - 1;
    if (at < 1 || at > n - 1) throw new Error('a middle section goes between the intro and the outro');
    film.sections.splice(at, 0, section('middle', text || ''));
    touch(film);
    return at;
  }
  function removeSection(film, i) {
    var r = middleRange(film);
    if (i < r[0] || i > r[1]) throw new Error('only a middle section can be removed');
    if (r[1] - r[0] < 1) throw new Error('a film keeps at least one middle section');
    film.sections.splice(i, 1);
    return touch(film);
  }
  // Moves a section to any place. 0.68, his ask: also before the intro and behind the outro. The first is then the intro and the
  // last the outro; every section keeps its key, so its takes and its picture go with it.
  function moveSection(film, from, to) {
    var last = film.sections.length - 1;
    if (!(from >= 0 && from <= last && to >= 0 && to <= last)) throw new Error('no such place in the film');
    var s = film.sections.splice(from, 1)[0];
    film.sections.splice(to, 0, s);
    film.sections.forEach(function (x, i) { x.kind = i === 0 ? 'intro' : i === last ? 'outro' : 'middle'; });
    return touch(film);
  }

  // ---- 0.59: split one section into two at a place in its text, join two neighbours. His words are kept exactly, in his
  // order. A take holds the words as they were: section.redo = the number of the newest take made before the change, so
  // that take no longer counts as recorded (nothing is deleted; a newer take, or his own "Use take", counts again).
  // 0.60: and section.said = {"2": the words he read in take 2}: a take whose words are no longer the section's (compared
  // without case and punctuation) does not count either; the film would have the old voice under new captions.
  // 0.61: and a take he did not end himself (Next part, Done) does not count: brokenOff.
  function needsRedo(s, takeNo) {
    if (!(takeNo > 0)) return false;
    if (brokenOff(s, takeNo)) return true;
    var was = s.said && s.said[takeNo];
    return typeof was === 'string' ? wordKey(was) !== wordKey(spoken(s)) : !!(s.redo && takeNo <= s.redo);
  }
  // Take takeNo holds the section's words as they are now: he has just read them, or he says that the take is good.
  function heard(s, takeNo) { if (takeNo > 0) { if (!s.said) s.said = {}; s.said[takeNo] = spoken(s); setUnfinished(s, takeNo, false); } return s; }
  // 0.61: section.unfinished = [2]: the takes that have begun and that he has not ended himself. Written when a take begins, so
  // one broken off by Again, by leaving, by a call or by the phone closing the app is kept, but is not the section's take.
  function begins(s, takeNo) { if (takeNo > 0) setUnfinished(s, takeNo, true); return s; }
  function brokenOff(s, takeNo) { return !!s.unfinished && s.unfinished.indexOf(takeNo) >= 0; }
  function setUnfinished(s, takeNo, on) {
    var l = (s.unfinished || []).filter(function (n) { return n !== takeNo; }); if (on) l.push(takeNo);
    if (l.length) s.unfinished = l; else delete s.unfinished;
  }
  function wordKey(t) { return clean(t).toLowerCase().replace(/[^\p{L}\p{N}%$€£°+=]+/gu, ' ').trim(); }
  function checkSaid(o) {
    var out = {}, any = false;
    if (o && typeof o === 'object' && !Array.isArray(o)) Object.keys(o).forEach(function (k) { if (/^[1-9]\d*$/.test(k) && typeof o[k] === 'string') { out[k] = o[k]; any = true; } });
    return any ? out : null;
  }
  function redo(s, taken) { var n = taken ? taken(s.key) : 0; if (n > 0) s.redo = n; else delete s.redo; }
  // The two texts when `text` is split at the character `at` (inside a word: before that word), or null when one side has no words.
  function splitText(text, at) {
    var t = clean(text); at = Math.max(0, Math.min(t.length, at | 0));
    if (at < t.length && /\S/.test(t[at])) while (at > 0 && /\S/.test(t[at - 1])) at--;
    var a = t.slice(0, at).trim(), b = t.slice(at).trim();
    return countWords(a) && countWords(b) ? [a, b] : null;
  }
  // Splits section i at `at`. The first half keeps the section (its slide or photo), the outro stays last. taken(key) = the
  // number of its newest take, 0 for none. Returns the new section's index, or -1 when there is nothing to split there.
  function splitSection(film, i, at, taken) {
    var s = film.sections[i]; if (!s) throw new Error('no section ' + i);
    var two = splitText(s.text, at); if (!two) return -1;
    var last = s.kind === 'outro', fresh = section('middle', last ? two[0] : two[1]);
    s.text = last ? two[1] : two[0];
    if (s.noSlide) fresh.noSlide = true;
    redo(s, taken);
    film.sections.splice(last ? i : i + 1, 0, fresh);
    touch(film);
    return last ? i : i + 1;
  }
  // May section i be joined with the next one? A film keeps one middle section.
  function canJoin(film, i) { return i >= 0 && i < film.sections.length - 1 && film.sections.length > 3; }
  // Joins section i with the next. The intro and the outro stay what they are; of two middle sections the one with the picture
  // stays (the first, when both have one), else the one with words. Returns {lost: true} when a slide or photo is left out.
  function joinSections(film, i, taken) {
    if (!canJoin(film, i)) throw new Error('these sections cannot be joined');
    var a = film.sections[i], b = film.sections[i + 1], pic = function (s) { return !!(s.slide || s.photo); };
    var keep = a.kind === 'intro' ? a : b.kind === 'outro' ? b : pic(a) ? a : pic(b) ? b : countWords(a.text) ? a : b, gone = keep === a ? b : a;
    var ta = a.text.trim(), tb = b.text.trim(), text = !ta ? tb : !tb ? ta : ta + (/\n/.test(ta + tb) ? '\n' : ' ') + tb;
    if (text !== keep.text.trim()) redo(keep, taken);
    keep.text = text;
    film.sections.splice(i, 2, keep);
    touch(film);
    return { lost: pic(gone) };
  }

  // A short name for a section: "Intro", "1", "2", ..., "Outro".
  function label(film, i) {
    var k = film.sections[i].kind;
    return k === 'intro' ? 'Intro' : k === 'outro' ? 'Outro' : String(i);
  }

  // ---- the budget ----

  function r1(x) { return Math.round(x * 10) / 10; }

  // Words allowed for the whole film and per section, or null when the film has no limit.
  function allowance(film) {
    if (film.length == null) return null;
    var rate = film.rate || RATE, total = Math.round(film.length * rate);
    var nMid = film.sections.length - 2;
    return { total: total, intro: Math.round(total * SHARE.intro), middle: Math.round(total * SHARE.middle / Math.max(1, nMid)), outro: Math.round(total * SHARE.outro) };
  }

  // Counts every section and the whole film. Changes nothing. 0.60: a section is over its share only while the whole film
  // is too long: a film that fits has nothing to cut, however uneven its sections are.
  function budget(film) {
    var rate = film.rate || RATE, al = allowance(film), tAllowed = al ? al.total : null;
    var all = film.sections.map(function (s) { return wordsOf(s.text); });
    var sum = all.reduce(function (n, ws) { return n + ws.length; }, 0), long = tAllowed != null && sum > tAllowed;
    var secs = film.sections.map(function (s, i) {
      var n = all[i].length, allowed = al ? al[s.kind] : null, over = long && n > allowed;
      return { index: i, kind: s.kind, label: label(film, i), words: n, seconds: r1(n / rate), allowed: allowed,
        left: allowed == null ? null : allowed - n, over: over, overStart: over ? all[i][allowed].start : -1 };
    });
    return { rate: rate, limitSeconds: film.length, sections: secs,
      total: { words: sum, seconds: r1(sum / rate), allowed: tAllowed, left: tAllowed == null ? null : tAllowed - sum, over: long },
      anyOver: long };
  }

  // ---- JSON ----

  function toJSON(film) { return JSON.stringify(film, null, 1); }

  // Reads a saved film and checks its shape. Throws on anything that is not a film.
  function fromJSON(text) {
    var o = typeof text === 'string' ? JSON.parse(text) : text;
    if (!o || typeof o !== 'object' || !Array.isArray(o.sections)) throw new Error('not a film');
    if (o.version !== MODEL_VERSION) throw new Error('unknown film version ' + o.version);
    if (typeof o.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(o.id)) throw new Error('bad film id');
    var s = o.sections;
    if (s.length < 3 || s[0].kind !== 'intro' || s[s.length - 1].kind !== 'outro') throw new Error('a film is intro, sections, outro');
    for (var i = 1; i < s.length - 1; i++) if (s[i].kind !== 'middle') throw new Error('section ' + i + ' is not a middle section');
    for (var j = 0; j < s.length; j++) if (typeof s[j].text !== 'string') throw new Error('section ' + j + ' has no text');
    for (var k = 0; k < s.length; k++) if (s[k].slide != null) s[k].slide = checkSlide(s[k].slide, 'section ' + k);
    for (var q = 0; q < s.length; q++) if (s[q].photo != null) s[q].photo = checkPhoto(s[q].photo, 'section ' + q);
    for (var z = 0; z < s.length; z++) if (s[z].noSlide !== true) delete s[z].noSlide;   // 0.28: only true means "no slide"
    for (var w = 0; w < s.length; w++) { var fl = formOf(s[w].fill); if (fl) s[w].fill = fl; else delete s[w].fill; }   // 0.63
    for (var y = 0; y < s.length; y++) if (!(s[y].redo > 0 && s[y].redo === Math.floor(s[y].redo))) delete s[y].redo;   // 0.59
    if (o.cover !== true) delete o.cover;   // 0.25: only true means a cover
    o.length = checkLength(o.length);
    if (typeof o.full !== 'string' || !o.full) delete o.full;   // 0.75
    o.sources = (Array.isArray(o.sources) ? o.sources : []).filter(function (x) { return typeof x === 'string' && x; }); if (!o.sources.length) delete o.sources;
    if (!o.youtube || typeof o.youtube.title !== 'string' || typeof o.youtube.notes !== 'string') delete o.youtube; else o.youtube = { title: o.youtube.title, notes: o.youtube.notes };
    if (!(o.rate > 0) || o.rate === OLD_RATE) o.rate = RATE;   // 0.60: every film saved until 0.59 holds the old rate
    s.forEach(function (x) { x.said = checkSaid(x.said); if (!x.said) delete x.said; });   // 0.60
    s.forEach(function (x) { x.unfinished = (Array.isArray(x.unfinished) ? x.unfinished : []).filter(function (n) { return n > 0 && n === Math.floor(n); }); if (!x.unfinished.length) delete x.unfinished; });   // 0.61
    return ensureKeys(o);
  }


  // ---- slides (0.14): optional section.slide = {kind, ...}; a film without it loads as before ----
  // Shapes (the engine draws them later): title {title, subtitle}, points {points: [2..5]}, number {number, caption},
  // code {a, b, cross}, chart {rows: [{label, value}]}, diagram {edges: [{from, to}]}.
  // 0.40: scene {idea, recipe, title, params, cues, shows}: a picture of the desktop's kit (js/core/scene.js), made by
  // ☢️ Slides and kept as he accepted it (the numbers already resolved, one cue word a step).
  var SLIDE_KINDS = ['title', 'points', 'number', 'code', 'chart', 'diagram', 'scene'];
  var SCENE_RECIPES = ['T02', 'T05', 'T07', 'T08', 'T10', 'T11', 'T12', 'T21', 'T22', 'T23', 'T24', 'T25', 'P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10'];   // 0.41: T08, 0.42: T11, 0.43: T12, 0.44: T10; 0.63: the library's plots (js/core/plots.js); 0.64: P05-P10, its shelves Tests and Map (js/core/schemes.js); 0.73: T21-T24, pictures of things (js/core/things.js); 0.74: T25, his symbols
  var CODE_MAX = 18;   // characters per code line that still read on the phone (evidence-short skill)
  var CODE_WIDEST = 26;   // 0.63: in a code template of the library with his longer names (56 px, the kit's smallest letter)
  // 0.63: a picture of the library keeps its form {pic, v} (js/core/library.js): what he filled in, to change it again.
  function formOf(o) { return o && typeof o === 'object' && !Array.isArray(o) && typeof o.pic === 'string' && o.pic && o.v && typeof o.v === 'object' && !Array.isArray(o.v) ? { pic: o.pic, v: JSON.parse(JSON.stringify(o.v)) } : null; }
  function str(x) { return typeof x === 'string' ? clean(x) : ''; }
  // "name: value" per line. The value is the text after the last colon, a number (comma or dot). Returns {rows, bad:[{line, text}]}.
  function parseChart(text) {
    var rows = [], bad = [];
    clean(text).split('\n').forEach(function (raw, i) {
      var t = raw.trim(); if (!t) return;
      var k = t.lastIndexOf(':'), label = k > 0 ? t.slice(0, k).trim() : '', v = k > 0 ? t.slice(k + 1).trim().replace(',', '.') : '';
      if (label && /^-?(\d+\.?\d*|\.\d+)$/.test(v)) rows.push({ label: label, value: Number(v) }); else bad.push({ line: i + 1, text: t });
    });
    return { rows: rows, bad: bad };
  }
  // "A -> B" per line. Returns {edges, bad}.
  function parseDiagram(text) {
    var edges = [], bad = [];
    clean(text).split('\n').forEach(function (raw, i) {
      var t = raw.trim(); if (!t) return;
      var p = t.split('->').map(function (x) { return x.trim(); });
      if (p.length === 2 && p[0] && p[1]) edges.push({ from: p[0], to: p[1] }); else bad.push({ line: i + 1, text: t });
    });
    return { edges: edges, bad: bad };
  }
  // A slide with the shape checked and the strings cleaned; throws only for a wrong shape (an unknown kind, a field of the wrong type).
  // Content that is merely unfinished (one point, an empty title) is not an error here: see slideProblems.
  function checkSlide(sl, where) {
    var out = checkShape(sl, where), form = formOf(sl.form);
    if (form) out.form = form;
    return out;
  }
  function checkShape(sl, where) {
    var bad = function (m) { throw new Error(where + ': ' + m); };
    if (!sl || typeof sl !== 'object' || Array.isArray(sl)) bad('slide is not an object');
    if (SLIDE_KINDS.indexOf(sl.kind) < 0) bad('unknown slide kind ' + JSON.stringify(sl.kind));
    function strs(a, f) { if (!Array.isArray(a) || a.some(function (x) { return typeof x !== 'string'; })) bad(f + ' must be a list of text'); return a.map(clean); }
    switch (sl.kind) {
      case 'title': return { kind: 'title', title: str(sl.title), subtitle: str(sl.subtitle) };
      case 'points': return { kind: 'points', points: strs(sl.points == null ? [] : sl.points, 'points') };
      case 'number': return { kind: 'number', number: typeof sl.number === 'number' ? String(sl.number) : str(sl.number), caption: str(sl.caption) };
      case 'code':
        var code = { kind: 'code', a: str(sl.a), b: str(sl.b), cross: str(sl.cross) };
        if (Array.isArray(sl.langs) && sl.langs.length === 2) code.langs = strs(sl.langs, 'langs');   // 0.63: the language of each side
        return code;
      case 'scene':
        if (SCENE_RECIPES.indexOf(sl.recipe) < 0) bad('unknown scene recipe ' + JSON.stringify(sl.recipe));
        if (sl.params != null && (typeof sl.params !== 'object' || Array.isArray(sl.params))) bad('scene params must be an object');
        return { kind: 'scene', idea: str(sl.idea), recipe: sl.recipe, title: str(sl.title), params: JSON.parse(JSON.stringify(sl.params || {})),
          cues: strs(sl.cues == null ? [] : sl.cues, 'cues'), shows: strs(sl.shows == null ? [] : sl.shows, 'shows') };
      case 'chart':
        if (sl.rows != null && !Array.isArray(sl.rows)) bad('rows must be a list');
        return { kind: 'chart', rows: (sl.rows || []).map(function (r) {
          if (!r || typeof r.label !== 'string' || typeof r.value !== 'number' || !isFinite(r.value)) bad('a chart row is {label, value}');
          var row = { label: clean(r.label), value: r.value };
          if (typeof r.text === 'string' && r.text) row.text = clean(r.text);   // 0.63: the number as he typed it ("30%")
          return row; }) };
      default:
        if (sl.edges != null && !Array.isArray(sl.edges)) bad('edges must be a list');
        return { kind: 'diagram', edges: (sl.edges || []).map(function (e) {
          if (!e || typeof e.from !== 'string' || typeof e.to !== 'string') bad('a diagram edge is {from, to}');
          return { from: clean(e.from), to: clean(e.to) }; }) };
    }
  }
  // Code lines over CODE_MAX characters (CODE_WIDEST in the library's code, also changed by hand): [{side: 'a'|'b', line, length}] (line from 1).
  function codeMost(sl) { return sl && (sl.form || sl.langs) ? CODE_WIDEST : CODE_MAX; }
  function longCodeLines(sl) {
    var out = [], most = codeMost(sl);
    if (!sl || sl.kind !== 'code') return out;
    ['a', 'b'].forEach(function (side) {
      clean(sl[side]).split('\n').forEach(function (l, i) { var n = Array.from(l.replace(/\s+$/, '')).length; if (n > most) out.push({ side: side, line: i + 1, length: n }); });
    });
    return out;
  }
  // What is still wrong with a slide, as plain sentences for the screen ([] = ready to be drawn).
  function slideProblems(sl) {
    var p = [];
    if (!sl) return p;
    if (sl.kind === 'title' && !sl.title.trim()) p.push('The title is empty.');
    if (sl.kind === 'points') {
      var n = sl.points.filter(function (x) { return x.trim(); }).length;
      if (n < 2 || n > 5) p.push('Points: 2 to 5 lines (now ' + n + ').');
    }
    if (sl.kind === 'number' && !sl.number.trim()) p.push('The number is empty.');
    if (sl.kind === 'scene' && !sl.cues.length && !sl.form) p.push('The picture has no steps: ask ☢️ Slides again.');
    if (sl.kind === 'code') {
      if (!sl.a.trim() || !sl.b.trim()) p.push('Code needs both A and B.');
      var long = longCodeLines(sl);
      if (sl.form && long.length) p.push('A name is too long for the code to be read: ' + Math.max.apply(null, long.map(function (l) { return l.length; })) + ' characters in one line (most ' + CODE_WIDEST + ').');
      else long.forEach(function (l) { p.push('Code ' + l.side.toUpperCase() + ' line ' + l.line + ' has ' + l.length + ' characters (most ' + codeMost(sl) + ').'); });
    }
    if (sl.kind === 'chart' && sl.rows.length < 2) p.push('Chart: at least 2 lines "name: value".');
    if (sl.kind === 'chart' && sl.rows.length > 11) p.push('Chart: at most 11 lines (now ' + sl.rows.length + ').');
    if (sl.kind === 'chart' && sl.rows.some(function (r) { return r.value < 0; })) p.push('Chart: values of 0 or more (a bar cannot be shorter than nothing).');
    if (sl.kind === 'diagram' && sl.edges.length < 1) p.push('Diagram: at least 1 line "A -> B".');
    if (sl.kind === 'diagram' && sl.edges.length > 11) p.push('Diagram: at most 11 lines (now ' + sl.edges.length + ').');
    return p;
  }
  // 0.20, the Code button: Gemini's {a, b, cross} as a code slide, and what stops him accepting it ([] = may accept).
  // Nothing is shortened: a long line is named. split = slides.js splitAt (where his words reach the cross word).
  function codeProposal(ans, said, split) {
    ans = ans || {};
    var sl = { kind: 'code', a: str(ans.a), b: str(ans.b), cross: str(ans.cross).trim() }, p = slideProblems(sl);
    if (!sl.cross) p.push('Gemini gave no word where B begins.');
    else if (!split(said, sl.cross)) p.push('The word "' + sl.cross + '" is not in your text after its first word, so B would never appear.');
    return { slide: sl, problems: p };
  }
  // Sets the slide of a middle section. A slide replaces a photo (0.21). 0.28: null = Auto (the slide is picked from his
  // text, autoSlide); kind "none" = no slide on his word (section.noSlide, the film shows the text card).
  function setSlide(film, i, slide) {
    var s = film.sections[i]; if (!s) throw new Error('no section ' + i);
    delete s.fill;
    if (!slide) { delete s.slide; delete s.noSlide; }
    else if (slide.kind === 'none') { delete s.slide; s.noSlide = true; }
    else { s.slide = checkSlide(slide, 'section ' + i); delete s.photo; delete s.noSlide; }
    return touch(film);
  }

  // 0.63: a picture he began to fill in and left: kept beside the slide the film shows until it is whole (setSlide) or gone.
  function setFill(film, i, form) {
    if (!film.sections[i]) throw new Error('no section ' + i);
    var f = formOf(form); if (f) film.sections[i].fill = f; else delete film.sections[i].fill;
    return touch(film);
  }

  // ---- 0.28: the slide picked from his written text, by plain rules (no AI, no speech model): the text exists before
  // he records. Only clear structure makes a slide; plain sentences make none (the text card, as before). His words
  // are put on the slide as he wrote them, never shortened. ----
  // His numbers and what they count: counted.js.
  // The slide his text asks for, or null. In this order:
  //   every line "A -> B"                          -> diagram (1 to 11 arrows)
  //   2 to 11 lines, every one "name: number"      -> chart
  //   2 to 5 lines (he pressed Enter between them) -> points, one per line
  //   exactly one number in the whole text         -> number, with the words that say what it counts (0.60)
  // opts.first (0.34): the film's first middle section, where one short line is a title.
  function autoSlide(text, opts) {
    var t = clean(text == null ? '' : String(text)), lines = t.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l; });
    if (!lines.length) return null;
    var d = parseDiagram(t);
    if (!d.bad.length && d.edges.length >= 1 && d.edges.length <= 11) return { kind: 'diagram', edges: d.edges };
    var c = parseChart(t);
    if (lines.length >= 2 && !c.bad.length && c.rows.length <= 11 && c.rows.every(function (r) { return r.value >= 0; })) return { kind: 'chart', rows: c.rows };
    if (lines.length >= 2 && lines.length <= 5) return { kind: 'points', points: lines };
    var one = N.one(t);
    if (one) return { kind: 'number', number: one, caption: '' };
    if (opts && opts.first && lines.length === 1 && countWords(lines[0]) <= TITLE_WORDS) return { kind: 'title', title: lines[0], subtitle: '' };
    return null;
  }
  var TITLE_WORDS = 8;   // 0.34: a heading, not a sentence (reasoned; the slide shrinks the type to fit anyway)
  // The film's title words, for "is this line the title the cover already shows": lower case, letters and digits only.
  function titleKey(t) { return String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  // What a section shows when it does not show him (prompter.js cameraOf): {slide, auto}. A photo or "none" on his word -> no slide; his own slide -> it;
  // otherwise the slide picked from his text (auto true), or null.
  // film (0.34, optional): to know the first middle section (a title there) and the cover (its title not shown twice).
  function slideOf(s, film) {
    if (!s || s.photo || s.noSlide) return { slide: null, auto: false };
    if (s.slide) return { slide: s.slide, auto: false };
    var first = false;
    if (film && film.sections) { for (var k = 0; k < film.sections.length; k++) if (film.sections[k].kind === 'middle') { first = film.sections[k] === s; break; } }
    var sl = autoSlide(s.text, { first: first });
    if (sl && sl.kind === 'title' && film && film.cover && titleKey(sl.title) === titleKey(film.title)) sl = null;
    return { slide: sl, auto: true };
  }

  // ---- 0.31.1: what he says in a section. His own text; when it is empty, the words of HIS OWN slide in step order
  // (points one per line, title + subtitle, number + caption, chart "name value" lines), so the prompter, Whisper and the
  // film have words when he typed the points only on the slide. A diagram's arrows and code are not read: none. ----
  function spoken(s) {
    if (!s) return '';
    if (countWords(s.text)) return s.text;
    var sl = s.slide, lines = [];
    if (!sl || s.noSlide || s.photo) return '';
    if (sl.kind === 'points') lines = sl.points || [];
    else if (sl.kind === 'title') lines = [sl.title, sl.subtitle];
    else if (sl.kind === 'number') lines = [sl.number, sl.caption];
    else if (sl.kind === 'chart') lines = (sl.rows || []).map(function (r) { return r.label + ' ' + (r.text || r.value); });
    else if (sl.kind === 'scene' && sl.recipe === 'P01') lines = ((sl.params || {}).rows || []).map(function (r) { return r.label + ' ' + r.text; });   // 0.63
    return lines.map(function (l) { return String(l == null ? '' : l).trim(); }).filter(function (l) { return l; }).join('\n');
  }

  // ---- the cover (0.25): his picture for the film's first 2.0 s (the desktop's opening card, s00). film.cover = true
  // while it is in; the picture is films/<film>/cover/photo.jpg on the phone, kept like a photo (Cover.java). ----
  var COVER_KEY = 'cover';
  function setCover(film, on) { if (on) film.cover = true; else delete film.cover; return touch(film); }

  // ---- photos (0.21): optional section.photo = {move}; the picture itself is films/<film>/<key>/photo.jpg on the phone.
  // The moves are the desktop's (film/ffilm/moves.py); "auto" lets the phone choose (Moves.java), as the desktop does.
  var PHOTO_MOVES = ['auto', 'push_in', 'pull_out', 'pan_left', 'pan_right', 'tilt_up', 'tilt_down', 'drift_left', 'drift_right', 'rise', 'static'];
  function checkPhoto(ph, where) {
    if (!ph || typeof ph !== 'object' || Array.isArray(ph)) throw new Error(where + ': photo is not an object');
    return { move: PHOTO_MOVES.indexOf(ph.move) >= 0 ? ph.move : 'auto' };
  }
  // Sets (or with null removes) the photo of a middle section. A photo replaces a slide: a section shows one picture.
  function setPhoto(film, i, photo) {
    var s = film.sections[i]; if (!s) throw new Error('no section ' + i);
    if (!photo) delete s.photo; else { s.photo = checkPhoto(photo, 'section ' + i); delete s.slide; delete s.noSlide; delete s.fill; }
    return touch(film);
  }

  // ---- export to the desktop ----

  // The folder name: the title, as the desktop's projects/<Title>/ (Polish letters kept), without the
  // characters Windows refuses in a name (<>:"/\|?* and control characters) and without trailing dots or spaces.
  function folderName(title) {
    var t = clean(title).replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
    if (!t || t === '.' || t === '..') t = 'Untitled film';
    return t.length > 100 ? t.slice(0, 100).replace(/[. ]+$/, '') : t;
  }

  // The desktop's slug of a title (final.timeline.json): "Screening - 95 Percent Accurate" -> "screening-95-percent-accurate".
  // Same rule as ai-film-lab-v2 film/ffilm/timeline.py slug(): ł -> l, accents dropped (NFKD), ASCII only, "film" if empty.
  function slug(title) {
    var t = String(title == null ? '' : title).replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFKD').replace(/[^\x00-\x7f]/g, '');
    return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'film';
  }

  // The three files, as text: { folder, files: {name: text or null}, notes: [..] }.
  // null = this file is not written (and an older copy in the folder is removed): empty intro, outro or narration.
  // Every file is UTF-8 without BOM, \n line ends, one \n at the end (as the desktop's save_script writes).
  // A blank line inside one section would make two pictures on the desktop, so it is written as a single line
  // break and named in notes; the words are not touched.
  function exportFiles(film) {
    var notes = [], files = {};
    function one(i) {
      var t = clean(film.sections[i].text).replace(/^\s+|\s+$/g, '');
      if (/\n[ \t ]*\n/.test(t)) {
        t = t.replace(/\n([ \t ]*\n)+/g, '\n');
        notes.push(label(film, i) + ': a blank line inside the section was written as one line break (on the desktop a blank line starts the next picture)');
      }
      return t;
    }
    var s = film.sections, last = s.length - 1;
    var intro = one(0), outro = one(last), mid = [], anyMid = false;
    for (var i = 1; i < last; i++) {
      var t = one(i);
      if (t) anyMid = true;
      if (!t) { t = NO_WORDS; notes.push(label(film, i) + ': empty, written as "-" (a picture with no words)'); }
      else if (/^\[\d+\]/.test(t)) notes.push(label(film, i) + ': starts with [number]; the desktop reads that as "put this on picture number"');
      else if (t === NO_WORDS) notes.push(label(film, i) + ': is only "-"; the desktop reads that as a picture with no words');
      mid.push(t);
    }
    files[FILES.intro] = intro ? intro + '\n' : null;
    files[FILES.middle] = anyMid ? mid.join('\n\n') + '\n' : null;
    files[FILES.outro] = outro ? outro + '\n' : null;
    if (!intro) notes.push('Intro is empty: ' + FILES.intro + ' not written');
    if (!anyMid) notes.push('All middle sections are empty: ' + FILES.middle + ' not written');
    if (!outro) notes.push('Outro is empty: ' + FILES.outro + ' not written');
    return { folder: folderName(film.title), slug: slug(film.title), files: files, notes: notes };
  }

  // ---- the INPUT of the ☢️ requests (Write, Cut, Slides), exactly as the phone sends it (0.45: moved here from write.js so
  // tests/live sends the same text to the real Gemini) ----
  function marker(film, i) { var k = film.sections[i].kind; return k === 'intro' ? 'intro' : k === 'outro' ? 'outro' : String(i); }
  // His whole text, each section under its marker ([intro], [1] ... [outro]), exactly as he wrote it.
  function scriptText(film) { return film.sections.map(function (s, i) { return '[' + marker(film, i) + ']\n' + s.text; }).join('\n\n'); }
  // opts.over (Cut asked once more, 0.45): the words of the last cut, so Gemini is told how far over it still was.
  function aiInput(film, task, opts) {
    var allowed = budget(film).total.allowed, rate = film.rate || RATE, n = film.sections.length - 2, over = opts && opts.over;
    // 0.76: one = {at: a section, tried: [{spec, why}]}: a new picture for this section alone, not one of those before.
    var one = opts && opts.one;
    if (task === 'scene') return 'FORMAT: json\n' + (one && one.tried.length ? 'TRIED for [' + one.at + '], not good: answer with another picture, by another recipe or with clearer words.\n'
        + one.tried.map(function (t) { return '- ' + JSON.stringify(t.spec) + (t.why ? ' The app refused it: ' + t.why : ' I did not like it.'); }).join('\n') + '\n' : '')
      + 'SECTIONS ([intro] [1] \u2026 [outro], my narration, fixed: never change, cut or add a word; a picture for ' + (one ? '[' + one.at + '] only: one section in the answer' : '[1] to [' + n + '] only') + '):\n' + scriptText(film);
    if (task === 'cut') return 'FORMAT: json\nTARGET: ' + film.length + ' seconds = ' + allowed + ' words (the total must be at most ' + allowed + ' words)\n'
      + (over ? 'YOUR LAST CUT (the script below): still ' + over + ' words, ' + (over - allowed) + ' over. Cut at least ' + (over - allowed) + ' more words, whole sentences first.\n' : '')
      + 'RATE (words/s, if known): ' + rate + '\nSCRIPT ([intro] [1] \u2026 [outro]):\n' + scriptText(film);
    var mine = budget(film).total.words;
    return 'FORMAT: json\nLENGTH: ' + (allowed == null ? 'none' : allowed + ' words' + (mine > allowed ? ' (my draft has ' + mine + ': do not shorten it, Cut does that)' : '')) + '\nRATE (words/s, if known): ' + rate
      + '\nPURPOSE AND AUDIENCE: (not given)\nPICTURES (in order, a few words each; or "decide"): one per point of my draft, in my order. My draft has '
      + n + ' sections, [1] to [' + n + ']; a section of mine holding several points is split, one point per section, and two of my points are never merged.'
      + ' Every middle section has words; an empty [intro] or [outro] stays empty.\nNOTES / DRAFT:\n' + scriptText(film);
  }

  // Text -> UTF-8 bytes (for tests and for a browser download). No BOM.
  function utf8(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
    return Buffer.from(text, 'utf8');
  }

  var api = { MODEL_VERSION: MODEL_VERSION, RATE: RATE, LENGTHS: LENGTHS, SHARE: SHARE, FILES: FILES, NO_WORDS: NO_WORDS,
    clean: clean, wordsOf: wordsOf, countWords: countWords, spoken: spoken, paragraphs: paragraphs,
    newFilm: newFilm, UNTITLED: UNTITLED, pasteInto: pasteInto, setAside: setAside, markNumbers: markNumbers, split: split, fromText: fromText, setText: setText, setTitle: setTitle, setLength: setLength, setRate: setRate,
    answerPlan: answerPlan, applyAnswer: applyAnswer, addSection: addSection, removeSection: removeSection, moveSection: moveSection, label: label, ensureKeys: ensureKeys,
    SLIDE_KINDS: SLIDE_KINDS, CODE_MAX: CODE_MAX, CODE_WIDEST: CODE_WIDEST, parseChart: parseChart, parseDiagram: parseDiagram, setSlide: setSlide, setFill: setFill, autoSlide: autoSlide, slideOf: slideOf, numbersIn: N.numbersIn,
    PHOTO_MOVES: PHOTO_MOVES, setPhoto: setPhoto, COVER_KEY: COVER_KEY, setCover: setCover,
    splitText: splitText, splitSection: splitSection, canJoin: canJoin, joinSections: joinSections, needsRedo: needsRedo, heard: heard, begins: begins, brokenOff: brokenOff,
    longCodeLines: longCodeLines, slideProblems: slideProblems, codeProposal: codeProposal, allowance: allowance, budget: budget, toJSON: toJSON, fromJSON: fromJSON,
    folderName: folderName, slug: slug, exportFiles: exportFiles, utf8: utf8, scriptText: scriptText, aiInput: aiInput };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFFilm = api;
})(typeof self !== 'undefined' ? self : this);
