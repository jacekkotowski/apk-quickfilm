// 0.70: the room taken out from under his words by DeepFilterNet3 (Rikorose/DeepFilterNet, MIT or Apache-2.0; the three
// networks of models/DeepFilterNet3_onnx.tar.gz, unchanged, in vendor/deepfilternet3), before the film is made, once a take.
// The networks run in onnxruntime-web (wasm, 1 thread, as depth.js); the arithmetic around them is libDF's (lib.rs, tract.rs):
// 48 kHz, 20 ms Vorbis windows every 10 ms, 32 ERB bands, the first 96 bins filtered over 5 frames, 2 frames looked ahead.
// Its thresholds that skip a stage by the estimated noise are left out, as in its Python version.
// His consonants (his ask): a part of the sound as it was is always kept, LIMIT_DB under it (the filter's own "attenuation
// limit"), so nothing he says can vanish and the room is lowered, not cut out.
// Plain script (window.QFClean; node: require). run() needs a browser; the rest is pure.
(function (root) {
  'use strict';
  var FS = 48000, N = 960, HOP = 480, BINS = 481, ERB = 32, DF = 96, ORDER = 5, AHEAD = 2, ALPHA = 0.99;
  var LIMIT_DB = 24;
  // A long take goes through in pieces: CORE frames kept, WARM frames before them only heard (the networks remember the past).
  var CORE = 600, WARM = 300;

  // ---- a complex FFT for any length made of 2, 3 and 5 (960 = 2^6 x 15), tables made once ----
  function plan(n) {
    var fs = [], m = n; [4, 2, 3, 5].forEach(function (f) { while (m % f === 0) { fs.push(f); m /= f; } });
    var c = new Float64Array(n), s = new Float64Array(n);
    for (var i = 0; i < n; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); }
    return { n: n, f: fs, c: c, s: s, tr: new Float64Array(5), ti: new Float64Array(5) };
  }
  function fft(p, xr, xi, yr, yi) {
    function go(k, n, xo, xs, yo) {
      if (n === 1) { yr[yo] = xr[xo]; yi[yo] = xi[xo]; return; }
      var r = p.f[k], m = n / r, j, q, u, step = p.n / n;
      for (q = 0; q < r; q++) go(k + 1, m, xo + q * xs, xs * r, yo + q * m);
      var tr = p.tr, ti = p.ti;
      for (j = 0; j < m; j++) {
        for (q = 0; q < r; q++) {
          var w = q * j * step, a = yr[yo + q * m + j], b = yi[yo + q * m + j];
          tr[q] = a * p.c[w] - b * p.s[w]; ti[q] = a * p.s[w] + b * p.c[w];
        }
        for (u = 0; u < r; u++) {
          var sr = 0, si = 0;
          for (q = 0; q < r; q++) { var v = (q * u % r) * (p.n / r); sr += tr[q] * p.c[v] - ti[q] * p.s[v]; si += tr[q] * p.s[v] + ti[q] * p.c[v]; }
          yr[yo + u * m + j] = sr; yi[yo + u * m + j] = si;
        }
      }
    }
    go(0, p.n, 0, 1, 0);
  }

  var WINDOW = new Float64Array(N);
  for (var wi = 0; wi < N; wi++) { var ws = Math.sin(0.5 * Math.PI * (wi + 0.5) / (N / 2)); WINDOW[wi] = Math.sin(0.5 * Math.PI * ws * ws); }

  // How many FFT bins each ERB band holds (lib.rs erb_fb, at least 2 a band).
  function erbWidths() {
    function toErb(f) { return 9.265 * Math.log1p(f / (24.7 * 9.265)); }
    function toHz(e) { return 24.7 * 9.265 * (Math.exp(e / 9.265) - 1); }
    var step = toErb(FS / 2) / ERB, out = [], prev = 0, over = 0, sum = 0;
    for (var i = 1; i <= ERB; i++) {
      var fb = Math.round(toHz(i * step) / (FS / N)), n = fb - prev - over;
      if (n < 2) { over = 2 - n; n = 2; } else over = 0;
      out.push(n); prev = fb;
    }
    out[ERB - 1]++;
    out.forEach(function (n) { sum += n; });
    out[ERB - 1] -= sum - BINS;
    return out;
  }
  var BANDS = erbWidths();

  // The spectrum of x (-1..1): frame t covers the samples (t - 1) x HOP .. (t + 1) x HOP. {re, im, T}, rows of BINS.
  function analyse(x, T) {
    var p = plan(N), re = new Float32Array(T * BINS), im = new Float32Array(T * BINS), k = 2 * HOP / (N * N);
    var a = new Float64Array(N), z = new Float64Array(N), yr = new Float64Array(N), yi = new Float64Array(N);
    for (var t = 0; t < T; t++) {
      for (var i = 0; i < N; i++) { var at = (t - 1) * HOP + i; a[i] = at >= 0 && at < x.length ? x[at] * WINDOW[i] : 0; }
      fft(p, a, z, yr, yi);
      for (i = 0; i < BINS; i++) { re[t * BINS + i] = yr[i] * k; im[t * BINS + i] = yi[i] * k; }
    }
    return { re: re, im: im, T: T };
  }
  // Back to samples, in step with the x that analyse was given.
  function build(s, length) {
    var p = plan(N), out = new Float32Array(length);
    var a = new Float64Array(N), b = new Float64Array(N), yr = new Float64Array(N), yi = new Float64Array(N);
    for (var t = 0; t < s.T; t++) {
      for (var i = 0; i < BINS; i++) { a[i] = s.re[t * BINS + i]; b[i] = -s.im[t * BINS + i]; }   // conjugate in, real out
      b[0] = 0; b[N / 2] = 0;
      for (i = BINS; i < N; i++) { a[i] = a[N - i]; b[i] = -b[N - i]; }
      fft(p, a, b, yr, yi);
      for (i = 0; i < N; i++) { var at = (t - 1) * HOP + i; if (at >= 0 && at < length) out[at] += yr[i] * WINDOW[i]; }
    }
    return out;
  }

  // What the networks are given: each band's level in dB and the first 96 bins, both against their own running mean.
  function features(s) {
    var T = s.T, erb = new Float32Array(T * ERB), spec = new Float32Array(2 * T * DF), mean = [], unit = [], i, t, j;
    for (i = 0; i < ERB; i++) mean.push(-60 - 30 * i / (ERB - 1));
    for (i = 0; i < DF; i++) unit.push(0.001 - 0.0009 * i / (DF - 1));
    for (t = 0; t < T; t++) {
      var at = t * BINS;
      for (i = 0; i < ERB; i++) {
        var e = 0;
        for (j = 0; j < BANDS[i]; j++, at++) e += s.re[at] * s.re[at] + s.im[at] * s.im[at];
        var d = 10 * Math.log10(e / BANDS[i] + 1e-10);
        mean[i] = d * (1 - ALPHA) + mean[i] * ALPHA;
        erb[t * ERB + i] = (d - mean[i]) / 40;
      }
      for (i = 0; i < DF; i++) {
        var a = s.re[t * BINS + i], b = s.im[t * BINS + i];
        unit[i] = Math.sqrt(a * a + b * b) * (1 - ALPHA) + unit[i] * ALPHA;
        var q = Math.sqrt(unit[i]);
        spec[t * DF + i] = a / q; spec[(T + t) * DF + i] = b / q;
      }
    }
    return { erb: erb, spec: spec };
  }

  // One piece through the three networks: gains m[t][32] and filter coefs[t][96][5][re, im] for the frames from..to-1.
  function piece(net, f, T, from, to) {
    var n = to - from, ort = net.ort, sp = new Float32Array(2 * n * DF);
    sp.set(f.spec.subarray(from * DF, to * DF), 0); sp.set(f.spec.subarray((T + from) * DF, (T + to) * DF), n * DF);
    return net.enc.run({ feat_erb: new ort.Tensor('float32', f.erb.slice(from * ERB, to * ERB), [1, 1, n, ERB]), feat_spec: new ort.Tensor('float32', sp, [1, 2, n, DF]) }).then(function (e) {
      return net.erb.run({ emb: e.emb, e3: e.e3, e2: e.e2, e1: e.e1, e0: e.e0 }).then(function (m) {
        return net.df.run({ emb: e.emb, c0: e.c0 }).then(function (c) { return { m: m.m.data, c: c.coefs.data }; });
      });
    });
  }

  // x (48 kHz, -1..1) without its room, as long as x and in step with it. net = {ort, enc, erb, df}.
  // opts: limit = the part kept, in dB under the sound (LIMIT_DB; 0 or null = none), tick(done 0..1) after each piece, waited for.
  function clean(net, x, opts) {
    opts = opts || {};
    var limit = opts.limit === undefined ? LIMIT_DB : opts.limit, keep = limit ? Math.pow(10, -limit / 20) : 0;
    var F = Math.ceil(x.length / HOP) + 1, T = F + AHEAD, s = analyse(x, T), f = features(s);
    var o = { re: new Float32Array(F * BINS), im: new Float32Array(F * BINS), T: F };
    // The networks' answer at frame t is for frame t - 2: they look two frames ahead.
    function put(r, from, a, b) {
      for (var t = a; t < b; t++) {
        var y = t - AHEAD, i, j, k, at = y * BINS;
        if (y < 0 || y >= F) continue;
        for (i = 0, k = 0; i < ERB; i++) {
          var g = r.m[(t - from) * ERB + i];
          for (j = 0; j < BANDS[i]; j++, k++) { o.re[at + k] = s.re[at + k] * g; o.im[at + k] = s.im[at + k] * g; }
        }
        for (i = 0; i < DF; i++) {
          var re = 0, im = 0;
          for (j = 0; j < ORDER; j++) {
            var u = t - ORDER + 1 + j; if (u < 0) continue;
            var c = ((t - from) * DF + i) * ORDER * 2 + j * 2, cr = r.c[c], ci = r.c[c + 1], sr = s.re[u * BINS + i], si = s.im[u * BINS + i];
            re += sr * cr - si * ci; im += sr * ci + si * cr;
          }
          o.re[at + i] = re; o.im[at + i] = im;
        }
      }
    }
    var p = Promise.resolve();
    for (var a = 0; a < T; a += CORE) (function (a) {
      var from = Math.max(0, a - WARM), to = Math.min(T, a + CORE);
      p = p.then(function () { return piece(net, f, T, from, to); }).then(function (r) { put(r, from, a, to); return opts.tick ? opts.tick(to / T) : null; });
    })(a);
    return p.then(function () {
      if (keep) for (var i = 0; i < o.re.length; i++) { o.re[i] = o.re[i] * (1 - keep) + s.re[i] * keep; o.im[i] = o.im[i] * (1 - keep) + s.im[i] * keep; }
      return build(o, x.length);
    });
  }

  // ---- a 16-bit mono WAV as Wav.java writes it (44-byte header) ----
  function readWav(buf) {
    var v = new DataView(buf), n = Math.max(0, (buf.byteLength - 44) >> 1), x = new Float32Array(n);
    if (n && (v.getUint32(24, true) !== FS || v.getUint16(22, true) !== 1 || v.getUint16(34, true) !== 16)) throw new Error('the take is not 48 kHz mono');
    for (var i = 0; i < n; i++) x[i] = v.getInt16(44 + 2 * i, true) / 32768;
    return x;
  }
  function toPcm(x) {
    var b = new Uint8Array(x.length * 2), v = new DataView(b.buffer);
    for (var i = 0; i < x.length; i++) v.setInt16(2 * i, Math.max(-32768, Math.min(32767, Math.round(x[i] * 32768))), true);
    return b;
  }

  // ---- in the browser ----
  function load(base) {
    var u = new URL('vendor/onnxruntime-web/', document.baseURI).href;
    return import(u + 'ort.all.min.mjs').then(function (ort) {
      ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = u;
      function one(name) { return bytes(base + name).then(function (b) { return ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'] }); }); }
      return one('enc.onnx').then(function (enc) { return one('erb_dec.onnx').then(function (erb) { return one('df_dec.onnx').then(function (df) {
        // free(): the networks' memory goes back, for Whisper and the photos after them.
        return { ort: ort, enc: enc, erb: erb, df: df, free: function () { return Promise.all([enc, erb, df].map(function (s) { return s.release(); })); } };
      }); }); });
    });
  }
  function bytes(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(url.split('/').pop() + ' cannot be read (HTTP ' + r.status + ')');
      return r.arrayBuffer();
    });
  }
  // The take's raw WAV at url, cleaned: {pcm: Uint8Array of 16-bit samples, audio: seconds, ms}.
  function run(net, url, tick) {
    var t0 = Date.now();
    return bytes(url).then(function (b) {
      var x = readWav(b);
      return clean(net, x, { tick: tick }).then(function (y) {
        for (var i = 0; i < y.length; i++) if (!isFinite(y[i])) throw new Error('the filter gave no sound');
        return { pcm: toPcm(y), audio: Math.round(x.length / FS * 10) / 10, ms: Date.now() - t0 };
      });
    });
  }

  var api = { load: load, run: run, FS: FS, HOP: HOP, BANDS: BANDS, LIMIT_DB: LIMIT_DB, CORE: CORE, WARM: WARM, plan: plan, fft: fft, analyse: analyse, build: build,
    features: features, clean: clean, readWav: readWav, toPcm: toPcm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFClean = api;
})(typeof window !== 'undefined' ? window : this);
