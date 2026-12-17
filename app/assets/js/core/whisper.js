// 0.29: when each word of a take is said, on the phone. Since 0.29.1 Make film uses base + align (his decision, 2026-12-17).
// Two ways, both on the same model (openai Whisper tiny or base, int8 ONNX from onnx-community/whisper-*_timestamped,
// MIT), on the onnxruntime-web 1.31.1 already in the APK (wasm, 1 thread, as depth):
//  - transcribe: greedy decoding of what he said, then each word's time from the cross-attention (the same DTW as
//    openai whisper/timing.py and the desktop's faster-whisper word_timestamps);
//  - align: HIS WRITTEN TEXT fed to the decoder in one pass, the same DTW gives each of his words its time. No decoding
//    loop (measured on the PC, 24 s of speech: base 0.5 s against 2.6 s for transcribe), and no misheard words.
// Measured on the PC (2026-12-17, 64 s of LibriSpeech 1272-128104, Python with the same steps, onnxruntime 1.29), word
// starts against the desktop's faster-whisper small, both snapped to pauses as voice.snap_to_pauses: base median 0.02 s,
// p90 0.08 s; tiny median 0.12 s, p90 0.21 s. Phone speed NOT measured: that is what the step 0 page is for.
// The steps are Whisper's own: 16 kHz, 30 s windows, 80 log-mel bins (n_fft 400, hop 160, slaney mel, as
// WhisperFeatureExtractor; max abs difference 3.5e-6 on the PC), byte-level BPE (tokenizer.json, identical ids to the
// tokenizers library on the PC), English, no timestamps tokens.
// Plain script (window.QFWhisper; node: require). run() needs a browser; the rest is pure.
(function (root) {
  'use strict';

  var HF = 'https://huggingface.co/onnx-community/';
  function file(repo, path, name, bytes, sha) { return { url: HF + repo + '/resolve/main/' + path, name: name, bytes: bytes, sha: sha }; }
  var TOKENIZER = file('whisper-tiny_timestamped', 'tokenizer.json', 'whisper-tokenizer.json', 2480466,
    '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566');
  // alignment_heads: [layer, head] pairs from each model's generation_config.json (the same as openai's).
  var MODELS = {
    tiny: { heads: [[2, 2], [3, 0], [3, 2], [3, 3], [3, 4], [3, 5]], files: [
      file('whisper-tiny_timestamped', 'onnx/encoder_model_int8.onnx', 'whisper-tiny-encoder-int8.onnx', 10097096,
        '30dc2001014bc89c6ea2e65fa3f6e686a72989b6ea17c29488f83d2dadab7270'),
      file('whisper-tiny_timestamped', 'onnx/decoder_model_merged_int8.onnx', 'whisper-tiny-decoder-int8.onnx', 30730264,
        'ced2053c1aa8ff7048927197416a5c169f50010e7b280e5d564b46a991fca011'), TOKENIZER] },
    base: { heads: [[3, 1], [4, 2], [4, 3], [4, 7], [5, 1], [5, 2], [5, 4], [5, 6]], files: [
      file('whisper-base_timestamped', 'onnx/encoder_model_int8.onnx', 'whisper-base-encoder-int8.onnx', 23159150,
        '152da96dd8ff3f28f3fadabc2e8960405a277846453ff94ed411fe935a72917f'),
      file('whisper-base_timestamped', 'onnx/decoder_model_merged_int8.onnx', 'whisper-base-decoder-int8.onnx', 53712708,
        'cf9a8d5bcddc0917a0078135b484cedcaf44f28909cd91910abd29dced9171db'), TOKENIZER] }
  };

  var SR = 16000, NFFT = 400, HOP = 160, NMEL = 80, CHUNK = 30 * SR, FRAMES = 3000;
  var SOT = 50258, EN = 50259, TRANSCRIBE = 50359, NOTS = 50363, EOT = 50257, PROMPT = [SOT, EN, TRANSCRIBE, NOTS];
  var MAX_TOKENS = 224, TOKENS_PER_SECOND = 50, MEDFILT = 7;

  // ---- log-mel, as WhisperFeatureExtractor ----
  function hzToMel(f) { return f >= 1000 ? 15 + Math.log(f / 1000) / (Math.log(6.4) / 27) : f / (200 / 3); }
  function melToHz(m) { return m >= 15 ? 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)) : m * 200 / 3; }
  var filters = null;
  function melFilters() {   // [NMEL][NFFT/2+1], slaney scale and norm
    if (filters) return filters;
    var nb = NFFT / 2 + 1, pts = [], i, k, lo = hzToMel(0), hi = hzToMel(SR / 2);
    for (i = 0; i < NMEL + 2; i++) pts.push(melToHz(lo + (hi - lo) * i / (NMEL + 1)));
    filters = [];
    for (i = 0; i < NMEL; i++) {
      var row = new Float64Array(nb), enorm = 2 / (pts[i + 2] - pts[i]);
      for (k = 0; k < nb; k++) {
        var f = k * SR / NFFT, a = (f - pts[i]) / (pts[i + 1] - pts[i]), b = (pts[i + 2] - f) / (pts[i + 2] - pts[i + 1]);
        row[k] = Math.max(0, Math.min(a, b)) * enorm;
      }
      filters.push(row);
    }
    return filters;
  }
  // A complex DFT of any length made of small factors (400 = 2^4 5^2), recursive Cooley-Tukey.
  function fft(re, im, n, stride, off, outRe, outIm, oo) {
    if (n === 1) { outRe[oo] = re[off]; outIm[oo] = im[off]; return; }
    var p = n % 2 === 0 ? 2 : n % 3 === 0 ? 3 : n % 5 === 0 ? 5 : n, m = n / p, q, k, j;
    if (p === n) {   // a prime that is not 2, 3, 5: plain DFT
      for (k = 0; k < n; k++) {
        var sr = 0, si = 0;
        for (j = 0; j < n; j++) { var a = -2 * Math.PI * j * k / n, xr = re[off + j * stride], xi = im[off + j * stride]; sr += xr * Math.cos(a) - xi * Math.sin(a); si += xr * Math.sin(a) + xi * Math.cos(a); }
        outRe[oo + k] = sr; outIm[oo + k] = si;
      }
      return;
    }
    for (q = 0; q < p; q++) fft(re, im, m, stride * p, off + q * stride, outRe, outIm, oo + q * m);
    var tr = new Float64Array(n), ti = new Float64Array(n);
    for (k = 0; k < m; k++) for (j = 0; j < p; j++) {
      var s = 0, t = 0, idx = k + j * m;
      for (q = 0; q < p; q++) {
        var ang = -2 * Math.PI * q * idx / n, vr = outRe[oo + q * m + k], vi = outIm[oo + q * m + k];
        s += vr * Math.cos(ang) - vi * Math.sin(ang); t += vr * Math.sin(ang) + vi * Math.cos(ang);
      }
      tr[idx] = s; ti[idx] = t;
    }
    for (k = 0; k < n; k++) { outRe[oo + k] = tr[k]; outIm[oo + k] = ti[k]; }
  }
  // 16 kHz samples (at most 30 s; shorter is padded with silence) -> Float32Array [NMEL * FRAMES], row by row.
  function logMel(x) {
    var n = CHUNK, pad = NFFT / 2, len = n + 2 * pad, p = new Float64Array(len), i, k, f;
    for (i = 0; i < n; i++) p[pad + i] = i < x.length ? x[i] : 0;
    for (i = 0; i < pad; i++) { p[pad - 1 - i] = p[pad + 1 + i]; p[pad + n + i] = p[pad + n - 2 - i]; }   // reflect
    var win = new Float64Array(NFFT); for (i = 0; i < NFFT; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / NFFT);
    var W = melFilters(), nb = NFFT / 2 + 1, out = new Float32Array(NMEL * FRAMES), max = -Infinity;
    var re = new Float64Array(NFFT), im = new Float64Array(NFFT), oR = new Float64Array(NFFT), oI = new Float64Array(NFFT), pw = new Float64Array(nb);
    for (f = 0; f < FRAMES; f++) {
      for (i = 0; i < NFFT; i++) { re[i] = p[f * HOP + i] * win[i]; im[i] = 0; }
      fft(re, im, NFFT, 1, 0, oR, oI, 0);
      for (k = 0; k < nb; k++) pw[k] = oR[k] * oR[k] + oI[k] * oI[k];
      for (var m = 0; m < NMEL; m++) {
        var s = 0, row = W[m]; for (k = 0; k < nb; k++) s += row[k] * pw[k];
        var v = Math.log10(Math.max(s, 1e-10)); out[m * FRAMES + f] = v; if (v > max) max = v;
      }
    }
    for (i = 0; i < out.length; i++) out[i] = (Math.max(out[i], max - 8) + 4) / 4;
    return out;
  }

  // ---- byte-level BPE (tokenizer.json) ----
  function bytesToUnicode() {
    var bs = [], cs, b, n = 0, map = {};
    for (b = 33; b <= 126; b++) bs.push(b); for (b = 161; b <= 172; b++) bs.push(b); for (b = 174; b <= 255; b++) bs.push(b);
    cs = bs.slice();
    for (b = 0; b < 256; b++) if (bs.indexOf(b) < 0) { bs.push(b); cs.push(256 + n); n++; }
    for (b = 0; b < bs.length; b++) map[bs[b]] = String.fromCharCode(cs[b]);
    return map;
  }
  var B2U = bytesToUnicode(), U2B = {};
  Object.keys(B2U).forEach(function (b) { U2B[B2U[b]] = +b; });
  // GPT-2's split, as the ByteLevel pre-tokenizer (letters and digits as Unicode classes).
  var PAT = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;
  // tok = {vocab: {piece: id}, merges: ["a b", ...]} as in tokenizer.json's model (added tokens are not needed here).
  function tokenizer(tok) {
    var vocab = tok.vocab, inv = {}, rank = {}, cache = {};
    Object.keys(vocab).forEach(function (k) { inv[vocab[k]] = k; });
    tok.merges.forEach(function (m, i) { rank[Array.isArray(m) ? m.join(' ') : m] = i; });
    function bpe(word) {
      if (cache[word]) return cache[word];
      var parts = Array.from(word);
      while (parts.length > 1) {
        var best = Infinity, at = -1;
        for (var i = 0; i < parts.length - 1; i++) { var r = rank[parts[i] + ' ' + parts[i + 1]]; if (r !== undefined && r < best) { best = r; at = i; } }
        if (at < 0) break;
        parts.splice(at, 2, parts[at] + parts[at + 1]);
      }
      return (cache[word] = parts);
    }
    function encode(text) {
      var ids = [], words = String(text).match(PAT) || [];
      words.forEach(function (w) {
        var u = '', bytes = new TextEncoder().encode(w);
        for (var i = 0; i < bytes.length; i++) u += B2U[bytes[i]];
        bpe(u).forEach(function (p) { if (vocab[p] === undefined) throw new Error('no token for ' + p); ids.push(vocab[p]); });
      });
      return ids;
    }
    function decode(ids) {
      var bytes = [];
      ids.forEach(function (id) { if (id < EOT) Array.from(inv[id] || '').forEach(function (c) { bytes.push(U2B[c]); }); });
      return new TextDecoder().decode(new Uint8Array(bytes));
    }
    return { encode: encode, decode: decode };
  }

  // ---- word times from cross-attention (openai whisper/timing.py find_alignment) ----
  function medianFilter(row, w) {   // along the row, reflect at the ends
    var n = row.length, h = (w - 1) / 2, out = new Float32Array(n), buf = new Array(w);
    if (n <= h) return Float32Array.from(row);
    for (var i = 0; i < n; i++) {
      for (var j = -h; j <= h; j++) { var k = i + j; if (k < 0) k = -k; if (k >= n) k = 2 * n - 2 - k; buf[j + h] = row[k]; }
      buf.sort(function (a, b) { return a - b; }); out[i] = buf[h];
    }
    return out;
  }
  // DTW over cost[N][M] (Float32Array N*M): the path as two index lists, steps diagonal, down or right.
  function dtw(cost, N, M) {
    var D = new Float64Array((N + 1) * (M + 1)).fill(Infinity), T = new Int8Array((N + 1) * (M + 1)), W = M + 1, i, j;
    D[0] = 0;
    for (j = 1; j <= M; j++) for (i = 1; i <= N; i++) {
      var a = D[(i - 1) * W + j - 1], b = D[(i - 1) * W + j], d = D[i * W + j - 1], c = cost[(i - 1) * M + j - 1];
      if (a <= b && a <= d) { D[i * W + j] = c + a; T[i * W + j] = 0; }
      else if (b <= d) { D[i * W + j] = c + b; T[i * W + j] = 1; }
      else { D[i * W + j] = c + d; T[i * W + j] = 2; }
    }
    var ti = [], tj = []; i = N; j = M;
    while (i > 0 || j > 0) {
      ti.push(i - 1); tj.push(j - 1);
      if (i === 0) { j--; continue; }
      if (j === 0) { i--; continue; }
      var t = T[i * W + j];
      if (t === 0) { i--; j--; } else if (t === 1) i--; else j--;
    }
    return { i: ti.reverse(), j: tj.reverse() };
  }
  // Tokens into words: a word starts at a token whose text starts with a space (English), EOT is a word of its own.
  function wordsOf(tokens, decode) {
    var words = [], groups = [];
    tokens.forEach(function (t) {
      var s = t === EOT ? '' : decode([t]);
      if (!groups.length || s.charAt(0) === ' ' || t === EOT) { groups.push([t]); words.push(s); }
      else { groups[groups.length - 1].push(t); words[words.length - 1] += s; }
    });
    return { words: words, groups: groups };
  }
  // att: one Float32Array [nTok * 1500] per alignment head (post-softmax), nTok = PROMPT + text + EOT.
  // -> [{w, s, e}] for the text tokens, seconds from the window's start.
  function wordTimes(att, nTok, textTokens, nFrames, decode) {
    var M = Math.min(1500, Math.max(1, Math.floor(nFrames / 2))), H = att.length, rows = nTok, t, f, h;
    var mat = new Float32Array(rows * M);
    for (h = 0; h < H; h++) {
      var a = att[h], w = new Float32Array(rows * M);
      for (t = 0; t < rows; t++) for (f = 0; f < M; f++) w[t * M + f] = a[t * 1500 + f];
      for (f = 0; f < M; f++) {   // standardise along the tokens
        var mu = 0, sd = 0; for (t = 0; t < rows; t++) mu += w[t * M + f]; mu /= rows;
        for (t = 0; t < rows; t++) { var d = w[t * M + f] - mu; sd += d * d; } sd = Math.sqrt(sd / rows) || 1;
        for (t = 0; t < rows; t++) w[t * M + f] = (w[t * M + f] - mu) / sd;
      }
      for (t = 0; t < rows; t++) {
        var m = medianFilter(w.subarray(t * M, t * M + M), MEDFILT);
        for (f = 0; f < M; f++) mat[t * M + f] += m[f] / H;
      }
    }
    // as openai: the rows from the no-timestamps token to the last text token (the start tokens and EOT dropped)
    var r0 = PROMPT.length - 1, N = textTokens.length + 1, cost = new Float32Array(N * M);
    for (t = 0; t < N; t++) for (f = 0; f < M; f++) cost[t * M + f] = -mat[(r0 + t) * M + f];
    var path = dtw(cost, N, M), jumps = [];
    for (var k = 0; k < path.i.length; k++) if (k === 0 || path.i[k] !== path.i[k - 1]) jumps.push(path.j[k] / TOKENS_PER_SECOND);
    var ws = wordsOf(textTokens.concat([EOT]), decode), out = [], at = 0;
    for (var g = 0; g < ws.groups.length - 1; g++) {
      var s = jumps[at]; at += ws.groups[g].length;
      out.push({ w: ws.words[g].trim(), s: round3(s), e: round3(jumps[Math.min(at, jumps.length - 1)]) });
    }
    return out;
  }
  function round3(x) { return Math.round(x * 1000) / 1000; }

  // ---- windows: at most 30 s, cut at the quietest 100 ms between 20 and 30 s ----
  function windows(x) {
    var cuts = [0], L = 1600;
    while (x.length - cuts[cuts.length - 1] > CHUNK) {
      var a = cuts[cuts.length - 1] + 20 * SR, b = cuts[cuts.length - 1] + CHUNK, best = Infinity, at = a, e = 0, i;
      for (i = a; i < a + L; i++) e += x[i] * x[i];
      for (i = a; i + L <= b; i++) {
        if (e < best) { best = e; at = i; }
        e += (i + L < x.length ? x[i + L] * x[i + L] : 0) - x[i] * x[i];
      }
      cuts.push(at + L / 2);
    }
    cuts.push(x.length);
    var out = []; for (var k = 0; k + 1 < cuts.length; k++) out.push({ start: cuts[k], end: cuts[k + 1] });
    return out;
  }

  // ---- in the browser ----
  var cache = {};
  function ortModule() {
    var u = new URL('vendor/onnxruntime-web/', document.baseURI).href;
    return import(u + 'ort.all.min.mjs').then(function (ort) { ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = u; return ort; });
  }
  function readBytes(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(url.split('/').pop() + ' cannot be read (HTTP ' + r.status + ')');
      return r.arrayBuffer();
    });
  }
  // {ort, enc, dec, tok, heads, ms}; base = where the files are (files/ on the phone).
  function load(model, base) {
    if (cache[model]) return cache[model];
    var M = MODELS[model], t0 = Date.now();
    cache[model] = ortModule().then(function (ort) {
      return Promise.all([readBytes(base + M.files[0].name), readBytes(base + M.files[1].name), readBytes(base + M.files[2].name)]).then(function (b) {
        var opt = { executionProviders: ['wasm'] };
        return Promise.all([ort.InferenceSession.create(new Uint8Array(b[0]), opt), ort.InferenceSession.create(new Uint8Array(b[1]), opt)]).then(function (s) {
          var tj = JSON.parse(new TextDecoder().decode(b[2]));
          return { ort: ort, enc: s[0], dec: s[1], tok: tokenizer(tj.model), heads: M.heads, ms: Date.now() - t0 };
        });
      });
    });
    cache[model].catch(function () { delete cache[model]; });
    return cache[model];
  }
  // A WAV (any rate) as 16 kHz mono Float32Array, resampled by the browser.
  function audio16k(url) {
    return readBytes(url).then(function (buf) {
      var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var probe = new Ctx(1, 1, SR);
      return probe.decodeAudioData(buf).then(function (ab) {
        if (ab.sampleRate === SR && ab.numberOfChannels === 1) return ab.getChannelData(0);
        var off = new Ctx(1, Math.ceil(ab.duration * SR), SR), src = off.createBufferSource();
        src.buffer = ab; src.connect(off.destination); src.start();
        return off.startRendering().then(function (r) { return r.getChannelData(0); });
      });
    });
  }
  function decoderRun(m, ids, hs, past) {
    var ort = m.ort, feeds = { input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      encoder_hidden_states: hs, use_cache_branch: new ort.Tensor('bool', [!!past], [1]) };
    m.dec.inputNames.forEach(function (n) {
      if (n.indexOf('past_key_values') !== 0) return;
      if (past) feeds[n] = past[n.replace('past_key_values', 'present')];
      else feeds[n] = new ort.Tensor('float32', new Float32Array(0), [1, hs.dims[2] / 64, 0, 64]);   // heads of 64 (tiny 6, base 8)
    });
    return m.dec.run(feeds).then(function (out) {
      if (past) Object.keys(past).forEach(function (k) { if (k.indexOf('.encoder.') > 0) out[k] = past[k]; });
      return out;
    });
  }
  function argmax(a, from, to) { var b = from, v = -Infinity; for (var i = from; i < to; i++) if (a[i] > v) { v = a[i]; b = i; } return b - from; }
  function greedy(m, hs) {
    var toks = [];
    function step(out) {
      var lg = out.logits, V = lg.dims[2], T = lg.dims[1], nxt = argmax(lg.data, (T - 1) * V, (T - 1) * V + EOT + 1);
      if (nxt === EOT || toks.length >= MAX_TOKENS) return toks;
      toks.push(nxt);
      return decoderRun(m, [nxt], hs, out).then(step);
    }
    return decoderRun(m, PROMPT, hs, null).then(step);
  }
  function align(m, hs, textTokens, nFrames) {
    var seq = PROMPT.concat(textTokens, [EOT]);
    return decoderRun(m, seq, hs, null).then(function (out) {
      var att = m.heads.map(function (lh) {   // cross_attentions.L: [1, heads, nTok, 1500]
        var t = out['cross_attentions.' + lh[0]], nh = t.dims[1], n = t.dims[2] * t.dims[3];
        return t.data.subarray(lh[1] * n, lh[1] * n + n);
      });
      return wordTimes(att, seq.length, textTokens, nFrames, m.tok.decode);
    });
  }
  // The words of the take at wavUrl with their times. mode 'transcribe' or 'align' (text = his words).
  // -> {words: [{w, s, e}], said, audio (s), ms: {load, audio, mel, enc, dec, total}, windows}
  function run(opts) {
    var t0 = Date.now(), ms = { load: 0, audio: 0, mel: 0, enc: 0, dec: 0 };
    return Promise.all([load(opts.model, opts.base), audio16k(opts.wav)]).then(function (got) {
      var m = got[0], x = got[1], wins = windows(x), words = [], said = [];
      ms.load = m.ms; ms.audio = Date.now() - t0;
      var mine = String(opts.text || '').split(/\s+/).filter(Boolean), parts = null;
      if (opts.mode === 'align' && !mine.length) throw new Error('align needs his text');
      function one(k) {
        if (k >= wins.length) return Promise.resolve();
        var w = wins[k], seg = x.subarray(w.start, w.end), t = Date.now(), mel = logMel(seg);
        ms.mel += Date.now() - t; t = Date.now();
        return m.enc.run({ input_features: new m.ort.Tensor('float32', mel, [1, NMEL, FRAMES]) }).then(function (eo) {
          var hs = eo[m.enc.outputNames[0]]; ms.enc += Date.now() - t; t = Date.now();
          var toks;
          if (opts.mode === 'align' && wins.length === 1) toks = Promise.resolve(m.tok.encode(' ' + mine.join(' ')));
          else toks = greedy(m, hs).then(function (g) {
            said.push(m.tok.decode(g).trim());
            if (opts.mode !== 'align') return g;
            if (!parts) parts = [];
            var n = m.tok.decode(g).trim().split(/\s+/).filter(Boolean).length;
            var left = mine.slice(parts.reduce(function (a, p) { return a + p; }, 0));
            var take = k === wins.length - 1 ? left.length : Math.min(n, left.length);
            parts.push(take);
            return m.tok.encode(' ' + left.slice(0, take).join(' '));
          });
          return toks.then(function (tt) {
            if (!tt.length) return [];
            return align(m, hs, tt, Math.round((w.end - w.start) / HOP));
          }).then(function (ws) {
            ms.dec += Date.now() - t;
            ws.forEach(function (o) { words.push({ w: o.w, s: round3(o.s + w.start / SR), e: round3(o.e + w.start / SR) }); });
            return one(k + 1);
          });
        });
      }
      return one(0).then(function () {
        ms.total = Date.now() - t0;
        return { words: words, said: said.join(' '), audio: round3(x.length / SR), ms: ms, windows: wins.length, samples: x };
      });
    });
  }

  var api = { MODELS: MODELS, TOKENIZER: TOKENIZER, SR: SR, CHUNK: CHUNK, FRAMES: FRAMES, PROMPT: PROMPT, EOT: EOT,
    logMel: logMel, melFilters: melFilters, fft: fft, tokenizer: tokenizer, medianFilter: medianFilter, dtw: dtw,
    wordsOf: wordsOf, wordTimes: wordTimes, windows: windows, load: load, audio16k: audio16k, run: run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFWhisper = api;
})(typeof window !== 'undefined' ? window : this);
