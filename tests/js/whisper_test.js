// PC tests for app/assets/js/core/whisper.js (0.29, Whisper step 0): the parts that need no browser and no model.
// The model itself was run on the PC in headless Chromium on onnxruntime-web 1.31.1 (docs/OPEN.md, 2026-12-17).
// Plain node: node tests/js/whisper_test.js
'use strict';
var assert = require('assert');
var path = require('path');
var W = require(path.join(__dirname, '../../app/assets/js/core/whisper.js'));

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; console.log('FAIL ' + name + ': ' + (e && e.message)); }
}
function near(a, b, tol, what) { assert.ok(Math.abs(a - b) <= tol, (what || '') + ' ' + a + ' vs ' + b); }

test('the phone downloads Whisper tiny (43.3 MB) and base (79.4 MB) with the tokenizer, int8, from onnx-community with their SHA-256', function () {
  var sum = function (m) { return W.MODELS[m].files.reduce(function (a, f) { return a + f.bytes; }, 0); };
  assert.strictEqual(sum('tiny'), 10097096 + 30730264 + 2480466);
  assert.strictEqual(sum('base'), 23159150 + 53712708 + 2480466);
  Object.keys(W.MODELS).forEach(function (m) {
    W.MODELS[m].files.forEach(function (f) {
      assert.ok(/^https:\/\/huggingface\.co\/onnx-community\/whisper-(tiny|base)_timestamped\/resolve\/main\//.test(f.url), f.url);
      assert.ok(/^[0-9a-f]{64}$/.test(f.sha), f.name);
    });
  });
  assert.strictEqual(W.MODELS.base.files[0].sha, '152da96dd8ff3f28f3fadabc2e8960405a277846453ff94ed411fe935a72917f');
});
test('the word times come from the alignment heads of each model\'s generation_config.json', function () {
  assert.deepStrictEqual(W.MODELS.tiny.heads, [[2, 2], [3, 0], [3, 2], [3, 3], [3, 4], [3, 5]]);
  assert.strictEqual(W.MODELS.base.heads.length, 8);
});
test('the decoder starts English, transcribe, without timestamp tokens', function () {
  assert.deepStrictEqual(W.PROMPT, [50258, 50259, 50359, 50363]);
});
test('the 400-point FFT equals a plain DFT', function () {
  var n = 400, re = new Float64Array(n), im = new Float64Array(n), oR = new Float64Array(n), oI = new Float64Array(n);
  for (var i = 0; i < n; i++) re[i] = Math.sin(i * 0.37) + 0.3 * Math.cos(i * 1.9) + (i % 7) / 10;
  W.fft(re, im, n, 1, 0, oR, oI, 0);
  [0, 1, 13, 57, 200, 333].forEach(function (k) {
    var sr = 0, si = 0;
    for (var j = 0; j < n; j++) { sr += re[j] * Math.cos(-2 * Math.PI * j * k / n); si += re[j] * Math.sin(-2 * Math.PI * j * k / n); }
    near(oR[k], sr, 1e-8, 're ' + k); near(oI[k], si, 1e-8, 'im ' + k);
  });
});
test('the mel filters are the slaney ones of WhisperFeatureExtractor (peaks measured with numpy)', function () {
  var F = W.melFilters();
  assert.strictEqual(F.length, 80); assert.strictEqual(F[0].length, 201);
  [[0, 1, 0.024863], [10, 10, 0.019908], [40, 43, 0.014736], [79, 192, 0.003165]].forEach(function (c) {
    var row = F[c[0]], at = 0; for (var k = 1; k < row.length; k++) if (row[k] > row[at]) at = k;
    assert.strictEqual(at, c[1], 'peak of filter ' + c[0]); near(row[at], c[2], 1e-6, 'height of filter ' + c[0]);
  });
});
test('silence gives the floor everywhere, 3000 frames of 80 bins', function () {
  var m = W.logMel(new Float32Array(16000));
  assert.strictEqual(m.length, 80 * 3000);
  assert.ok(Array.prototype.every.call(m, function (v) { return Math.abs(v - (-1.5)) < 1e-6; }));
});
test('a 1 kHz tone is loudest in the mel band around 1 kHz', function () {
  var x = new Float32Array(16000); for (var i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin(2 * Math.PI * 1000 * i / 16000);
  var m = W.logMel(x), f = 50, best = 0;
  for (var b = 1; b < 80; b++) if (m[b * 3000 + f] > m[best * 3000 + f]) best = b;
  var F = W.melFilters(), peak = 0; for (var k = 1; k < 201; k++) if (F[best][k] > F[best][peak]) peak = k;
  near(peak * 40, 1000, 80, 'centre of the loudest band (Hz)');
});
test('byte-level BPE merges by rank and decodes back to the same text, letters with Polish marks too', function () {
  var tk = W.tokenizer({ vocab: { 'Ġ': 0, 'c': 1, 'a': 2, 't': 3, 'ca': 4, 'cat': 5, 'Ġcat': 6, 'Å': 7, '¼': 8, 'Å¼': 9, 'Ġ!': 10, '!': 11 },
    merges: ['c a', 'ca t', 'Ġ cat', 'Å ¼'] });
  assert.deepStrictEqual(tk.encode(' cat'), [6]);
  assert.deepStrictEqual(tk.encode('cat ż'), [5, 0, 9]);
  assert.strictEqual(tk.decode(tk.encode(' cat cat ż')), ' cat cat ż');
});
test('DTW walks the cheapest path from the first cell to the last', function () {
  // 3 tokens x 6 frames, cheap where token t sits on frames 2t, 2t+1
  var N = 3, M = 6, c = new Float32Array(N * M).fill(1);
  for (var t = 0; t < N; t++) { c[t * M + 2 * t] = 0; c[t * M + 2 * t + 1] = 0; }
  var p = W.dtw(c, N, M);
  assert.deepStrictEqual(p.i, [0, 0, 1, 1, 2, 2]); assert.deepStrictEqual(p.j, [0, 1, 2, 3, 4, 5]);
});
test('a word is the tokens from one that starts with a space to the next; the end token stands alone', function () {
  var text = { 1: ' Nine', 2: 'ty', 3: '-', 4: 'five', 5: ' per', 6: 'cent' };
  var r = W.wordsOf([1, 2, 3, 4, 5, 6, W.EOT], function (ids) { return text[ids[0]]; });
  assert.deepStrictEqual(r.words, [' Ninety-five', ' percent', '']);
  assert.deepStrictEqual(r.groups.map(function (g) { return g.length; }), [4, 2, 1]);
});
test('each word after the first starts where the attention moves onto it (50 frames a second)', function () {
  // prompt 4 + text 3 + EOT = 8 rows, 100 frames (2 s). A row looks at the sound of the NEXT token (the decoder predicts
  // it), so the no-timestamps row (3) looks at "one", frames 10-29; row 4 at "two" 30-49; row 5 at "three" 50-69.
  var rows = 8, att = new Float32Array(rows * 1500), text = { 11: ' one', 12: ' two', 13: ' three' };
  for (var r = 0; r < rows; r++) for (var f = 0; f < 100; f++) {
    var k = r - 3, on = k >= 0 && k < 3 ? (f >= 20 * k + 10 && f < 20 * k + 30) : (k === 3 ? f >= 70 : f < 10);
    att[r * 1500 + f] = on ? 1 : 0.01;
  }
  var ws = W.wordTimes([att, att], rows, [11, 12, 13], 200, function (ids) { return text[ids[0]]; });
  assert.deepStrictEqual(ws.map(function (w) { return w.w; }), ['one', 'two', 'three']);
  // The path starts at frame 0, so the first word starts at the window's start, as in openai and faster-whisper; the
  // silence before it is taken off later by snapping to pauses (the desktop's voice.snap_to_pauses).
  assert.strictEqual(ws[0].s, 0);
  near(ws[0].e, 0.6, 0.06, 'one ends'); near(ws[1].s, 0.6, 0.06, 'two'); near(ws[2].s, 1.0, 0.06, 'three');
  assert.ok(ws[0].e <= ws[1].s + 1e-9 && ws[1].e <= ws[2].s + 1e-9);
});
test('a take over 30 s is cut into windows at the quietest 100 ms between 20 and 30 s', function () {
  var x = new Float32Array(70 * 16000);
  for (var i = 0; i < x.length; i++) x[i] = 0.3 * Math.sin(i * 0.05);
  for (i = 25 * 16000; i < 25.3 * 16000; i++) x[i] = 0;               // a pause at 25.0-25.3 s
  var w = W.windows(x);
  assert.strictEqual(w[0].start, 0);
  near(w[0].end / 16000, 25.15, 0.15, 'first cut');
  assert.strictEqual(w[1].start, w[0].end);
  assert.ok(w.every(function (v) { return v.end - v.start <= 30 * 16000; }));
  assert.strictEqual(w[w.length - 1].end, x.length);
  assert.deepStrictEqual(W.windows(new Float32Array(10 * 16000)), [{ start: 0, end: 160000 }]);
});

console.log('whisper_test: ' + pass + ' passed, ' + fail + ' failed');
if (fail > 0) process.exit(1);
