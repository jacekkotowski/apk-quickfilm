// The film model, the word budget, the split of pasted text and the export to the desktop's files.
// Plain JS, no libraries, no DOM: the same file runs in the WebView, in desktop Chromium and in node (tests).
// It never changes his words. It only counts them and marks what is over.
(function (root) {
  'use strict';

  var MODEL_VERSION = 1;
  // Words per second to plan with: the slowest of his measured films (write-to-fit, Bauhaus, 414 words / 281.8 s).
  var RATE = 1.47;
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
    var t = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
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
  function ensureKeys(film) {
    var seen = {}, added = false;
    film.sections.forEach(function (s) {
      var want = s.kind === 'middle' ? s.key : s.kind;
      if (typeof want !== 'string' || !/^[a-z0-9-]{1,64}$/.test(want) || seen[want] || (s.kind === 'middle' && (want === 'intro' || want === 'outro'))) want = s.kind === 'middle' ? newKey() : s.kind;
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
    return { version: MODEL_VERSION, id: newId(), title: clean(title).trim() || 'Untitled film', length: checkLength(length), rate: RATE,
      sections: [section('intro', ''), section('middle', ''), section('outro', '')], created: now, updated: now };
  }
  function checkLength(length) {
    if (length === undefined || length === null || length === '' || length === 'none') return null;
    var n = Number(length);
    if (LENGTHS.indexOf(n) < 0) throw new Error('length must be 60, 180 or null, not ' + length);
    return n;
  }

  // Pasted text -> sections. One paragraph = one section.
  // opts.intro: the first paragraph is the intro. opts.outro: the last paragraph is the outro.
  // Without them every paragraph is a middle section and the intro / outro stay empty.
  function split(text, opts) {
    opts = opts || {};
    var ps = paragraphs(text), intro = '', outro = '';
    if (opts.intro && ps.length) intro = ps.shift();
    if (opts.outro && ps.length) outro = ps.pop();
    var mid = ps.length ? ps : [''];
    return [section('intro', intro)].concat(mid.map(function (p) { return section('middle', p); }), [section('outro', outro)]);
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
  function setTitle(film, title) { film.title = clean(title).trim() || 'Untitled film'; return touch(film); }
  function setLength(film, length) { film.length = checkLength(length); return touch(film); }
  function setRate(film, rate) {
    var r = Number(rate);
    if (!(r > 0.3 && r < 5)) throw new Error('rate must be words per second between 0.3 and 5');
    film.rate = r; return touch(film);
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
  // Moves a middle section from one place to another; intro and outro stay where they are.
  function moveSection(film, from, to) {
    var r = middleRange(film);
    if (from < r[0] || from > r[1] || to < r[0] || to > r[1]) throw new Error('only middle sections move, and only among themselves');
    var s = film.sections.splice(from, 1)[0];
    film.sections.splice(to, 0, s);
    return touch(film);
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

  // Counts every section and the whole film. Changes nothing.
  function budget(film) {
    var rate = film.rate || RATE, al = allowance(film), sum = 0;
    var secs = film.sections.map(function (s, i) {
      var ws = wordsOf(s.text), n = ws.length, allowed = al ? al[s.kind] : null;
      sum += n;
      return { index: i, kind: s.kind, label: label(film, i), words: n, seconds: r1(n / rate), allowed: allowed,
        left: allowed == null ? null : allowed - n, over: allowed != null && n > allowed,
        overStart: allowed != null && n > allowed ? ws[allowed].start : -1 };
    });
    var tAllowed = al ? al.total : null;
    return { rate: rate, limitSeconds: film.length, sections: secs,
      total: { words: sum, seconds: r1(sum / rate), allowed: tAllowed, left: tAllowed == null ? null : tAllowed - sum, over: tAllowed != null && sum > tAllowed },
      anyOver: secs.some(function (s) { return s.over; }) || (tAllowed != null && sum > tAllowed) };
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
    o.length = checkLength(o.length);
    if (!(o.rate > 0)) o.rate = RATE;
    return ensureKeys(o);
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

  // Text -> UTF-8 bytes (for tests and for a browser download). No BOM.
  function utf8(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
    return Buffer.from(text, 'utf8');
  }

  var api = { MODEL_VERSION: MODEL_VERSION, RATE: RATE, LENGTHS: LENGTHS, SHARE: SHARE, FILES: FILES, NO_WORDS: NO_WORDS,
    clean: clean, wordsOf: wordsOf, countWords: countWords, paragraphs: paragraphs,
    newFilm: newFilm, split: split, fromText: fromText, setText: setText, setTitle: setTitle, setLength: setLength, setRate: setRate,
    addSection: addSection, removeSection: removeSection, moveSection: moveSection, label: label, ensureKeys: ensureKeys,
    allowance: allowance, budget: budget, toJSON: toJSON, fromJSON: fromJSON,
    folderName: folderName, slug: slug, exportFiles: exportFiles, utf8: utf8 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFFilm = api;
})(typeof self !== 'undefined' ? self : this);
