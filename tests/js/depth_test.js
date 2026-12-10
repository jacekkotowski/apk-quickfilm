// PC tests for app/assets/js/core/depth.js (0.23, 2.5D): the parts that need no browser. Plain node: node tests/js/depth_test.js
'use strict';
var assert = require('assert');
var path = require('path');
var D = require(path.join(__dirname, '../../app/assets/js/core/depth.js'));

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; console.log('FAIL ' + name + ': ' + (e && e.message)); }
}

test('the phone downloads the int8 Depth Anything V2 Small measured on his phone (27,258,801 B, its SHA-256)', function () {
  assert.strictEqual(D.MODEL.bytes, 27258801);
  assert.strictEqual(D.MODEL.sha, 'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d');
  assert.strictEqual(D.MODEL.url, 'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx');
});
test('the model sees the photo with its short side 518 and both sides a multiple of 14 (depth.py model_blob)', function () {
  assert.deepStrictEqual(D.inputSize(1350, 2400), { w: 518, h: 924 });
  assert.deepStrictEqual(D.inputSize(2400, 1350), { w: 924, h: 518 });
  var s = D.inputSize(1000, 1000); assert.strictEqual(s.w % 14, 0); assert.strictEqual(s.h % 14, 0);
});
test('the input is RGB, ImageNet-normalised, channel by channel (NCHW)', function () {
  var rgba = new Uint8ClampedArray([255, 0, 128, 255, 0, 255, 0, 255]);   // two pixels
  var x = D.toInput(rgba, 2, 1);
  assert.strictEqual(x.length, 6);
  assert.ok(Math.abs(x[0] - (1 - 0.485) / 0.229) < 1e-5);                 // R of pixel 0
  assert.ok(Math.abs(x[1] - (0 - 0.485) / 0.229) < 1e-5);                 // R of pixel 1
  assert.ok(Math.abs(x[3] - (1 - 0.456) / 0.224) < 1e-5);                 // G of pixel 1
  assert.ok(Math.abs(x[4] - (128 / 255 - 0.406) / 0.225) < 1e-5);         // B of pixel 0
});
test('the depth is stretched to 0 far .. 1 near', function () {
  var d = D.normalise(new Float32Array([2, 4, 6, 8]), 4, 1, 0);
  assert.ok(Math.abs(d[0]) < 1e-6 && Math.abs(d[3] - 1) < 1e-6 && Math.abs(d[1] - 1 / 3) < 1e-6);
});
test('a map with no spread becomes all far, not NaN', function () {
  var d = D.normalise(new Float32Array([5, 5, 5, 5]), 2, 2);
  assert.ok(Array.prototype.every.call(d, function (v) { return v === 0; }));
});
test('a map with NaN or Infinity is broken', function () {
  assert.strictEqual(D.broken(new Float32Array([1, NaN, 2])), true);
  assert.strictEqual(D.broken(new Float32Array([1, Infinity, 2])), true);
  assert.strictEqual(D.broken(new Float32Array([3, 3, 3])), true);
  assert.strictEqual(D.broken(new Float32Array([1, 2, 3])), false);
});
test('the map is softened by 0.012 of its width so near and far stretch rather than tear (depth.py DEPTH_BLUR)', function () {
  assert.strictEqual(D.DEPTH_BLUR, 0.012);
  var w = 200, h = 20, raw = new Float32Array(w * h);
  for (var y = 0; y < h; y++) for (var x = 100; x < w; x++) raw[y * w + x] = 1;   // a hard edge at x 100
  var d = D.normalise(raw, w, h);
  var r = 10 * w + 100, l = 10 * w + 99;
  assert.ok(d[l] > 0.1 && d[l] < 0.5 && d[r] > 0.5 && d[r] < 0.9, d[l] + ' ' + d[r]);
  assert.ok(d[10 * w + 10] < 1e-3 && d[10 * w + 190] > 0.999);
});
test('the map is kept as grey pixels, 0 black far .. 255 white near', function () {
  var px = D.toGrey(new Float32Array([0, 0.5, 1]));
  assert.deepStrictEqual(Array.prototype.slice.call(px), [0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255]);
});

console.log('depth_test: ' + pass + ' passed, ' + fail + ' failed');
if (fail > 0) process.exit(1);
