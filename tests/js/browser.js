// A page of the app in headless Chrome, for tests: serves app/assets, taps by text, types like a keyboard.
//   const B = require('./browser.js'); B.run('making_test', async function (p) { await p.go('write.html?id=x'); p.check('it says so', ...); });
// Needs google-chrome or chromium (or CHROME=path) and node 22; without a Chrome the test is skipped with a note.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const root = path.join(__dirname, '..', '..', 'app', 'assets');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function start() {
  const chrome = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].find(function (c) { return cp.spawnSync('sh', ['-c', 'command -v ' + c]).status === 0; });
  if (!chrome) return null;
  const server = http.createServer(function (req, res) {
    fs.readFile(path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\.\./g, '')), function (e, b) {
      if (e) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': (types[req.url.split('?')[0].split('.').pop()] || 'text/plain') + '; charset=utf-8' }); res.end(b);
    });
  });
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  const base = 'http://127.0.0.1:' + server.address().port + '/', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qf-chrome-'));
  const proc = cp.spawn(chrome, ['--headless=new', '--no-first-run', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--window-size=412,915', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise(function (resolve, reject) {
    let buf = ''; const t = setTimeout(function () { reject(new Error('Chrome did not start')); }, 20000);
    proc.stderr.on('data', function (d) { buf += d; const m = /DevTools listening on (ws:\S+)/.exec(buf); if (m) { clearTimeout(t); resolve(m[1]); } });
  });
  const targets = await (await fetch('http://127.0.0.1:' + new URL(wsUrl).port + '/json/list')).json();
  const ws = new WebSocket(targets.find(function (t) { return t.type === 'page'; }).webSocketDebuggerUrl);
  await new Promise(function (r) { ws.onopen = r; });
  let n = 0, fails = 0, checks = 0; const pending = {}, waiting = [];
  ws.onmessage = function (e) {
    const m = JSON.parse(e.data);
    if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
    if (m.method === 'Page.loadEventFired') waiting.splice(0).forEach(function (r) { r(); });
  };
  const p = {
    base: base, sleep: sleep,
    check: function (name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } },
    send: function (method, params) { return new Promise(function (r) { const id = ++n; pending[id] = r; ws.send(JSON.stringify({ id: id, method: method, params: params || {} })); }); },
    js: async function (expr) {
      const r = await p.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.result.exceptionDetails) throw new Error('page error: ' + JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails) + ' in ' + expr.slice(0, 200));
      return r.result.result.value;
    },
    // A script that runs before the page's own ones, on every page from now on (the stand-in for the phone).
    before: function (source) { return p.send('Page.addScriptToEvaluateOnNewDocument', { source: source }); },
    go: async function (u) { const loaded = new Promise(function (r) { waiting.push(r); }); await p.send('Page.navigate', { url: base + u }); await Promise.race([loaded, sleep(5000)]); await sleep(60); },
    size: function (w, h) { return p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true }); },
    // Waits until the page's expression is true (at most 5 s); false when it never was. Between two pages it may fail.
    until: async function (expr) { for (let i = 0; i < 100; i++) { try { if (await p.js('!!(' + expr + ')')) return true; } catch (e) {} await sleep(50); } return false; },
    // Waits until this page is there and has run its scripts. Going back, Chrome first shows the page as it was left, which then
    // loads itself again (write.js, pageshow): on a busy machine a check could still meet the old one (0.63).
    arrived: function (page) { return p.until('location.href.indexOf(' + JSON.stringify(page) + ')>0&&!window.__left&&document.readyState==="complete"'); },
    // Taps the button or link with exactly this text (there must be one that can be tapped).
    tap: async function (text) {
      const ok = await p.js('(function(){var l=[].filter.call(document.querySelectorAll("button,a"),function(b){return b.textContent===' + JSON.stringify(text) + '&&!b.disabled&&b.offsetParent});if(l.length!==1)return l.length+" of them";l[0].click();return "ok"})()');
      p.check('tap "' + text + '"', ok === 'ok', ok); await sleep(60);
    },
    type: async function (sel, text) {
      await p.js('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');e.focus();e.select()})()');
      await p.send('Input.insertText', { text: text }); await sleep(60);
    },
    txt: function (sel) { return p.js('document.querySelector(' + JSON.stringify(sel) + ').textContent'); },
    // What of this element can be seen without scrolling: its text, '' when it is hidden or (partly) off the screen.
    seen: function (sel) {
      return p.js('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e||!e.getClientRects().length)return "";var r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth?e.textContent:""})()');
    },
    box: function (sel) { return p.js('(function(){var r=document.querySelector(' + JSON.stringify(sel) + ').getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height}})()'); },
    shot: async function (file) { const r = await p.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); },
    end: function () { ws.close(); proc.kill(); server.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} return [checks - fails, checks]; }
  };
  await p.send('Page.enable');
  await p.before('addEventListener("pagehide",function(){window.__left=1})');
  return p;
}

async function run(name, tests) {
  try {
    const p = await start();
    if (!p) { console.log(name + ': no Chrome here, skipped'); process.exit(0); }
    await tests(p);
    const r = p.end();
    console.log(name + ': ' + r[0] + ' of ' + r[1] + ' checks passed'); process.exit(r[0] === r[1] ? 0 : 1);
  } catch (e) { console.log(name + ' crashed: ' + e.stack); process.exit(1); }
}
module.exports = { run: run, start: start, sleep: sleep };
