// Step 2 (record): the prompter's arithmetic in plain node, then the record page in headless Chrome with a stub
// window.Android that plays the part of Recorder.java (events through window.onRec). Test names are sentences.
// Needs google-chrome for the page part; skipped with a note when there is none. Run by tests/run.sh.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const P = require('../../app/assets/js/core/prompter.js');
let fails = 0, checks = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }

check('the prompter reads 105 words a minute at first, as the desktop booth', P.WPM === 105);
check('at 105 words a minute, 105 words 1000 px high scroll 1000 px in 60 s', Math.abs(P.scrollSpeed(new Array(106).join('w '), 105, 1000) - 1000 / 60) < 1e-9);
check('the speed counts words in any alphabet (Zażółć gęślą jaźń is 3 words)', Math.abs(P.scrollSpeed('Zażółć gęślą jaźń', 60, 300) - 100) < 1e-9);
check('slower and faster move in steps of 10 and stay between 40 and 260', P.nudge(105, -10) === 95 && P.nudge(45, -10) === 40 && P.nudge(255, 10) === 260);
check('the intro and the outro are filmed with the front camera', P.cameraFor('intro', 'none') === 'front' && P.cameraFor('outro', 'back') === 'front');
check('a middle section is voice only unless the back camera is chosen', P.cameraFor('middle', undefined) === 'none' && P.cameraFor('middle', 'back') === 'back');

const chrome = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].find(function (c) {
  return cp.spawnSync('sh', ['-c', 'command -v ' + c]).status === 0; });
if (!chrome) { console.log('record_test: ' + (checks - fails) + ' of ' + checks + ' checks passed (no Chrome here: page part skipped)'); process.exit(fails ? 1 : 0); }

const root = path.join(__dirname, '..', '..', 'app', 'assets');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = http.createServer(function (req, res) {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\.\./g, ''));
  fs.readFile(p, function (e, b) {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': (types[p.split('.').pop()] || 'text/plain') + '; charset=utf-8' }); res.end(b);
  });
});
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function main() {
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qf-chrome-'));
  const proc = cp.spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + dir,
    '--window-size=412,915', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise(function (resolve, reject) {
    let buf = ''; const t = setTimeout(function () { reject(new Error('Chrome did not start')); }, 20000);
    proc.stderr.on('data', function (d) { buf += d; const m = /DevTools listening on (ws:\S+)/.exec(buf); if (m) { clearTimeout(t); resolve(m[1]); } });
  });
  const port = new URL(wsUrl).port;
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const ws = new WebSocket(targets.find(function (t) { return t.type === 'page'; }).webSocketDebuggerUrl);
  await new Promise(function (r) { ws.onopen = r; });
  let n = 0; const pending = {};
  ws.onmessage = function (e) { const m = JSON.parse(e.data); if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  function send(method, params) { return new Promise(function (r) { const id = ++n; pending[id] = r; ws.send(JSON.stringify({ id: id, method: method, params: params || {} })); }); }
  async function js(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error('page error: ' + JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails));
    return r.result.result.value;
  }
  async function go(u) { await send('Page.navigate', { url: base + u }); await sleep(500); }
  // Taps the button (or link) with exactly this text.
  async function tap(text) {
    const ok = await js('(function(){var l=[].slice.call(document.querySelectorAll("button,a")).filter(function(b){return b.textContent===' + JSON.stringify(text) + '&&!b.disabled});if(l.length!==1)return l.length;l[0].click();return "ok"})()');
    check('tap "' + text + '"', ok === 'ok', ok); await sleep(400);
  }
  // Types like a keyboard does: focus, select all, insert text (fires a real input event).
  async function type(sel, text) {
    await js('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');e.focus();e.select()})()');
    await send('Input.insertText', { text: text }); await sleep(100);
  }
  const txt = function (sel) { return js('document.querySelector(' + JSON.stringify(sel) + ').textContent'); };
  const seen = function (sel) { return js('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');return e&&e.offsetParent?e.textContent:""})()'); };
  const val = function (sel) { return js('document.querySelector(' + JSON.stringify(sel) + ').value'); };
  const texts = function () { return js('[].slice.call(document.querySelectorAll("button,a")).map(function(b){return b.textContent})'); };

  await send('Page.enable');
  // A stub bridge: films in memory, takes in memory, every call written down.
  const stub = `(function(){
    var films = {}, all = JSON.parse(sessionStorage.getItem('takes') || '{}'), picks = JSON.parse(sessionStorage.getItem('picks') || '{}'), cur = '';
    function keep(){ sessionStorage.setItem('takes', JSON.stringify(all)); sessionStorage.setItem('picks', JSON.stringify(picks)); }
    window.__calls = [];
    window.Android = {
      log: function(t){ return 'ok'; },
      filmSave: function(id, json){ films[id] = json; sessionStorage.setItem('film.' + id, json); return '/films/' + id + '.json'; },
      pageLost: function(){ var n = sessionStorage.getItem('lost') || ''; sessionStorage.removeItem('lost'); return n; },
      filmLoad: function(id){ var s = sessionStorage.getItem('film.' + id); return films[id] || s || ''; },
      filmList: function(){ return JSON.stringify(Object.keys(films)); },
      filmRemove: function(){ return 'ok'; }, exportFile: function(){ return '/x'; },
      recPermission: function(c){ __calls.push('perm ' + c); return 'yes'; },
      recOpen: function(c){ __calls.push('open ' + c); return 'ok'; },
      recStart: function(id, key){ __calls.push('start ' + key); cur = key; all[key] = all[key] || []; return 'take' + (all[key].length + 1); },
      recStop: function(){ __calls.push('stop'); var takes = all[cur], n = 'take' + (takes.length + 1); takes.unshift({name: n, files: [n + '.json', n + '.raw.wav', n + '.wav'], info: {camera: 'none', seconds: 3.2}});
        picks[cur] = n; keep(); setTimeout(function(){ window.onRec({t: 'saved', take: n, seconds: 3.2, frames: 0, note: ''}); }, 50); return 'stopping'; },
      recClose: function(){ __calls.push('close'); return 'ok'; },
      takeList: function(id, key){ window.__lists = (window.__lists || 0) + 1; return JSON.stringify({pick: picks[key] || '', takes: all[key] || []}); },
      takePick: function(id, key, t){ __calls.push('pick ' + t); picks[key] = t; keep(); return 'ok'; }
    };
  })();`;
  await send('Page.addScriptToEvaluateOnNewDocument', { source: stub });
  const film = { version: 1, id: 'frec1', title: 'Próba', length: 60, rate: 1.47, created: 'x', updated: 'x',
    sections: [{ kind: 'intro', text: 'Dzień dobry.', key: 'intro' }, { kind: 'middle', text: new Array(60).join('słowo '), key: 'sabc' }, { kind: 'outro', text: 'Do widzenia.', key: 'outro' }] };
  await go('films.html');
  await js('sessionStorage.setItem("film.frec1", ' + JSON.stringify(JSON.stringify(film)) + ')');

  // 0.31.1: points typed only in Slide 1's Points field, the section's own text empty: the prompter shows the points.
  const film2 = { version: 1, id: 'frec2', title: 'Punkty', length: 60, rate: 1.47, created: 'x', updated: 'x',
    sections: [{ kind: 'intro', text: 'Dzień dobry.', key: 'intro' }, { kind: 'middle', text: '', key: 'spts', slide: { kind: 'points', points: ['Pierwszy punkt', 'Drugi punkt'] } }, { kind: 'outro', text: 'Do widzenia.', key: 'outro' }] };
  await js('sessionStorage.setItem("film.frec2", ' + JSON.stringify(JSON.stringify(film2)) + ')');
  await go('record.html?id=frec2&key=spts');
  check('a section whose text is empty but whose slide has points shows the points in the prompter', (await txt('#words')) === 'Pierwszy punkt\nDrugi punkt', await txt('#words'));
  await go('write.html?id=frec2');
  check('its empty text box says the prompter will show the slide\'s points', /Slide 1/.test(await js('document.getElementById("sec-1").placeholder')), await js('document.getElementById("sec-1").placeholder'));
  await go('write.html?id=frec1');
  const t1 = await texts();
  check('the write screen has one Record button per section', ['Record Intro', 'Record 1', 'Record Outro'].every(function (b) { return t1.indexOf(b) >= 0; }), t1);
  check('the write screen says "not recorded" on a section without a take', (await txt('#takestat-1')) === 'not recorded', await txt('#takestat-1'));
  check('the main button is the next step, Make film waits for the last take, the top says how many are recorded (0.59)', (await txt('#b-step')) === '● Record Intro' && (await js('document.getElementById("b-make").hidden')) === true && (await txt('#recd')) === '0 of 3 recorded', [await txt('#b-step'), await txt('#recd')]);
  check('the section of the next step is marked, the others are not', (await js('[].map.call(document.querySelectorAll("#sections .card"),function(c){return c.classList.contains("next")}).join()')) === 'true,false,false');
  await tap('Record 1');
  await sleep(300);
  check('Record 1 opens the record page for that section by its key', /record\.html\?id=frec1&key=sabc/.test(await js('location.href')));
  check('a voice-over section shows its paragraph full screen', (await js('document.getElementById("prompt").className')) === 'full');
  check('a voice-over section opens the microphone only', (await js('__calls.join(",")')) === 'perm 0,open none', await js('__calls.join(",")'));
  await js('window.onRec({t:"level", db:-60, meter:0, voice:false, moving:false, room:null, clipped:false, rec:false, seconds:0})');
  await tap('Start take');
  const y0 = await js('QFRecordPage.y()');
  await js('window.onRec({t:"level", db:-60, meter:0, voice:false, moving:false, room:-60, clipped:false, rec:true, seconds:0.5})');
  await sleep(600);
  check('the words wait while he is silent', (await js('QFRecordPage.y()')) === y0, [y0, await js('QFRecordPage.y()')]);
  await js('window.onRec({t:"level", db:-40, meter:0.5, voice:true, moving:true, room:-60, clipped:false, rec:true, seconds:1})');
  await sleep(600);
  const y1 = await js('QFRecordPage.y()');
  check('the words move while he speaks', y1 < y0 - 5, [y0, y1]);
  await js('window.onRec({t:"level", db:-60, meter:0, voice:false, moving:false, room:-60, clipped:false, rec:true, seconds:2})');
  await sleep(300);
  const y2 = await js('QFRecordPage.y()'); await sleep(400);
  check('the words stop when Java says he has stopped', (await js('QFRecordPage.y()')) === y2);
  const drag = function (from, to) { return js('(function(){var p=document.getElementById("prompt");' +
    '[["pointerdown",' + from + '],["pointermove",' + to + '],["pointerup",' + to + ']].forEach(function(e){' +
    'p.dispatchEvent(new PointerEvent(e[0],{clientY:e[1],pointerId:1,bubbles:true}));});})()'); };
  await drag(400, 1400);
  check('a finger pulling the words down brings them back to the start, no further', (await js('QFRecordPage.y()')) === 16, await js('QFRecordPage.y()'));
  await drag(400, 340);
  check('a finger pushing the words up moves them up as far as the finger went', (await js('QFRecordPage.y()')) === 16 - 60, await js('QFRecordPage.y()'));
  await js('window.onRec({t:"level", db:-40, meter:0.5, voice:true, moving:true, room:-60, clipped:false, rec:true, seconds:2.5})');
  await sleep(400);
  check('after the finger the words go on moving from where it left them', (await js('QFRecordPage.y()')) < 16 - 60 - 2, await js('QFRecordPage.y()'));
  await js('window.onRec({t:"level", db:-60, meter:0, voice:false, moving:false, room:-60, clipped:false, rec:true, seconds:3})');
  check('the button says Stop take while recording', (await texts()).indexOf('Stop take') >= 0);
  await tap('Stop take');
  await sleep(300);
  check('a stopped take is listed and used', /take1 \(in use\): 3\.2 s, voice only/.test(await txt('#takes')), await txt('#takes'));
  await tap('Start take'); await tap('Stop take'); await sleep(300);
  check('a re-take keeps the first take and uses the newest', /2 takes/.test(await txt('#takes')) && /take2 \(in use\)/.test(await txt('#takes')), await txt('#takes'));
  // 0.35: the bottom band: a big round Start take in the middle, ⟲ Again and Next › beside it; chips at the top.
  const rec = await js('(function(){var b=document.getElementById("b-rec").getBoundingClientRect();return [Math.round(b.left+b.width/2-innerWidth/2),Math.round(b.width),Math.round(innerHeight-b.bottom)]})()');
  check('Start take is a big round button in the middle of the bottom band', Math.abs(rec[0]) <= 2 && rec[1] >= 72 && rec[2] < 300 && (await js('getComputedStyle(document.getElementById("b-rec"),"::before").borderRadius')) === '50%', rec);
  check('the chips say "‹ Write", "Section 1 of 1" and the camera', (await js('document.getElementById("b-back").textContent')) === '‹ Write' && (await txt('#name')) === 'Section 1 of 1' && (await txt('#modes')) === 'Camera: None', await txt('#name'));
  check('the speed chip reads "105 wpm" and − and + change it by 10', (await txt('#wpm')) === '105 wpm' && (await js('document.getElementById("b-faster").click(),document.getElementById("wpm").textContent')) === '115 wpm'
    && (await js('document.getElementById("b-slower").click(),document.getElementById("wpm").textContent')) === '105 wpm', await txt('#wpm'));
  check('⟲ Again is shown once the section has a take', (await js('document.getElementById("b-again").style.visibility')) === '');
  await drag(400, 300);
  await tap('⟲ Again'); await sleep(100);
  check('⟲ Again puts the words back to the start and starts a new take', (await js('QFRecordPage.state()')) === 'rec' && (await js('QFRecordPage.y()')) === 16 && (await js('__calls[__calls.length-1]')) === 'start sabc', await js('__calls.slice(-2)'));
  check('Next › cannot be tapped while a take is recorded', (await js('document.getElementById("b-next").disabled')) === true);
  await tap('Stop take'); await sleep(300);
  await tap('Use take1');
  check('Use take1 chooses the first take', /take1 \(in use\)/.test(await txt('#takes')) && (await js('__calls.join(",")')).indexOf('pick take1') >= 0);
  await tap('Camera: None');
  check('the camera button of a voice section goes to the front camera first', (await js('__calls.slice(-3).join(",")')) === 'close,perm 1,open front' && (await txt('#modes')) === 'Camera: Front', await js('__calls.join(",")'));
  await tap('Camera: Front');
  check('the back camera choice reopens with the camera and puts the words in a band at the top', (await js('__calls.slice(-3).join(",")')) === 'close,perm 1,open back' && (await js('document.getElementById("prompt").className')) === 'lens', await js('__calls.join(",")'));
  check('the choice is kept under the same key as before, "back" for the back camera', (await js('localStorage.getItem("qf.rec.cam.frec1.sabc")')) === 'back');
  check('the page is see-through over the camera picture', (await js('getComputedStyle(document.body).backgroundColor')) === 'rgba(0, 0, 0, 0)');
  check('the back link goes to this film\'s write screen', /write\.html\?id=frec1$/.test(await js('document.getElementById("b-back").href')));

  await tap('Camera: Back');
  check('the third tap is voice only again', (await txt('#modes')) === 'Camera: None' && (await js('document.getElementById("prompt").className')) === 'full' && (await js('localStorage.getItem("qf.rec.cam.frec1.sabc")')) === 'none');

  // Next ›: the next section in place of this one; after the outro, back to Write. ‹ Write goes back.
  await go('write.html?id=frec1');
  check('after a take the write screen says "✓ take 1"', (await txt('#takestat-1')) === '✓ take 1'
    && (await txt('#b-step')) === '● Record Intro' && (await txt('#recd')) === '1 of 3 recorded', [await txt('#takestat-1'), await txt('#b-step')]);
  // 0.59: the main button walks through the film; a split or a join asks for the take again, without deleting it.
  const setTakes = function (keys) { return js('(function(){var a={},p={};' + JSON.stringify(keys) + '.forEach(function(k){a[k]=[{name:"take1",files:["take1.json","take1.wav"],info:{}}];p[k]="take1"});sessionStorage.setItem("takes",JSON.stringify(a));sessionStorage.setItem("picks",JSON.stringify(p))})()'); };
  const keepT = await js('[sessionStorage.getItem("takes"),sessionStorage.getItem("picks"),sessionStorage.getItem("film.frec1")]');
  await setTakes(['intro', 'sabc']); await go('write.html?id=frec1');
  check('with the intro and 1 recorded the main button says Record Outro', (await txt('#b-step')) === '● Record Outro', await txt('#b-step'));
  await setTakes(['intro', 'sabc', 'outro']); await go('write.html?id=frec1');
  check('with every section recorded it is Make film', (await js('document.getElementById("b-step").hidden && !document.getElementById("b-make").hidden')) === true);
  await js('(function(){var t=document.getElementById("sec-1");t.focus();t.setSelectionRange(60,60);[].filter.call(document.querySelectorAll("#sections .card:nth-child(2) .editrow button"),function(b){return b.textContent==="Split here"})[0].click()})()');
  check('after a split the old take no longer counts: the first half asks to be recorded again, the new half too', /changed after take 1\./.test(await seen('#stale-1')) && (await txt('#takestat-1')) === '' && (await txt('#takestat-2')) === 'not recorded' && (await seen('#stale-2')) === '' && (await txt('#b-step')) === '● Record 1' && /Record 1 again/.test(await txt('#toast')), [await txt('#takestat-1'), await txt('#takestat-2'), await txt('#b-step'), await txt('#toast')]);
  await tap('Undo');
  check('Undo makes the take count again', (await txt('#takestat-1')) === '✓ take 1' && (await js('document.getElementById("b-step").hidden')) === true, await txt('#takestat-1'));
  await js('document.getElementById("sec-1").value="";document.getElementById("sec-1").dispatchEvent(new Event("input"))');
  await js('(function(){var a=JSON.parse(sessionStorage.getItem("takes"));delete a.sabc;sessionStorage.setItem("takes",JSON.stringify(a))})()');
  await sleep(1100); await js('sessionStorage.setItem("film.frec1", window.Android.filmLoad("frec1"))'); await go('write.html?id=frec1');
  check('a section with nothing to read: the main button says Write 1', (await txt('#b-step')) === 'Write 1', await txt('#b-step'));
  await js('document.getElementById("b-step").click()');
  check('and opens its text', (await js('document.activeElement.id')) === 'sec-1');
  await js('(function(k){sessionStorage.setItem("takes",k[0]);sessionStorage.setItem("picks",k[1]);sessionStorage.setItem("film.frec1",k[2])})(' + JSON.stringify(keepT) + ')');
  // A take from before a split, on the record page: said there, and "Use take1" makes it count again.
  const old = JSON.parse(keepT[2]); old.id = 'frec3'; old.sections[1].redo = 1; delete old.sections[1].said;   // as 0.59 saved it
  await js('sessionStorage.setItem("film.frec3", ' + JSON.stringify(JSON.stringify(old)) + ')');
  await go('record.html?id=frec3&key=sabc');
  check('the record page says the take is from before the split', /text changed after this take/.test(await txt('#takes')), await txt('#takes'));
  await js('window.onRec({t:"saved",take:"take2",seconds:3,frames:0,note:""})');
  check('a take recorded after the split is the one in use, even when he had chosen an old one', (await js('__calls[__calls.length-1]')) === 'pick take2', await js('__calls'));
  await js('window.Android.takePick("frec3","sabc","take1");window.onRec({t:"level"})');
  await tap('Use take1');
  check('Use take1 keeps it: it counts again', !/text changed/.test(await txt('#takes')) && JSON.parse(await js('window.Android.filmLoad("frec3")')).sections[1].said['1'].trim() === film.sections[1].text.trim(), await txt('#takes'));

  // ---- 0.60: a take knows the words it holds; when the text changes after it, the film would have the old voice under new captions ----
  const four = { version: 1, id: 'frec4', title: 'Zmiana', length: 60, rate: 2.14, created: 'x', updated: 'x', sections: [{ kind: 'intro', text: 'Dzień dobry.', key: 'intro' },
    { kind: 'middle', text: 'Moneta nie ma pamięci.', key: 'sabc' }, { kind: 'outro', text: 'Do widzenia.', key: 'outro' }] };
  await js('sessionStorage.setItem("film.frec4", ' + JSON.stringify(JSON.stringify(four)) + ')');
  await setTakes(['intro', 'outro']);
  await go('record.html?id=frec4&key=sabc'); await tap('Start take'); await tap('Stop take'); await sleep(200);
  const said4 = async function () { return JSON.parse(await js('sessionStorage.getItem("film.frec4")')).sections.map(function (x) { return x.said || null; }); };
  check('0.60: a new take remembers the words he read', JSON.stringify((await said4())[1]) === JSON.stringify({ 1: 'Moneta nie ma pamięci.' }), await said4());
  await go('write.html?id=frec4');
  check('0.60: a take made before 0.60 is taken to hold the text as it is now, so the next change is noticed', JSON.stringify((await said4())[0]) === JSON.stringify({ 1: 'Dzień dobry.' }) && (await js('document.getElementById("b-step").hidden')) === true, await said4());
  await js('__lists=0'); await type('#sec-1', 'moneta nie ma pamięci');
  check('0.60: a full stop or a capital letter changed is no change to what he said', (await txt('#takestat-1')) === '✓ take 1' && (await seen('#stale-1')) === '' && (await js('document.getElementById("b-step").hidden')) === true, await txt('#takestat-1'));
  await type('#sec-1', 'Moneta nie ma żadnej pamięci.');
  check('0.60: another word is: the card says so at once, and recording it again is the next step', (await seen('#stale-1')) === 'The text changed after take 1.Keep 1 as recorded' && (await txt('#takestat-1')) === ''
    && (await txt('#b-step')) === '● Record 1' && (await txt('#recd')) === '2 of 3 recorded', [await seen('#stale-1'), await txt('#b-step'), await txt('#recd')]);
  check('0.60: typing asks the phone nothing', (await js('__lists')) === 0, await js('__lists'));
  await type('#sec-1', 'Moneta nie ma pamięci.');
  check('0.60: the old words back, and the take counts again', (await txt('#takestat-1')) === '✓ take 1' && (await js('document.getElementById("b-step").hidden')) === true);
  await type('#sec-1', 'Moneta nie ma żadnej pamięci.'); await tap('Keep 1 as recorded'); await sleep(900);
  check('0.60: "Keep 1 as recorded" is his word that the take is good for the new text', (await txt('#takestat-1')) === '✓ take 1' && (await seen('#stale-1')) === '' && (await js('document.getElementById("b-make").hidden')) === false
    && (await said4())[1]['1'] === 'Moneta nie ma żadnej pamięci.', await said4());
  await js('window.onGemini({t:"done",task:"cut",by:"x",answer:JSON.stringify({changed:[],sections:[{id:"intro",text:"Dzień dobry."},{id:"1",text:"Moneta nie pamięta."},{id:"outro",text:"Do widzenia."}]})})');
  await tap('Accept');
  check('0.60: after accepting a new text from \u2622\ufe0f Cut the take asks to be recorded again too', /changed after take 1/.test(await seen('#stale-1')) && (await txt('#b-step')) === '● Record 1', await seen('#stale-1'));
  await sleep(1000); await tap('● Record 1'); await sleep(300);
  check('0.60: the record page says that the text changed after the take in use', /The text changed after this take/.test(await txt('#takes')), await txt('#takes'));
  await tap('Start take'); await tap('Stop take'); await sleep(200); await tap('‹ Write'); await sleep(500);
  check('0.60: with a new take everything fits again', (await txt('#takestat-1')) === '✓ take 2' && (await js('document.getElementById("b-step").hidden')) === true, await txt('#takestat-1'));

  // ---- 0.60: Android took the page away; the app opened it again (MainActivity) and the page says so, once ----
  const lose = function (doing) { return js('sessionStorage.setItem("lost",' + JSON.stringify(JSON.stringify({ crash: false, doing: doing })) + ')'); };
  await lose('words sabc'); await go('write.html?id=frec4');
  check('0.60: the page opened again says what it was doing, that nothing is lost, and what to tap', (await seen('#err')) === 'The phone closed this page while it was timing your words and it was opened again. What you wrote and recorded is kept. Tap Make film to go on.', await seen('#err'));
  await go('write.html?id=frec4');
  check('0.60: it is said once', (await txt('#err')) === '', await txt('#err'));
  await lose(''); await go('record.html?id=frec4&key=sabc');
  check('0.60: the record page says it too', /^The phone closed this page and it was opened again\. What you wrote and recorded is kept\.$/.test(await txt('#err')), await txt('#err'));
  await lose(''); await go('films.html');
  check('0.60: and the films page', /The phone closed this page/.test(await txt('#where')), await txt('#where'));
  await js('(function(k){sessionStorage.setItem("takes",k[0]);sessionStorage.setItem("picks",k[1]);sessionStorage.setItem("film.frec1",k[2])})(' + JSON.stringify(keepT) + ')');
  await go('write.html?id=frec1');
  const h0 = await js('history.length');
  await tap('Record 1'); await sleep(300);
  await tap('Next ›'); await sleep(500);
  check('Next › opens the next section\'s prompter in place of this one', /record\.html\?id=frec1&key=outro$/.test(await js('location.href')) && (await js('history.length')) === h0 + 1 && (await txt('#words')) === 'Do widzenia.', [await js('location.href'), h0, await js('history.length')]);
  await tap('Next ›'); await sleep(500);
  check('Next › on the last section goes back to Write', /write\.html\?id=frec1$/.test(await js('location.href')), await js('location.href'));
  await tap('Record Intro'); await sleep(300);
  await tap('‹ Write'); await sleep(500);
  check('‹ Write goes back to the Write page', /write\.html\?id=frec1$/.test(await js('location.href')), await js('location.href'));
  await go('record.html?id=frec1&key=intro');
  check('the intro is filmed with the front camera, the words near the lens', (await js('__calls.join(",")')).indexOf('open front') >= 0 && (await js('document.getElementById("prompt").className')) === 'lens', await js('__calls.join(",")'));
  check('Polish letters reach the prompter unchanged', (await txt('#words')) === 'Dzień dobry.');
  check('the camera take cannot start before the camera is ready', (await js('document.getElementById("b-rec").disabled')) === true);
  await js('window.onRec({t:"camera", camera:"front", width:1920, height:1080, fps:30, rotation:270})');
  check('the camera take can start once the camera is ready', (await js('document.getElementById("b-rec").disabled')) === false);
  await go('record.html?id=frec1&key=gone');
  check('a section that is no longer in the film says so', /not in the film any more/.test(await txt('#err')));

  ws.close(); proc.kill(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log('record_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
}
main().catch(function (e) { console.log('record_test crashed: ' + e.stack); process.exit(1); });
