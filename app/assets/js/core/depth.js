// 0.23, 2.5D: the depth of a section's photo, made once on the phone before the film is made, kept as
// films/<film>/<key>/depth.png (grey, 0 black far .. 255 white near) for Maker.java to read the photo through
// (Parallax.java, the desktop's render.parallax_maps).
// The model is Depth Anything V2 Small, int8 (Apache-2.0), downloaded once by Java (Android.download) and read by the page
// at files/<name>. Measured on his phone (2026-12-07): onnxruntime-web wasm, 1 thread, ~8.8 s a photo, maps correct;
// webgpu was faster but its maps were black or noise, so it is not used.
// The numbers are the desktop's (film/ffilm/depth.py): short side 518, sides a multiple of 14, ImageNet mean/std,
// stretched 0..1 per photo, softened by DEPTH_BLUR of the width.
// Plain script (window.QFDepth; node: require). make() needs a browser; the rest is pure.
(function (root) {
  'use strict';

  var MODEL = { name: 'depth-small-int8.onnx', bytes: 27258801,
    url: 'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx',
    sha: 'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d' };
  var SHORT_SIDE = 518, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
  var DEPTH_BLUR = 0.012;

  function inputSize(w, h) {
    var s = SHORT_SIDE / Math.min(w, h);
    return { w: Math.max(14, Math.round(w * s / 14) * 14), h: Math.max(14, Math.round(h * s / 14) * 14) };
  }

  // RGBA pixels (canvas getImageData) -> Float32 NCHW, ImageNet-normalised.
  function toInput(rgba, w, h) {
    var n = w * h, x = new Float32Array(3 * n);
    for (var i = 0; i < n; i++)
      for (var c = 0; c < 3; c++) x[c * n + i] = (rgba[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    return x;
  }

  // The raw output is broken when it holds NaN or Infinity or has no spread (it draws as one flat grey).
  function broken(d) {
    var lo = Infinity, hi = -Infinity;
    for (var i = 0; i < d.length; i++) {
      var v = d[i];
      if (!isFinite(v)) return true;
      if (v < lo) lo = v; if (v > hi) hi = v;
    }
    return !(hi - lo > 1e-6);
  }

  // cv2.GaussianBlur(d, (0,0), sigma) on float32: kernel round(8 sigma + 1) | 1, border reflect-101.
  function gaussian(d, w, h, sigma) {
    var k = (Math.round(sigma * 8 + 1)) | 1, c = (k - 1) / 2, ker = new Float32Array(k), sum = 0, i, x, y, a;
    for (i = 0; i < k; i++) { ker[i] = Math.exp(-((i - c) * (i - c)) / (2 * sigma * sigma)); sum += ker[i]; }
    for (i = 0; i < k; i++) ker[i] /= sum;
    function refl(j, n) { if (n === 1) return 0; while (j < 0 || j >= n) j = j < 0 ? -j : 2 * n - 2 - j; return j; }
    var tmp = new Float32Array(d.length), out = new Float32Array(d.length);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      a = 0; for (i = 0; i < k; i++) a += ker[i] * d[y * w + refl(x + i - c, w)];
      tmp[y * w + x] = a;
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      a = 0; for (i = 0; i < k; i++) a += ker[i] * tmp[refl(y + i - c, h) * w + x];
      out[y * w + x] = Math.min(1, Math.max(0, a));
    }
    return out;
  }

  // depth.py normalise: the model's relative inverse depth (bigger is nearer) -> 0 far .. 1 near, softened.
  // blur: the softening as a fraction of the width (DEPTH_BLUR when left out, 0 = none).
  function normalise(data, w, h, blur) {
    var lo = Infinity, hi = -Infinity, i, out = new Float32Array(data.length);
    for (i = 0; i < data.length; i++) { if (data[i] < lo) lo = data[i]; if (data[i] > hi) hi = data[i]; }
    if (hi - lo > 1e-6) for (i = 0; i < data.length; i++) out[i] = (data[i] - lo) / (hi - lo);
    var b = blur === undefined ? DEPTH_BLUR : blur;
    return b > 0 ? gaussian(out, w, h, Math.max(0.5, w * b)) : out;
  }

  function toGrey(map) {
    var px = new Uint8ClampedArray(map.length * 4);
    for (var i = 0; i < map.length; i++) {
      var v = Math.round(map[i] * 255);
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; px[i * 4 + 3] = 255;
    }
    return px;
  }

  // ---- in the browser ----
  var session = null;
  function ortModule() {
    var u = new URL('vendor/onnxruntime-web/', document.baseURI).href;
    return import(u + 'ort.all.min.mjs').then(function (ort) {
      ort.env.wasm.numThreads = 1;          // the WebView is not cross-origin isolated (measured): one thread
      ort.env.wasm.wasmPaths = u;
      return ort;
    });
  }
  function getSession(modelUrl) {
    if (session) return session;
    session = ortModule().then(function (ort) {
      return fetch(modelUrl, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('the depth model cannot be read (HTTP ' + r.status + ')');
        return r.arrayBuffer();
      }).then(function (buf) {
        return ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'] });
      }).then(function (s) { return { ort: ort, s: s }; });
    });
    session.catch(function () { session = null; });
    return session;
  }
  function loadImage(url) {
    return new Promise(function (ok, bad) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { bad(new Error('the photo cannot be read')); };
      im.src = url;
    });
  }

  // The depth map of the photo at photoUrl, as a PNG data URL at the model's size: {png, w, h, ms}.
  function make(photoUrl, modelUrl) {
    var t0 = Date.now();
    return Promise.all([loadImage(photoUrl), getSession(modelUrl)]).then(function (got) {
      var im = got[0], ort = got[1].ort, s = got[1].s, sz = inputSize(im.naturalWidth, im.naturalHeight);
      var c = document.createElement('canvas'); c.width = sz.w; c.height = sz.h;
      var g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(im, 0, 0, sz.w, sz.h);
      var x = toInput(g.getImageData(0, 0, sz.w, sz.h).data, sz.w, sz.h), feeds = {};
      feeds[s.inputNames[0]] = new ort.Tensor('float32', x, [1, 3, sz.h, sz.w]);
      return s.run(feeds).then(function (out) {
        var t = out[s.outputNames[0]], dims = t.dims, oh = dims[dims.length - 2], ow = dims[dims.length - 1];
        if (broken(t.data)) throw new Error('the depth map came out broken');
        var map = normalise(t.data, ow, oh);
        var o = document.createElement('canvas'); o.width = ow; o.height = oh;
        o.getContext('2d').putImageData(new ImageData(toGrey(map), ow, oh), 0, 0);
        return { png: o.toDataURL('image/png'), w: ow, h: oh, ms: Date.now() - t0 };
      });
    });
  }

  var api = { MODEL: MODEL, SHORT_SIDE: SHORT_SIDE, DEPTH_BLUR: DEPTH_BLUR, inputSize: inputSize, toInput: toInput, broken: broken,
    gaussian: gaussian, normalise: normalise, toGrey: toGrey, make: make };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFDepth = api;
})(typeof window !== 'undefined' ? window : this);
