// PC tests for app/assets/js/core (film.js, store.js). Plain node, no packages: node tests/js/core_test.js
'use strict';
var assert = require('assert');
var path = require('path');
var F = require(path.join(__dirname, '../../app/assets/js/core/film.js'));
var S = require(path.join(__dirname, '../../app/assets/js/core/store.js'));

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; console.log('FAIL ' + name + ': ' + (e && e.message)); }
}

var PL = 'ąćęłńóśźż ĄĆĘŁŃÓŚŹŻ';

// ---- words ----
test('Polish words are counted as whole words', function () {
  assert.strictEqual(F.countWords('Zażółć gęślą jaźń'), 3);
  assert.strictEqual(F.countWords(PL), 2);
  assert.strictEqual(F.countWords('ŻÓŁW, ćma i łoś.'), 4);
});
test('a lone dash is not a word but a hyphenated word is one', function () {
  assert.strictEqual(F.countWords('one - two — three e-mail'), 4);
});
test('numbers count as words', function () { assert.strictEqual(F.countWords('In 2026 we had 95 percent'), 6); });
test('empty text has no words', function () { assert.strictEqual(F.countWords(''), 0); assert.strictEqual(F.countWords('  \n '), 0); });
test('a decomposed Polish letter is composed and still one word', function () {
  var decomposed = 'gąsior';                      // "a" + combining ogonek
  assert.strictEqual(F.clean(decomposed), 'gąsior');
  assert.strictEqual(F.countWords(decomposed), 1);
});

// ---- split ----
test('each paragraph becomes one section', function () {
  var s = F.split('One.\n\nTwo.\n\nThree.');
  assert.deepStrictEqual(s.map(function (x) { return x.kind + ':' + x.text; }), ['intro:', 'middle:One.', 'middle:Two.', 'middle:Three.', 'outro:']);
});
test('the first paragraph is the intro and the last the outro when marked', function () {
  var s = F.split('Hi.\n\nA.\n\nB.\n\nBye.', { intro: true, outro: true });
  assert.deepStrictEqual(s.map(function (x) { return x.kind + ':' + x.text; }), ['intro:Hi.', 'middle:A.', 'middle:B.', 'outro:Bye.']);
});
test('only the intro can be marked', function () {
  var s = F.split('Hi.\n\nA.', { intro: true });
  assert.deepStrictEqual(s.map(function (x) { return x.text; }), ['Hi.', 'A.', '']);
});
test('a film always keeps one middle section even when the text runs out', function () {
  var s = F.split('Hi.', { intro: true, outro: true });
  assert.deepStrictEqual(s.map(function (x) { return x.kind + ':' + x.text; }), ['intro:Hi.', 'middle:', 'outro:']);
  assert.strictEqual(F.split('').length, 3);
});
test('blank lines with spaces and Windows line ends still split paragraphs', function () {
  var s = F.split('A one.\r\n  \r\nB two.\r\n\r\n\r\nC three.');
  assert.deepStrictEqual(s.slice(1, -1).map(function (x) { return x.text; }), ['A one.', 'B two.', 'C three.']);
});
test('line breaks inside a paragraph are kept exactly', function () {
  var s = F.split('Line one\nline two,  with  spaces.\n\nNext.');
  assert.strictEqual(s[1].text, 'Line one\nline two,  with  spaces.');
});
test('Polish letters survive the split exactly', function () {
  var s = F.split(PL + '\n\n' + PL.toUpperCase() + ' środek\n\n' + PL, { intro: true, outro: true });
  assert.strictEqual(s[0].text, PL);
  assert.strictEqual(s[1].text, PL.toUpperCase() + ' środek');
  assert.strictEqual(s[2].text, PL);
});
test('a paste with no blank line is split at every line break', function () {
  var s = F.split('Hi there.\r\nFirst point.\n  Second point.  \nBye.', { intro: true, outro: true });
  assert.deepStrictEqual(s.map(function (x) { return x.kind + ':' + x.text; }), ['intro:Hi there.', 'middle:First point.', 'middle:Second point.', 'outro:Bye.']);
});
test('his 11-line paste of 2026-12-22 becomes 11 sections, the first the intro and the last the outro', function () {
  var lines = ['Repeated thoughts\u200b carve grooves.', 'A wandering mind is unhappy.', 'Stop it with two steps.', 'There are four steps.', 'One: acknowledge it.',
    'Two: feel it.', 'Three: uncouple it.', 'Four: turn it useful.', 'Widen your perspective.', 'Pick one to three goals.', 'Finally, four rules.'];
  var s = F.split(lines.join('\n'), { intro: true, outro: true });
  assert.strictEqual(s.length, 11);
  assert.strictEqual(s[0].text, 'Repeated thoughts carve grooves.');
  assert.strictEqual(s[10].kind + ':' + s[10].text, 'outro:Finally, four rules.');
});
test('zero-width spaces are dropped from his text', function () {
  assert.strictEqual(F.clean('a\u200bb \u200bc'), 'ab c');
  assert.strictEqual(F.countWords('\u200b \u200b'), 0);
});
test('the split never changes a word', function () {
  var text = 'Ala ma kota, a kot ma Alę.\nDrugi wiersz — z myślnikiem.\n\nŹdźbło trawy (5 cm) i „cudzysłów”.\n\nKoniec!';
  var words = F.wordsOf(text).map(function (w) { return w.word; });
  var back = [];
  F.split(text, { intro: true, outro: true }).forEach(function (s) { back = back.concat(F.wordsOf(s.text).map(function (w) { return w.word; })); });
  assert.deepStrictEqual(back, words);
});

// ---- film ----
test('a new film is intro, one section and outro with the planning rate', function () {
  var f = F.newFilm('Mój film', 60);
  assert.deepStrictEqual(f.sections.map(function (s) { return s.kind; }), ['intro', 'middle', 'outro']);
  assert.strictEqual(f.rate, 1.47);
  assert.strictEqual(f.length, 60);
  assert.ok(/^[a-z0-9-]{1,64}$/.test(f.id));
});
test('a film length is 60 s, 180 s or none', function () {
  assert.strictEqual(F.newFilm('a', 180).length, 180);
  assert.strictEqual(F.newFilm('a', null).length, null);
  assert.strictEqual(F.newFilm('a', 'none').length, null);
  assert.throws(function () { F.newFilm('a', 90); });
});
test('sections are added, moved and removed only between the intro and the outro', function () {
  var f = F.fromText('t', 60, 'A\n\nB');
  F.addSection(f, null, 'C');
  assert.deepStrictEqual(f.sections.map(function (s) { return s.text; }), ['', 'A', 'B', 'C', '']);
  F.moveSection(f, 3, 1);
  assert.deepStrictEqual(f.sections.map(function (s) { return s.text; }), ['', 'C', 'A', 'B', '']);
  F.removeSection(f, 2);
  assert.deepStrictEqual(f.sections.map(function (s) { return s.text; }), ['', 'C', 'B', '']);
  assert.throws(function () { F.removeSection(f, 0); });
  assert.throws(function () { F.moveSection(f, 1, 3); });
  assert.throws(function () { F.addSection(f, 0); });
  F.removeSection(f, 1);
  assert.throws(function () { F.removeSection(f, 1); }, /at least one/);
});
const said = function (f) { return f.sections.map(function (s) { return s.text; }); };
test('a section is split at a place in its text, before the word the cursor is in, and no word is lost', function () {
  assert.deepStrictEqual(F.splitText('Ala ma kota. Kot ma Alę.', 15), ['Ala ma kota.', 'Kot ma Alę.']);
  assert.deepStrictEqual(F.splitText('Ala ma kota. Kot ma Alę.', 13), ['Ala ma kota.', 'Kot ma Alę.']);
  assert.strictEqual(F.splitText('Ala ma kota.', 0), null);
  assert.strictEqual(F.splitText('Ala ma kota.', 12), null);
  assert.strictEqual(F.splitText('', 0), null);
});
test('splitting the intro keeps the intro first, splitting the outro keeps the outro last', function () {
  var f = F.fromText('t', 60, 'Raz. Dwa.\n\nA. B.\n\nTrzy. Cztery.', { intro: true, outro: true });
  assert.strictEqual(F.splitSection(f, 2, 6), 2); assert.strictEqual(F.splitSection(f, 0, 5), 1);
  assert.deepStrictEqual(said(f), ['Raz.', 'Dwa.', 'A. B.', 'Trzy.', 'Cztery.']);
  assert.deepStrictEqual(F.fromJSON(F.toJSON(f)).sections.map(function (s) { return s.kind; }), ['intro', 'middle', 'middle', 'middle', 'outro']);
  assert.strictEqual(F.splitSection(f, 2, 0), -1);
});
test('the first half of a split keeps the slide and its key; its old take no longer counts, a newer one does', function () {
  var f = F.fromText('t', 60, 'A. B.'), k = f.sections[1].key; F.setSlide(f, 1, { kind: 'title', title: 'X' });
  F.splitSection(f, 1, 3, function (key) { return key === k ? 2 : 0; });
  assert.strictEqual(f.sections[1].key, k); assert.strictEqual(f.sections[1].slide.title, 'X'); assert.ok(!f.sections[2].slide && f.sections[2].key !== k);
  var s = F.fromJSON(F.toJSON(f)).sections[1];
  assert.deepStrictEqual([1, 2, 3].map(function (n) { return F.needsRedo(s, n); }), [true, true, false]);
  assert.strictEqual(F.needsRedo(f.sections[2], 1), false);
});
test('two sections are joined in his order; the one with the picture stays, and a second picture is named as lost', function () {
  var f = F.fromText('t', 60, 'A.\n\nB.\n\nC.'), kb = f.sections[2].key; F.setPhoto(f, 2, { move: 'rise' });
  assert.deepStrictEqual(F.joinSections(f, 1, function () { return 1; }), { lost: false });
  assert.deepStrictEqual(said(f), ['', 'A. B.', 'C.', '']); assert.strictEqual(f.sections[1].key, kb); assert.strictEqual(f.sections[1].photo.move, 'rise'); assert.strictEqual(f.sections[1].redo, 1);
  F.setSlide(f, 2, { kind: 'title', title: 'Y' });
  assert.deepStrictEqual(F.joinSections(f, 1), { lost: true });
  assert.strictEqual(F.canJoin(f, 1), false); assert.throws(function () { F.joinSections(f, 0); });
});
test('a join with the intro or the outro keeps them; joining an empty section keeps the take', function () {
  var f = F.fromText('t', 60, 'I.\n\nA.\n\nB.\n\nO.', { intro: true, outro: true });
  F.joinSections(f, 2); assert.deepStrictEqual(said(f), ['I.', 'A.', 'B. O.']); assert.strictEqual(f.sections[2].key, 'outro');
  F.addSection(f, 2, ''); var k = f.sections[1].key;
  F.joinSections(f, 1, function () { return 4; });
  assert.strictEqual(f.sections[1].key, k); assert.strictEqual(f.sections[1].redo, undefined);
});
test('sections are labelled Intro, numbers and Outro', function () {
  var f = F.fromText('t', null, 'A\n\nB');
  assert.deepStrictEqual(f.sections.map(function (s, i) { return F.label(f, i); }), ['Intro', '1', '2', 'Outro']);
});
test('a film round-trips through JSON with its Polish letters', function () {
  var f = F.fromText('Żółw ' + PL, 180, PL + '\n\n' + PL + '\n\n' + PL, { intro: true, outro: true });
  var g = F.fromJSON(F.toJSON(f));
  assert.deepStrictEqual(g, f);
  assert.strictEqual(g.sections[1].text, PL);
});
test('a text that is not a film is refused', function () {
  assert.throws(function () { F.fromJSON('{}'); });
  assert.throws(function () { F.fromJSON({ version: 1, id: 'x', sections: [{ kind: 'middle', text: '' }] }); });
  assert.throws(function () { F.fromJSON({ version: 1, id: '../x', sections: [] }); });
});

// ---- budget ----
test('one minute allows 88 words and three minutes 265 at 1.47 words a second', function () {
  assert.strictEqual(F.allowance(F.newFilm('a', 60)).total, 88);
  assert.strictEqual(F.allowance(F.newFilm('a', 180)).total, 265);
  assert.strictEqual(F.allowance(F.newFilm('a', null)), null);
});
test('the words allowed are split 15 / 55 / 30 with the middle shared by its sections', function () {
  var f = F.fromText('a', 180, 'A\n\nB\n\nC\n\nD\n\nE', { intro: true, outro: true });
  var al = F.allowance(f);
  assert.deepStrictEqual([al.intro, al.middle, al.outro], [40, 49, 80]);
});
test('the budget counts words and seconds per section and in total', function () {
  var f = F.fromText('a', 60, 'Jeden dwa trzy.\n\nCztery pięć sześć siedem.\n\nOsiem.', { intro: true, outro: true });
  var b = F.budget(f);
  assert.deepStrictEqual(b.sections.map(function (s) { return s.words; }), [3, 4, 1]);
  assert.strictEqual(b.total.words, 8);
  assert.strictEqual(b.total.seconds, 5.4);
  assert.strictEqual(b.total.allowed, 88);
  assert.strictEqual(b.total.left, 80);
  assert.strictEqual(b.anyOver, false);
});
test('a section over its words is marked from the first word too many and its words are not changed', function () {
  var long = []; for (var i = 0; i < 20; i++) long.push('słowo' + i);
  var text = long.join(' ');
  var f = F.fromText('a', 60, text, { intro: true });   // intro allows round(88 * 0.15) = 13
  var b = F.budget(f);
  assert.strictEqual(b.sections[0].allowed, 13);
  assert.strictEqual(b.sections[0].over, true);
  assert.strictEqual(b.sections[0].left, -7);
  assert.strictEqual(f.sections[0].text.slice(b.sections[0].overStart), long.slice(13).join(' '));
  assert.strictEqual(f.sections[0].text, text);
  assert.strictEqual(b.anyOver, true);
});
test('a film with no limit is never over', function () {
  var long = []; for (var i = 0; i < 500; i++) long.push('w');
  var b = F.budget(F.fromText('a', null, long.join(' ')));
  assert.strictEqual(b.total.words, 500);
  assert.strictEqual(b.total.allowed, null);
  assert.strictEqual(b.anyOver, false);
  assert.strictEqual(b.sections[1].overStart, -1);
});
test('his own rate replaces the planning rate', function () {
  var f = F.newFilm('a', 60); F.setRate(f, 1.83);
  assert.strictEqual(F.allowance(f).total, 110);
  assert.throws(function () { F.setRate(f, 0); });
});

// ---- export ----
test('the export writes the desktop\'s three files, one narration paragraph per section', function () {
  var f = F.fromText('Mój film', 60, 'Cześć.\n\nPierwszy.\n\nDrugi.\n\nPa.', { intro: true, outro: true });
  var ex = F.exportFiles(f);
  assert.deepStrictEqual(Object.keys(ex.files).sort(), ['narration.txt', 'script_intro.txt', 'script_outro.txt']);
  assert.strictEqual(ex.files['script_intro.txt'], 'Cześć.\n');
  assert.strictEqual(ex.files['narration.txt'], 'Pierwszy.\n\nDrugi.\n');
  assert.strictEqual(ex.files['script_outro.txt'], 'Pa.\n');
  assert.strictEqual(ex.folder, 'Mój film');
  assert.deepStrictEqual(ex.notes, []);
});
test('an empty middle section is exported as a picture with no words', function () {
  var f = F.fromText('t', 60, 'A\n\nB'); F.addSection(f, 2, '');
  var ex = F.exportFiles(f);
  assert.strictEqual(ex.files['narration.txt'], 'A\n\n-\n\nB\n');
  assert.ok(ex.notes.some(function (n) { return /^2: empty/.test(n); }));
});
test('an empty intro or outro is not written', function () {
  var ex = F.exportFiles(F.fromText('t', 60, 'A'));
  assert.strictEqual(ex.files['script_intro.txt'], null);
  assert.strictEqual(ex.files['script_outro.txt'], null);
  assert.strictEqual(F.exportFiles(F.newFilm('t', 60)).files['narration.txt'], null);
});
test('a blank line inside a section is exported as one line break and named', function () {
  var f = F.fromText('t', 60, 'A'); F.setText(f, 1, 'one\n\ntwo');
  var ex = F.exportFiles(f);
  assert.strictEqual(ex.files['narration.txt'], 'one\ntwo\n');
  assert.ok(ex.notes[0].indexOf('1: a blank line') === 0);
});
test('a section starting with a picture number is named in the notes', function () {
  var ex = F.exportFiles(F.fromText('t', 60, '[5] Five.'));
  assert.ok(ex.notes.some(function (n) { return /\[number\]/.test(n); }));
});
test('the export is UTF-8 with Polish letters and no byte order mark', function () {
  var f = F.fromText('t', 60, PL);
  var bytes = Buffer.from(F.utf8(F.exportFiles(f).files['narration.txt']));
  assert.strictEqual(bytes.toString('utf8'), PL + '\n');
  assert.strictEqual(bytes.length, 9 * 2 + 1 + 9 * 2 + 1);
  assert.notStrictEqual(bytes[0], 0xEF);
});
test('the folder keeps Polish letters and drops what Windows refuses', function () {
  assert.strictEqual(F.folderName('Żółw: test / "a" ?'), 'Żółw test a');
  assert.strictEqual(F.folderName('Koniec...'), 'Koniec');
  assert.strictEqual(F.folderName('..'), 'Untitled film');
  assert.strictEqual(F.folderName('x'.repeat(150)).length, 100);
});
test('the slug is the desktop\'s slug', function () {
  assert.strictEqual(F.slug('Screening - 95 Percent Accurate'), 'screening-95-percent-accurate');
  assert.strictEqual(F.slug("It Reads Us - We Can't Read It"), 'it-reads-us-we-can-t-read-it');
  assert.strictEqual(F.slug('Kołakowski Żółć'), 'kolakowski-zolc');
  assert.strictEqual(F.slug('—'), 'film');
});

// ---- store ----
function memStorage() {
  var m = {};
  return { get length() { return Object.keys(m).length; }, key: function (i) { return Object.keys(m)[i]; },
    getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
}
function fakeAndroid() {
  var films = {}, exported = {};
  return { films: films, exported: exported,
    filmSave: function (id, json) { films[id] = json; return '/files/films/' + id + '.json'; },
    filmLoad: function (id) { return films[id] || ''; },
    filmList: function () { return JSON.stringify(Object.keys(films).sort()); },
    filmRemove: function (id) { delete films[id]; return 'ok'; },
    exportFile: function (folder, name, text) { if (text) exported[folder + '/' + name] = text; else delete exported[folder + '/' + name]; return '/files/export/' + folder; } };
}
test('without the bridge films are kept in localStorage', function () {
  var st = S.makeStore({ android: null, storage: memStorage() });
  var f = F.fromText('Żółw', 60, PL);
  assert.strictEqual(st.save(f), 'localStorage');
  assert.deepStrictEqual(st.load(f.id), f);
  assert.deepStrictEqual(st.list().map(function (x) { return [x.id, x.title, x.words]; }), [[f.id, 'Żółw', 2]]);
  st.remove(f.id);
  assert.strictEqual(st.load(f.id), null);
  assert.strictEqual(st.exportFilm(f).where, null);
});
test('with the bridge films and the export go through Android', function () {
  var a = fakeAndroid(), st = S.makeStore({ android: a, storage: null }), seen = [];
  st.on('saved', function (e) { seen.push('saved ' + e.where); });
  st.on('exported', function (e) { seen.push('exported ' + e.where); });
  var f = F.fromText('Żółw', 60, 'Hi\n\n' + PL + '\n\nBye', { intro: true, outro: true });
  st.save(f);
  assert.deepStrictEqual(st.load(f.id), f);
  var ex = st.exportFilm(f);
  assert.strictEqual(ex.where, '/files/export/Żółw');
  assert.strictEqual(a.exported['Żółw/narration.txt'], PL + '\n');
  assert.strictEqual(a.exported['Żółw/script_intro.txt'], 'Hi\n');
  assert.deepStrictEqual(seen, ['saved /files/films/' + f.id + '.json', 'exported /files/export/Żółw']);
});
test('an export removes an old file whose section is now empty', function () {
  var a = fakeAndroid(), st = S.makeStore({ android: a, storage: null });
  var f = F.fromText('t', 60, 'Hi\n\nA', { intro: true });
  st.exportFilm(f);
  assert.ok('t/script_intro.txt' in a.exported);
  F.setText(f, 0, '');
  st.exportFilm(f);
  assert.ok(!('t/script_intro.txt' in a.exported));
});
test('a bridge error is thrown, not swallowed', function () {
  var a = fakeAndroid(); a.filmSave = function () { return 'error:disk full'; };
  assert.throws(function () { S.makeStore({ android: a }).save(F.newFilm('t', 60)); }, /disk full/);
});
test('a broken saved film is listed with its error, not dropped', function () {
  var m = memStorage(); m.setItem('qf.film.bad', '{"x":1}');
  var l = S.makeStore({ android: null, storage: m }).list();
  assert.strictEqual(l.length, 1);
  assert.ok(l[0].error);
});

test('every section has a key that stays with it when sections move (its takes are kept under that key)', function () {
  var f = F.fromText('t', 60, 'I\n\nA\n\nB\n\nC\n\nO', { intro: true, outro: true });
  assert.strictEqual(f.sections[0].key, 'intro');
  assert.strictEqual(f.sections[f.sections.length - 1].key, 'outro');
  var keyA = f.sections[1].key, keyC = f.sections[3].key;
  assert.ok(/^s[a-z0-9]+$/.test(keyA));
  F.moveSection(f, 3, 1);
  assert.strictEqual(f.sections[1].key, keyC);
  assert.strictEqual(f.sections[2].key, keyA);
  var keys = f.sections.map(function (s) { return s.key; });
  assert.strictEqual(new Set(keys).size, keys.length);
});
test('a film saved before section keys gets them on loading, and a repeated key is replaced', function () {
  var g = F.fromJSON({ version: 1, id: 'x1', title: 't', length: 60, sections: [{ kind: 'intro', text: '' }, { kind: 'middle', text: 'a', key: 'sab' }, { kind: 'middle', text: 'b', key: 'sab' }, { kind: 'outro', text: '' }] });
  assert.deepStrictEqual([g.sections[0].key, g.sections[1].key, g.sections[3].key], ['intro', 'sab', 'outro']);
  assert.ok(g.sections[2].key !== 'sab' && /^s[a-z0-9]+$/.test(g.sections[2].key));
  assert.strictEqual(g.keysAdded, true);
  assert.ok(JSON.parse(F.toJSON(g)).keysAdded === undefined);
  assert.strictEqual(F.fromJSON(F.toJSON(g)).keysAdded, undefined);
});

// ---- slides (0.14) ----
function slideFilm(slide) {
  return { version: 1, id: 'sl1', title: 't', length: 60, sections: [{ kind: 'intro', text: '' }, { kind: 'middle', text: 'a', key: 'sa', slide: slide }, { kind: 'outro', text: '' }] };
}
test('a film without slides loads unchanged and has no slide field', function () {
  var g = F.fromJSON(slideFilm(undefined));
  assert.strictEqual(g.sections[1].slide, undefined);
  assert.strictEqual(JSON.parse(F.toJSON(g)).sections[1].slide, undefined);
});
test('every slide kind survives a save and a load', function () {
  var all = [{ kind: 'title', title: 'Zażółć', subtitle: 'gęślą' }, { kind: 'points', points: ['a', 'b', 'c'] }, { kind: 'number', number: '95%', caption: 'dokładność' },
    { kind: 'code', a: 'x <- 1', b: 'x + 1', cross: 'plus' }, { kind: 'chart', rows: [{ label: 'A', value: 3 }, { label: 'B', value: 1.5 }] },
    { kind: 'diagram', edges: [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }] }];
  all.forEach(function (sl) {
    var g = F.fromJSON(F.toJSON(F.fromJSON(slideFilm(sl))));
    assert.deepStrictEqual(g.sections[1].slide, sl);
  });
});
test('a slide of an unknown kind or with a field of the wrong type is refused', function () {
  assert.throws(function () { F.fromJSON(slideFilm({ kind: 'video' })); }, /unknown slide kind/);
  assert.throws(function () { F.fromJSON(slideFilm({ kind: 'points', points: 'a' })); }, /points must be a list/);
  assert.throws(function () { F.fromJSON(slideFilm({ kind: 'chart', rows: [{ label: 'A', value: 'x' }] })); }, /chart row/);
  assert.throws(function () { F.fromJSON(slideFilm('title')); }, /not an object/);
});
test('a half-written slide is saved and loaded, and slideProblems says what is missing', function () {
  var f = F.fromJSON(slideFilm(undefined));
  F.setSlide(f, 1, { kind: 'points', points: ['only one'] });
  var g = F.fromJSON(F.toJSON(f));
  assert.deepStrictEqual(g.sections[1].slide.points, ['only one']);
  assert.ok(/2 to 5/.test(F.slideProblems(g.sections[1].slide)[0]));
  F.setSlide(f, 1, { kind: 'points', points: ['a', 'b'] });
  assert.deepStrictEqual(F.slideProblems(f.sections[1].slide), []);
  F.setSlide(f, 1, { kind: 'points', points: ['1', '2', '3', '4', '5', '6'] });
  assert.strictEqual(F.slideProblems(f.sections[1].slide).length, 1);
});
test('setSlide with null removes the slide, and the intro and outro cannot have one', function () {
  var f = F.fromJSON(slideFilm({ kind: 'title', title: 'x', subtitle: '' }));
  F.setSlide(f, 1, null);
  assert.strictEqual('slide' in f.sections[1], false);
  assert.throws(function () { F.setSlide(f, 0, { kind: 'title', title: 'x', subtitle: '' }); }, /only a middle/);
});
test('code lines over 18 characters are flagged, with side, line and length', function () {
  var sl = { kind: 'code', a: 'x <- 1\nabcdefghijklmnopqrs', b: 'ok\n\nżółćżółćżółćżółćżółć', cross: '' };
  assert.deepStrictEqual(F.longCodeLines(sl), [{ side: 'a', line: 2, length: 19 }, { side: 'b', line: 3, length: 20 }]);
  assert.strictEqual(F.longCodeLines({ kind: 'code', a: 'abcdefghijklmnopqr', b: 'x', cross: '' }).length, 0);
  assert.ok(F.slideProblems(sl).some(function (m) { return /A line 2 has 19/.test(m); }));
});
test('chart lines "name: value" are parsed, a bad line is reported with its number and not guessed', function () {
  var r = F.parseChart('Ala: 3\n\nKot: 2,5\nbez wartości\nX: abc\nRatio 1:2: 7');
  assert.deepStrictEqual(r.rows, [{ label: 'Ala', value: 3 }, { label: 'Kot', value: 2.5 }, { label: 'Ratio 1:2', value: 7 }]);
  assert.deepStrictEqual(r.bad, [{ line: 4, text: 'bez wartości' }, { line: 5, text: 'X: abc' }]);
});
test('diagram lines "A -> B" are parsed, a bad line is reported', function () {
  var r = F.parseDiagram('Dane -> Model\nModel->Wynik\nsam\nA -> B -> C\n -> X');
  assert.deepStrictEqual(r.edges, [{ from: 'Dane', to: 'Model' }, { from: 'Model', to: 'Wynik' }]);
  assert.deepStrictEqual(r.bad.map(function (b) { return b.line; }), [3, 4, 5]);
});

// ---- 0.15: an AI answer put into the film ----
function film3() { var f = F.newFilm('t', 60); f.sections = F.split('Hi.\n\nA.\n\nB.\n\nBye.', { intro: true, outro: true }); return f; }
test('an AI answer with empty sections ("-" or blank) gives no empty section in the film', function () {
  var f = film3();
  var p = F.answerPlan([{ id: 'intro', text: 'Hi2.' }, { id: '1', text: '-' }, { id: '2', text: 'A2.' }, { id: '3', text: '  ' }, { id: '4', text: 'B2.' }, { id: 'outro', text: 'Bye2.' }]);
  assert.strictEqual(p.dropped, 2);
  F.applyAnswer(f, p);
  assert.deepStrictEqual(f.sections.map(function (s) { return s.text; }), ['Hi2.', 'A2.', 'B2.', 'Bye2.']);
});
test('an AI answer with as many middle sections as the film keeps each section, its key and its slide', function () {
  var f = film3(), k1 = f.sections[1].key; f.sections[1].slide = { kind: 'title', title: 'T', subtitle: '' };
  F.applyAnswer(f, F.answerPlan([{ id: 'intro', text: 'Hi2.' }, { id: '1', text: 'A2.' }, { id: '2', text: 'B2.' }, { id: 'outro', text: 'Bye2.' }]));
  assert.strictEqual(f.sections[1].key, k1); assert.strictEqual(f.sections[1].slide.kind, 'title');
  assert.strictEqual(f.sections[1].text, 'A2.');
});
test('an empty AI intro stays the intro and does not pull the first section into its place', function () {
  var f = film3();
  F.applyAnswer(f, F.answerPlan([{ id: 'intro', text: '-' }, { id: '1', text: 'A2.' }, { id: '2', text: 'B2.' }, { id: '3', text: 'C2.' }, { id: 'outro', text: 'Bye2.' }]));
  assert.deepStrictEqual(f.sections.map(function (s) { return s.kind + ':' + s.text; }), ['intro:', 'middle:A2.', 'middle:B2.', 'middle:C2.', 'outro:Bye2.']);
});
test('an AI section with blank lines inside stays one section', function () {
  var f = film3();
  F.applyAnswer(f, F.answerPlan([{ id: 'intro', text: 'Hi.' }, { id: '1', text: 'A1.\n\nA2.' }, { id: 'outro', text: 'Bye.' }]));
  assert.deepStrictEqual(f.sections.map(function (s) { return s.text; }), ['Hi.', 'A1.\nA2.', 'Bye.']);
});
test('an AI answer whose middle sections are all empty keeps one empty middle section', function () {
  var f = film3();
  F.applyAnswer(f, F.answerPlan([{ id: 'intro', text: 'Hi.' }, { id: '1', text: '-' }, { id: 'outro', text: 'Bye.' }]));
  assert.deepStrictEqual(f.sections.map(function (s) { return s.kind + ':' + s.text; }), ['intro:Hi.', 'middle:', 'outro:Bye.']);
});

test('a chart of more than 11 rows, or with a value under 0, and a diagram of more than 11 arrows are named as problems', function () {
  var rows = []; for (var k = 0; k < 12; k++) rows.push({ label: 'r' + k, value: k });
  assert.ok(F.slideProblems({ kind: 'chart', rows: rows }).some(function (m) { return /at most 11 lines \(now 12\)/.test(m); }));
  assert.ok(F.slideProblems({ kind: 'chart', rows: [{ label: 'a', value: 1 }, { label: 'b', value: -2 }] }).some(function (m) { return /0 or more/.test(m); }));
  var edges = []; for (var j = 0; j < 12; j++) edges.push({ from: 'n' + j, to: 'n' + (j + 1) });
  assert.ok(F.slideProblems({ kind: 'diagram', edges: edges }).some(function (m) { return /at most 11 lines/.test(m); }));
  assert.deepStrictEqual(F.slideProblems({ kind: 'chart', rows: rows.slice(0, 11) }), []);
});

// ---- 0.20: the Code button's answer, checked before he may accept it ----
var SL = require(path.join(__dirname, '../../app/assets/js/core/slides.js'));
var SAID = 'Najpierw pętla. Potem wektor.';
test('a code answer becomes a code slide with A, B and the cross word, with nothing to fix', function () {
  var p = F.codeProposal({ changed: [], a: 'for (i in x) {\n  s <- s + i\n}', b: 'sum(x)', cross: 'Potem' }, SAID, SL.splitAt);
  assert.deepStrictEqual(p.slide, { kind: 'code', a: 'for (i in x) {\n  s <- s + i\n}', b: 'sum(x)', cross: 'Potem' });
  assert.deepStrictEqual(p.problems, []);
});
test('a code line over 18 characters is named by side and line, and left as Gemini wrote it', function () {
  var p = F.codeProposal({ a: 'x <- 1\na_very_long_line_of_code(x)', b: 'sum(x)', cross: 'Potem' }, SAID, SL.splitAt);
  assert.strictEqual(p.slide.a, 'x <- 1\na_very_long_line_of_code(x)');
  assert.deepStrictEqual(p.problems, ['Code A line 2 has 27 characters (most 18).']);
});
test('a cross word that is not in his text is named, because B would never appear', function () {
  var p = F.codeProposal({ a: 'x', b: 'y', cross: 'Then' }, SAID, SL.splitAt);
  assert.deepStrictEqual(p.problems, ['The word "Then" is not in your text after its first word, so B would never appear.']);
});
test('a cross word that is his first word is named too (B would cover all of A)', function () {
  assert.strictEqual(F.codeProposal({ a: 'x', b: 'y', cross: 'Najpierw' }, SAID, SL.splitAt).problems.length, 1);
});
test('an empty A or B and a missing cross word are named', function () {
  var p = F.codeProposal({ a: ' ', b: 'y', cross: '' }, SAID, SL.splitAt);
  assert.deepStrictEqual(p.problems, ['Code needs both A and B.', 'Gemini gave no word where B begins.']);
});

// ---- photos (0.21): optional section.photo = {move}; the picture is films/<film>/<key>/photo.jpg on the phone ----
test('a middle section with a photo and its move survives a save and a load', function () {
  var f = F.fromJSON(slideFilm(undefined));
  F.setPhoto(f, 1, { move: 'pan_left' });
  assert.deepStrictEqual(F.fromJSON(F.toJSON(f)).sections[1].photo, { move: 'pan_left' });
});
test('a photo without a move, or with an unknown one, moves automatically', function () {
  var f = F.fromJSON(slideFilm(undefined));
  F.setPhoto(f, 1, {});
  assert.deepStrictEqual(f.sections[1].photo, { move: 'auto' });
  F.setPhoto(f, 1, { move: 'zoom_wild' });
  assert.strictEqual(f.sections[1].photo.move, 'auto');
});
test('the moves offered are auto and the desktop\'s push, pull, pan, tilt, drift, rise and static', function () {
  assert.deepStrictEqual(F.PHOTO_MOVES, ['auto', 'push_in', 'pull_out', 'pan_left', 'pan_right', 'tilt_up', 'tilt_down', 'drift_left', 'drift_right', 'rise', 'static']);
});
// ---- the cover (0.25): film.cover = true when his opening picture is in; the picture is films/<film>/cover/photo.jpg ----
test('a film with a cover picture keeps it through a save and a load, and one without has none', function () {
  var f = F.fromJSON(slideFilm(undefined));
  assert.strictEqual(F.fromJSON(F.toJSON(f)).cover, undefined);
  F.setCover(f, true);
  assert.strictEqual(F.fromJSON(F.toJSON(f)).cover, true);
  F.setCover(f, false);
  assert.strictEqual('cover' in F.fromJSON(F.toJSON(f)), false);
});
test('no section ever gets the cover\'s folder key, so a section\'s takes and the cover never mix', function () {
  var o = slideFilm(undefined);
  o.sections[1].key = 'cover';
  var f = F.fromJSON(o);
  assert.notStrictEqual(f.sections[1].key, 'cover');
  assert.strictEqual(F.COVER_KEY, 'cover');
});
test('a section has a photo or a slide, never both', function () {
  var f = F.fromJSON(slideFilm({ kind: 'title', title: 'x', subtitle: '' }));
  F.setPhoto(f, 1, { move: 'auto' });
  assert.strictEqual('slide' in f.sections[1], false);
  F.setSlide(f, 1, { kind: 'title', title: 'y', subtitle: '' });
  assert.strictEqual('photo' in f.sections[1], false);
});
test('setPhoto with null removes the photo, and the intro and outro cannot have one', function () {
  var f = F.fromJSON(slideFilm(undefined));
  F.setPhoto(f, 1, { move: 'auto' });
  F.setPhoto(f, 1, null);
  assert.strictEqual('photo' in f.sections[1], false);
  assert.throws(function () { F.setPhoto(f, 0, { move: 'auto' }); }, /only a middle/);
});
test('a film without photos loads as before', function () {
  assert.strictEqual(F.fromJSON(slideFilm(undefined)).sections[1].photo, undefined);
});
test('a photo that is not an object is refused on load', function () {
  var o = slideFilm(undefined); o.sections[1].photo = 'yes';
  assert.throws(function () { F.fromJSON(o); }, /photo/);
});

// ---- 0.28: the slide picked from his text ----
test('lines "A -> B" in his text make a diagram of those arrows', function () {
  assert.deepStrictEqual(F.autoSlide('Dane -> Model\nModel -> Wynik'), { kind: 'diagram', edges: [{ from: 'Dane', to: 'Model' }, { from: 'Model', to: 'Wynik' }] });
});
test('two or more lines "name: number" make a chart', function () {
  assert.deepStrictEqual(F.autoSlide('Polska: 38\nNiemcy: 84,5'), { kind: 'chart', rows: [{ label: 'Polska', value: 38 }, { label: 'Niemcy', value: 84.5 }] });
});
test('two to five lines make points, his lines word for word', function () {
  assert.deepStrictEqual(F.autoSlide('Najpierw częstość.\n  Potem test.\nNa końcu Bayes.'), { kind: 'points', points: ['Najpierw częstość.', 'Potem test.', 'Na końcu Bayes.'] });
});
test('six lines make no points slide (a slide holds at most five)', function () {
  assert.strictEqual(F.autoSlide('a\nb\nc\nd\ne\nf'), null);
});
test('one number in plain sentences makes a number slide with that number alone', function () {
  assert.deepStrictEqual(F.autoSlide('Test jest trafny w 95% przypadków. To dużo.'), { kind: 'number', number: '95%', caption: '' });
  assert.deepStrictEqual(F.autoSlide('Zbadano 1080 osób, a potem jeszcze raz 1080.'), { kind: 'number', number: '1080', caption: '' });
});
test('plain sentences with no number or with two numbers make no slide', function () {
  assert.strictEqual(F.autoSlide('Zwykłe zdanie. I drugie zdanie.'), null);
  assert.strictEqual(F.autoSlide('Jeden na 700, czyli 0,14%.'), null);
  assert.strictEqual(F.autoSlide(''), null);
});
test('digits inside a word are not a number (H2O, mp4)', function () {
  assert.deepStrictEqual(F.numbersIn('H2O i plik mp4, ale 12 osób'), ['12']);
});
test('0.34: the first middle section, one short line, gets a title slide', function () {
  var film = { title: 'Screening', cover: false, sections: [{ kind: 'intro', text: 'Hi.' }, { kind: 'middle', text: 'Three reasons to test twice', key: 'a' }, { kind: 'middle', text: 'Only one line', key: 'b' }, { kind: 'outro', text: 'Bye.' }] };
  assert.deepStrictEqual(F.slideOf(film.sections[1], film), { slide: { kind: 'title', title: 'Three reasons to test twice', subtitle: '' }, auto: true });
});
test('0.34: a later section with one short line gets no title slide', function () {
  var film = { title: 'S', sections: [{ kind: 'intro', text: '' }, { kind: 'middle', text: 'a\nb', key: 'a' }, { kind: 'middle', text: 'Only one line', key: 'b' }, { kind: 'outro', text: '' }] };
  assert.deepStrictEqual(F.slideOf(film.sections[2], film), { slide: null, auto: true });
});
test('0.34: a first section of more than 8 words, or of two lines, is not a title', function () {
  var film = { title: 'S', sections: [{ kind: 'intro', text: '' }, { kind: 'middle', text: 'This line has nine words in it, which is long', key: 'a' }, { kind: 'outro', text: '' }] };
  assert.deepStrictEqual(F.slideOf(film.sections[1], film), { slide: null, auto: true });
  film.sections[1].text = 'First line\nSecond line';
  assert.strictEqual(F.slideOf(film.sections[1], film).slide.kind, 'points');
});
test('0.34: a short first line with one number is a number card, not a title', function () {
  var film = { title: 'S', sections: [{ kind: 'intro', text: '' }, { kind: 'middle', text: 'Accurate in 95% of cases', key: 'a' }, { kind: 'outro', text: '' }] };
  assert.strictEqual(F.slideOf(film.sections[1], film).slide.kind, 'number');
});
test('0.34: the film\'s own title on its cover is not shown again as a title slide', function () {
  var film = { title: 'Three reasons', cover: true, sections: [{ kind: 'intro', text: '' }, { kind: 'middle', text: 'Three reasons.', key: 'a' }, { kind: 'outro', text: '' }] };
  assert.deepStrictEqual(F.slideOf(film.sections[1], film), { slide: null, auto: true });
  film.cover = false;
  assert.strictEqual(F.slideOf(film.sections[1], film).slide.kind, 'title');
});
test('his own slide wins over the picked one, a photo or None on his word shows none', function () {
  var s = { kind: 'middle', text: 'a\nb', key: 'k' };
  assert.deepStrictEqual(F.slideOf(s), { slide: { kind: 'points', points: ['a', 'b'] }, auto: true });
  s.slide = { kind: 'title', title: 'T', subtitle: '' };
  assert.deepStrictEqual(F.slideOf(s), { slide: s.slide, auto: false });
  delete s.slide; s.noSlide = true;
  assert.deepStrictEqual(F.slideOf(s), { slide: null, auto: false });
  delete s.noSlide; s.photo = { move: 'auto' };
  assert.deepStrictEqual(F.slideOf(s), { slide: null, auto: false });
});
test('setSlide none keeps "no slide" in the film, null goes back to Auto', function () {
  var f = F.fromJSON(slideFilm(undefined));
  F.setSlide(f, 1, { kind: 'none' });
  assert.strictEqual(f.sections[1].noSlide, true);
  assert.strictEqual(F.fromJSON(F.toJSON(f)).sections[1].noSlide, true);
  F.setSlide(f, 1, null);
  assert.strictEqual(f.sections[1].noSlide, undefined);
  F.setSlide(f, 1, { kind: 'none' }); F.setSlide(f, 1, { kind: 'number', number: '5', caption: '' });
  assert.strictEqual(f.sections[1].noSlide, undefined);
});
test('noSlide that is not true, or on the intro, is dropped on load', function () {
  var o = slideFilm(undefined); o.sections[1].noSlide = 'yes'; o.sections[0].noSlide = true;
  var g = F.fromJSON(o);
  assert.strictEqual(g.sections[1].noSlide, undefined);
  assert.strictEqual(g.sections[0].noSlide, undefined);
});

// ---- 0.31.1: what he says in a section: his text, or, when it is empty, the words of his own slide ----
test('a section with words says its own text, whatever its slide', function () {
  assert.strictEqual(F.spoken({ kind: 'middle', text: 'Moje słowa.', slide: { kind: 'points', points: ['a', 'b'] } }), 'Moje słowa.');
});
test('an empty section with his points says the points, one per line, as he typed them', function () {
  assert.strictEqual(F.spoken({ kind: 'middle', text: '  \n', slide: { kind: 'points', points: ['Pierwszy punkt', ' ', 'Drugi punkt'] } }), 'Pierwszy punkt\nDrugi punkt');
});
test('an empty section with a title, number or chart slide says its words in step order', function () {
  assert.strictEqual(F.spoken({ kind: 'middle', text: '', slide: { kind: 'title', title: 'Bayes', subtitle: 'in odds form' } }), 'Bayes\nin odds form');
  assert.strictEqual(F.spoken({ kind: 'middle', text: '', slide: { kind: 'number', number: '95%', caption: 'are false' } }), '95%\nare false');
  assert.strictEqual(F.spoken({ kind: 'middle', text: '', slide: { kind: 'chart', rows: [{ label: 'Polska', value: 38 }, { label: 'Czechy', value: 10.5 }] } }), 'Polska 38\nCzechy 10.5');
});
test('a diagram, a code slide, a photo or no slide give an empty section no words (arrows and code are not read)', function () {
  assert.strictEqual(F.spoken({ kind: 'middle', text: '', slide: { kind: 'diagram', edges: [{ from: 'A', to: 'B' }] } }), '');
  assert.strictEqual(F.spoken({ kind: 'middle', text: '', slide: { kind: 'code', a: 'x', b: 'y', cross: '' } }), '');
  assert.strictEqual(F.spoken({ kind: 'middle', text: '' }), '');
  assert.strictEqual(F.spoken({ kind: 'middle', text: '', noSlide: true, slide: undefined }), '');
});
test('the slide\'s words are used only from his own slide, not from one set to None', function () {
  assert.strictEqual(F.spoken({ kind: 'middle', text: '', noSlide: true }), '');
});

console.log('js: ' + pass + ' passed, ' + fail + ' failed');
if (fail > 0) process.exit(1);
