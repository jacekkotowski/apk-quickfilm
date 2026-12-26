// 0.14 slide engine (app/assets/js/core/slides.js): the layout in plain node with a stand-in measure, then the drawing
// in headless Chrome (Canvas 2D since 0.28, pixels measured) and the Write screen with a stub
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
check('sizes are whole multiples of 4 pixels', [pts, t1, n1, long, huge].every(function (l) { return l.items.every(function (i) { return i.px % 4 === 0; }); }));
check('a kind without an engine is refused, not drawn wrong', throws(function () { S.layout({ kind: 'video', a: 'x' }, measure); }));
// 0.19: code A|B, chart, diagram.
const said = 'Najpierw pętla liczy po kolei. Potem wektor robi to naraz, bez pętli.';
// 0.30: code in two columns on one 2160x1920 board, the camera panned from A to B on his words (the desktop's columns move).
const code = S.layout({ kind: 'code', a: 'for (i in x)\n  s <- s + i', b: 'sum(x)', cross: 'potem' }, measure, said);
const ca = code.items[0], cb = code.items[1];
check('a code slide is one board 2160 by 1920 drawn in one step', code.w === 2160 && code.steps === 1 && code.columns === true, [code.w, code.steps, code.columns]);
check('code A is in the left column and code B in the right one', ca.lines[0] === 'for (i in x)' && cb.lines[0] === 'sum(x)' && ca.x >= 90 && ca.x + ca.w <= 990 && cb.x >= 1080 + 90 && cb.x + cb.w <= 2160 - 90, [ca.x, ca.w, cb.x, cb.w]);
check('both columns share one monospace size and start at the same height', ca.px === cb.px && ca.y === cb.y && ca.font === 'monospace' && cb.font === 'monospace', [ca.px, cb.px, ca.y, cb.y]);
check('the code keeps its lines and their indent, never wrapped', JSON.stringify(ca.lines) === JSON.stringify(['for (i in x)', '  s <- s + i']));
check('each column stays inside its own margins (90 px from its sides, 200 from top and bottom)', S.insideBoard(code), code.items.map(S.boundsOf));
check('the cross word splits his words: the parts are his words before it and from it', JSON.stringify(code.parts) === JSON.stringify(['Najpierw pętla liczy po kolei.', 'Potem wektor robi to naraz, bez pętli.']), code.parts);
check('the step\'s text is all his words', code.texts.length === 1 && code.texts[0] === said, code.texts);
const para = S.layout({ kind: 'code', a: 'x <- 1', b: 'y <- 2', cross: '' }, measure, 'Najpierw x.\n\nPotem y, na drugiej kolumnie.');
check('without a cross word, the empty line in his text splits it: A\'s words above it, B\'s below', JSON.stringify(para.parts) === JSON.stringify(['Najpierw x.', 'Potem y, na drugiej kolumnie.']), para.parts);
const notSaid = S.layout({ kind: 'code', a: 'x <- 1', b: 'y <- 2', cross: 'nigdzie' }, measure, 'Najpierw x.\n\nPotem y.');
check('a cross word he does not say gives way to the empty line', JSON.stringify(notSaid.parts) === JSON.stringify(['Najpierw x.', 'Potem y.']), notSaid.parts);
const noSplit = S.layout({ kind: 'code', a: 'x <- 1', b: 'y <- 2', cross: 'nigdzie' }, measure, said);
check('no cross word in his text and no empty line: no parts (the view moves by the clock, mid-section)', noSplit.parts.length === 0, noSplit.parts);
check('the cross word matches only at a word\'s start, any case, past the first word', JSON.stringify(S.splitAt('Ala ma kota, KOTA nie.', 'kot')) === JSON.stringify(['Ala ma', 'kota, KOTA nie.']) && S.splitAt('Ala ma', 'la') === null);
check('an empty line at the very start or end of his text does not split it', S.splitAtBlank('\n\nAla ma kota.\n\n') === null && JSON.stringify(S.splitAtBlank('A b.\n \n\nC d.')) === JSON.stringify(['A b.', 'C d.']));
const eighteen = S.layout({ kind: 'code', a: new Array(9).join('ab').slice(0, 18) + '\nx', b: 'y' }, measure, '');
check('18-character code lines are drawn large (at least 72 px) and inside their column', eighteen.items[0].px >= 72 && S.insideBoard(eighteen), eighteen.items[0].px);
// 0.37 (his yes, 2026-12-20, "Yes colour the code"): token colours by a small rule tokenizer, R, Python, Power Query M, Excel.
const kinds = function (line, lang) { return S.tokens(line, lang).filter(function (t) { return t.c; }).map(function (t) { return t.c + ':' + t.t; }).join(' '); };
check('the language is told from the code: = first is Excel, let/each/#" is M, def/import is Python, else R',
  S.langOf('=SUM(A1:A3)') === 'excel' && S.langOf('let\n  t = Table.AddColumn(x, "y", each 1)\nin t') === 'm' && S.langOf('def f(x):\n    return x') === 'python'
  && S.langOf('x |> sum()') === 'r' && S.langOf('s <- 0') === 'r', [S.langOf('=SUM(A1:A3)'), S.langOf('let a = 1 in a'), S.langOf('def f(x):'), S.langOf('s <- 0')]);
check('R: keywords, strings, numbers and a comment get their colour classes', kinds('for (i in x) s <- s + 1.5 # add', 'r') === 'kw:for kw:in num:1.5 com:# add'
  && kinds('if (TRUE) paste("a#b", \'c\') else NULL', 'r') === 'kw:if kw:TRUE str:"a#b" str:\'c\' kw:else kw:NULL', [kinds('for (i in x) s <- s + 1.5 # add', 'r'), kinds('if (TRUE) paste("a#b", \'c\') else NULL', 'r')]);
check('Python: def, return, None, strings, 1e3 and a # comment', kinds('def f(x): return None  # no', 'python') === 'kw:def kw:return kw:None com:# no'
  && kinds("print('hi', 1e3)", 'python') === "str:'hi' num:1e3", kinds('def f(x): return None  # no', 'python'));
check('Power Query M: let/in/each are keywords, #"Name" is a name not a comment, // is a comment',
  kinds('let #"Kept" = Table.SelectRows(t, each [Age] > 30) in #"Kept" // keep', 'm') === 'kw:let kw:each num:30 kw:in com:// keep'
  && kinds('x = "a""b"', 'm') === 'str:"a""b"', kinds('let #"Kept" = Table.SelectRows(t, each [Age] > 30) in #"Kept" // keep', 'm'));
check('Excel: function names and TRUE/FALSE are keywords (any case), cell references A1 and $B$2 are not numbers',
  kinds('=IF(A1>0.5, "yes", sum($B$2:B9))', 'excel') === 'kw:IF num:0.5 str:"yes" kw:sum' && kinds('=XLOOKUP(2, A:A, B:B, FALSE)', 'excel') === 'kw:XLOOKUP num:2 kw:FALSE',
  kinds('=IF(A1>0.5, "yes", sum($B$2:B9))', 'excel'));
check('names that only contain a keyword or a number stay plain (x1, format, in_x, iffy)', kinds('x1 <- format(in_x, iffy)', 'r') === '', kinds('x1 <- format(in_x, iffy)', 'r'));
check('a string left open runs to the end of the line', kinds('x <- "open # not a comment', 'r') === 'str:"open # not a comment');
// 0.63: the library's code shows two languages side by side, each in its own colours under its name
check('SQL: its words in any case, a function, a string, a comment; a quoted name is no string', kinds("SELECT region, SUM(\"units sold\") -- all", 'sql') === 'kw:SELECT kw:SUM com:-- all' && kinds("where x = 'north' limit 3", 'sql') === "kw:where str:'north' kw:limit num:3", kinds("SELECT region, SUM(\"units sold\") -- all", 'sql'));
check('DAX: functions, VAR and RETURN; a table name in quotes is no string', kinds("Total := SUM('My Sales'[qty])", 'dax') === 'kw:SUM' && kinds('VAR d = 1 RETURN d // so far', 'dax') === 'kw:VAR num:1 kw:RETURN com:// so far', kinds("Total := SUM('My Sales'[qty])", 'dax'));
check('JavaScript: const, return, strings of three kinds, a // comment', kinds('const a = "x" + \'y\' + `z` // no', 'js') === 'kw:const str:"x" str:\'y\' str:`z` com:// no', kinds('const a = "x" + \'y\' + `z` // no', 'js'));
const two = S.layout({ kind: 'code', a: 'sales |>\n  count(region)', b: 'SELECT COUNT(*)', cross: '', langs: ['r', 'sql'] }, measure, 'A.\n\nB.');
const goes = function (langs, said) { return S.layout({ kind: 'code', a: 'x', b: 'y', cross: '', langs: langs }, measure, said).parts.join(' | '); };
check('a board of two languages moves to the second one where he says its name', goes(['excel', 'dax'], 'In Excel it is SUMIFS. In DAX, a measure does it.') === 'In Excel it is SUMIFS. In | DAX, a measure does it.' && goes(['sql', 'r'], 'SQL returns rows, R too.') === 'SQL returns rows, | R too.', [goes(['excel', 'dax'], 'In Excel it is SUMIFS. In DAX, a measure does it.'), goes(['sql', 'r'], 'SQL returns rows, R too.')]);
check('his own empty line comes before the name; without either it moves by the clock', goes(['excel', 'dax'], 'Excel first.\n\nThen this one, DAX.') === 'Excel first. | Then this one, DAX.' && goes(['excel', 'dax'], 'Both do it.') === '');
check('about a slide: its steps, how low it reaches, and the parts of his text', (function () { const a = S.about({ kind: 'points', points: ['a', 'b', 'c'] }, '', measure), b = S.about({ kind: 'code', a: 'x', b: 'y', cross: '', langs: ['excel', 'dax'] }, 'In Excel. In DAX.', measure); return a.steps === 4 && a.foot > 200 && a.foot < 1720 && b.steps === 1 && b.parts.length === 2 && b.wide === true && !a.wide; })());
check('two languages: each column has its own, with its name above the code', two.items.map(function (i) { return i.lang; }).filter(function (l) { return l; }).join() === 'r,sql' && two.items.filter(function (i) { return !i.tokens; }).map(function (i) { return i.lines[0]; }).join() === 'R,SQL'
  && two.items.filter(function (i) { return !i.tokens; }).every(function (i, k) { return i.y + i.h <= two.items.filter(function (q) { return q.tokens; })[k].y + 1; }) && S.insideBoard(two), two.items.map(function (i) { return [i.lines, i.x, i.y]; }));
check('code of his own has no name above it', S.layout({ kind: 'code', a: 'x', b: 'y', cross: '' }, measure, '').items.length === 2);
const ct = S.layout({ kind: 'chart', rows: [{ label: 'a', value: 30, text: '30%' }, { label: 'b', value: 5 }] }, measure);
check('a chart shows a number as he typed it', ct.items.some(function (i) { return i.lines && i.lines[0] === '30%'; }) && ct.texts.join('|') === '|a 30%|b 5', ct.texts);
const lines5 = ['for (i in x)', '  s <- s + i', '=SUM(A1:A3)', 'let a = 1 in a', '', '"\'#//'];
check('the tokens of a line put together are the line, letter for letter, in every language',
  ['r', 'python', 'm', 'excel', 'sql', 'dax', 'js'].every(function (g) { return lines5.every(function (l) { return S.tokens(l, g).map(function (t) { return t.t; }).join('') === l; }); }));
check('the code board\'s columns carry their tokens and one language for A and B', ca.lang === 'r' && cb.lang === 'r' && ca.tokens.length === 2 && ca.tokens[0][0].t === 'for' && ca.tokens[0][0].c === 'kw', [ca.lang, ca.tokens && ca.tokens[0]]);
check('every token colour reads on the board (contrast with its background at least 4.5)', Object.keys(S.CODE_COLORS).every(function (k) { return S.contrast(S.CODE_COLORS[k], S.BG) >= 4.5; }),
  Object.keys(S.CODE_COLORS).map(function (k) { return k + ' ' + S.contrast(S.CODE_COLORS[k], S.BG).toFixed(1); }));
const chart = S.layout({ kind: 'chart', rows: [{ label: 'Polska', value: 38 }, { label: 'Niemcy', value: 84 }, { label: 'Czechy', value: 10.5 }] }, measure);
const bars = chart.items.filter(function (i) { return i.type === 'rect'; });
check('a chart is an empty frame, then one row per step: name, bar, value', chart.steps === 4 && chart.texts.join('|') === '|Polska 38|Niemcy 84|Czechy 10.5' && bars.map(function (b) { return b.step; }).join('') === '123', chart.texts);
check('the largest value has the longest bar and the bars are in proportion', Math.abs(bars[0].w / bars[1].w - 38 / 84) < 0.01 && Math.abs(bars[2].w / bars[1].w - 10.5 / 84) < 0.01, bars.map(function (b) { return b.w; }));
check('a chart\'s bars, names and values stay inside the frame', chart.items.every(function (i) { return S.inside(S.boundsOf(i)); }));
const many = S.layout({ kind: 'chart', rows: Array.from({ length: 11 }, function (_, k) { return { label: 'Wiersz numer ' + k + ' z długą nazwą do zawinięcia na dwie linie', value: k * 7 }; }) }, measure);
check('eleven rows with long names still fit inside the frame', many.steps === 12 && many.items.every(function (i) { return S.inside(S.boundsOf(i)); }), many.items[0].px);
check('a twelfth row is refused (the film shows at most 12 steps)', throws(function () { S.layout({ kind: 'chart', rows: Array.from({ length: 12 }, function (_, k) { return { label: 'r' + k, value: k }; }) }, measure); }));
const dia = S.layout({ kind: 'diagram', edges: [{ from: 'Dane', to: 'Model' }, { from: 'Model', to: 'Wynik' }, { from: 'Wynik', to: 'Dane' }] }, measure);
const boxes = dia.items.filter(function (i) { return i.type === 'rect'; }), arrows = dia.items.filter(function (i) { return i.type === 'arrow'; });
check('a diagram shows the first box, then each arrow with its new box', dia.steps === 4 && dia.texts.join('|') === 'Dane|Model|Wynik|Wynik Dane' && boxes.map(function (b) { return b.step; }).join('') === '012' && arrows.map(function (a) { return a.step; }).join('') === '123', dia.texts);
check('boxes are stacked in the order the names first appear', boxes[0].y < boxes[1].y && boxes[1].y < boxes[2].y);
check('an arrow to the next box goes straight down from one box to the other', arrows[0].pts.length === 2 && arrows[0].pts[0][1] === boxes[0].y + boxes[0].h && arrows[0].pts[1][1] === boxes[1].y, arrows[0].pts);
check('an arrow back past a box goes out on a lane to the right and in again', arrows[2].pts.length === 4 && arrows[2].pts[1][0] > boxes[0].x + boxes[0].w && arrows[2].pts[3][0] === boxes[0].x + boxes[0].w, arrows[2].pts);
check('a diagram\'s boxes, names and arrows stay inside the frame', dia.items.every(function (i) { return S.inside(S.boundsOf(i)); }));
const both = S.layout({ kind: 'diagram', edges: [{ from: 'A', to: 'B' }, { from: 'B', to: 'A' }] }, measure).items.filter(function (i) { return i.type === 'arrow'; });
check('A -> B and B -> A are two arrows side by side, not one on the other', both[0].pts[0][0] !== both[1].pts[0][0], both.map(function (a) { return a.pts; }));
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
  // A phone's pixel ratio (his: about 2.6).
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
      filmMake: function(){ __calls.push('make'); return 'started'; },
      geminiAsk: function(task, input){ __calls.push('gemini ' + task); window.__asked = input;
        var a = window.__next; setTimeout(function(){ window.onGemini({ t: 'done', task: task, answer: JSON.stringify(a) }); }, 50); return 'ok'; }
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
  const r = await js(`(async function(){ var r = await QFSlides.render(${JSON.stringify(slide)});
      var p = []; for (var k = 0; k < r.pngs.length; k++) p.push(await px(r.pngs[k]));
      var last = p[p.length - 1];
      return { engine: r.engine, steps: r.steps, texts: r.texts, bounds: r.bounds, sizes: p.map(function (x) { return x.w + 'x' + x.h; }),
        bright: p.map(function (x) { return x.n; }), box: last.box, step: last.step, bg: last.bg }; })()`);
  check('the slide is drawn with Canvas 2D, and says so', r.engine === 'canvas', r.engine);
  check('manim-web is no longer in the app', !fs.existsSync(path.join(root, 'vendor', 'manim-web')));
  check('the drawing is one 1080x1920 picture per step', r.steps === 4 && r.sizes.every(function (s) { return s === '1080x1920'; }), r.sizes);
  check('the frame is the text card\'s dark blue', Math.abs(r.bg[0] - 0x14) <= 1 && Math.abs(r.bg[1] - 0x20) <= 1 && Math.abs(r.bg[2] - 0x2e) <= 1, r.bg);
  check('step 0 is empty and every step adds text', r.bright[0] === 0 && r.bright[1] > 0 && r.bright[2] > r.bright[1] && r.bright[3] > r.bright[2], r.bright);
  check('every text block\'s measured box is inside the frame\'s margins', r.bounds.every(S.inside), r.bounds);
  check('the drawn text pixels are inside the margins (x 90-990, y 200-1720)', r.box[0] >= 90 && r.box[2] <= 990 && r.box[1] >= 200 && r.box[3] <= 1720, r.box);
  // manim-web's sharpest edge step was 202 of 255 on this slide (c13a748, measured); Canvas 2D's was 205.
  check('the text is sharp (steepest edge step at least 180 of 255)', r.step >= 180, r.step);
  console.log('slides_test: points slide with ' + r.engine + ': edge step ' + r.step + ', text box ' + r.box);
  const kinds = await js(`(async function(){ var o = {};
      var t = await QFSlides.render({kind: 'title', title: 'Screening: 95 percent accurate', subtitle: 'and still mostly wrong'}); var tp = await px(t.pngs[1]);
      var m = await QFSlides.render({kind: 'number', number: '1 in 20', caption: 'positive tests are true'}); var mp = await px(m.pngs[1]);
      var h = await QFSlides.render({kind: 'title', title: new Array(120).join('Zażółć '), subtitle: ''}); var hp = await px(h.pngs[0]);
      return { t: [t.engine, t.steps, tp.box], m: [m.engine, m.steps, mp.box], h: [h.engine, h.steps, hp.box, h.bounds] }; })()`);
  const inBox = function (b) { return b[0] >= 90 && b[2] <= 990 && b[1] >= 200 && b[3] <= 1720; };
  check('a title slide is drawn in two steps inside the margins', kinds.t[0] === 'canvas' && kinds.t[1] === 2 && inBox(kinds.t[2]), kinds.t);
  check('a number slide is drawn in two steps inside the margins', kinds.m[0] === 'canvas' && kinds.m[1] === 2 && inBox(kinds.m[2]), kinds.m);
  check('a title of 120 Polish words is shrunk until its pixels are inside the margins', inBox(kinds.h[2]), kinds.h);

  // ---- 0.19: code A|B, chart, diagram ----
  const three = [
    ['chart', { kind: 'chart', rows: [{ label: 'Polska', value: 38 }, { label: 'Niemcy', value: 84 }, { label: 'Czechy', value: 10.5 }] }],
    ['diagram', { kind: 'diagram', edges: [{ from: 'Dane', to: 'Model' }, { from: 'Model', to: 'Wynik' }, { from: 'Wynik', to: 'Dane' }] }]];
  for (const [name, sl] of three) {
    const q = await js(`(async function(){ var r = await QFSlides.render(${JSON.stringify(sl)}, {said: 'Najpierw pętla. Potem wektor.'});
        var p = []; for (var k = 0; k < r.pngs.length; k++) p.push(await px(r.pngs[k])); var last = p[p.length - 1];
        return { engine: r.engine, steps: r.steps, bright: p.map(function (x) { return x.n; }), box: last.box, png: r.pngs[r.pngs.length - 1] }; })()`);
    if (process.env.QF_SLIDE_PNGS) fs.writeFileSync(path.join(process.env.QF_SLIDE_PNGS, name + '.png'), Buffer.from(q.png.split(',')[1], 'base64'));
    check('a ' + name + ' slide is drawn with Canvas 2D', q.engine === 'canvas', q.engine);
    check('every step of the ' + name + ' slide adds to the picture', q.bright.every(function (b, k) { return k === 0 || b > q.bright[k - 1]; }), q.bright);
    check('the ' + name + ' slide\'s pixels are inside the margins', inBox(q.box), q.box);
    console.log('slides_test: ' + name + ' with ' + q.engine + ', steps ' + q.steps + ', bright ' + q.bright.join(' ') + ', box ' + q.box);
  }

  // 0.30: the code board, 2160x1920, A's pixels in the left column and B's in the right.
  const bd = await js(`(async function(){ var r = await QFSlides.render({kind: 'code', a: 'for (i in x) {\\n  s <- s + i\\n}', b: 'sum(x)', cross: 'potem'}, {said: 'Najpierw pętla. Potem wektor.'});
      var p = await px(r.pngs[0]), L = 0, R = 0, lb = [1e9, 1e9, -1, -1], rb = [1e9, 1e9, -1, -1];
      for (var y = 0; y < p.h; y++) for (var i = 0; i < p.w; i++) if (p.grey[y * p.w + i] > 120) { var b = i < 1080 ? lb : rb; if (i < 1080) L++; else R++;
        b[0] = Math.min(b[0], i); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], i); b[3] = Math.max(b[3], y); }
      if (${JSON.stringify(!!process.env.QF_SLIDE_PNGS)}) window.__board = r.pngs[0];
      return { steps: r.steps, size: p.w + 'x' + p.h, L: L, R: R, lb: lb, rb: rb, columns: r.columns, parts: r.parts }; })()`);
  if (process.env.QF_SLIDE_PNGS) fs.writeFileSync(path.join(process.env.QF_SLIDE_PNGS, 'code.png'), Buffer.from((await js('window.__board')).split(',')[1], 'base64'));
  check('the code board is one 2160x1920 picture', bd.steps === 1 && bd.size === '2160x1920', [bd.steps, bd.size]);
  check('the board has code A drawn in its left column and code B in its right column', bd.L > 0 && bd.R > 0, [bd.L, bd.R]);
  check('the board\'s code pixels are inside each column\'s margins (left x 90-990, right x 1170-2070, y 200-1720)',
    bd.lb[0] >= 90 && bd.lb[2] <= 990 && bd.rb[0] >= 1170 && bd.rb[2] <= 2070 && bd.lb[1] >= 200 && bd.rb[3] <= 1720 && bd.lb[3] <= 1720 && bd.rb[1] >= 200, [bd.lb, bd.rb]);
  check('render gives the board\'s columns and his two parts', bd.columns === true && JSON.stringify(bd.parts) === JSON.stringify(['Najpierw pętla.', 'Potem wektor.']), bd.parts);
  console.log('slides_test: code board, left box ' + bd.lb + ', right box ' + bd.rb);
  // 0.37: the board drawn in token colours: pixels of the keyword, string, number and comment colours, and plain text still in FG.
  const tc = await js(`(async function(){ var r = await QFSlides.render({kind: 'code', a: 'for (i in x)\\n  s <- s + 1 # add', b: 'paste("a")', cross: ''}, {said: 'A.\\n\\nB.'});
      var im = new Image(); await new Promise(function (ok) { im.onload = ok; im.src = r.pngs[0]; });
      var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d'); g.drawImage(im, 0, 0);
      var d = g.getImageData(0, 0, c.width, c.height).data, hex = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); };
      var want = { kw: hex(QFSlides.CODE_COLORS.kw), str: hex(QFSlides.CODE_COLORS.str), num: hex(QFSlides.CODE_COLORS.num), com: hex(QFSlides.CODE_COLORS.com), fg: hex(QFSlides.FG) }, n = {};
      Object.keys(want).forEach(function (k) { n[k] = 0; });
      for (var i = 0; i < d.length; i += 4) Object.keys(want).forEach(function (k) { var w = want[k]; if (Math.abs(d[i] - w[0]) + Math.abs(d[i + 1] - w[1]) + Math.abs(d[i + 2] - w[2]) < 12) n[k]++; });
      return n; })()`);
  check('the board shows keywords, strings, numbers and comments each in its own colour, the rest in the text colour', tc.kw > 50 && tc.str > 50 && tc.num > 20 && tc.com > 50 && tc.fg > 50, tc);
  console.log('slides_test: token colour pixels ' + JSON.stringify(tc));

  // 0.40: a scene slide (☢️ Slides) drawn by the desktop's kit: one picture a step, each step whole, its text the cue word.
  const scn = { kind: 'scene', idea: 'Only 20 of 10 000.', recipe: 'T07', title: '', params: { rows: ['1000 osób', '95%', '950'] }, cues: ['mamy', '95', 'to'], shows: ['', '', ''] };
  const sr = await js(`(async function(){ var r = await QFSlides.render(${JSON.stringify(scn)});
      var counts = [];
      for (var k = 0; k < r.pngs.length; k++) {
        var im = new Image(); await new Promise(function (ok) { im.onload = ok; im.src = r.pngs[k]; });
        var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d'); g.drawImage(im, 0, 0);
        var d = g.getImageData(0, 0, c.width, c.height).data, ink = 0, corner = [d[0], d[1], d[2]];
        for (var i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 300) ink++;
        counts.push({ w: im.width, h: im.height, ink: ink, corner: corner });
      }
      var bad = ''; try { await QFSlides.render(Object.assign({}, ${JSON.stringify(scn)}, { title: new Array(30).join('Długi ') })); } catch (e) { bad = e.message; }
      return { kind: r.kind, steps: r.steps, texts: r.texts, engine: r.engine, counts: counts, bad: bad }; })()`);
  check('a scene slide is one 1080x1920 picture a step on the desktop\'s background, its step texts the cue words', sr.kind === 'scene' && sr.steps === 3 && JSON.stringify(sr.texts) === '["mamy","95","to"]'
    && sr.counts.every(function (c) { return c.w === 1080 && c.h === 1920 && c.corner.join() === '16,20,24'; }), sr);
  check('each step adds to the one before (more light pixels every step)', sr.counts[0].ink > 0 && sr.counts[1].ink > sr.counts[0].ink && sr.counts[2].ink > sr.counts[1].ink, sr.counts.map(function (c) { return c.ink; }));
  check('a scene that breaks the frame rules is not drawn, and the fault is named', /past the side/.test(sr.bad), sr.bad);
  console.log('slides_test: scene T07 light pixels ' + sr.counts.map(function (c) { return c.ink; }).join(' '));

  // 0.41: T08 a formula with its numbers: the formula, then the result in ACCENT (#F2B33D) on its own row.
  const s8 = { kind: 'scene', idea: 'x', recipe: 'T08', title: '', params: { formula: 'LR+ = 0.90 / 0.05', result: '18' }, cues: ['ratio', 'makes'], shows: ['', ''] };
  // 0.63: a picture of the library: no cue words, its steps wait for his own words; and the small picture of the sheet
  const p01 = { kind: 'scene', recipe: 'P01', title: 'Points for a post', params: { rows: [['like', 1], ['emoji', 5], ['comment', 30]].map(function (r) { return { label: r[0], value: r[1], text: String(r[1]) }; }), mark: 2 }, cues: [], shows: [], form: { pic: 'bars', v: {} } };
  const pr = await js(`(async function(){ var said = 'A like is 1 point, an emoji 5, and a comment 30 points.', r = await QFSlides.render(${JSON.stringify(p01)}, { said: said });
    var c = document.createElement('canvas'); c.width = 230; c.height = 306; var n = QFSlides.thumb(c, ${JSON.stringify(p01)}, said), d = c.getContext('2d').getImageData(0, 0, 230, 306).data, gold = 0; for (var i = 0; i < d.length; i += 4) if (d[i] > 220 && d[i + 1] > 150 && d[i + 2] < 90) gold++;
    var code = document.createElement('canvas'); code.width = 400; code.height = 356; QFSlides.thumb(code, { kind: 'code', a: 'sales |>', b: 'SELECT *', cross: '', langs: ['r', 'sql'] }, ''); var e = code.getContext('2d').getImageData(0, 0, 400, 356).data, left = 0, right = 0;
    for (var k = 0; k < e.length; k += 4) if (e[k] > 90) { if (k / 4 % 400 < 200) left++; else right++; }
    return { steps: r.steps, texts: r.texts, engine: r.engine, n: n, gold: gold, left: left, right: right }; })()`);
  check('a picture of the library is drawn one step a bar, its steps\' texts are his own words', pr.steps === 3 && pr.engine === 'kit' && /^A like/.test(pr.texts[0]) && /^emoji 5/.test(pr.texts[1]) && /^comment 30/.test(pr.texts[2]), pr);
  check('the small picture of the sheet is the last step, in its colours', pr.n === 3 && pr.gold > 200, pr);
  check('a small code board shows both columns', pr.left > 20 && pr.right > 20, pr);
  const r8 = await js(`(async function(){ var r = await QFSlides.render(${JSON.stringify(s8)}), out = [];
      for (var k = 0; k < r.pngs.length; k++) {
        var im = new Image(); await new Promise(function (ok) { im.onload = ok; im.src = r.pngs[k]; });
        var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d'); g.drawImage(im, 0, 0);
        var d = g.getImageData(0, 0, c.width, c.height).data, ink = 0, accent = 0;
        for (var i = 0; i < d.length; i += 4) {
          if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) ink++;
          if (Math.abs(d[i] - 242) < 12 && Math.abs(d[i + 1] - 179) < 12 && Math.abs(d[i + 2] - 61) < 12) accent++;
        }
        out.push({ ink: ink, accent: accent });
      }
      return { steps: r.steps, texts: r.texts, px: out }; })()`);
  check('a T08 scene is two pictures: the formula in ink, then the result in ACCENT added under it', r8.steps === 2 && JSON.stringify(r8.texts) === '["ratio","makes"]'
    && r8.px[0].ink > 500 && r8.px[0].accent === 0 && r8.px[1].accent > 500 && r8.px[1].ink >= r8.px[0].ink, r8);
  console.log('slides_test: scene T08 pixels ' + JSON.stringify(r8.px));

  // 0.42: T11 the said answer struck in SICK (#E5534B), then the truth in ACCENT (#F2B33D).
  const s11 = { kind: 'scene', idea: 'x', recipe: 'T11', title: '', params: { said: '9 in 10', saidBy: 'doctors', truth: '1 in 10', truthBy: 'truth' }, cues: ['doctors', 'truth'], shows: ['', ''] };
  const r11 = await js(`(async function(){ var r = await QFSlides.render(${JSON.stringify(s11)}), out = [];
      for (var k = 0; k < r.pngs.length; k++) {
        var im = new Image(); await new Promise(function (ok) { im.onload = ok; im.src = r.pngs[k]; });
        var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d'); g.drawImage(im, 0, 0);
        var d = g.getImageData(0, 0, c.width, c.height).data, sick = 0, accent = 0, leftSick = 0;
        for (var i = 0; i < d.length; i += 4) {
          var x = (i / 4) % c.width;
          if (Math.abs(d[i] - 229) < 12 && Math.abs(d[i + 1] - 83) < 12 && Math.abs(d[i + 2] - 75) < 12) { sick++; if (x < 540) leftSick++; }
          if (Math.abs(d[i] - 242) < 12 && Math.abs(d[i + 1] - 179) < 12 && Math.abs(d[i + 2] - 61) < 12) accent++;
        }
        out.push({ sick: sick, leftSick: leftSick, accent: accent });
      }
      return { steps: r.steps, px: out }; })()`);
  check('a T11 scene is two pictures: the said answer struck through in SICK on the left, then the truth in ACCENT', r11.steps === 2
    && r11.px[0].sick > 300 && r11.px[0].leftSick === r11.px[0].sick && r11.px[0].accent === 0 && r11.px[1].accent > 500 && r11.px[1].sick === r11.px[0].sick, r11);
  console.log('slides_test: scene T11 pixels ' + JSON.stringify(r11.px));

  // 0.43: T12 the dots become figures (the dots not drawn any more), then the people it is about in ACCENT, the grey
  // figures under them gone (a half-opacity figure on the background, not on a grey one).
  const s12 = { kind: 'scene', idea: 'x', recipe: 'T12', title: '', params: { n: 499, k: 1.5, label: '' }, cues: ['matek', 'igła'], shows: ['', ''] };
  const r12 = await js(`(async function(){ var r = await QFSlides.render(${JSON.stringify(s12)}), out = [];
      for (var k = 0; k < r.pngs.length; k++) {
        var im = new Image(); await new Promise(function (ok) { im.onload = ok; im.src = r.pngs[k]; });
        var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d'); g.drawImage(im, 0, 0);
        var d = g.getImageData(0, 0, c.width, c.height).data, grey = 0, accent = 0, half = 0;
        for (var i = 0; i < d.length; i += 4) {
          if (Math.abs(d[i] - 138) < 10 && Math.abs(d[i + 1] - 144) < 10 && Math.abs(d[i + 2] - 151) < 10) grey++;
          if (Math.abs(d[i] - 242) < 12 && Math.abs(d[i + 1] - 179) < 12 && Math.abs(d[i + 2] - 61) < 12) accent++;
          if (Math.abs(d[i] - 129) < 8 && Math.abs(d[i + 1] - 100) < 8 && Math.abs(d[i + 2] - 43) < 8) half++;   // ACCENT at 0.5 on BACKGROUND
        }
        out.push({ grey: grey, accent: accent, half: half });
      }
      return { steps: r.steps, px: out }; })()`);
  check('a T12 scene: the figures, then one whole and one half figure in ACCENT on the background, their grey figures gone', r12.steps === 2
    && r12.px[0].grey > 5000 && r12.px[0].accent === 0 && r12.px[1].accent > 20 && r12.px[1].half > 20 && r12.px[1].grey < r12.px[0].grey, r12);
  console.log('slides_test: scene T12 pixels ' + JSON.stringify(r12.px));

  // 0.44: T10 one event a step: an ACCENT dot more each step, the DIM (#6B7178) line from the second on.
  const s10 = { kind: 'scene', idea: 'x', recipe: 'T10', title: '', params: { times: [12, 15, 17], labels: ['week 12  flagged', 'week 15  needle', 'week 17  result'] }, cues: ['a', 'b', 'c'], shows: ['', '', ''] };
  const r10 = await js(`(async function(){ var r = await QFSlides.render(${JSON.stringify(s10)}), out = [];
      for (var k = 0; k < r.pngs.length; k++) {
        var im = new Image(); await new Promise(function (ok) { im.onload = ok; im.src = r.pngs[k]; });
        var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d'); g.drawImage(im, 0, 0);
        var d = g.getImageData(0, 0, c.width, c.height).data, dim = 0, accent = 0;
        for (var i = 0; i < d.length; i += 4) {
          if (Math.abs(d[i] - 107) < 8 && Math.abs(d[i + 1] - 113) < 8 && Math.abs(d[i + 2] - 120) < 8) dim++;
          if (Math.abs(d[i] - 242) < 12 && Math.abs(d[i + 1] - 179) < 12 && Math.abs(d[i + 2] - 61) < 12) accent++;
        }
        out.push({ dim: dim, accent: accent });
      }
      return { steps: r.steps, px: out }; })()`);
  check('a T10 scene adds one ACCENT dot a step, and the DIM line from the second event on', r10.steps === 3 && r10.px[0].accent > 50 && r10.px[1].accent > r10.px[0].accent && r10.px[2].accent > r10.px[1].accent
    && r10.px[1].dim - r10.px[0].dim > 400 && r10.px[2].dim - r10.px[1].dim > 300, r10);   // step 1's few grey pixels: the label's anti-aliased edges
  console.log('slides_test: scene T10 pixels ' + JSON.stringify(r10.px));

  // ---- the Write screen: drawn when the page saves by itself (0.35; on Save before), saved through the bridge, previewed; removed when the slide goes ----
  const film = { version: 1, id: 'fsl1', title: 'Slajdy', length: 60, rate: 1.47, created: 'x', updated: 'x',
    sections: [{ kind: 'intro', text: 'Dzień dobry.', key: 'intro' }, { kind: 'middle', text: 'Trzy rzeczy.', key: 'sabc' }, { kind: 'outro', text: 'Do widzenia.', key: 'outro' }] };
  await js('sessionStorage.setItem("film.fsl1", ' + JSON.stringify(JSON.stringify(film)) + ')');
  await js('localStorage.setItem("qf.rec.cam.fsl1.sabc", "none")');   // 0.68: voice only by his choice, so the app may pick a slide from his text
  await go('write.html?id=fsl1');
  // 0.63: "Slide 1" opens the pictures over the page (js/screens/pictures.js; pictures_test.js): a shelf, a picture, its blanks.
  const shelf = function (name) { return js('[].filter.call(document.querySelectorAll(".shelves button"),function(b){return b.textContent===' + JSON.stringify(name) + '})[0].click()'); };
  const card = function (name) { return js('(function(){var b=[].filter.call(document.querySelectorAll(".shelves + div button"),function(b){return b.textContent.replace("✓ ","")===' + JSON.stringify(name) + '})[0];b.click();return true})()'); };
  const quiet = function (re) { return js('(function(){var b=[].filter.call(document.querySelectorAll(".quiet button"),function(b){return ' + re + '.test(b.textContent)})[0];return b.textContent})()'); };
  const quietTap = function (re) { return js('[].filter.call(document.querySelectorAll(".quiet button"),function(b){return ' + re + '.test(b.textContent)})[0].click()'); };
  check('the pictures are closed until "Slide 1" is tapped', (await js('document.getElementById("pics").hidden')) === true);
  await tap('Slide 1');
  check('"Slide 1" opens the pictures, the app\'s own choice from his text marked (0.34: one short line is a title)', (await js('document.getElementById("pics").hidden')) === false && (await quiet('/Let the app/')) === '✓ Let the app choose from my textTitle', await quiet('/Let the app/'));
  await shelf('Words'); await card('Points');
  await type('#f-rows-0-0', 'Jeden'); await type('#f-rows-1-0', 'Dwa'); await type('#f-rows-2-0', 'Trzy ąę');
  await sleep(1100);
  for (let i = 0; i < 40 && (await js('__calls.filter(function(c){return /slide\\.json text/.test(c)}).length')) === 0; i++) await sleep(250);
  const calls = await js('__calls');
  check('Save draws the points slide and saves its 4 steps, then slide.json, in the section\'s slide folder',
    JSON.stringify(calls.slice(-5)) === JSON.stringify(['png films/fsl1/sabc/slide/step0.png', 'png films/fsl1/sabc/slide/step1.png', 'png films/fsl1/sabc/slide/step2.png',
      'png films/fsl1/sabc/slide/step3.png', 'json films/fsl1/sabc/slide/slide.json text']), calls);
  const sj = JSON.parse(await js('__files["films/fsl1/sabc/slide/slide.json"]'));
  check('slide.json names the kind, the steps and each step\'s text (his words as typed)', sj.kind === 'points' && sj.steps === 4 && JSON.stringify(sj.texts) === JSON.stringify(['', 'Jeden', 'Dwa', 'Trzy ąę']) && sj.engine === 'canvas', sj);
  check('a step is sent as a PNG data URL', /^data:image\/png;base64,/.test(await js('__files["films/fsl1/sabc/slide/step3.png"]')));
  const before = (await js('__calls')).length;
  await type('#f-rows-2-0', 'Trzy ąę');
  await sleep(1100);
  check('an unchanged slide is not drawn again on the next save', (await js('__calls')).length === before, (await js('__calls')).slice(before));
  await tap('Done');
  check('next to "Slide 1" the row shows the last step small and the picture\'s name', (await js('document.querySelectorAll("#slidethumb-1 img").length')) === 1 && (await js('document.getElementById("slidestat-1").textContent')) === 'Points');
  await tap('Slide 1'); await tap('‹ All pictures'); await quietTap('/Let the app/');
  check('0.34: Auto on the first section\'s one short line picks a title, and says so', (await js('document.getElementById("slidestat-1").textContent')) === 'Title' && /^Slide 1 is left to the app: Title\./.test(await js('document.getElementById("toast").textContent')), [await js('document.getElementById("slidestat-1").textContent'), await js('document.getElementById("toast").textContent')]);
  await type('#sec-1', 'To jest jedno zwykłe zdanie bez żadnej liczby w środku.');
  await tap('Slide 1');
  check('Auto on one sentence with no number says the film shows no picture', (await js('document.getElementById("slidestat-1").textContent')) === 'No slide' && (await quiet('/Let the app/')) === '✓ Let the app choose from my textno picture', await quiet('/Let the app/'));
  await tap('‹ Back');
  await type('#sec-1', 'Pierwsza rzecz.\nDruga rzecz.');
  await tap('Slide 1');
  check('Auto on two lines of his text picks points, and says so', (await js('document.getElementById("slidestat-1").textContent')) === 'Points' && (await quiet('/Let the app/')) === '✓ Let the app choose from my textPoints', await quiet('/Let the app/'));
  await tap('‹ Back');
  await js('__calls.length = 0');
  await sleep(1100);
  for (let i = 0; i < 40 && (await js('__calls.filter(function(c){return /slide\\.json text/.test(c)}).length')) === 0; i++) await sleep(250);
  const sa = JSON.parse(await js('__files["films/fsl1/sabc/slide/slide.json"]'));
  check('Save draws the picked points slide from his two lines, word for word', sa.kind === 'points' && JSON.stringify(sa.texts) === JSON.stringify(['', 'Pierwsza rzecz.', 'Druga rzecz.']), sa);
  await tap('Slide 1'); await quietTap('/No picture/');
  await sleep(1100);
  await sleep(800);
  check('"No picture, only my words" removes the slide on Save (the film shows the text card)', (await js('__calls')).slice(-1)[0] === 'json films/fsl1/sabc/slide/slide.json empty', (await js('__calls')).slice(-2));
  await tap('Slide 1'); await shelf('Numbers'); await card('One number');
  await type('#f-number', '95%'); await tap('Done');
  await js('__calls.length = 0');
  await tap('Make film');
  for (let i = 0; i < 40 && (await js('__calls.indexOf("make")')) < 0; i++) await sleep(250);
  const mk = await js('__calls');
  check('Make film draws and saves the slide before the film is made', mk.indexOf('make') > 0 && mk.indexOf('json films/fsl1/sabc/slide/slide.json text') >= 0 && mk.indexOf('json films/fsl1/sabc/slide/slide.json text') < mk.indexOf('make'), mk);

  // ---- 0.20: ☢️ Code — Gemini fills A, B and the cross word from the section's text; he accepts or rejects ----
  const film2 = { version: 1, id: 'fsl2', title: 'Kod', length: 60, rate: 1.47, created: 'x', updated: 'x',
    sections: [{ kind: 'intro', text: 'Dzień dobry.', key: 'intro' }, { kind: 'middle', text: 'Najpierw pętla. Potem wektor.', key: 'scod' }, { kind: 'outro', text: 'Do widzenia.', key: 'outro' }] };
  await js('sessionStorage.setItem("film.fsl2", ' + JSON.stringify(JSON.stringify(film2)) + ')');
  await go('write.html?id=fsl2');
  await tap('Slide 1'); await shelf('Code'); await card('Your own code');
  await type('#f-a', 'moja pętla');
  await js('window.__next = {changed: [{where: "A", what: "changed", was: "moja pętla", why: "a loop needs its body"}], a: "for (i in x) {\\n  s <- s + i\\n}", b: "sum(x)", cross: "Potem"}');
  await tap('☢️ Code 1');
  await sleep(300);
  check('☢️ Code asks Gemini the columns task once', JSON.stringify((await js('__calls')).filter(function (c) { return /^gemini/.test(c); })) === '["gemini columns"]', await js('__calls'));
  const asked = await js('window.__asked');
  check('the request carries his section text word for word, and the code he already typed', asked.indexOf('Najpierw pętla. Potem wektor.') >= 0 && asked.indexOf('moja pętla') >= 0, asked);
  check('the request asks for lines of at most 18 characters and a cross word from his text', /18 characters/.test(asked) && /cross_word/.test(asked), asked);
  check('before Accept his Code A is as he typed it', (await js('document.getElementById("f-a").value')) === 'moja pętla');
  check('the answer shows the new A, B, cross word and what Gemini changed', /for \(i in x\)/.test(await js('document.getElementById("codeai-1").textContent')) && /a loop needs its body/.test(await js('document.getElementById("codeai-1").textContent')), await js('document.getElementById("codeai-1").textContent'));
  await js('__calls.length = 0');
  await tap('Accept code 1');
  const code3 = function () { return js('["a","b","cross"].map(function(k){return document.getElementById("f-"+k).value}).join("|")'); };
  check('Accept puts A, B and the cross word in their blanks', (await code3()) === 'for (i in x) {\n  s <- s + i\n}|sum(x)|Potem', await code3());
  check('and says that the view moves on his cross words', /^The view moves to the second code when you say "Potem wektor\."\.$/.test(await js('document.querySelector(".picnote").textContent')), await js('document.querySelector(".picnote").textContent'));
  check('Accept leaves his section text untouched and the film is saved by itself ("Saving…")', (await js('document.getElementById("sec-1").value')) === 'Najpierw pętla. Potem wektor.' && (await js('document.getElementById("status").textContent')) === 'Saving…');
  await js('window.__next = {changed: [], a: "a_very_long_line_of_code(x)", b: "sum(x)", cross: "Then"}');
  await tap('☢️ Code 1');
  await sleep(300);
  const bad = await js('document.getElementById("codeai-1").textContent');
  check('a line over 18 characters and a cross word not in his text are named under the answer', /Code A line 1 has 27 characters \(most 18\)/.test(bad) && /The word "Then" is not in your text/.test(bad), bad);
  check('such an answer cannot be accepted', (await js('(function(){var b=[].slice.call(document.querySelectorAll("button")).filter(function(x){return x.textContent==="Accept code 1"})[0];return !!b&&b.disabled})()')) === true);
  await tap('Reject code 1');
  check('Reject keeps A, B and the cross word as they were and clears the answer', (await code3()) === 'for (i in x) {\n  s <- s + i\n}|sum(x)|Potem' && (await js('document.getElementById("codeai-1").textContent')) === '');
  await sleep(1100);
  for (let i = 0; i < 40 && (await js('__calls.filter(function(c){return /scod\\/slide\\/slide\\.json text/.test(c)}).length')) === 0; i++) await sleep(250);
  const cj = JSON.parse(await js('__files["films/fsl2/scod/slide/slide.json"] || "{}"'));
  check('Save writes the code slide as one board and slide.json with its columns and his two parts',
    JSON.stringify((await js('__calls')).filter(function (c) { return /^(png|json) /.test(c); })) === JSON.stringify(['png films/fsl2/scod/slide/step0.png', 'json films/fsl2/scod/slide/slide.json text'])
    && cj.kind === 'code' && cj.steps === 1 && cj.columns === true && JSON.stringify(cj.parts) === JSON.stringify(['Najpierw pętla.', 'Potem wektor.']), [await js('__calls'), cj]);
  // 0.63: he need not wait for Gemini: the answer finds him wherever he is on the page
  await tap('Done');
  await tap('Slide 1');
  await js('window.__late = window.Android.geminiAsk; window.Android.geminiAsk = function(){ return "asking"; }');
  await tap('☢️ Code 1'); await tap('Done');
  await js('window.onGemini({t:"done",task:"columns",by:"Answered by gemini-3.5-flash.",answer:JSON.stringify({changed:[],a:"x <- 1",b:"y <- 2",cross:"Potem"})})'); await sleep(60);
  check('an answer that comes when he has left the code says so on the page', /^☢️ Code for slide 1 is here\./.test(await js('document.getElementById("toast").textContent')), await js('document.getElementById("toast").textContent'));
  await tap('See it'); await sleep(60);
  check('and "See it" shows it beside his code, which is as he left it', /x <- 1/.test(await js('document.getElementById("codeai-1").textContent')) && (await code3()) === 'for (i in x) {\n  s <- s + i\n}|sum(x)|Potem', await js('document.getElementById("codeai-1").textContent'));
  await tap('Reject code 1'); await tap('☢️ Code 1'); await tap('Done');
  await js('window.onGemini({t:"error",task:"columns",message:"No internet."})'); await sleep(60);
  check('an error that comes then is told, and nothing waits', (await js('document.getElementById("toast").textContent')) === '☢️ Code for slide 1: No internet.', await js('document.getElementById("toast").textContent'));

  ws.close(); proc.kill(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log('slides_test: ' + (checks - fails) + ' of ' + checks + ' checks passed');
  process.exit(fails ? 1 : 0);
}
main().catch(function (e) { console.log('slides_test crashed: ' + e.stack); process.exit(1); });
