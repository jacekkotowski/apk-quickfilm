// The takes and the Write page: which take counts, what the next step is, what happens when the text changes after a take, a
// page the phone took away. The reading itself: reading_test.js. The phone is a stand-in (phone.js). Test names are sentences.
'use strict';
const P = require('../../app/assets/js/core/prompter.js');

require('./browser.js').run('record_test', async function (p) {
  const check = p.check, js = p.js, until = p.until, seen = p.seen, txt = p.txt;
  const shown = function (sel) { return js('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');return e&&e.offsetParent?e.textContent:""})()'); };   // '' while it is hidden
  check('the words move at 105 words a minute at first, as in the desktop booth', P.WPM === 105);
  check('at 105 words a minute, 105 words 1000 px high scroll 1000 px in 60 s', Math.abs(P.scrollSpeed(new Array(106).join('w '), 105, 1000) - 1000 / 60) < 1e-9);
  check('the speed counts words in any alphabet (Zażółć gęślą jaźń is 3 words)', Math.abs(P.scrollSpeed('Zażółć gęślą jaźń', 60, 300) - 100) < 1e-9);
  check('slower and faster move in steps of 10 and stay between 40 and 260', P.nudge(105, -10) === 95 && P.nudge(45, -10) === 40 && P.nudge(255, 10) === 260);
  const bare = { kind: 'middle' }, pic = { kind: 'middle', slide: { kind: 'title' } }, voice = { camera: 'none', counts: true };
  check('a section without a picture he chose is filmed with the front camera, whatever its place', ['intro', 'middle', 'outro'].every(function (k) { return P.cameraOf({ kind: k }, null, null) === 'front'; }) && P.cameraOf({ kind: 'middle', fill: {} }, null, null) === 'front');
  check('a slide or photo he chose is shown over his voice, also when the take was filmed', P.cameraOf(pic, null, null) === 'none' && P.cameraOf({ photo: {} }, null, { camera: 'front', counts: true }) === 'none');
  check('a section already recorded stays as it was recorded', P.cameraOf(bare, null, voice) === 'none' && P.cameraOf(bare, null, { camera: 'back', counts: true }) === 'back');
  check('a voice take that no longer counts does not keep him out of the picture', P.cameraOf(bare, null, { camera: 'none', counts: false }) === 'front');
  check('a voice take is no take for a section that shows him; a filmed one is for a picture', P.noPicture('front', voice) && !P.noPicture('none', voice) && !P.noPicture('none', { camera: 'front' }) && !P.noPicture('front', { camera: 'back' }) && !P.noPicture('front', null));
  check('his own choice of the camera comes before all that', P.cameraOf(bare, 'none', null) === 'none' && P.cameraOf(pic, 'back', voice) === 'back' && P.cameraOf(bare, 'nonsense', null) === 'front');

  await p.before(require('./phone.js'));
  const put = function (id, sections) {
    const f = { version: 1, id: id, title: 'Próba', length: 60, rate: 2.14, created: 'x', updated: 'x', sections: sections };
    return js('sessionStorage.setItem("film.' + id + '",' + JSON.stringify(JSON.stringify(f)) + ')');
  };
  const intro = { kind: 'intro', text: 'Dzień dobry.', key: 'intro' }, outro = { kind: 'outro', text: 'Do widzenia.', key: 'outro' };
  const mid = function (more) { return Object.assign({ kind: 'middle', text: 'Moneta nie ma pamięci.', key: 'sabc' }, more); };
  // One finished take of each of these sections, as an older version of the app left them.
  const setTakes = function (keys) { return js('(function(){var a={},p={};' + JSON.stringify(keys) + '.forEach(function(k){a[k]=[{name:"take1",files:["take1.json","take1.wav"],info:{seconds:3}}];p[k]="take1"});sessionStorage.setItem("takes",JSON.stringify(a));sessionStorage.setItem("picks",JSON.stringify(p))})()'); };
  const saved = async function (id) { return JSON.parse(await js('sessionStorage.getItem("film.' + id + '")')).sections; };
  const state = function (s) { return until('window.QFRecordPage&&QFRecordPage.state()==="' + s + '"'); };
  // Reads the open section to its end; back on the Write page.
  const read = async function () { await state('rec'); await p.sleep(20); await p.tap('Done'); await p.arrived('write.html'); };
  const next = function () { return js('(function(){var b=document.getElementById("b-step");return b.hidden?"Make film":b.textContent})()'); };
  await p.go('films.html');

  // ---- what is read, and what the Write page says before a take ----
  await put('fa', [intro, { kind: 'middle', text: '', key: 'spts', slide: { kind: 'points', points: ['Pierwszy punkt', 'Drugi punkt'] } }, outro]);
  await p.go('record.html?id=fa&key=spts');
  check('a section whose text is empty but whose slide has points: he reads the points', (await txt('#words')) === 'Pierwszy punkt\nDrugi punkt', await txt('#words'));
  await p.go('record.html?id=fa&key=intro');
  check('Polish letters reach the screen unchanged', (await txt('#words')) === 'Dzień dobry.');
  await p.go('write.html?id=fa');
  check('its empty text box says that the slide\'s points are read', /Slide 1/.test(await js('document.getElementById("sec-1").placeholder')), await js('document.getElementById("sec-1").placeholder'));
  await js('sessionStorage.removeItem("takes");sessionStorage.removeItem("picks")');
  await put('fb', [intro, mid(), outro]); await p.go('write.html?id=fb');
  const names = await js('[].map.call(document.querySelectorAll("button"),function(b){return b.textContent})');
  check('every section has its own Record button and says "not recorded"', ['Record Intro', 'Record 1', 'Record Outro'].every(function (b) { return names.indexOf(b) >= 0; }) && (await txt('#takestat-1')) === 'not recorded', names);
  check('the main button is the next step, Make film waits for the last take, the top says how many are recorded', (await next()) === '● Read it out loud' && (await js('document.getElementById("b-make").hidden')) === true && (await txt('#recd')) === '0 of 3 recorded', [await next(), await txt('#recd')]);
  check('the section of the next step is marked, the others are not', (await js('[].map.call(document.querySelectorAll("#sections .card"),function(c){return c.classList.contains("next")}).join()')) === 'true,false,false');

  // ---- one section, and back ----
  const pages = await js('history.length');
  await p.tap('Record 1'); await state('count');
  check('Record 1 opens the reading of that section by its key', /record\.html\?id=fb&key=sabc$/.test(await js('location.href')), await js('location.href'));
  await js('document.getElementById("b-close").click()'); await p.arrived('write.html?id=fb');
  check('\u2715 goes back to the film\'s page and leaves no extra page behind', (await js('history.length')) === pages + 1 && (await next()) === '● Read it out loud', [pages, await js('history.length')]);
  await p.tap('Record 1'); await read();
  check('after a take the section says "\u2713 take" and the rest is the next step', /^\u2713 take \d$/.test(await txt('#takestat-1')) && (await next()) === '● Record the other 2' && (await txt('#recd')) === '1 of 3 recorded', [await txt('#takestat-1'), await next(), await txt('#recd')]);
  await p.size(320, 616); await js('document.getElementById("b-watch").hidden=false');
  const room = await js('(function(){var b=document.getElementById("b-step"),r=document.createRange();r.selectNodeContents(b);var t=r.getBoundingClientRect(),q=b.getBoundingClientRect();return [Math.round(t.left-q.left),Math.round(q.right-t.right),Math.round(q.right),document.documentElement.scrollWidth]})()');
  check('beside "Watch film" on a phone 320 px wide its words stay 8 px or more inside the button', room[0] >= 8 && room[1] >= 8 && room[2] <= 320 && room[3] <= 320, room);
  await p.size(393, 780);
  await setTakes(['intro', 'sabc']); await p.go('write.html?id=fb');
  check('with one section left the main button names it', (await next()) === '● Record Outro', await next());
  await setTakes(['intro', 'sabc', 'outro']); await p.go('write.html?id=fb');
  check('with every section recorded it is Make film', (await next()) === 'Make film' && (await js('document.getElementById("b-make").hidden')) === false);

  // ---- 0.59: a split or a join asks for the take again; nothing is deleted ----
  await put('fc', [intro, mid({ text: new Array(60).join('słowo ') }), outro]); await p.go('write.html?id=fc');
  await js('(function(){var t=document.getElementById("sec-1");t.focus();t.setSelectionRange(60,60);[].filter.call(document.querySelectorAll("#sections .card:nth-child(2) .editrow button"),function(b){return b.textContent==="Split here"})[0].click()})()');
  check('after a split the old take no longer counts: the first half asks to be recorded again, the new half too', /changed after take 1\./.test(await shown('#stale-1')) && (await txt('#takestat-1')) === '' && (await txt('#takestat-2')) === 'not recorded' && (await shown('#stale-2')) === '' && (await next()) === '● Record the other 2' && /Record 1 again/.test(await txt('#toast')), [await txt('#takestat-1'), await txt('#takestat-2'), await next(), await txt('#toast')]);
  await p.tap('Undo');
  check('Undo makes the take count again', (await txt('#takestat-1')) === '\u2713 take 1' && (await next()) === 'Make film', await txt('#takestat-1'));
  // A film split by 0.59: the section knows only the number of the last take before it.
  await put('fd', [intro, mid({ redo: 1 }), outro]); await p.go('record.html?id=fd&key=sabc&takes=1');
  check('the takes of a section split since then say so', /The text changed after this take/.test(await txt('#sheet')), await txt('#sheet'));
  await p.tap('Use take1');
  check('"Use take1" is his word that it is good: it counts again', !/text changed/.test(await txt('#sheet')) && JSON.stringify((await saved('fd'))[1].said) === JSON.stringify({ 1: 'Moneta nie ma pamięci.' }), await txt('#sheet'));
  await put('fd', [intro, mid({ redo: 1 }), outro]); await p.go('record.html?id=fd&key=sabc'); await read();
  check('and so does a take recorded after the split, even when he had chosen an old one', (await js('JSON.parse(sessionStorage.getItem("picks")).sabc')) === 'take2' && (await txt('#takestat-1')) === '\u2713 take 2' && (await next()) === 'Make film', await txt('#takestat-1'));

  // ---- a section with nothing to read ----
  await setTakes(['intro', 'outro']); await put('fe', [intro, mid({ text: '' }), outro]); await p.go('write.html?id=fe');
  check('a section with nothing to read: the main button says Write 1', (await next()) === 'Write 1', await next());
  await js('document.getElementById("b-step").click()');
  check('and opens its text', (await js('document.activeElement.id')) === 'sec-1');

  // ---- 0.60: a take knows the words it holds; when the text changes after it, the film would have the old voice under new captions ----
  await put('ff', [intro, mid(), outro]); await setTakes(['intro', 'outro']);
  await p.go('record.html?id=ff&key=sabc'); await read();
  check('a new take remembers the words he read', JSON.stringify((await saved('ff'))[1].said) === JSON.stringify({ 1: 'Moneta nie ma pamięci.' }), await saved('ff'));
  check('a take made before 0.60 is taken to hold the text as it is now, so the next change is noticed', JSON.stringify((await saved('ff'))[0].said) === JSON.stringify({ 1: 'Dzień dobry.' }) && (await next()) === 'Make film', await saved('ff'));
  await js('window.__lists=0;(function(f){window.Android.takeList=function(a,b){__lists++;return f(a,b)}})(window.Android.takeList)');
  await p.type('#sec-1', 'moneta nie ma pamięci');
  check('a full stop or a capital letter changed is no change to what he said', (await txt('#takestat-1')) === '\u2713 take 1' && (await shown('#stale-1')) === '' && (await next()) === 'Make film', await txt('#takestat-1'));
  await p.type('#sec-1', 'Moneta nie ma żadnej pamięci.');
  check('another word is: the card says so at once, and recording it again is the next step', (await shown('#stale-1')) === 'The text changed after take 1.Keep 1 as recorded' && (await txt('#takestat-1')) === ''
    && (await next()) === '● Record 1' && (await txt('#recd')) === '2 of 3 recorded', [await shown('#stale-1'), await next(), await txt('#recd')]);
  check('typing asks the phone nothing', (await js('__lists')) === 0, await js('__lists'));
  await p.type('#sec-1', 'Moneta nie ma pamięci.');
  check('the old words back, and the take counts again', (await txt('#takestat-1')) === '\u2713 take 1' && (await next()) === 'Make film');
  await p.type('#sec-1', 'Moneta nie ma żadnej pamięci.'); await p.tap('Keep 1 as recorded'); await p.sleep(900);
  check('"Keep 1 as recorded" is his word that the take is good for the new text', (await txt('#takestat-1')) === '\u2713 take 1' && (await shown('#stale-1')) === '' && (await next()) === 'Make film'
    && (await saved('ff'))[1].said['1'] === 'Moneta nie ma żadnej pamięci.', await saved('ff'));
  await js('window.onGemini({t:"done",task:"cut",by:"x",answer:JSON.stringify({changed:[],sections:[{id:"intro",text:"Dzień dobry."},{id:"1",text:"Moneta nie pamięta."},{id:"outro",text:"Do widzenia."}]})})');
  await p.tap('Accept');
  check('after accepting a new text from \u2622\ufe0f Cut the take asks to be recorded again too', /changed after take 1/.test(await shown('#stale-1')) && (await next()) === '● Record 1', await shown('#stale-1'));
  await p.sleep(900); await p.tap('● Record 1'); await read();
  check('with a new take everything fits again', (await txt('#takestat-1')) === '\u2713 take 2' && (await next()) === 'Make film', await txt('#takestat-1'));

  // ---- 0.60: Android took the page away; the app opened it again (MainActivity) and the page says so, once ----
  const lose = function (doing) { return js('sessionStorage.setItem("lost",' + JSON.stringify(JSON.stringify({ crash: false, doing: doing })) + ')'); };
  await lose('words sabc'); await p.go('write.html?id=ff');
  check('the page opened again says what it was doing, that nothing is lost, and what to tap', (await seen('#err')) === 'The phone closed this page while it was timing your words and it was opened again. What you wrote and recorded is kept. Tap Make film to go on.', await seen('#err'));
  await p.go('write.html?id=ff');
  check('it is said once', (await txt('#err')) === '', await txt('#err'));
  await lose(''); await p.go('films.html');
  check('the films page says it too', /The phone closed this page/.test(await txt('#where')), await txt('#where'));
});
