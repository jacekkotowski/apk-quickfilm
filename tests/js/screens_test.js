// Drives the films and write screens in headless Chrome (desktop: no window.Android, so the core uses localStorage).
// Needs google-chrome (or CHROME=path) and node 22; run by tests/run.sh, skipped with a note when there is no Chrome.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const chrome = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].find(function (c) {
  return cp.spawnSync('sh', ['-c', 'command -v ' + c]).status === 0; });
if (!chrome) { console.log('screens_test: no Chrome here, skipped'); process.exit(0); }

const root = path.join(__dirname, '..', '..', 'app', 'assets');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = http.createServer(function (req, res) {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\.\./g, ''));
  fs.readFile(p, function (e, b) {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': (types[p.split('.').pop()] || 'text/plain') + '; charset=utf-8' }); res.end(b);
  });
});
let fails = 0, checks = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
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
  const val = function (sel) { return js('document.querySelector(' + JSON.stringify(sel) + ').value'); };
  // 0.32: a finger on a section's header: down, moved in steps by (dx, dy), up. mid() runs while the finger is still down.
  async function finger(sel, dx, dy, mid) {
    const r = await js('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');e.scrollIntoView({block:"center"});var b=e.getBoundingClientRect();return [b.left+12,b.top+b.height/2]})()');
    const x = r[0], y = r[1];
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x, y: y, button: 'left', buttons: 1, clickCount: 1 });
    for (let k = 1; k <= 10; k++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + dx * k / 10, y: y + dy * k / 10, button: 'left', buttons: 1 }); await sleep(20); }
    let got = null; if (mid) got = await mid();
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y: y + dy, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(400); return got;
  }
  // The phone's part of making a film (MainActivity filmMake, filmMade): what it was given, and the finished film with what was said about it.
  const MAKER = '(function(){var st=window.__st=window.__st||{}, A=window.Android=window.Android||{}; st.made=null; st.film="";'
    + ' A.filmMake=function(id,title,secs,notes){st.made=JSON.parse(secs); st.notes=JSON.parse(notes); st.id=id; return "started";}; A.filmMade=function(){return st.film;};})()';
  // The film is ready: the sheet's text, then it is closed.
  const made = async function (more) {
    await js('(function(){var st=window.__st; st.film=JSON.stringify({file:"made/x.mp4",name:"x.mp4",where:"Movies/QuickFilm/x.mp4",uri:"",seconds:1,bytes:1,at:1,notes:(st.notes||[]).concat(' + JSON.stringify(more || []) + ')}); window.onMake({t:"done",id:st.id});})()');
    const said = await txt('#sheet'); await tap('Close film'); return said;
  };
  const nth = function (k) { return '#sections .card:nth-child(' + k + ')'; };
  // 0.35: no Save button; the page saves by itself 0.8 s after the last change.
  const saved = function () { return sleep(1100); };
  const stored = async function (fid) { return JSON.parse(await js('localStorage.getItem("qf.film.' + fid + '")')); };
  const texts = function () { return js('[].slice.call(document.querySelectorAll("button,a")).map(function(b){return b.textContent})'); };

  await send('Page.enable');
  // 0.60: two halves that share nothing: "screens_test.js 1" and "screens_test.js 2" can run at the same time; no number: both.
  const half = process.argv[2] || '';
  if (half !== '2') await (async function () {
  // Films screen: empty, then New film.
  await go('films.html');
  check('empty list says so', /No films yet/.test(await txt('#list')));
  await tap('New film');
  check('New film opens the write screen', /write\.html\?id=/.test(await js('location.href')));
  const id = /id=([^&]+)/.exec(await js('location.href'))[1];
  check('a new film with no words opens the settings on Paste and ☢️ Write', (await js('document.getElementById("more").open && document.getElementById("paste-box").open')) === true);

  // Write screen: the Polish letters.
  const pl = 'ąćęłńóśźż ĄĆĘŁŃÓŚŹŻ zażółć gęślą jaźń';
  await type('#title', 'Zażółć film');
  await type('#sec-1', pl);
  check('Polish text stays in the box', (await val('#sec-1')) === pl, await val('#sec-1'));
  check('word count of the Polish text', (await txt('#total')) === 'Total 5 / 385 words', await txt('#total'));
  check('a change says "Saving…" at once', (await txt('#status')) === 'Saving…', await txt('#status'));
  check('there is no Save button', (await texts()).indexOf('Save') < 0, await texts());
  await saved();
  check('a change is saved by itself within a second and the top says "Saved ✓"', (await txt('#status')) === 'Saved ✓' && (await stored(id)).sections[1].text === pl, await txt('#status'));
  await go('write.html?id=' + id);
  check('Polish text survives a reload', (await val('#sec-1')) === pl, await val('#sec-1'));
  check('Polish title survives a reload', (await val('#title')) === 'Zażółć film', await val('#title'));

  // Over the budget: red, and the text is not touched. 1 min -> 128 words, the middle section round(128*0.55)=70 of them.
  await tap('1 min');
  const cardCount = function () { return txt('#sections .card:nth-child(2) .count'); };
  await type('#sec-1', Array(100).fill('raz').join(' '));
  check('0.60: a section longer than its share is no fault in a film that fits: its words are counted, nothing is red', (await cardCount()) === '100 words' && !/over/.test(await js('document.querySelector("#sections .card:nth-child(2)").className'))
    && (await txt('#sections .card:nth-child(2) .overtext')) === '' && (await txt('#allow')) === '47 / 60 s' && (await js('document.getElementById("b-cut").hidden')) === true, [await cardCount(), await txt('#allow')]);
  const long = Array.from({ length: 150 }, function (_, i) { return 'słowo' + i; }).join(' ');
  await type('#sec-1', long);
  check('0.60: in a film that is too long the card says how many words are its share', (await cardCount()) === '150 / 70 words', await cardCount());
  check('text not altered when over budget', (await val('#sec-1')) === long);
  check('total count is red', /over/.test(await js('document.querySelector("#total").className')));
  check('section card is red', /over/.test(await js('document.querySelector("#sections .card:nth-child(2)").className')));
  check('over part is shown', /here: słowo70 /.test(await txt('#sections .card:nth-child(2) .overtext')), await txt('#sections .card:nth-child(2) .overtext'));
  await saved();

  // Sections (0.32): add, type; drag a section by its header to reorder; swipe it right to remove (it turns red, asks).
  await tap('Add section');
  await type('#sec-2', 'druga');
  const gap = await js('(function(){var a=document.querySelector("' + nth(2) + '").getBoundingClientRect(),b=document.querySelector("' + nth(3) + '").getBoundingClientRect();return b.top+b.height/2-(a.top+a.height/2)})()');
  const lifted = await finger(nth(3) + ' .head', 0, -gap - 10, function () { return js('document.querySelector("' + nth(3) + '").className'); });
  check('a section lifts (floats) while its header is held and moved', /lifted/.test(lifted), lifted);
  check('dragging a section\'s header up past the one above swaps them', (await val('#sec-1')) === 'druga' && (await val('#sec-2')) === long, [await val('#sec-1'), (await val('#sec-2')).slice(0, 20)]);
  await finger(nth(1) + ' .head', 0, 200);
  check('the intro dragged down changes places: section 1 is now the intro, and the page says so', (await js('document.querySelector("' + nth(1) + ' .head b").textContent')) === 'Intro' && (await val('#sec-0')) === 'druga' && /^Section 1 is now the intro\./.test(await txt('#toast')), [await val('#sec-0'), await txt('#toast')]);
  await tap('Undo');
  check('Undo puts the intro back', (await val('#sec-1')) === 'druga');
  const end = await js('(function(){var a=document.querySelector("' + nth(3) + '").getBoundingClientRect(),b=document.querySelector("' + nth(4) + '").getBoundingClientRect();return b.top+b.height/2-(a.top+a.height/2)})()'), lastWords = await val('#sec-3');
  await finger(nth(3) + ' .head', 0, end + 10);
  check('a section dragged behind the outro is the new outro, and the old one a section', (await val('#sec-3')) === long && (await val('#sec-2')) === lastWords && (await js('document.querySelector("' + nth(4) + ' .head b").textContent')) === 'Outro' && /^Section 2 is now the outro\./.test(await txt('#toast')), [(await val('#sec-3')).slice(0, 20), await txt('#toast')]);
  await tap('Undo');
  await finger(nth(4) + ' .head', 180, 0);
  check('the outro cannot be swiped away', !/Remove/.test(await txt(nth(4))) && (await val('#sec-2')) === long);
  await finger(nth(2) + ' .head', 60, 0);
  check('a short swipe right springs back and asks nothing', !/Remove/.test(await txt(nth(2))) && !/swipe/.test(await js('document.querySelector("' + nth(2) + '").className')), await txt(nth(2)));
  const red = await finger(nth(2) + ' .head', 180, 0, function () { return js('getComputedStyle(document.querySelector("' + nth(2) + '")).boxShadow'); });
  check('swiping a section right makes it glow red', /rgba?\(255, 4\d, 9\d/.test(red), red);
  check('a long swipe right asks before removing: "This section has words. Remove it?"', /swipe/.test(await js('document.querySelector("' + nth(2) + '").className')) && /This section has words\. Remove it\?/.test(await txt(nth(2))), await txt(nth(2)));
  await tap('Keep 1');
  check('Keep puts the section back as it was', (await js('document.querySelectorAll("#sections textarea").length')) === 4 && (await val('#sec-1')) === 'druga' && !/swipe/.test(await js('document.querySelector("' + nth(2) + '").className')));
  await finger(nth(2) + ' .head', 180, 0);
  await tap('Yes, remove 1');
  check('Yes, remove takes the section out', (await js('document.querySelectorAll("#sections textarea").length')) === 3 && (await val('#sec-1')) === long);
  await finger(nth(2) + ' .head', 180, 0);
  check('the last middle section cannot be swiped away (a film keeps one) and says so', (await js('document.querySelectorAll("#sections textarea").length')) === 3 && !/Yes, remove/.test(await txt(nth(2))) && /keeps at least one/.test(await txt('#err')), await txt('#err'));

  // 0.59: its first CI run failed because the Write page's new button had the id of the Record page's "Next ›".
  const bars = (fs.readFileSync(path.join(__dirname, '..', 'smoke.sh'), 'utf8').match(/resource-id="\([a-z|-]+\)"/g) || []).join('|').match(/[a-z]+(?:-[a-z]+)*(?=[|)])/g);
  const others = ['films.html', 'record.html', 'settings.html'].map(function (f) { return fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'assets', f), 'utf8'); }).join('\n');
  check('the ids the emulator test takes for the Write page\'s two bars are on the Write page and on no other', bars.length === 10 && bars.every(function (id) {
    return new RegExp('id="' + id + '"').test(fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'assets', 'write.html'), 'utf8')) && !new RegExp('id="' + id + '"').test(others); }), bars);

  // Declutter (0.22): thin buttons, one row of controls per section, ✕ always asks.
  const tallest = await js('Math.max.apply(null,[].slice.call(document.querySelectorAll("button,a.btn,select")).filter(function(e){return e.offsetParent&&!e.closest("#dock")}).map(function(e){return e.getBoundingClientRect().height}))');
  check('every button on the Write screen but Make film is at most 30 px tall', tallest <= 30, tallest);
  const rows = await js('document.querySelectorAll("#sections .card:nth-child(2) > .bar:not(.editrow):not(.stale)").length');
  check('a middle section has its Record and Slide in one row, and no ↑ ↓ ✕ buttons (0.32: fingers)', rows === 1 && (await js('[].slice.call(document.querySelectorAll("#sections .card:nth-child(2) .ctl button")).some(function(b){return b.textContent==="Slide 1"})'))
    && (await js('[].slice.call(document.querySelectorAll("#sections button")).filter(function(b){return /^[↑↓✕] /.test(b.textContent)}).length')) === 0, rows);
  check('a section\'s card holds his text and nothing else to fill in (0.63: "Slide 1" opens the pictures over the page)', (await js('document.querySelectorAll("#sections .card:nth-child(2) select, #sections .card:nth-child(2) input, #sections .card:nth-child(2) textarea").length')) === 1 && (await js('document.getElementById("pics").hidden')) === true);
  check('the top bar shows the seconds of speech against the target', /^[\d.]+ \/ 60 s$/.test(await txt('#allow')), await txt('#allow'));
  await tap('Add section');
  await finger(nth(3) + ' .head', 180, 0);
  check('a swipe on an empty section asks before removing it', (await js('document.querySelectorAll("#sections textarea").length')) === 4 && /Remove this section\?/.test(await txt(nth(3))), await txt(nth(3)));
  await tap('Yes, remove 2');
  check('after Yes the empty section is gone', (await js('document.querySelectorAll("#sections textarea").length')) === 3);

  // Paste and split.
  await js('document.querySelector("#more").open=true;document.querySelector("#paste-box").open=true');
  await type('#paste', 'Wstęp.\n\nPierwsza część.\n\nDruga część.\n\nKoniec.');
  await tap('Split into sections');
  await tap('Yes, replace');
  const vals = await js('[].slice.call(document.querySelectorAll("#sections textarea")).map(function(t){return t.value})');
  check('split gives intro, 2 middles, outro', JSON.stringify(vals) === JSON.stringify(['Wstęp.', 'Pierwsza część.', 'Druga część.', 'Koniec.']), vals);
  await saved();

  // ---- 0.35: declutter. One main button, the settings folded, the edited section stays put ----
  const dock = await js('(function(){var d=document.getElementById("dock"),b=document.getElementById("b-make").getBoundingClientRect();return [getComputedStyle(d).position,Math.round(innerHeight-b.bottom),b.height]})()');
  check('Make film is a big button fixed at the bottom of the screen', dock[0] === 'fixed' && dock[1] >= 0 && dock[1] <= 16 && dock[2] >= 40, dock);
  await js('window.scrollTo(0, 400)'); await sleep(100);
  const dock2 = await js('Math.round(innerHeight-document.getElementById("b-make").getBoundingClientRect().bottom)');
  check('Make film stays at the bottom when the page scrolls', dock2 === dock[1], dock2);
  await js('window.scrollTo(0, 0)');
  check('on the PC (no phone) nothing is said about recorded sections', (await js('document.getElementById("b-step").hidden && !document.getElementById("b-make").hidden')) && (await txt('#recd')) === '');
  check('the settings are folded into one line: "1 min · No music · No cover · ☢️ AI ›"', (await txt('#more-sum')) === '1 min · No music · No cover · ☢️ AI ›', await txt('#more-sum'));
  check('"‹ Films" at the top left goes back to the films', (await js('document.getElementById("b-back").textContent')) === '‹ Films' && /films\.html$/.test(await js('document.getElementById("b-back").href')));
  check('the title is edited in the top bar', (await js('!!document.querySelector("#top #title")')) === true);
  check('no section shouts in red: its Record button is a quiet one (0.59)', /^alt$/.test(await js('document.querySelector("' + nth(2) + ' .ctl button").className')));
  check('a middle section shows its slide\'s kind small next to "Slide 1"', (await js('document.getElementById("slidestat-1").textContent')).length > 0 && (await js('document.getElementById("slidestat-1").className')) === 'slidekind', await js('document.getElementById("slidestat-1").textContent'));
  // The keyboard (MainActivity pads the WebView by its height): measured 0.34 pulled the page 178 px when it closed on the outro.
  await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 800, deviceScaleFactor: 1, mobile: true }); await sleep(200);
  await js('window.scrollTo(0, document.documentElement.scrollHeight)'); await sleep(100);
  await js('(function(){var t=document.getElementById("sec-3");t.scrollIntoView({block:"center"});t.focus()})()'); await sleep(100);
  await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 470, deviceScaleFactor: 1, mobile: true }); await sleep(200);
  await js('document.getElementById("sec-3").scrollIntoView({block:"nearest"})'); await sleep(100);
  const kb1 = await js('[Math.round(scrollY),Math.round(document.getElementById("sec-3").getBoundingClientRect().top)]');
  await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 800, deviceScaleFactor: 1, mobile: true }); await sleep(200);
  const kb2 = await js('[Math.round(scrollY),Math.round(document.getElementById("sec-3").getBoundingClientRect().top)]');
  check('closing the keyboard while editing the outro does not move the page', kb1[0] === kb2[0] && kb1[1] === kb2[1], [kb1, kb2]);
  await js('document.activeElement.blur()');
  const under = await js('(function(){var t=document.getElementById("sec-2");return [parseFloat(getComputedStyle(t).scrollMarginTop),document.getElementById("top").getBoundingClientRect().height]})()');
  check('a focused field is scrolled to just under the top bar, never under it', under[0] >= under[1], under);
  await js('(function(){var h=document.querySelector("' + nth(2) + ' .head");window.scrollBy(0,h.getBoundingClientRect().top-300)})()'); await sleep(100);
  const h0 = await js('Math.round(document.querySelector("' + nth(2) + ' .head").getBoundingClientRect().top)');
  await tap('Slide 1');
  check('"Slide 1" opens the pictures over the whole page', (await js('(function(){var p=document.getElementById("pics"),r=p.getBoundingClientRect();return !p.hidden&&r.top===0&&r.height===innerHeight&&r.width===innerWidth})()')) && (await js('document.querySelector(".picshead b").textContent')) === 'Slide 1');
  await js('document.querySelector(".picsbody").scrollTop=300'); await sleep(100);
  await tap('‹ Back');
  const h1 = await js('Math.round(document.querySelector("' + nth(2) + ' .head").getBoundingClientRect().top)');
  check('"‹ Back" closes them and the section\'s header is where it was on the screen', (await js('document.getElementById("pics").hidden')) === true && Math.abs(h1 - h0) <= 1, [h0, h1]);
  await send('Emulation.clearDeviceMetricsOverride'); await sleep(200);
  await js('window.scrollTo(0, 0)');

  // ---- 0.59: split at the cursor, join with the next, Undo ----
  const vals4 = function () { return js('[].map.call(document.querySelectorAll("#sections textarea[id^=sec-]"),function(t){return t.value})'); };
  const inCard = function (k, re) { return js('(function(){var b=[].filter.call(document.querySelectorAll("' + nth(k) + ' .editrow button"),function(b){return ' + re + '.test(b.textContent)&&b.offsetParent})[0];if(!b)return "none";b.click();return b.textContent})()'); };
  await go('write.html?id=' + id);
  check('split and join are not on the page until a section is being written', (await js('[].some.call(document.querySelectorAll(".editrow"),function(r){return r.offsetParent})')) === false);
  await js('document.getElementById("sec-1").focus()');
  check('they stand under the section being written, and only there', (await js('[].filter.call(document.querySelectorAll(".editrow"),function(r){return r.offsetParent}).length')) === 1);
  await js('document.getElementById("sec-1").setSelectionRange(15,15)'); await inCard(2, '/^Split here$/');
  check('Split here with the cursor at the end changes nothing and says what to do', (await vals4()).length === 4 && /tap in the text/.test(await txt(nth(2) + ' .editrow')), await txt(nth(2) + ' .editrow'));
  await js('document.getElementById("sec-1").setSelectionRange(11,11)'); await inCard(2, '/^Split here$/');
  check('Split here in the middle of a word splits before that word; no word is lost', JSON.stringify(await vals4()) === JSON.stringify(['Wstęp.', 'Pierwsza', 'część.', 'Druga część.', 'Koniec.']), await vals4());
  check('the split can be undone', /Section 1 split in two\./.test(await txt('#toast')), await txt('#toast'));
  await tap('Undo');
  check('Undo brings the section back whole', JSON.stringify(await vals4()) === JSON.stringify(['Wstęp.', 'Pierwsza część.', 'Druga część.', 'Koniec.']) && (await js('document.getElementById("toast").hidden')) === true, await vals4());
  await js('document.getElementById("sec-1").focus()');
  check('Join names the two sections it joins', (await inCard(2, '/^Join/')) === 'Join 1 + 2');
  check('Join puts the next section\'s words after this one\'s', JSON.stringify(await vals4()) === JSON.stringify(['Wstęp.', 'Pierwsza część. Druga część.', 'Koniec.']), await vals4());
  await js('document.getElementById("sec-1").focus()');
  check('a film with one middle section has no Join (a film keeps one)', (await inCard(2, '/^Join/')) === 'none');
  await type('#title', 'Zażółć film');
  check('the next change closes Undo, so it can never throw that change away', (await js('document.getElementById("toast").hidden')) === true);
  await saved();
  check('the joined film is saved', (await stored(id)).sections.length === 3);

  // Make film: on a desktop there is no phone to make it.
  await tap('Make film');
  const mk = await js('document.querySelector("#make-out").textContent');
  check('Make film without the phone says it needs the phone and makes nothing', mk === 'Making the film needs the phone.', mk);

  // Export (desktop: download links, no folder path).
  await tap('Export');
  const ex = await js('document.querySelector("#export-out").textContent');
  check('export lists the files', /narration\.txt/.test(ex) && /script_intro\.txt/.test(ex), ex);
  const dl = await texts();
  check('export offers a download', dl.indexOf('Download narration.txt') >= 0, dl);

  // Films screen: the film is listed, delete asks first.
  await go('films.html');
  check('film listed with words and budget', /Zażółć film/.test(await txt('#list')) && / 128 words/.test(await txt('#list')), await txt('#list'));
  // 0.35: tap a film to open it, swipe it right to delete; no Open or Delete buttons.
  check('a film has no Open or Delete button', !(await texts()).some(function (t) { return /^(Open|Delete) \d/.test(t); }), await texts());
  await js('document.querySelector("#list .card").click()'); await sleep(500);
  check('tapping a film\'s card opens it', (await js('location.href')).indexOf('write.html?id=' + id) >= 0, await js('location.href'));
  await go('films.html');
  await finger('#list .card', 60, 0);
  check('a short swipe right on a film springs back and asks nothing', (await texts()).indexOf('Yes, delete 1') < 0 && /films\.html/.test(await js('location.href')), await js('location.href'));
  const fred = await finger('#list .card', 200, 0, function () { return js('getComputedStyle(document.querySelector("#list .card")).boxShadow'); });
  check('swiping a film right makes it glow red', /rgba?\(255, 4\d, 9\d/.test(fred), fred);
  check('a long swipe right on a film asks before deleting it', (await texts()).indexOf('Yes, delete 1') >= 0 && /Delete this film for good\? Its recordings and pictures go too\. A film in your gallery stays\./.test(await txt('#list')) && /films\.html/.test(await js('location.href')));
  await tap('Keep 1');
  check('still there after Keep', /Zażółć film/.test(await txt('#list')) && (await texts()).indexOf('Yes, delete 1') < 0);
  await finger('#list .card', 200, 0);
  await tap('Yes, delete 1');
  check('gone after Yes', /No films yet/.test(await txt('#list')));
  })();

  if (half !== '1') await (async function () {
  // ---- Step 4: Settings, and Write and Cut (the radiation-sign buttons) (a stub bridge; the real Gemini call needs his key and is not tested here) ----
  await go('films.html');
  check('Films has a Settings button', (await texts()).indexOf('Settings') >= 0);
  await tap('Settings');
  check('Settings opens', /settings\.html/.test(await js('location.href')));
  check('Settings without the phone says so and disables the buttons', /need the phone/.test(await txt('#err')) && (await js('document.querySelector("#b-save-set").disabled')) === true, await txt('#err'));
  check('the Whisper test page is gone from Settings (0.29: Whisper base decided)', (await texts()).indexOf('Whisper test') < 0, await texts());
  await go('settings.html');
  // A stub phone, installed before the page's script runs.
  const STUB = `(function(){
    var st = { key: '', model: 'gemini-test', mine: {}, orig: 'ORIGINAL ', calls: [] };
    window.__st = st;
    var names = ['write.md','cut.md','evidence.md','columns.md','youtube.md','scene.md','fill.md','notes.md'];
    window.Android = {
      log: function(){ return 'ok'; },
      settingsGet: function(){ return JSON.stringify({ keySet: !!st.key, keyMasked: st.key ? 'AIza\u2022\u2022\u2022\u2022' + st.key.slice(-4) : '', model: st.model, defaultModel: 'gemini-test',
        prompts: names.map(function(n){ return { name: n, mine: n in st.mine }; }) }); },
      settingsSave: function(k, m){ if (k && k.indexOf('\u2022') < 0) st.key = k; st.model = m; return 'ok'; },
      settingsClearKey: function(){ st.key = ''; return 'ok'; },
      promptGet: function(n){ return n in st.mine ? st.mine[n] : st.orig + n; },
      promptSave: function(n, t){ if (!t.trim()) return 'error:the prompt is empty'; st.mine[n] = t; return 'ok'; },
      promptReset: function(n){ delete st.mine[n]; return 'ok'; },
      geminiAsk: function(task, input){
        st.calls.push([task, input]);
        if (!st.key) return 'error:No Gemini key yet. Open Settings and paste your key.';
        var next = st.queue && st.queue.length ? st.queue.shift() : st.next;
        setTimeout(function(){ window.onGemini(next); }, 50);
        return 'ok';
      }
    };
  })()`;
  const added = await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  await go('settings.html');
  check('Settings with the phone shows the model', (await val('#model')) === 'gemini-test', await val('#model'));
  check('eight prompts are listed, the six behind a ☢️ button first and named after it (0.55)', (await js('[].map.call(document.querySelectorAll("#prompt-list button"),function(b){return b.textContent}).join("|")')) === '☢️ Write|☢️ Cut|☢️ Slides|☢️ Code|☢️ Fill it for me|☢️ YouTube text|evidence.md|youtube.md', await txt('#prompt-list'));
  await tap('☢️ Write');
  check('a prompt opens in the textarea with the original', (await val('#prompt-text')) === 'ORIGINAL write.md', await val('#prompt-text'));
  await type('#prompt-text', 'My own write prompt zażółć');
  await tap('Save prompt');
  check('the saved prompt is his', (await js('window.__st.mine["write.md"]')) === 'My own write prompt zażółć');
  check('the list marks it as his', /yours/.test(await txt('#prompt-list')), await txt('#prompt-list'));
  await type('#prompt-text', 'Changed, Save not tapped');
  await tap('☢️ Cut'); await tap('☢️ Write');
  check('opening another prompt saves the changes first (0.55)', (await val('#prompt-text')) === 'Changed, Save not tapped' && (await js('window.__st.mine["write.md"]')) === 'Changed, Save not tapped', await val('#prompt-text'));
  check('a prompt only read is not saved as his', (await js('"cut.md" in window.__st.mine')) === false);
  await type('#prompt-text', 'Changed before leaving');
  await js('window.dispatchEvent(new Event("pagehide"))');
  check('leaving Settings saves the changes', (await js('window.__st.mine["write.md"]')) === 'Changed before leaving');
  await type('#prompt-text', 'My own write prompt zażółć'); await tap('Save prompt');
  await tap('☢️ Cut'); await tap('☢️ Write');
  check('opening it again shows his version', (await val('#prompt-text')) === 'My own write prompt zażółć', await val('#prompt-text'));
  await tap('Restore original');
  check('Restore original deletes his version and shows the original', (await js('"write.md" in window.__st.mine')) === false && (await val('#prompt-text')) === 'ORIGINAL write.md', await val('#prompt-text'));
  await type('#key', 'AIzaSECRET-KEY-1234');
  await tap('Save settings');
  check('the page gets the key only masked', !/SECRET/.test(await js('document.body.innerText + document.querySelector("#key").value')) && /1234/.test(await val('#key')), await val('#key'));
  check('the stub phone has the real key', (await js('window.__st.key')) === 'AIzaSECRET-KEY-1234');
  await tap('Save settings');
  check('saving again with the masked key keeps the key', (await js('window.__st.key')) === 'AIzaSECRET-KEY-1234');

  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: added.result.identifier });
  // Write screen: AI. A new film with text, 1 min target.
  await go('films.html'); await tap('New film');
  const id2 = /id=([^&]+)/.exec(await js('location.href'))[1];
  check('without the phone the music row says it needs the phone and its buttons are off', (await txt('#music-name')) === 'Music needs the phone.' && (await js('document.querySelector("#b-music").disabled')) === true, await txt('#music-name'));
  await js(STUB); // the phone appears after the page (and its store) loaded, so the film is still kept in the browser
  await type('#sec-0', 'Wstęp stary.'); await type('#sec-1', 'Zdanie jeden. Zdanie jeden jeszcze raz. Zdanie trzy.'); await type('#sec-2', 'Koniec stary.');
  await saved();
  await js('window.__st.key = ""');
  // 0.59: Cut is one button, there only when the film is too long, with two ways.
  const long2 = 'Koniec stary. ' + Array(150).fill('bla').join(' ') + '.';   // with the rest 162 words, 75.7 s
  const cutAi = async function () { await js('document.getElementById("b-cut").click()'); await tap('\u2622\ufe0f Cut it for me'); };
  await tap('1 min');
  check('a film that fits shows no Cut button, only its seconds', (await js('document.getElementById("b-cut").hidden && !document.getElementById("allow").hidden')) === true);
  await type('#sec-2', long2);
  check('a film that is too long says by how much, on the Cut button, in place of the seconds', (await txt('#b-cut')) === '16 s too long · Cut' && (await js('!document.getElementById("b-cut").hidden && document.getElementById("allow").hidden && document.getElementById("progress").hidden')) === true, await txt('#b-cut'));
  await tap('No limit');
  check('with no limit nothing is too long', (await js('document.getElementById("b-cut").hidden')) === true);
  await tap('1 min');
  await js('document.getElementById("b-cut").click()');
  check('Cut offers two ways: AI, or by hand', (await js('[].map.call(document.querySelectorAll("#sheet button"),function(b){return b.textContent}).join("|")')) === '\u2622\ufe0f Cut it for me|I\'ll cut it myself', await txt('#sheet'));
  await js('document.getElementById("shade").click()');
  check('a tap beside the sheet closes it and nothing is asked', (await js('document.getElementById("shade").hidden')) === true && (await js('window.__st.calls.length')) === 0);
  await js('document.getElementById("b-cut").click()'); await tap('I\'ll cut it myself');
  const byHand = await js('[document.activeElement.id, document.activeElement.value.slice(document.activeElement.selectionStart), document.getElementById("shade").hidden]');
  check('by hand: the longest section opens with the cursor where the extra words begin', byHand[0] === 'sec-2' && byHand[1].split(' ').length === 152 - 38 && byHand[2] === true, byHand);
  await cutAi();
  check('no key: a clear one-line message and nothing changes', /No Gemini key/.test(await txt('#ai-msg')) && (await val('#sec-1')) === 'Zdanie jeden. Zdanie jeden jeszcze raz. Zdanie trzy.', await txt('#ai-msg'));
  await js('window.__st.key = "K"');
  await js('window.__st.next = { t: "done", task: "cut", answer: JSON.stringify({ task: "cut", changed: [{ where: "1", what: "cut", was: "Zdanie jeden jeszcze raz.", why: "says it twice", seconds_saved: 2 }],'
    + ' sections: [{ id: "intro", text: "Wstęp stary.", words: 2 }, { id: "1", text: "Zdanie jeden. Zdanie trzy.", words: 4 }, { id: "outro", text: "Koniec stary.", words: 2 }] }) }');
  await cutAi();
  await sleep(400);
  const call = await js('window.__st.calls[window.__st.calls.length-1]');
  check('the cut request is task cut with the word budget and his text', call[0] === 'cut' && /TARGET: 60 seconds = 128 words/.test(call[1]) && /\[1\]\nZdanie jeden\. Zdanie jeden jeszcze raz\. Zdanie trzy\./.test(call[1]) && /\[outro\]\nKoniec stary\./.test(call[1]), call);
  const shown = await txt('#ai-out');
  check('the answer shows the changed list first, then the new text', /Changed or cut/.test(shown) && /Zdanie jeden jeszcze raz\./.test(shown) && shown.indexOf('Changed or cut') < shown.indexOf('New text'), shown);
  check('his text is untouched before Accept', (await val('#sec-1')) === 'Zdanie jeden. Zdanie jeden jeszcze raz. Zdanie trzy.', await val('#sec-1'));
  await tap('Reject');
  check('Reject leaves his text and clears the answer', (await val('#sec-1')) === 'Zdanie jeden. Zdanie jeden jeszcze raz. Zdanie trzy.' && (await txt('#ai-out')) === '', await txt('#ai-out'));
  await cutAi(); await sleep(400);
  await tap('Accept');
  check('Accept puts the new text in', (await val('#sec-1')) === 'Zdanie jeden. Zdanie trzy.' && (await val('#sec-0')) === 'Wstęp stary.', await val('#sec-1'));
  check('Accept is saved by itself: "Saving…" at once', (await txt('#status')) === 'Saving…', await txt('#status'));
  // ---- 0.45: the page counts Cut's words; over the target it asks Gemini once more with the cut text, else it names it ----
  const W = function (n, w) { return Array(n).fill(w).join(' ') + '.'; };
  await js('window.__st.queue = [{ t: "done", task: "cut", answer: JSON.stringify({ changed: [{ where: "1", what: "cut", was: "Zdanie trzy.", why: "first round" }],'
    + ' sections: [{ id: "intro", text: "Wstęp stary." }, { id: "1", text: "' + W(140, 'raz') + '" }, { id: "outro", text: "Koniec stary." }] }) },'
    + ' { t: "done", task: "cut", answer: JSON.stringify({ changed: [{ where: "1", what: "changed", was: "raz raz", why: "second round" }],'
    + ' sections: [{ id: "intro", text: "Wstęp stary." }, { id: "1", text: "' + W(70, 'dwa') + '" }, { id: "outro", text: "Koniec stary." }] }) }]');
  await type('#sec-2', long2);
  var ncalls = await js('window.__st.calls.length');
  await cutAi(); await sleep(700);
  const again = await js('window.__st.calls.slice(' + ncalls + ')');
  check('Cut over the target is asked once more: two requests, the second with the cut text and how far over it was',
    again.length === 2 && again[1][0] === 'cut' && /raz raz raz/.test(again[1][1]) && /144 words, 16 over/.test(again[1][1]) && !/Zdanie jeden jeszcze raz/.test(again[1][1]), again);
  const twice = await txt('#ai-out');
  check('the second answer is shown with both rounds of changes', /dwa dwa/.test(twice) && !/raz raz raz/.test(twice.split('New text')[1] || '') && /first round/.test(twice) && /second round/.test(twice), twice);
  check('and it fits: no "still over" line', !/Still over/.test(twice), twice);
  await tap('Reject');
  await js('window.__st.queue = [{ t: "done", task: "cut", answer: JSON.stringify({ changed: [], sections: [{ id: "intro", text: "Wstęp stary." }, { id: "1", text: "' + W(140, 'raz') + '" }, { id: "outro", text: "Koniec stary." }] }) },'
    + ' { t: "done", task: "cut", answer: JSON.stringify({ changed: [], sections: [{ id: "intro", text: "Wstęp stary." }, { id: "1", text: "' + W(135, 'dwa') + '" }, { id: "outro", text: "Koniec stary." }] }) }]');
  ncalls = await js('window.__st.calls.length');
  await cutAi(); await sleep(700);
  check('asked twice and still over: not a third time, and the message names it', (await js('window.__st.calls.length')) === ncalls + 2
    && /asked twice/i.test(await txt('#ai-msg')) && /still over the target by 11 words/i.test(await txt('#ai-msg')), await txt('#ai-msg'));
  await tap('Reject');
  await js('window.__st.queue = []');
  await js('window.__st.next = { t: "error", task: "write", message: "Gemini\'s free limit is reached for now. Try again later." }');
  await tap('\u2622\ufe0f Write'); await sleep(400);
  check('the free-limit error is one line and the text stays', (await txt('#ai-msg')) === "Gemini's free limit is reached for now. Try again later." && (await val('#sec-1')) === 'Zdanie jeden. Zdanie trzy.', await txt('#ai-msg'));
  check('the buttons work again after an error', (await js('document.querySelector("#b-ai-write").disabled')) === false);
  await js('window.__st.next = { t: "done", task: "write", answer: JSON.stringify({ task: "write", changed: [], sections: [{ id: "intro", text: "A." }, { id: "1", text: "B." }, { id: "2", text: "C." }, { id: "outro", text: "D." }] }) }');
  await tap('\u2622\ufe0f Write'); await sleep(400);
  check('an empty changed list says nothing was changed', /Nothing was changed or cut/.test(await txt('#ai-out')), await txt('#ai-out'));
  await tap('Accept');
  check('a different number of sections makes the sections again', (await js('document.querySelectorAll("#sections textarea").length')) === 4 && (await val('#sec-2')) === 'C.', await js('document.querySelectorAll("#sections textarea").length'));
  await js('window.__st.next = { t: "done", task: "write", answer: JSON.stringify({ task: "write", changed: [], sections: [{ id: "intro", text: "-" }, { id: "1", text: "X." }, { id: "2", text: "-" }, { id: "3", text: "" }, { id: "4", text: "Y." }, { id: "outro", text: "Z." }] }) }');
  await tap('\u2622\ufe0f Write'); await sleep(400);
  // 0.57: which model answered, and what is happening while the second one is asked.
  const byShown = await js('(function(){var o=document.getElementById("ai-out"),keep=o.innerHTML; window.onGemini({t:"asking",task:"write",message:"gemini-3.5-flash was busy. Asking gemini-3.5-flash-lite..."});'
    + ' var wait=document.getElementById("ai-msg").textContent, same=o.innerHTML===keep;'
    + ' window.onGemini({t:"done",task:"write",by:"gemini-3.5-flash was busy. Answered by gemini-3.5-flash-lite.",answer:window.__st.next.answer}); return [wait,same,o.firstChild.textContent];})()');
  check('while Lite is asked the page says so, and the answer starts with which model wrote it (0.57)', byShown[0] === 'gemini-3.5-flash was busy. Asking gemini-3.5-flash-lite...' && byShown[1] === true && byShown[2] === 'gemini-3.5-flash was busy. Answered by gemini-3.5-flash-lite.', byShown);
  const wcall = await js('window.__st.calls[window.__st.calls.length-1]');
  check('the write request asks for one section per point of his draft, a section with several points split, none merged, none empty',
    /one per point of my draft, in my order/.test(wcall[1]) && /2 sections, \[1\] to \[2\]/.test(wcall[1]) && /several points is split, one point per section/.test(wcall[1])
    && /never merged/.test(wcall[1]) && /an empty \[intro\] or \[outro\] stays empty/.test(wcall[1]) && !/every section with words/i.test(wcall[1]), wcall[1]);
  check('the answer says how many empty sections are left out', /2 empty sections are left out/.test(await txt('#ai-out')), await txt('#ai-out'));
  await tap('Accept');
  check('Accept makes no empty middle section and keeps the empty intro as the intro', (await js('document.querySelectorAll("#sections textarea").length')) === 4 && (await val('#sec-0')) === '' && (await val('#sec-1')) === 'X.' && (await val('#sec-2')) === 'Y.' && (await val('#sec-3')) === 'Z.', await js('[...document.querySelectorAll("#sections textarea")].map(function(t){return t.value})'));
  // ---- 0.40: ☢️ Slides. One request for the film; each section's picture checked by rules, accepted one by one ----
  await type('#sec-1', 'Na 10 000 kobiet 20 ma zespół Downa.'); await type('#sec-2', 'Mamy 1000 osób, a 95% z nich to 950.');
  await saved();
  await js('window.__st.next = { t: "done", task: "scene", answer: JSON.stringify({ sections: ['
    + '{ id: "1", idea: "Only 20 of 10 000.", recipe: "T02", title: "", n: "10 000", k: "20", label: "20 kobiet z 10 000", spread: true, numbers: [], steps: [{ cue: "kobiet", show: "kropki" }] },'
    + '{ id: "2", idea: "950 of 1000.", recipe: "T07", title: "", rows: ["1000 osób", "95%", "951"], numbers: [], steps: [{ cue: "mamy", show: "" }, { cue: "95", show: "" }, { cue: "to", show: "" }] }] }) }');
  await tap('\u2622\ufe0f Slides'); await sleep(600);
  const scall = await js('window.__st.calls[window.__st.calls.length-1]');
  check('the Slides request is task scene with his whole text, a picture for the middle sections only', scall[0] === 'scene' && /a picture for \[1\] to \[2\] only/.test(scall[1]) && /\[1\]\nNa 10 000 kobiet 20 ma zespół Downa\./.test(scall[1]) && /never change, cut or add a word/.test(scall[1]), scall);
  const sshown = await txt('#ai-out');
  check('the answer shows each section\'s recipe, idea and steps with their cue words', /Gemini suggests \(Slides\)/.test(sshown) && /Slide 1: a share "k of n" as dots/.test(sshown) && /Accept puts it into the film/.test(sshown) && /Idea: Only 20 of 10 000\./.test(sshown) && /Step 1 on "kobiet": kropki/.test(sshown), sshown);
  check('each step is shown as a still', (await js('document.querySelectorAll("#slideai-1 img").length')) === 1 && (await js('document.querySelectorAll("#slideai-2 img").length')) === 3);
  check('a number that is neither his nor computed is named, and that slide cannot be accepted', /"951" on the slide is not in your text/.test(await txt('#slideai-2')) && (await js('![...document.querySelectorAll("button")].some(function(b){return b.textContent==="Accept slide 2"})&&[...document.querySelectorAll("#slideai-2 button")].some(function(b){return b.textContent==="Pick a picture for 2"})')) === true, await txt('#slideai-2'));
  check('his text and his slides are untouched before Accept', (await val('#sec-1')) === 'Na 10 000 kobiet 20 ma zespół Downa.' && (await txt('#slidestat-1')) !== '\u2622\ufe0f Idea', await txt('#slidestat-1'));
  const stat2 = await txt('#slidestat-2');
  await tap('Accept slide 1');
  check('Accept slide 1 makes the picture section 1\'s slide, named by what it is (0.63)', (await txt('#slidestat-1')) === 'People' && /Accepted: slide 1/.test(await txt('#ai-out')), await txt('#slidestat-1'));
  check('his text stays word for word', (await val('#sec-1')) === 'Na 10 000 kobiet 20 ma zespół Downa.');
  await tap('Reject slide 2');
  check('Reject slide 2 leaves section 2 as it was', /Rejected: slide 2 stays as it was/.test(await txt('#ai-out')) && (await txt('#slidestat-2')) === stat2 && (await stored(id2)).sections[2].slide === undefined, await txt('#slidestat-2'));
  await saved(); await sleep(600);
  check('the accepted picture is drawn as the section\'s slide (its thumbnail)', (await js('document.querySelectorAll("#slidethumb-1 img").length')) === 1, await js('document.querySelector("#slidethumb-1").innerHTML'));
  await tap('Slide 1');
  // 0.63: the pictures' own helpers: a shelf, a picture on it, a line at the bottom, a blank
  const shelf = function (name) { return js('[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent===' + JSON.stringify(name) + '})[0].click()'); };
  const card = async function (sh, name) { await shelf(sh); await js('[].filter.call(document.querySelectorAll(".shelves + div button"),function(b){return b.textContent.replace("✓ ","")===' + JSON.stringify(name) + '})[0].click()'); await sleep(60); };
  const quiet = async function (re) { await js('[].filter.call(document.querySelectorAll(".quiet button"),function(b){return ' + re + '.test(b.textContent)})[0].click()'); await sleep(60); };
  const picHead = function () { return txt('.picshead b'); };
  check('it opens as a form with its numbers, and says it is \u2622\ufe0f Slides\' idea', (await picHead()) === 'Slide 1: People' && (await val('#f-k')) === '20' && (await val('#f-n')) === '10,000' && /^\u2622\ufe0f Only 20 of 10 000\./.test(await txt('.picnote')), [await picHead(), await val('#f-k'), await val('#f-n'), await txt('.picnote')]);
  const idea1 = JSON.stringify((await stored(id2)).sections[1].slide);
  await tap('Done'); await saved();
  check('looked at and left, it is as he accepted it', JSON.stringify((await stored(id2)).sections[1].slide) === idea1 && /"cues":\["kobiet"\]/.test(idea1), idea1);
  await tap('Slide 1'); await tap('‹ All pictures'); await quiet('/Let the app/'); await saved();
  check('left to the app, the picture is gone from the section', (await stored(id2)).sections[1].slide === undefined && (await picHead()) === 'Slide 1', (await stored(id2)).sections[1]);
  await tap('Undo'); await saved();
  check('and Undo brings it back as it was', JSON.stringify((await stored(id2)).sections[1].slide) === idea1 && (await txt('#slidestat-1')) === 'People', await txt('#slidestat-1'));
  await tap('Slide 1'); await tap('‹ All pictures'); await quiet('/Let the app/');
  // ---- 0.76: one slide made again, its card says what goes on ----
  await type('#sec-1', 'In dry soil 1 of 5 seeds sprouts.'); await type('#sec-2', 'Snow falls at 8 p.m. A third is still there at 6 a.m.'); await saved();
  await js('window.__st.next = { t: "done", task: "scene", answer: JSON.stringify({ sections: [{ id: "1", idea: "", recipe: "T02", n: "5", k: "1", label: "1 of 5", numbers: [], steps: [{ cue: "1", show: "" }] },'
    + '{ id: "2", idea: "A third stays.", recipe: "T10", times: ["8 p.m.", "6 a.m."], labels: ["8 p.m. snow", "6 a.m. a third"], numbers: [], steps: [{ cue: "falls", show: "" }, { cue: "third", show: "" }] }] }) }');
  await tap('☢️ Slides'); await sleep(600);
  check('a share that does not say what it is cannot be accepted, and says so', /It does not say what the 1 of 5 are\./.test(await txt('#slideai-1')) && (await js('[].map.call(document.querySelectorAll("#slideai-1 button"),function(b){return b.textContent}).join("|")')) === 'Pick a picture for 1|Reject slide 1|☢️ Redo 1', await txt('#slideai-1'));
  check('the stills are a third of the card wide, and larger than before', (await js('(function(){var c=document.querySelector("#slideai-2 .stills"),i=c.querySelector("img").getBoundingClientRect();return i.width>90&&i.width<c.clientWidth/3&&Math.abs(i.height/i.width-16/9)<0.02})()')) === true, await js('document.querySelector("#slideai-2 img").getBoundingClientRect().width'));
  await tap('Accept slide 2');
  await js('window.__st.next = { t: "done", task: "scene", by: "Answered by X.", answer: JSON.stringify({ sections: [{ id: "1", idea: "One seed in five sprouts.", recipe: "T02", n: "5", k: "1", label: "1 of 5 sprouts", numbers: [], steps: [{ cue: "1", show: "" }] }, { id: "2", recipe: "none" }] }) }');
  const while1 = await js('([].filter.call(document.querySelectorAll("#slideai-1 button"),function(b){return /Redo 1/.test(b.textContent)})[0].click(),document.getElementById("slideai-1").textContent)');
  check('Redo says on the card that Gemini is asked', /Asking Gemini for another picture/.test(while1), while1);
  await sleep(600);
  const rcall = await js('window.__st.calls[window.__st.calls.length-1]');
  check('it asks for this section alone, with what was tried and why not', rcall[0] === 'scene' && /a picture for \[1\] only: one section/.test(rcall[1]) && /TRIED for \[1\]/.test(rcall[1]) && /"label":"1 of 5"/.test(rcall[1]) && /The app refused it: It does not say/.test(rcall[1]) && /\[2\]\nSnow falls/.test(rcall[1]), rcall);
  check('the new picture stands in the same card, ready to accept; the other card is as it was', /Answered by X\./.test(await txt('#slideai-1')) && /Accept slide 1/.test(await txt('#slideai-1')) && /Accepted: slide 2/.test(await txt('#slideai-2')), await txt('#ai-out'));
  await js('window.__st.next = { t: "error", task: "scene", message: "Busy." }'); await tap('☢️ Redo 2'); await sleep(300);
  check('a slide accepted before can be made again too; an error is said on its card and nothing changes', /Accepted: slide 2[\s\S]*Busy\./.test(await txt('#slideai-2')) && (await stored(id2)).sections[2].slide.recipe === 'T10', await txt('#slideai-2'));
  await tap('Slide 2'); await tap('‹ All pictures'); await quiet('/Let the app/'); await saved();
  // ---- 0.73: pictures of things, one line for the sections without a picture, and no grey Accept ----
  await type('#sec-1', 'Ola writes to Jan by radio or by phone. No paper.'); await type('#sec-2', 'And you?'); await type('#sec-3', 'Two steps. Press Start and wait.'); await saved();
  await js('window.__st.next = { t: "done", task: "scene", answer: JSON.stringify({ sections: ['
    + '{ id: "1", idea: "No paper.", recipe: "T21", title: "", from: "person", to: "person", things: [{ thing: "radio", label: "radio" }, { thing: "phone", label: "phone" }, { thing: "paper", label: "no paper", off: true }], steps: [{ cue: "Ola", show: "" }, { cue: "radio", show: "" }, { cue: "phone", show: "" }, { cue: "paper", show: "" }] },'
    + '{ id: "2", idea: "A question.", recipe: "none", why: "a question", steps: [] }] }) }');
  await tap('☢️ Slides'); await sleep(600);
  check('a section without a picture is one line, not a red card with a dead button', /No picture for 2\. Nothing changed there/.test(await txt('#slideai-none')) && (await js('!document.querySelector("#slideai-2")&&![...document.querySelectorAll("#ai-out button")].some(function(b){return b.disabled})')), await txt('#ai-out'));
  check('a picture of things is shown step by step', (await js('document.querySelectorAll("#slideai-1 img").length')) === 4, await txt('#slideai-1'));
  await tap('Accept slide 1'); await saved(); await sleep(600);
  check('accepted, it is the section\'s slide, by its name', (await txt('#slidestat-1')) === 'Ways' && (await js('document.querySelectorAll("#slidethumb-1 img").length')) === 1 && (await stored(id2)).sections[1].slide.recipe === 'T21', await txt('#slidestat-1'));
  await tap('Slide 1');
  check('"Slide 1" opens it as a form, each symbol and word as Gemini gave it', (await picHead()) === 'Slide 1: Ways' && (await js('[].map.call(document.querySelectorAll(".picrow:not(.heads)"),function(r){return r.querySelector(".sym").getAttribute("aria-label")+"|"+r.querySelector("input").value}).join()')) === 'Symbol: radio|radio,Symbol: phone|phone,Symbol: paper, crossed out|no paper,Pick a symbol|', await txt('#pics'));
  const ways = JSON.stringify((await stored(id2)).sections[1].slide); await tap('‹ All pictures'); await tap('‹ Back'); await saved();
  check('looked at and left, it stays', JSON.stringify((await stored(id2)).sections[1].slide) === ways);
  await tap('Pick a picture for 2');
  check('"Pick a picture for 2" opens the library at that section', (await picHead()) === 'Slide 2' && /Plots/.test(await txt('.shelves')), await picHead());
  await tap('‹ Back');
  await js('(function(){var b=[].filter.call(document.querySelectorAll("button"),function(x){return x.textContent==="Slide 1"})[0];b.click()})()'); await tap('‹ All pictures'); await quiet('/Let the app/'); await saved();
  // ---- 0.16: music (a stub phone: the file picker and the copy are Java, not tested here) ----
  await js('(function(){var st=window.__st; st.music=""; st.musicCalls=[]; window.Android.musicName=function(id){return st.music;};'
    + ' window.Android.musicPick=function(id){st.musicCalls.push(["pick",id]);return "asking";};'
    + ' window.Android.musicRemove=function(id){st.musicCalls.push(["remove",id]);st.music="";return "ok";};})()');
  await js('window.onMusic({t:"cancel"})');
  check('with the phone and no music the row says none and No music is off', (await txt('#music-name')) === 'none' && (await js('document.querySelector("#b-music-off").disabled')) === true, await txt('#music-name'));
  await tap('Pick music');
  check('Pick music asks the phone for this film', JSON.stringify(await js('window.__st.musicCalls')) === JSON.stringify([['pick', id2]]) && (await txt('#music-name')) === 'Choosing…', await js('window.__st.musicCalls'));
  await js('window.__st.music = "Lato – Vivaldi.mp3"; window.onMusic({t:"set",name:"Lato – Vivaldi.mp3"})');
  check('the picked music is shown by its name', (await txt('#music-name')) === 'Lato – Vivaldi.mp3', await txt('#music-name'));
  await tap('No music');
  check('No music removes it', (await txt('#music-name')) === 'none' && (await js('window.__st.musicCalls[1][0]')) === 'remove', await txt('#music-name'));
  await js('window.onMusic({t:"error",message:"the file cannot be opened"})');
  check('a failed copy is one line and Pick music works again', (await txt('#music-name')) === 'The music was not kept: the file cannot be opened' && (await js('document.querySelector("#b-music").disabled')) === false, await txt('#music-name'));
  // ---- 0.14: slide fields on a voice section (camera None) ----
  await saved();
  const savedSlide = async function () { return (await stored(id2)).sections[1].slide; };
  const red = function () { return txt('.picsfoot .bad'); };
  await tap('Slide 1');
  check('a section recorded as voice only offers his face, the app\'s own choice (as it is now) and only his words', await js('[].map.call(document.querySelectorAll(".quiet button"),function(b){return b.textContent}).join("|")').then(function (x) { return /^Me, on the front camera\|✓ Let the app choose from my text.*\|No picture, only my words$/.test(x); }) && (await savedSlide()) === undefined, await txt('.quiet'));
  await card('Code', 'Your own code');
  await type('#f-a', 'x <- 1\nabcdefghijklmnopqrs');
  await type('#f-b', 'x + 1');
  check('a code line over 18 characters is named on the screen', (await red()) === 'Code A line 2 has 19 characters (most 18).', await red());
  await saved();
  check('such code is kept, but is no slide yet', (await savedSlide()) === undefined && (await stored(id2)).sections[1].fill.v.a === 'x <- 1\nabcdefghijklmnopqrs', (await stored(id2)).sections[1]);
  await type('#f-a', 'x <- 1\nabcdefghijklmnopqr'); await saved();
  check('the code slide is saved in the film', JSON.stringify(await savedSlide()) === JSON.stringify({ kind: 'code', a: 'x <- 1\nabcdefghijklmnopqr', b: 'x + 1', cross: '' }) && (await stored(id2)).sections[1].fill === undefined, JSON.stringify(await savedSlide()));
  await tap('‹ All pictures'); await card('Plots', 'Bars');
  const bars = async function (cells) { for (const k of Object.keys(cells)) await type('#f-rows-' + k, cells[k]); };
  await bars({ '0-0': 'Ala', '0-1': '3', '1-0': 'Kot', '1-1': 'dwa' });
  check('a word where a number belongs is told at once', (await red()) === '"dwa" is not a number (Kot).' || (await red()) === '"dwa" is not a number.', await red());
  await saved();
  check('and until it is a number the film keeps the slide he had', (await savedSlide()).kind === 'code' && (await stored(id2)).sections[1].fill.pic === 'bars', JSON.stringify((await stored(id2)).sections[1]));
  await bars({ '1-1': '2', '2-0': 'Pies', '2-1': '2,5' }); await saved();
  check('the good rows are saved with his numbers as he wrote them', JSON.stringify((await savedSlide()).params.rows) === JSON.stringify([{ label: 'Ala', value: 3, text: '3' }, { label: 'Kot', value: 2, text: '2' }, { label: 'Pies', value: 2.5, text: '2,5' }]), JSON.stringify(await savedSlide()));
  await go('write.html?id=' + id2);
  await tap('Slide 1');
  check('the slide survives a reload and shows its blanks', (await picHead()) === 'Slide 1: Bars' && (await val('#f-rows-0-0')) === 'Ala' && (await val('#f-rows-2-1')) === '2,5', [await picHead(), await val('#f-rows-2-1')]);
  await tap('‹ All pictures'); await quiet('/No picture/'); await saved();
  check('"No picture, only my words" removes the slide and keeps "no slide" in the film', (await savedSlide()) === undefined && (await stored(id2)).sections[1].noSlide === true);
  // ---- 0.21: a photo on a voice section (a stub phone: the gallery, the camera and the copy are Java, not tested here) ----
  await js('(function(){var st=window.__st=window.__st||{}; window.Android=window.Android||{}; st.photoCalls=[]; st.made=null;'
    + ' window.Android.photoPick=function(id,key){st.photoCalls.push(["pick",id,key]);return "asking";};'
    + ' window.Android.photoTake=function(id,key){st.photoCalls.push(["take",id,key]);return "asking";};'
    + '})()'); await js(MAKER);
  const savedPhoto = async function () { return JSON.parse(await js('localStorage.getItem("qf.film.' + id2 + '")')).sections[1].photo; };
  await tap('Slide 1'); await shelf('Photo');
  check('the shelf Photo offers the gallery, the camera and the move, starting at Auto', (await texts()).indexOf('From the gallery') >= 0 && (await texts()).indexOf('Take a photo') >= 0 && (await val('#f-move')) === 'auto', await texts());
  await tap('From the gallery');
  const key1 = await js('JSON.parse(localStorage.getItem("qf.film.' + id2 + '")).sections[1].key');
  check('Gallery asks the phone for a photo for this film and section', JSON.stringify(await js('window.__st.photoCalls[0]')) === JSON.stringify(['pick', id2, key1]), await js('window.__st.photoCalls'));
  await js('window.onPhoto({t:"set",key:' + JSON.stringify(key1) + ',w:1350,h:2400})');
  check('the kept photo is shown, read from the section\'s folder, and is the section\'s picture at once', /takes\/[^/]+\/[^/]+\/photo\.jpg\?v=1/.test(await js('(document.querySelector(".picshow img")||{}).src||""')) && (await txt('#slidestat-1')) === 'Photo' && (await txt('#pics-main')) === 'Done', await js('document.querySelector(".picshow").innerHTML'));
  await tap('Take a photo');
  check('Take a photo asks the phone\'s camera for this section', JSON.stringify(await js('window.__st.photoCalls[1]')) === JSON.stringify(['take', id2, key1]), await js('window.__st.photoCalls'));
  await js('window.onPhoto({t:"error",key:' + JSON.stringify(key1) + ',message:"the photo cannot be read"})');
  check('a photo that was not kept is one line', (await txt('.picform .bad')) === 'The photo was not kept: the photo cannot be read', await txt('.picform .bad'));
  await js('(function(){var s=document.getElementById("f-move");s.value="pan_left";s.dispatchEvent(new Event("change"))})()');
  await tap('Done');
  check('the page says that the slide is his photo now', /^Slide 1 is now your photo\./.test(await txt('#toast')), await txt('#toast'));
  await saved();
  check('the photo and his move are saved in the film, and the section has no slide', JSON.stringify(await savedPhoto()) === JSON.stringify({ move: 'pan_left' }) && (await savedSlide()) === undefined, await savedPhoto());
  // The camera app can take the page's process: the phone answers when the pictures are closed (another section's then).
  await js('window.onPhoto({t:"error",key:' + JSON.stringify(key1) + ',message:"the camera was closed"})');
  check('a photo that fails while he is on the page is told there', /The photo was not kept: the camera was closed/.test(await txt('#err')), await txt('#err'));
  const key2 = (await stored(id2)).sections[2].key;
  await js('window.onPhoto({t:"set",key:' + JSON.stringify(key2) + ',w:900,h:1600})'); await saved();
  check('a photo that comes when the pictures are closed is still his section\'s picture', JSON.stringify((await stored(id2)).sections[2].photo) === '{"move":"auto"}' && (await txt('#slidestat-2')) === 'Photo', (await stored(id2)).sections[2]);
  await tap('Slide 2'); await tap('‹ All pictures'); await quiet('/Let the app/'); await saved();
  await go('write.html?id=' + id2);
  await js(MAKER);
  await tap('Slide 1');
  check('the photo survives a reload with its move', (await picHead()) === 'Slide 1: Your photo' && (await val('#f-move')) === 'pan_left', [await picHead(), await val('#f-move')]);
  await tap('Done');
  await tap('Make film'); await sleep(300);
  check('Make film tells the phone which section shows a photo and with which move', (await js('window.__st.made && window.__st.made[1].photo')) === 'pan_left' && (await js('window.__st.made && window.__st.made[0].photo')) === '', await js('window.__st.made'));
  // ---- 0.25: the cover, his picture for the film's first 2.0 s (gallery or camera, like a photo) ----
  await js('(function(){var st=window.__st; st.photoCalls=[];'
    + ' window.Android.photoPick=function(id,key){st.photoCalls.push(["pick",id,key]);return "asking";};'
    + ' window.Android.photoTake=function(id,key){st.photoCalls.push(["take",id,key]);return "asking";};})()');
  check('the cover offers the gallery and the camera, and the film starts without one', (await texts()).indexOf('Gallery cover') >= 0 && (await texts()).indexOf('Take photo cover') >= 0
    && (await js('window.__st.made && window.__st.made[0].kind')) === 'intro', await texts());
  await tap('Gallery cover');
  check('Gallery cover asks the phone for a picture for this film\'s cover', JSON.stringify(await js('window.__st.photoCalls[window.__st.photoCalls.length-1]')) === JSON.stringify(['pick', id2, 'cover']), await js('window.__st.photoCalls'));
  await js('window.onPhoto({t:"set",key:"cover",w:1080,h:1920})');
  check('the kept cover is shown small, read from the film\'s cover folder', /takes\/[^/]+\/cover\/photo\.jpg/.test(await js('(document.querySelector("#coverprev img")||{}).src||""')), await js('document.querySelector("#coverprev").innerHTML'));
  await tap('Take photo cover');
  check('Take photo cover asks the phone\'s camera for the cover', JSON.stringify(await js('window.__st.photoCalls[window.__st.photoCalls.length-1]')) === JSON.stringify(['take', id2, 'cover']), await js('window.__st.photoCalls'));
  await saved();
  check('the cover is saved in the film', JSON.parse(await js('localStorage.getItem("qf.film.' + id2 + '")')).cover === true);
  await go('write.html?id=' + id2);
  await js(MAKER);
  check('the cover survives a reload and offers No cover', (await texts()).indexOf('No cover') >= 0, await texts());
  await tap('Make film'); await sleep(300);
  check('Make film puts the cover first, before the intro', (await js('window.__st.made && window.__st.made[0].kind')) === 'cover' && (await js('window.__st.made && window.__st.made[0].key')) === 'cover'
    && (await js('window.__st.made && window.__st.made[1].kind')) === 'intro', await js('window.__st.made'));
  await made();
  await js('window.Android.coverOff=function(){window.__st.coverOff=true;return "ok";}');
  await tap('No cover'); await saved();
  check('No cover is remembered for the next film (0.58)', (await js('window.__st.coverOff')) === true);
  check('No cover takes the cover out of the film', JSON.parse(await js('localStorage.getItem("qf.film.' + id2 + '")')).cover === undefined && (await texts()).indexOf('No cover') < 0, await texts());
  // 0.58: a new film starts with the last music and cover.
  await go('films.html');
  await js('window.Android=window.Android||{}; window.Android.filmInherit=function(id){sessionStorage.inherit=id;return "music cover";}');
  const made58 = await js('(function(){document.getElementById("b-new").click(); return sessionStorage.inherit;})()'); await sleep(500);
  check('New film asks the phone for the last music and cover, and the film is saved with its cover on', !!made58 && JSON.parse(await js('localStorage.getItem("qf.film.' + made58 + '")')).cover === true, made58);
  await js('localStorage.removeItem("qf.film.' + made58 + '")');
  await go('write.html?id=' + id2);
  await js(MAKER);
  await tap('Make film'); await sleep(300);
  check('and the film starts with the intro again', (await js('window.__st.made && window.__st.made[0].kind')) === 'intro', await js('window.__st.made'));
  await made();
  // ---- 0.23: 2.5D (a stub phone and a stub model: the real model runs only in the browser with its 27 MB file) ----
  await made();
  await js('(function(){var st=window.__st; st.order=[]; st.dl=null; st.saved=null; st.depth="needed";'
    + ' window.Android.depthState=function(id,key){return st.depth;};'
    + ' window.Android.download=function(url,sha,name){st.dl=[url,sha,name]; setTimeout(function(){window.onDownload(name,"progress",5e6,27258801); window.onDownload(name,"done",27258801,27258801);},50); return "started";};'
    + ' window.Android.depthSave=function(id,key,png){st.order.push("depth"); st.saved=[id,key,png.slice(0,22)]; return "/x/depth.png";};'
    + ' var mk=window.Android.filmMake; window.Android.filmMake=function(a,b,c,d){st.order.push("make"); return mk(a,b,c,d);};'
    + ' window.QFDepth.make=function(photo,model){st.photo=photo; st.model=model; return Promise.resolve({png:"data:image/png;base64,iVBORw0KGgo",w:518,h:924,ms:9000});};})()');
  await tap('Make film'); await sleep(600);
  check('Make film first downloads the depth model the phone was measured with (int8, its SHA-256)',
    JSON.stringify(await js('window.__st.dl')) === JSON.stringify(['https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx',
      'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d', 'depth-small-int8.onnx']), await js('window.__st.dl'));
  check('a photo without a current depth map gets one, made from its photo, saved before the film is made',
    JSON.stringify(await js('window.__st.order')) === JSON.stringify(['depth', 'make']) && JSON.stringify(await js('window.__st.saved')) === JSON.stringify([id2, key1, 'data:image/png;base64,'])
      && /^takes\/[^/]+\/[^/]+\/photo\.jpg\?v=/.test(await js('window.__st.photo')) && (await js('window.__st.model')) === 'files/depth-small-int8.onnx',
    [await js('window.__st.order'), await js('window.__st.photo')]);
  await made();
  await js('window.__st.order = []; window.__st.depth = "current"');
  await tap('Make film'); await sleep(300);
  check('a photo whose depth map is current is not made again', JSON.stringify(await js('window.__st.order')) === JSON.stringify(['make']), await js('window.__st.order'));
  await made();
  await js('window.__st.order = []; window.__st.depth = "needed"; window.QFDepth.make = function(){ return Promise.reject(new Error("the depth map came out broken")); }');
  await tap('Make film'); await sleep(400);
  check('when the depth cannot be made the film is still made', JSON.stringify(await js('window.__st.order')) === JSON.stringify(['make']), await js('window.__st.order'));
  const flat = await made();
  check('and the made film says which photo is flat and why', /Section 1: the photo is flat, its depth was not made \(the depth map came out broken\)/.test(flat), flat);
  // ---- 0.29: his words timed before the film is made, once per take; 0.72: by TinyASR in Java (Android.wordsMake, a stub) ----
  await js('(function(){var st=window.__st; st.order=[]; st.runs=[]; st.depth="current"; st.wres="/x/words-take3.json";'
    + ' st.wstate=function(key){return key===' + JSON.stringify(key1) + '?"needed":"no take";};'
    + ' window.Android.wordsState=function(id,key,text){return st.wstate(key);};'
    + ' window.Android.wordsMake=function(id,key,text){st.runs.push([id,key,text]); setTimeout(function(){if(st.wres.indexOf("error:")<0)st.order.push("words"); window.onWords(key, st.wres);},20); return "started";};})()');
  await tap('Make film'); await sleep(600);
  check('a take without current word times is timed by the phone with his own text, before the film is made',
    (await js('window.__st.runs.length')) === 1 && (await js('window.__st.runs[0][1]')) === key1
      && (await js('window.__st.runs[0][2]')) === (await js('JSON.parse(localStorage.getItem("qf.film.' + id2 + '")).sections[1].text'))
      && JSON.stringify(await js('window.__st.order')) === JSON.stringify(['words', 'make']), await js('JSON.stringify([window.__st.runs, window.__st.order])'));
  const untimed = await made(['1: slide step 2 ("Pies") is not in your words; timed by its letters.']);
  check('what the phone could not time is listed under the made film', /slide step 2 \("Pies"\) is not in your words/.test(untimed), untimed);
  await js('window.__st.order = []; window.__st.runs = []; window.__st.wstate = function(){ return "current"; }');
  await tap('Make film'); await sleep(300);
  check('a take whose word times are current is not aligned again', JSON.stringify(await js('window.__st.order')) === JSON.stringify(['make']) && (await js('window.__st.runs.length')) === 0, await js('window.__st.order'));
  await made();
  await js('window.__st.order = []; window.__st.wstate = function(k){ return k===' + JSON.stringify(key1) + '?"needed":"no take"; }; window.__st.wres = "error:the model would not load"');
  await tap('Make film'); await sleep(400);
  check('when the word times fail the film is still made', JSON.stringify(await js('window.__st.order')) === JSON.stringify(['make']), await js('window.__st.order'));
  const letters = await made();
  check('and the made film says which section is timed by letters and why', /Section 1: captions and slide timed by letters, the words were not timed \(the model would not load\)/.test(letters), letters);
  await tap('Slide 1'); await tap('‹ All pictures'); await quiet('/No picture/'); await saved();
  check('"No picture, only my words" removes the photo', (await savedPhoto()) === undefined);
  check('the Write screen has no camera button: the camera is chosen on the Record screen', !(await texts()).some(function (t) { return /^Camera/.test(t); }), await texts());
  await js('localStorage.setItem("qf.rec.cam.' + id2 + '.' + key1 + '", "back")'); await go('write.html?id=' + id2);
  check('a section filmed with the back camera says "Back camera" beside "Slide 1"', (await texts()).indexOf('Slide 1') >= 0 && /Back camera/.test(await txt(nth(2) + ' .ctl')), await txt(nth(2) + ' .ctl'));
  await js('localStorage.setItem("qf.rec.cam.' + id2 + '.' + key1 + '", "none")'); await go('write.html?id=' + id2);
  check('back to voice only, it no longer says a camera', !/camera|face/.test(await txt('#slidestat-1')));
  await go('films.html'); await finger('#list .card', 200, 0); await tap('Yes, delete 1');

  // ---- 0.56: a false slide he accepted before 0.56 is not drawn; the slides after it are, and the film is still made ----
  await js('(function(){var F=window.QFFilm,f=F.fromText("False slide",60,"The chance is one in 1,024.\\n\\nThree floods above 6 metres.",{intro:false,outro:false}); f.id="falseone"; F.ensureKeys(f);'
    + ' f.sections[1].slide={kind:"scene",idea:"x",recipe:"T08",title:"",params:{formula:"1 / 1,024",result:"1,024"},cues:["chance","1,024"],shows:["",""]};'
    + ' f.sections[2].slide={kind:"number",number:"3",caption:"floods"};'
    + ' localStorage.setItem("qf.film."+f.id,F.toJSON(f));})()');
  await go('write.html?id=falseone');
  await js(MAKER);
  await tap('Make film'); await sleep(500);
  check('the film with a false slide is still made, with all its sections', (await js('window.__st.made && window.__st.made.length')) === 4, await txt('#make-out'));
  check('the false slide is not drawn, the slide after it is', (await js('document.querySelectorAll("#slidethumb-1 img").length')) === 0 && (await js('document.querySelectorAll("#slidethumb-2 img").length')) === 1, await js('document.querySelector("#slidethumb-2").innerHTML'));
  const falseOne = await made();
  check('under the made film the false slide is named with its reason', /was not drawn \("1 \/ 1,024" makes 0\.000977, not 1,024/.test(falseOne), falseOne);
  })();

  ws.close(); proc.kill(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log('screens_test' + (half && ' half ' + half) + ': ' + (checks - fails) + ' of ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
}
main().catch(function (e) { console.log('screens_test crashed: ' + e.stack); process.exit(1); });
