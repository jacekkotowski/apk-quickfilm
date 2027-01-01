// 0.61: the reading screen (record.html, js/screens/record.js): the whole film read out loud in one go, or one section. The
// phone is a stand-in (phone.js). Test names are sentences.
'use strict';
const P = require('../../app/assets/js/core/prompter.js');

const phone = require('./phone.js');

require('./browser.js').run('reading_test', async function (p) {
  const check = p.check, js = p.js, until = p.until;
  // ---- the numbers, in node ----
  check('the count is the desktop booth\'s: 3, 2, 1, a second each', P.COUNT === 3 && P.COUNT_MS === 1000);
  check('what comes next is said with its first five words', P.firstWords('The  chance is\none half times itself', 5) === 'The chance is one half …' && P.firstWords('Two words', 5) === 'Two words' && P.firstWords('', 5) === '');
  const ear = P.listener(), hears = function (e, ms) { return ear(e, ms || 0).text; };
  check('before he speaks the line says that it records, and his way out', hears({ db: -70, room: null, seconds: 1 }) === 'Recording. Stumbled? Tap Again.');
  check('five seconds without a voice: come closer', hears({ db: -70, room: null, seconds: 5 }) === 'No voice yet. Come closer.');
  check('a voice 12 dB over the room is good sound (the room is known then)', hears({ db: -30, room: -70, seconds: 6 }) === 'Good sound');
  check('a clipped sound says so for two seconds', hears({ db: -3, room: -70, seconds: 7, clipped: true }, 10000) === 'Too loud. Move back a little.' && hears({ db: -20, room: -70, seconds: 8 }, 11900) === 'Too loud. Move back a little.' && hears({ db: -20, room: -70, seconds: 9 }, 12100) === 'Good sound');
  const off = P.listener();
  check('only zeros for 2.5 s: the microphone is switched off', off({ db: -120, room: null, seconds: 2 }, 0).cls === '' && off({ db: -120, room: null, seconds: 2.5 }, 0).text === 'No sound. Microphone off?');

  // ---- the page ----
  await p.before(phone);
  const film = function (id, texts, more) {
    const f = { version: 1, id: id, title: 'Heads', length: 60, rate: 2.14, created: 'x', updated: 'x', sections: texts.map(function (t, i) {
      return Object.assign({ kind: i === 0 ? 'intro' : i === texts.length - 1 ? 'outro' : 'middle', key: i === 0 ? 'intro' : i === texts.length - 1 ? 'outro' : 's' + i, text: t }, (more || {})[i]); }) };
    // Voice-only middle parts, by his choice: they are read on the same microphone. (d1, below, has the default: his face.)
    return js('sessionStorage.setItem("film.' + id + '",' + JSON.stringify(JSON.stringify(f)) + ');' + JSON.stringify(id === 'd1' ? [] : f.sections.slice(1, -1).map(function (s) { return s.key; }))
      + '.forEach(function(k){localStorage.setItem("qf.rec.cam.' + id + '."+k,"none")})');
  };
  const clean = function () { return js('["takes","picks","qf.read"].forEach(function(k){sessionStorage.removeItem(k)})'); };
  const calls = function () { return js('__calls.splice(0).join(",")'); };
  const state = function (s) { return until('window.QFRecordPage&&QFRecordPage.state()==="' + s + '"'); };
  const saved = async function (id) { return JSON.parse(await js('sessionStorage.getItem("film.' + id + '")')).sections; };
  const pick = function () { return js('sessionStorage.getItem("picks")'); };
  const level = function (o) { return js('window.onRec(' + JSON.stringify(Object.assign({ t: 'level', db: -30, meter: 0.5, voice: true, moving: true, room: -60, clipped: false, rec: true, seconds: 2 }, o)) + ')'); };
  const segs = function () { return js('[].map.call(document.querySelectorAll("#seg i"),function(i){return i.className||"-"}).join()'); };
  await p.go('films.html'); await clean();
  await film('f1', ['Can a fair coin land heads ten times in a row?', 'The chance is one half times itself ten times.', 'Toss it in a class of 1,000 students.', 'So rare is not the same as never.']);
  await p.go('write.html?id=f1');
  check('with nothing recorded the main button is "Read it out loud"', (await p.seen('#b-step')) === '● Read it out loud', await p.seen('#b-step'));
  await p.tap('● Read it out loud'); await until('location.href.indexOf("record.html?id=f1&read=1")>0');
  await until('window.QFRecordPage');
  check('it asks for the microphone and the camera at once, because the intro and the outro are filmed', /^perm 1,open front/.test(await calls()));
  check('the intro\'s words stand in a band at the top, near the lens', (await p.txt('#words')) === 'Can a fair coin land heads ten times in a row?' && (await js('document.body.classList.contains("lens")')) && (await p.box('#words')).top < 30, await p.box('#words'));
  check('3, 2, 1 is counted, the words are dim, Next part waits', /^[321]$/.test(await p.txt('#count')) && (await js('document.body.classList.contains("wait")')) && (await js('document.getElementById("b-go").disabled')), await p.txt('#count'));
  await state('rec');
  check('after the count the take runs and the words are bright', (await calls()) === 'start intro front' && (await js('document.getElementById("count").hidden')) && !(await js('document.body.classList.contains("wait")')));
  check('until he ends it himself the take does not count', JSON.stringify((await saved('f1'))[0].unfinished) === '[1]');
  check('the bar at the top shows where he is', (await segs()) === 'now,-,-,-' && (await js('document.getElementById("seg").getAttribute("aria-label")')) === 'Part 1 of 4', await segs());
  const taps = await js('[].filter.call(document.querySelectorAll("button,a"),function(b){return b.offsetParent&&!b.disabled}).map(function(b){var r=b.getBoundingClientRect();return [b.textContent,Math.round(r.width),Math.round(r.height)]})');
  check('while he reads there are four things to tap, none under 48 px, the main one 62 px high', taps.length === 4 && taps.every(function (t) { return t[1] >= 48 && t[2] >= 48; }) && taps.some(function (t) { return t[0] === 'Next part ›' && t[2] >= 62; }), taps);
  await level({});
  check('the sound is said in words', (await p.seen('#hear')) === 'Good sound' && !/dB/.test(await js('document.body.innerText')), await p.seen('#hear'));
  const small = await js('(function(){var m=99;[].forEach.call(document.querySelectorAll("body *"),function(e){if(!e.offsetParent&&getComputedStyle(e).position!=="fixed")return;for(var c=e.firstChild;c;c=c.nextSibling)if(c.nodeType===3&&c.textContent.trim())m=Math.min(m,parseFloat(getComputedStyle(e).fontSize))});return m})()');
  check('no text is smaller than 17 px', small >= 17, small);

  // ---- Next part ----
  await p.tap('Next part ›'); await state('rec');
  check('"Next part" ends the intro\'s take and begins section 1 at once, his voice only, without a count', (await calls()) === 'next s1' && (await p.txt('#words')) === 'The chance is one half times itself ten times.' && !(await js('document.body.classList.contains("lens")')));
  let s = await saved('f1');
  check('the intro\'s take now counts, section 1\'s not yet', s[0].unfinished === undefined && s[0].said['1'] === s[0].text && JSON.stringify(s[1].unfinished) === '[1]' && (await pick()) === '{"intro":"take1"}', [s[0], s[1], await pick()]);
  check('what comes after it is said small below', (await p.seen('#then')) === 'Then: Toss it in a class …', await p.seen('#then'));
  check('the bar moves on', (await segs()) === 'done,now,-,-' && (await js('document.getElementById("seg").getAttribute("aria-label")')) === 'Part 2 of 4', await segs());
  const y0 = await js('QFRecordPage.y()'); await level({}); await p.sleep(250);
  check('words that fit the screen stand still while he speaks', (await js('QFRecordPage.y()')) === y0, [y0, await js('QFRecordPage.y()')]);
  await p.sleep(650); await p.tap('Next part ›'); await js('document.getElementById("b-go").click()'); await p.sleep(100);
  check('a finger that taps twice skips no part', (await calls()) === 'next s2' && (await p.txt('#words')) === 'Toss it in a class of 1,000 students.', await p.txt('#words'));

  // ---- 0.74: which microphone ----
  await js('window.onRec({t:"mic",own:true,name:"the phone\'s own"})');
  check('the phone\'s own microphone is named in yellow', (await p.seen('#mic')) === 'Microphone: the phone\'s own' && (await js('document.getElementById("mic").className')) === 'warn', await p.seen('#mic'));
  await js('window.onRec({t:"mic",own:false,name:"Saramonic (USB)"})');
  check('another one by its name, without a warning', (await p.seen('#mic')) === 'Microphone: Saramonic (USB)' && (await js('document.getElementById("mic").className')) === '', await p.seen('#mic'));

  // ---- Again ----
  await p.sleep(650); await p.tap('Again');
  check('"Again" stops the take and counts once more, on the same part', (await until('QFRecordPage.state()==="count"')) && (await p.seen('#hear')) === 'Read it again. Nothing is lost.' && (await p.txt('#words')) === 'Toss it in a class of 1,000 students.', await p.txt('#hear'));
  await state('rec');
  const c2 = await calls();
  check('the first try is kept but does not count, the new one runs', c2 === 'stop,perm 1,start s2 none' && JSON.stringify((await saved('f1'))[2].unfinished) === '[1,2]' && (await js('JSON.parse(sessionStorage.getItem("takes")).s2.length')) === 2, [c2, (await saved('f1'))[2]]);
  await p.sleep(100); await js('window.__camMs=300'); await p.tap('Next part ›');
  check('before a part with a camera the count comes back', await until('QFRecordPage.state()==="count"') && (await p.txt('#words')) === 'So rare is not the same as never.');
  await p.sleep(220);
  check('the count waits for the camera, and says so', (await js('QFRecordPage.state()')) === 'count' && (await p.txt('#count')) === '…', await p.txt('#count'));
  await state('rec');
  check('the outro is filmed again with the front camera', (await calls()) === 'stop,perm 1,open front,start outro front');
  check('the last part ends with "Done"', (await p.seen('#b-go')) === 'Done' && (await segs()) === 'done,done,done,now', await segs());
  await p.tap('Done'); await p.arrived('write.html?id=f1'); await until('!document.getElementById("toast").hidden');
  check('after the last part: back on the film\'s page, all recorded, Make film is next', (await p.seen('#toast')) === 'All 4 parts are recorded.' && (await p.seen('#b-make')) === 'Make film' && (await js('document.getElementById("b-step").hidden')), [await p.seen('#toast'), await p.seen('#b-step')]);
  s = await saved('f1');
  check('every part has its take: the last one he read of each', s.every(function (x) { return x.unfinished === undefined || x.key === 's2'; }) && (await pick()) === '{"intro":"take1","s1":"take1","s2":"take2","outro":"take1"}' && JSON.stringify(s[2].unfinished) === '[1]', await pick());
  await p.go('write.html?id=f1');
  check('it is said once', (await p.seen('#toast')) === '');

  // ---- leaving, another app, a section with no words ----
  await clean(); await film('f2', ['One.', 'Two.', '', 'Four.']); await p.go('write.html?id=f2');
  check('an empty section is asked for before the reading', (await p.seen('#b-step')) === 'Write 2', await p.seen('#b-step'));
  await film('f2', ['One.', 'Two.', 'Three.', 'Four.']); await p.go('write.html?id=f2'); await p.tap('● Read it out loud'); await state('rec');
  await p.tap('Next part ›'); await state('rec'); await p.sleep(650);
  await js('document.getElementById("b-close").click()'); await p.arrived('write.html');
  check('closed in the middle of a part: the parts before it are recorded, this one is not', (await p.seen('#b-step')) === '● Record the other 3' && (await p.txt('#recd')) === '1 of 4 recorded' && (await p.txt('#takestat-1')) === 'not recorded' && (await p.seen('#stale-1')) === '', [await p.seen('#b-step'), await p.txt('#takestat-1')]);
  await p.tap('● Record the other 3'); await state('rec');
  check('the reading goes on with the first part that is missing', (await p.txt('#words')) === 'Two.' && (await segs()) === 'done,now,-,-', [await p.txt('#words'), await segs()]);
  await calls(); await js('window.onRec({t:"closed"})');
  check('another app comes in between: nothing is recorded, and it says what to do', (await js('QFRecordPage.state()')) === 'idle' && (await p.seen('#err')) === 'This part was cut off. Start it again.' && (await p.seen('#b-go')) === '● Start' && !(await js('document.body.classList.contains("wait")')), await p.seen('#err'));
  check('the part that was cut off does not count', JSON.stringify((await saved('f2'))[1].unfinished) === '[1,2]', (await saved('f2'))[1]);
  await js('Android.recClose()'); await p.sleep(50); await calls(); await p.tap('● Start'); await state('rec');
  check('"Start" counts again and reads the same part', (await calls()) === 'perm 1,open none,start s1 none' && (await p.txt('#words')) === 'Two.' && (await p.txt('#err')) === '');
  await js('window.onRec({t:"error",message:"The microphone stopped: read error -3"})');
  check('a fault of the microphone stops the reading and is said', (await js('QFRecordPage.state()')) === 'idle' && (await p.seen('#err')) === 'The microphone stopped: read error -3', await p.seen('#err'));
  await js('__open="error:the microphone did not start at 48 kHz"'); await p.tap('● Start');
  check('a microphone that does not open is said, and Start is there again', (await p.seen('#err')) === 'The microphone did not start at 48 kHz. If another app is recording, close it, then tap Start.' && (await p.seen('#b-go')) === '● Start', await p.seen('#err'));
  await js('__open="ok";__perm="asking"'); await calls(); await p.tap('● Start');
  check('without the permission it waits for his answer', (await js('QFRecordPage.state()')) === 'asking' && (await calls()) === 'perm 1');
  await js('window.onRecPermission(false)');
  check('and says what to do when he says no', /Allow them for QuickFilm in the phone's settings/.test(await p.seen('#err')) && (await p.seen('#b-go')) === '● Start', await p.seen('#err'));
  await js('__perm="yes";window.onRecPermission(true)'); await state('rec');
  check('after his yes the count begins', (await calls()) === 'perm 1,open none,start s1 none');
  await js('window.__seconds=0;window.__note="no picture arrived"'); await p.sleep(650); await p.tap('Next part ›'); await state('rec');
  check('a part that came out empty is said and does not count', (await p.seen('#err')) === 'Section 1 was not recorded: no picture arrived' && (await segs()) === 'done,-,now,-' && JSON.stringify((await saved('f2'))[1].unfinished).indexOf('5') < 0 && (await saved('f2'))[1].unfinished.length === 4, [await p.seen('#err'), await segs(), (await saved('f2'))[1]]);
  await js('window.__seconds=2;window.__note=""');
  check('the phone\'s BACK leaves the page (the page has nothing to close)', (await js('window.onBack()')) === false);

  // ---- one section ----
  await clean(); await film('f3', ['One.', 'Two.', new Array(120).join('word '), 'Four.']);
  await js('sessionStorage.setItem("takes",JSON.stringify({s1:[{name:"take2",files:["take2.wav"],info:{camera:"none",seconds:2}},{name:"take1",files:["take1.wav"],info:{camera:"none",seconds:4.1}}]}));sessionStorage.setItem("picks",JSON.stringify({s1:"take1"}))');
  await p.go('write.html?id=f3'); await p.tap('Record 1'); await state('rec');
  check('"Record 1" counts and reads that section only', /start s1 none$/.test(await calls()) && (await p.seen('#b-go')) === 'Done' && (await segs()) === '-,now,-,-' && (await js('getComputedStyle(document.getElementById("then")).display')) === 'none' || (await p.txt('#then')) === '', await segs());
  check('while a new take runs, the take he had chosen stays in use', (await pick()) === '{"s1":"take1"}');
  await js('document.getElementById("b-close").click()'); await p.arrived('write.html');
  check('left in the middle, the old take is still the one in use', (await p.txt('#takestat-1')) === '✓ take 1' && (await p.seen('#toast')) === '', await p.txt('#takestat-1'));
  await p.tap('Record 1'); await state('rec'); await p.tap('Done'); await p.arrived('write.html'); await until('!document.getElementById("toast").hidden');
  check('"Done": the new take is used, although he had chosen another before', (await p.seen('#toast')) === 'Section 1: the new take is used.' && (await p.txt('#takestat-1')) === '✓ take 4' && (await pick()) === '{"s1":"take4"}', [await p.seen('#toast'), await p.txt('#takestat-1')]);

  // ---- the takes ----
  await js('document.getElementById("takestat-1").click()'); await until('window.QFRecordPage');
  check('"✓ take 4" opens the takes of that section and records nothing', /[?&]key=s1&takes=1/.test(await js('location.href')) && (await calls()) === '' && (await js('QFRecordPage.state()')) === 'idle' && (await p.seen('#sheet b.t')) === 'Section 1', await js('location.href'));
  check('every take is there, the ones he broke off say so', /take4 \(in use\): 3\.2 s, voice only/.test(await p.txt('#sheet')) && /take3: 3\.2 s, voice only, not finished/.test(await p.txt('#sheet')) && /take1: 4\.1 s, voice only/.test(await p.txt('#sheet')), await p.txt('#sheet'));
  await p.tap('Use take1');
  check('"Use take1" takes the first one', (await pick()) === '{"s1":"take1"}' && /take1 \(in use\)/.test(await p.txt('#sheet')));
  await p.tap('Play take1');
  check('"Play take1" plays it', (await js('document.querySelector("#player audio").getAttribute("src")')) === 'takes/f3/s1/take1.wav' && (await js('getComputedStyle(document.getElementById("player")).display')) === 'flex');
  check('the phone\'s BACK closes the player, then the takes', (await js('window.onBack()')) === true && (await js('getComputedStyle(document.getElementById("player")).display')) === 'none' && (await js('window.onBack()')) === true && (await js('document.getElementById("shade").hidden')) && (await js('window.onBack()')) === false);
  await js('document.getElementById("b-dots").click()'); await p.tap('Back camera');
  check('the camera of a middle section is one of three buttons, kept under the same key as before', (await js('localStorage.getItem("qf.rec.cam.f3.s1")')) === 'back' && (await js('document.body.classList.contains("lens")')) && (await js('[].filter.call(document.querySelectorAll("#sheet button.on"),function(b){return /camera|Voice/.test(b.textContent)}).map(function(b){return b.textContent}).join()')) === 'Back camera');
  await p.tap('Voice only');
  await p.tap('Faster');
  check('the speed of the words changes by 10', /115 words a minute/.test(await p.txt('#sheet')) && (await js('localStorage.getItem("qf.rec.wpm")')) === '115', await p.txt('#sheet'));
  await p.tap('Slower'); await p.tap('Close');
  check('with the takes closed the section is ready to be read', (await p.seen('#b-go')) === '● Start' && (await p.seen('#hear')) === '');

  // ---- long words, the finger, ⋯ while he reads ----
  await p.go('record.html?id=f3&key=s2'); await state('rec'); await calls();
  const w0 = await js('QFRecordPage.y()');
  await level({ voice: false, moving: true, room: null, seconds: 1 }); await p.sleep(200);
  check('a long text waits for his first word', (await js('QFRecordPage.y()')) === w0);
  await level({ seconds: 1.5 }); await p.sleep(400);
  const w1 = await js('QFRecordPage.y()');
  check('it moves while he speaks', w1 < w0 - 5, [w0, w1]);
  await level({ voice: false, moving: false, seconds: 2 }); await p.sleep(100); const w2 = await js('QFRecordPage.y()'); await p.sleep(200);
  check('and waits when Java says that he has stopped', (await js('QFRecordPage.y()')) === w2);
  const drag = function (from, to) { return js('(function(){var e=document.getElementById("prompt");[["pointerdown",' + from + '],["pointermove",' + to + '],["pointerup",' + to + ']].forEach(function(v){e.dispatchEvent(new PointerEvent(v[0],{clientY:v[1],pointerId:1,bubbles:true}))})})()'); };
  await drag(300, 1300);
  check('a finger pulls the words back to the start, no further', (await js('QFRecordPage.y()')) === w0);
  await drag(600, -6000); const last = await p.box('#words'), foot = await p.box('#foot');
  check('and up until the last line is seen, no further', last.bottom <= foot.top && last.bottom > foot.top - 60, [last, foot]);
  await js('document.getElementById("b-dots").click()'); await p.sleep(60);
  check('⋯ stops the reading; the take is kept and does not count', (await calls()) === 'close' && (await js('QFRecordPage.state()')) === 'idle' && JSON.stringify((await saved('f3'))[2].unfinished) === '[1]' && /take1 \(in use\): 3\.2 s, voice only, not finished/.test(await p.txt('#sheet')) === false, await p.txt('#sheet'));
  check('a section with only broken-off takes says that none is in use', /1 take, none in use/.test(await p.txt('#sheet')), await p.txt('#sheet'));

  await p.go('record.html?id=f3&read=1'); await state('rec'); await js('window.__saveMs=400'); await p.sleep(650); await p.tap('Next part ›');
  await level({ seconds: 12 }); await state('rec');   // the last sound of the part before, while its take is being closed
  const w3 = await js('QFRecordPage.y()');
  await level({ voice: false, moving: true, seconds: 0.2 }); await p.sleep(200);
  check('the last sound of one part does not move the words of the next', (await p.txt('#words')).indexOf('word word') === 0 && (await js('QFRecordPage.y()')) === w3, [w3, await js('QFRecordPage.y()')]);
  await level({ seconds: 0.4 }); await p.sleep(300);
  check('they move with his first word of it', (await js('QFRecordPage.y()')) < w3 - 3, [w3, await js('QFRecordPage.y()')]);

  // ---- 0.68: his face unless he chose a picture ----
  await clean(); await js('window.__saveMs=30');
  await film('d1', ['One.', 'Two.', 'Three.', 'Four.', 'Five.'], [{}, {}, { slide: { kind: 'points', points: ['a', 'b'] } }, {}, {}]);
  await p.go('write.html?id=d1');
  const says = function () { return js('[0,1,2,3,4].map(function(i){return document.getElementById("slidestat-"+i).textContent}).join()'); };
  check('before anything is recorded the page says what each section will show', (await says()) === 'Your face,Your face,Points,Your face,Your face', await says());
  await p.tap('● Read it out loud'); await until('window.QFRecordPage'); await state('rec');
  const cams = [await js('QFRecordPage.cam()')];
  for (let k = 0; k < 4; k++) { await p.sleep(650); await p.tap('Next part ›'); await p.sleep(80); await state('rec'); cams.push(await js('QFRecordPage.cam()')); }
  check('read in one go, every part films him but the one with his slide', cams.join() === 'front,front,none,front,front', cams);
  await p.sleep(650); await p.tap('Done'); await p.arrived('write.html'); await until('document.getElementById("recd").textContent==="5 of 5 recorded"');
  check('all five count', (await p.txt('#recd')) === '5 of 5 recorded', await p.txt('#recd'));
  await js('window.Android.filmMake=function(id,t,s){window.__secs=JSON.parse(s);return "started"};document.getElementById("b-make").click()'); await until('window.__secs');
  check('the film is told which section shows its picture and not him', (await js('__secs.map(function(s){return s.voice}).join()')) === 'false,false,true,false,false', await js('__secs'));
  await p.go('write.html?id=d1'); await p.tap('Slide 1'); await js('[].filter.call(document.querySelectorAll(".quiet button"),function(b){return /^No picture/.test(b.textContent)})[0].click()'); await p.sleep(80);
  check('"No picture, only my words" is his word against his face, and the filmed take still counts for its voice', (await p.txt('#slidestat-1')) === 'No slide' && (await p.txt('#recd')) === '5 of 5 recorded', await p.txt('#slidestat-1'));
  await p.tap('Undo');
  check('Undo brings his face back', (await p.txt('#slidestat-1')) === 'Your face', await p.txt('#slidestat-1'));
  // The fault of 0.67: recorded as voice only, then set to the front camera, it still said "✓ take 1".
  await js('sessionStorage.setItem("takes",JSON.stringify({s1:[{name:"take1",files:["take1.wav"],info:{camera:"none",seconds:2}}]}));sessionStorage.setItem("picks","{}");localStorage.setItem("qf.rec.cam.d1.s1","front")');
  await p.go('write.html?id=d1');
  check('a voice take does not count for a section that shows him, and the page says why', (await p.txt('#takestat-1')) === '' && /^Take 1 is only your voice\./.test(await p.seen('#stale-1')), [await p.txt('#takestat-1'), await p.seen('#stale-1')]);
  await p.tap('Keep 1 as recorded');
  check('kept as recorded, it counts and no longer says his face', (await p.txt('#takestat-1')) === '✓ take 1' && !/face/.test(await p.txt('#slidestat-1')), await p.txt('#slidestat-1'));

  // ---- the phone closed the page; small screens ----
  await js('sessionStorage.setItem("lost",JSON.stringify({crash:false,doing:""}))'); await p.go('record.html?id=f3&key=s2'); await p.sleep(100);
  check('opened again after the phone closed it, the page says so and waits for him', /^The phone closed this page and it was opened again\./.test(await p.seen('#err')) && (await js('QFRecordPage.state()')) === 'idle' && (await calls()) === '', await p.seen('#err'));
  for (const size of [[320, 616], [360, 600], [412, 860]]) {
    await p.size(size[0], size[1]); await p.go('record.html?id=f3&key=s2'); await state('rec'); await level({ room: null, seconds: 6, voice: false, moving: false });
    const b = [await p.box('#prompt'), await p.box('#foot'), await p.box('#b-again'), await p.box('#b-go'), await p.box('#hear'), await p.box('#seg'), await p.box('#b-dots')];
    check('on a screen of ' + size.join(' x ') + ' nothing lies over the words and every button is on it', b[0].bottom <= b[1].top + 1 && b[0].top >= b[5].bottom && b[2].right <= b[3].left && b[3].right <= size[0] && b[3].bottom <= size[1] && b[4].bottom <= b[3].top && b[6].right <= size[0]
      && (await js('document.documentElement.scrollWidth')) <= size[0] && (await js('document.getElementById("b-go").scrollWidth<=document.getElementById("b-go").clientWidth')), b);
  }
  await p.go('record.html?id=f3&key=gone');
  check('a section that is no longer in the film says so', /not in the film any more/.test(await p.seen('#err')), await p.txt('#err'));
});
