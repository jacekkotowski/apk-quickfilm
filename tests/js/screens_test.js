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
  const texts = function () { return js('[].slice.call(document.querySelectorAll("button,a")).map(function(b){return b.textContent})'); };

  await send('Page.enable');
  // Films screen: empty, then New film.
  await go('films.html');
  check('empty list says so', /No films yet/.test(await txt('#list')));
  await tap('New film');
  check('New film opens the write screen', /write\.html\?id=/.test(await js('location.href')));
  const id = /id=([^&]+)/.exec(await js('location.href'))[1];

  // Write screen: the Polish letters.
  const pl = 'ąćęłńóśźż ĄĆĘŁŃÓŚŹŻ zażółć gęślą jaźń';
  await type('#title', 'Zażółć film');
  await type('#sec-1', pl);
  check('Polish text stays in the box', (await val('#sec-1')) === pl, await val('#sec-1'));
  check('word count of the Polish text', (await txt('#total')) === 'Total 5 / 265 words', await txt('#total'));
  check('"Not saved" before Save', (await txt('#status')) === 'Not saved');
  await tap('Save');
  check('"Saved" after Save', (await txt('#status')) === 'Saved');
  await go('write.html?id=' + id);
  check('Polish text survives a reload', (await val('#sec-1')) === pl, await val('#sec-1'));
  check('Polish title survives a reload', (await val('#title')) === 'Zażółć film', await val('#title'));

  // Over the budget: red, and the text is not touched. 1 min -> middle section allows round(88*0.55)=48 words.
  await tap('1 min');
  const long = Array.from({ length: 100 }, function (_, i) { return 'słowo' + i; }).join(' ');
  await type('#sec-1', long);
  check('text not altered when over budget', (await val('#sec-1')) === long);
  check('total count is red', /over/.test(await js('document.querySelector("#total").className')));
  check('section card is red', /over/.test(await js('document.querySelector("#sections .card:nth-child(2)").className')));
  check('over part is shown', /słowo48/.test(await txt('#sections .card:nth-child(2) .overtext')), await txt('#sections .card:nth-child(2) .overtext'));
  await tap('Save');

  // Sections: add, type, move up, remove.
  await tap('Add section');
  await type('#sec-2', 'druga');
  await tap('Up 2');
  check('moved up', (await val('#sec-1')) === 'druga' && (await val('#sec-2')) === long);
  await tap('Remove 1');
  await tap('Yes, remove 1');
  check('removed', (await js('document.querySelectorAll("#sections textarea").length')) === 3);

  // Paste and split.
  await js('document.querySelector("#paste-box").open=true');
  await type('#paste', 'Wstęp.\n\nPierwsza część.\n\nDruga część.\n\nKoniec.');
  await tap('Split into sections');
  await tap('Yes, replace');
  const vals = await js('[].slice.call(document.querySelectorAll("#sections textarea")).map(function(t){return t.value})');
  check('split gives intro, 2 middles, outro', JSON.stringify(vals) === JSON.stringify(['Wstęp.', 'Pierwsza część.', 'Druga część.', 'Koniec.']), vals);
  await tap('Save');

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
  check('film listed with words and budget', /Zażółć film/.test(await txt('#list')) && / 88 words/.test(await txt('#list')), await txt('#list'));
  await tap('Delete 1');
  check('delete asks to confirm', (await texts()).indexOf('Yes, delete 1') >= 0);
  await tap('Keep 1');
  check('still there after Keep', /Zażółć film/.test(await txt('#list')));
  await tap('Delete 1');
  await tap('Yes, delete 1');
  check('gone after Yes', /No films yet/.test(await txt('#list')));

  ws.close(); proc.kill(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log('screens_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
}
main().catch(function (e) { console.log('screens_test crashed: ' + e.stack); process.exit(1); });
