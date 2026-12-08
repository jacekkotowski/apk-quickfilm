// 0.14 slide engine (app/assets/js/core/slides.js): the layout in plain node with a stand-in measure, then the drawing
// in headless Chrome (manim-web on WebGL, the Canvas 2D fallback, pixels measured) and the Write screen with a stub
// bridge (steps saved as films/<film>/<key>/slide/stepN.png + slide.json, a preview, drawn before Make film).
// Needs google-chrome for the page part; skipped with a note when there is none. Run by tests/run.sh. Test names are sentences.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const S = require('../../app/assets/js/core/slides.js');
let fails = 0, checks = 0;
function check(name, cond, extra) { checks++; if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); } }
function throws(fn) { try { fn(); return false; } catch (e) { return true; } }

// A stand-in for the font: every character half as wide as the size.
const measure = function (t, px) { return Array.from(t).length * px * 0.5; };
const allInside = function (lay) { return lay.items.every(function (it) { return S.inside([it.x, it.y, it.x + it.w, it.y + it.h]); }); };

const pts = S.layout({ kind: 'points', points: ['Jeden', '', 'Dwa', 'Trzy ąę'] }, measure);
check('a points slide is an empty frame and then one step per point (blank lines skipped)', pts.steps === 4 && JSON.stringify(pts.texts) === JSON.stringify(['', 'Jeden', 'Dwa', 'Trzy ąę']), pts.texts);
check('every point appears in its own step, with its bullet', pts.items.map(function (i) { return i.step; }).join('') === '112233');
check('the points share one size and stay inside the frame', allInside(pts) && pts.items.every(function (i) { return i.px === pts.items[0].px; }));
const t1 = S.layout({ kind: 'title', title: 'Bayes', subtitle: 'in odds form' }, measure);
check('a title slide shows the title, then the subtitle', t1.steps === 2 && t1.texts.join('|') === 'Bayes|in odds form' && t1.items[1].y > t1.items[0].y + t1.items[0].h - 1);
check('a title without a subtitle is one step', S.layout({ kind: 'title', title: 'Bayes', subtitle: ' ' }, measure).steps === 1);
const n1 = S.layout({ kind: 'number', number: '95%', caption: 'of positive tests are false' }, measure);
check('a number slide shows the number, then its caption', n1.steps === 2 && n1.texts.join('|') === '95%|of positive tests are false' && n1.items[0].px > n1.items[1].px);
const long = S.layout({ kind: 'points', points: [new Array(80).join('słowo '), 'Krótko', 'Supercalifragilisticexpialidocious-and-even-longer-without-a-space'] }, measure);
check('a long point and a word wider than the frame shrink the text until every line is inside', allInside(long) && long.items[0].px < 72, long.items[0].px);
const huge = S.layout({ kind: 'title', title: new Array(400).join('word '), subtitle: new Array(200).join('word ') }, measure);
check('a title of 400 words still fits inside the frame', allInside(huge), huge.items.map(function (i) { return [i.px, i.y, i.h]; }));
check('sizes are whole multiples of 4 pixels (exact in manim-web points)', [pts, t1, n1, long, huge].every(function (l) { return l.items.every(function (i) { return i.px % 4 === 0; }); }));
check('a kind without an engine yet (code) is refused, not drawn wrong', throws(function () { S.layout({ kind: 'code', a: 'x', b: 'y' }, measure); }));
check('steps are saved in the section\'s slide folder', S.folder('f1', 's2') === 'films/f1/s2/slide/');

const chrome = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].find(function (c) {
  return cp.spawnSync('sh', ['-c', 'command -v ' + c]).status === 0; });
if (!chrome) { console.log('slides_test: ' + (checks - fails) + ' of ' + checks + ' checks passed (no Chrome here: page part skipped)'); process.exit(fails ? 1 : 0); }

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
  // A phone's pixel ratio (his: about 2.6): manim-web draws its text textures at twice the ratio, so it matters.
  const proc = cp.spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + dir,
    '--window-size=412,915', '--force-device-scale-factor=2.625', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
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
  async function tap(text) {
    const ok = await js('(function(){var l=[].slice.call(document.querySelectorAll("button,a")).filter(function(b){return b.textContent===' + JSON.stringify(text) + '&&!b.disabled});if(l.length!==1)return l.length;l[0].click();return "ok"})()');
    check('tap "' + text + '"', ok === 'ok', ok); await sleep(400);
  }
  async function type(sel, text) {
    await js('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');e.focus();e.select()})()');
    await send('Input.insertText', { text: text }); await sleep(100);
  }
  await send('Page.enable');
  const stub = `(function(){
    var films = {};
    window.__calls = []; window.__files = {};
    window.Android = {
      log: function(t){ return 'ok'; },
      filmSave: function(id, json){ films[id] = json; return '/films/' + id + '.json'; },
      filmLoad: function(id){ var s = sessionStorage.getItem('film.' + id); return films[id] || s || ''; },
      filmList: function(){ return JSON.stringify(Object.keys(films)); },
      filmRemove: function(){ return 'ok'; }, exportFile: function(){ return '/x'; },
      takeList: function(){ return JSON.stringify({pick: '', takes: []}); },
      savePng: function(name, b64){ __calls.push('png ' + name); __files[name] = b64; return '/data/' + name; },
      saveResult: function(name, text){ __calls.push('json ' + name + ' ' + (text ? 'text' : 'empty')); __files[name] = text; return '/data/' + name; },
      filmMake: function(){ __calls.push('make'); return 'started'; }
    };
  })();`;
  await send('Page.addScriptToEvaluateOnNewDocument', { source: stub });

  // ---- the engine, on a page that loads slides.js ----
  await go('write.html?id=none');
  // Pixels of a data URL: size, bright pixels, their bounds, the steepest left-right step in a text row.
  await js(`window.px = function (url) { return new Promise(function (ok) { var im = new Image(); im.onload = function () {
      var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var x = c.getContext('2d'); x.drawImage(im, 0, 0);
      var d = x.getImageData(0, 0, c.width, c.height).data, n = 0, b = [1e9, 1e9, -1, -1], step = 0, g = [];
      for (var y = 0; y < c.height; y++) for (var i = 0; i < c.width; i++) { var o = (y * c.width + i) * 4, v = (d[o] + d[o + 1] + d[o + 2]) / 3; g.push(v);
        if (v > 120) { n++; b[0] = Math.min(b[0], i); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], i); b[3] = Math.max(b[3], y); }
        if (i) step = Math.max(step, Math.abs(v - g[g.length - 2])); }
      ok({ w: c.width, h: c.height, n: n, box: b, step: step, bg: [d[0], d[1], d[2]], grey: g }); }; im.src = url; }); };
    window.diff = function (a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };`);
  const slide = { kind: 'points', points: ['Base rate first', 'Then the test: sensitivity and specificity, a long point that must wrap', 'Then Bayes'] };
  const r = await js(`(async function(){ var r = await QFSlides.render(${JSON.stringify(slide)}), c = await QFSlides.render(${JSON.stringify(slide)}, {engine: 'canvas'});
      var p = []; for (var k = 0; k < r.pngs.length; k++) p.push(await px(r.pngs[k])); var q = await px(c.pngs[c.pngs.length - 1]);
      var last = p[p.length - 1];
      return { engine: r.engine, why: r.why, steps: r.steps, texts: r.texts, bounds: r.bounds, sizes: p.map(function (x) { return x.w + 'x' + x.h; }),
        bright: p.map(function (x) { return x.n; }), box: last.box, step: last.step, bg: last.bg, cEngine: c.engine, cStep: q.step, cBox: q.box, d: diff(last.grey, q.grey) }; })()`);
  check('manim-web draws the slide in headless Chrome (WebGL), and says so', r.engine === 'manim-web', [r.engine, r.why]);
  check('the drawing is one 1080x1920 picture per step', r.steps === 4 && r.sizes.every(function (s) { return s === '1080x1920'; }), r.sizes);
  check('the frame is the text card\'s dark blue', Math.abs(r.bg[0] - 0x14) <= 1 && Math.abs(r.bg[1] - 0x20) <= 1 && Math.abs(r.bg[2] - 0x2e) <= 1, r.bg);
  check('step 0 is empty and every step adds text', r.bright[0] === 0 && r.bright[1] > 0 && r.bright[2] > r.bright[1] && r.bright[3] > r.bright[2], r.bright);
  check('manim-web\'s own measure of every text block is inside the frame\'s margins', r.bounds.every(S.inside), r.bounds);
  check('the drawn text pixels are inside the margins (x 90-990, y 200-1720)', r.box[0] >= 90 && r.box[2] <= 990 && r.box[1] >= 200 && r.box[3] <= 1720, r.box);
  check('manim-web and Canvas 2D draw the same slide (mean difference under 2 of 255)', r.d < 2, r.d);
  check('manim-web text is as sharp as Canvas 2D (steepest edge step at least 90 % of it)', r.step >= 0.9 * r.cStep, [r.step, r.cStep]);
  check('the Canvas 2D fallback says it was used and why', r.cEngine === 'canvas', r.cEngine);
  console.log('slides_test: points slide with ' + r.engine + ': edge step ' + r.step + ' (Canvas 2D ' + r.cStep + '), mean difference ' + r.d.toFixed(2) + ', text box ' + r.box);
  const kinds = await js(`(async function(){ var o = {};
      var t = await QFSlides.render({kind: 'title', title: 'Screening: 95 percent accurate', subtitle: 'and still mostly wrong'}); var tp = await px(t.pngs[1]);
      var m = await QFSlides.render({kind: 'number', number: '1 in 20', caption: 'positive tests are true'}); var mp = await px(m.pngs[1]);
      var h = await QFSlides.render({kind: 'title', title: new Array(120).join('Zażółć '), subtitle: ''}); var hp = await px(h.pngs[0]);
      return { t: [t.engine, t.steps, tp.box], m: [m.engine, m.steps, mp.box], h: [h.engine, h.steps, hp.box, h.bounds] }; })()`);
  const inBox = function (b) { return b[0] >= 90 && b[2] <= 990 && b[1] >= 200 && b[3] <= 1720; };
  check('a title slide is drawn in two steps inside the margins', kinds.t[0] === 'manim-web' && kinds.t[1] === 2 && inBox(kinds.t[2]), kinds.t);
  check('a number slide is drawn in two steps inside the margins', kinds.m[0] === 'manim-web' && kinds.m[1] === 2 && inBox(kinds.m[2]), kinds.m);
  check('a title of 120 Polish words is shrunk until its pixels are inside the margins', inBox(kinds.h[2]), kinds.h);

  // ---- the Write screen: drawn on Save, saved through the bridge, previewed; removed when the slide goes ----
  const film = { version: 1, id: 'fsl1', title: 'Slajdy', length: 60, rate: 1.47, created: 'x', updated: 'x',
    sections: [{ kind: 'intro', text: 'Dzień dobry.', key: 'intro' }, { kind: 'middle', text: 'Trzy rzeczy.', key: 'sabc' }, { kind: 'outro', text: 'Do widzenia.', key: 'outro' }] };
  await js('sessionStorage.setItem("film.fsl1", ' + JSON.stringify(JSON.stringify(film)) + ')');
  await go('write.html?id=fsl1');
  await js('(function(){var p=document.getElementById("slide-1");p.value="points";p.dispatchEvent(new Event("change"))})()');
  await type('#sl1-points', 'Jeden\nDwa\nTrzy ąę');
  await tap('Save');
  for (let i = 0; i < 40 && (await js('__calls.filter(function(c){return /slide\\.json text/.test(c)}).length')) === 0; i++) await sleep(250);
  const calls = await js('__calls');
  check('Save draws the points slide and saves its 4 steps, then slide.json, in the section\'s slide folder',
    JSON.stringify(calls.slice(-5)) === JSON.stringify(['png films/fsl1/sabc/slide/step0.png', 'png films/fsl1/sabc/slide/step1.png', 'png films/fsl1/sabc/slide/step2.png',
      'png films/fsl1/sabc/slide/step3.png', 'json films/fsl1/sabc/slide/slide.json text']), calls);
  const sj = JSON.parse(await js('__files["films/fsl1/sabc/slide/slide.json"]'));
  check('slide.json names the kind, the steps and each step\'s text (his words as typed)', sj.kind === 'points' && sj.steps === 4 && JSON.stringify(sj.texts) === JSON.stringify(['', 'Jeden', 'Dwa', 'Trzy ąę']) && sj.engine === 'manim-web', sj);
  check('a step is sent as a PNG data URL', /^data:image\/png;base64,/.test(await js('__files["films/fsl1/sabc/slide/step3.png"]')));
  check('the Write screen shows a small preview of every step and the engine', (await js('document.querySelectorAll("#slideprev-1 img").length')) === 4 && /4 steps, drawn with manim-web/.test(await js('document.getElementById("slideprev-1").textContent')));
  const before = (await js('__calls')).length;
  await tap('Save');
  await sleep(800);
  check('an unchanged slide is not drawn again on the next Save', (await js('__calls')).length === before, (await js('__calls')).slice(before));
  await js('(function(){var p=document.getElementById("slide-1");p.value="none";p.dispatchEvent(new Event("change"))})()');
  await tap('Save');
  await sleep(800);
  check('a slide set to None is removed on Save (the film shows the text card)', (await js('__calls')).slice(-1)[0] === 'json films/fsl1/sabc/slide/slide.json empty', (await js('__calls')).slice(-2));
  await js('(function(){var p=document.getElementById("slide-1");p.value="number";p.dispatchEvent(new Event("change"))})()');
  await type('#sl1-number', '95%');
  await js('__calls.length = 0');
  await tap('Make film');
  for (let i = 0; i < 40 && (await js('__calls.indexOf("make")')) < 0; i++) await sleep(250);
  const mk = await js('__calls');
  check('Make film draws and saves the slide before the film is made', mk.indexOf('make') > 0 && mk.indexOf('json films/fsl1/sabc/slide/slide.json text') >= 0 && mk.indexOf('json films/fsl1/sabc/slide/slide.json text') < mk.indexOf('make'), mk);

  ws.close(); proc.kill(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log('slides_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
}
main().catch(function (e) { console.log('slides_test crashed: ' + e.stack); process.exit(1); });
