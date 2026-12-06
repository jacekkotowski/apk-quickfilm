// Test (b): WebCodecs VideoEncoder at 1080x1920, 24 fps, 10 Mbit/s. Also holds the config picker the Frames test reuses.
(function () {
  var Q = window.QF;
  var W = 1080, H = 1920, FPS = 24, BR = 10000000, N = 240, KEY = 48;
  var CODECS = [
    ['H.264 High 4.0', 'avc1.640028', true], ['H.264 Main 4.0', 'avc1.4d0028', true], ['H.264 Baseline 4.0', 'avc1.42e028', true],
    ['HEVC Main L4.0', 'hvc1.1.6.L120.B0', false]
  ];
  var HW = ['prefer-hardware', 'no-preference'];

  function cfg(codec, hw, isAvc) {
    var c = { codec: codec, width: W, height: H, framerate: FPS, bitrate: BR, hardwareAcceleration: hw };
    if (isAvc) c.avc = { format: 'avc' };
    return c;
  }

  async function supportedList() {
    var out = [];
    for (var i = 0; i < CODECS.length; i++) for (var j = 0; j < HW.length; j++) {
      var e = { label: CODECS[i][0], codec: CODECS[i][1], hardwareAcceleration: HW[j], supported: false };
      try { var r = await VideoEncoder.isConfigSupported(cfg(CODECS[i][1], HW[j], CODECS[i][2])); e.supported = !!r.supported; }
      catch (err) { e.error = String(err); }
      out.push(e);
    }
    return out;
  }

  // The first supported H.264 config, hardware first, High before Main before Baseline.
  function pick(list) {
    for (var j = 0; j < HW.length; j++) for (var i = 0; i < 3; i++) {
      for (var k = 0; k < list.length; k++) if (list[k].codec === CODECS[i][1] && list[k].hardwareAcceleration === HW[j] && list[k].supported) return cfg(CODECS[i][1], HW[j], true);
    }
    return null;
  }

  // Something that changes every frame: moving gradient, 60 discs, fine lines, text.
  function draw(ctx, i) {
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, 'hsl(' + (i * 1.5 % 360) + ',70%,45%)'); g.addColorStop(1, 'hsl(' + ((i * 1.5 + 140) % 360) + ',70%,25%)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (var k = 0; k < 60; k++) {
      var x = (Math.sin(k * 12.9 + i * 0.05 * (1 + k % 5)) * 0.5 + 0.5) * W, y = (Math.cos(k * 7.7 + i * 0.04 * (1 + k % 3)) * 0.5 + 0.5) * H;
      ctx.fillStyle = 'hsla(' + (k * 29 % 360) + ',80%,60%,0.6)'; ctx.beginPath(); ctx.arc(x, y, 20 + k % 40, 0, 6.2832); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.beginPath();
    for (var m = 0; m < 80; m++) { ctx.moveTo(0, m * 24 + (i % 24)); ctx.lineTo(W, m * 24 + 200 - (i % 24)); }
    ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 120px sans-serif'; ctx.fillText('frame ' + i, 60, 200 + (i % 48) * 10);
  }

  // Runs a real encode of N frames. nextFrame(i) must make the canvas show frame i and return the canvas.
  async function encodeRun(config, nextFrame) {
    var chunks = [], err = null, desc = null;
    var enc = new VideoEncoder({
      output: function (c, meta) { chunks.push({ bytes: c.byteLength, type: c.type }); if (!desc && meta && meta.decoderConfig && meta.decoderConfig.description) desc = meta.decoderConfig.description.byteLength; },
      error: function (e) { err = e; }
    });
    enc.configure(config);
    var drawMs = 0, t0 = performance.now();
    for (var i = 0; i < N && !err; i++) {
      while (enc.encodeQueueSize > 6 && !err) await Q.sleep(0);
      var d0 = performance.now(); var cv = nextFrame(i); drawMs += performance.now() - d0;
      var f = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(f, { keyFrame: i % KEY === 0 }); f.close();
    }
    if (!err) await enc.flush();
    var wall = performance.now() - t0;
    try { enc.close(); } catch (e) {}
    var total = 0, keys = 0; chunks.forEach(function (c) { total += c.bytes; if (c.type === 'key') keys++; });
    return { error: err ? String(err) : null, frames_in: N, chunks_out: chunks.length, keyframes: keys, wall_ms: Q.r2(wall), fps_wall_incl_flush: Q.r2(chunks.length / wall * 1000),
      draw_ms_total: Q.r2(drawMs), mean_chunk_bytes: chunks.length ? Math.round(total / chunks.length) : 0, total_MB: Q.r2(total / 1048576),
      mean_bitrate_Mbit_s: Q.r2(total * 8 / (chunks.length / FPS) / 1e6), avc_description_bytes: desc };
  }

  Q.enc = { W: W, H: H, FPS: FPS, N: N, KEY: KEY, supportedList: supportedList, pick: pick, encodeRun: encodeRun, cached: null };

  Q.runEncoder = async function () {
    Q.status('encoder', 'running...');
    var res = { test: 'encoder', appVersion: Q.VERSION, time: new Date().toISOString(), bridge: Q.hasBridge, webcodecs: typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined',
      settings: { width: W, height: H, fps: FPS, bitrate: BR, frames: N, keyframeEvery: KEY } };
    if (!res.webcodecs) {
      res.note = 'WebCodecs (VideoEncoder / VideoFrame) is missing in this WebView.';
      Q.$('out-encoder').innerHTML = '<div class="bad">' + res.note + '</div>';
      Q.save('encoder.json', res); Q.status('encoder', 'WebCodecs missing', 'bad'); Q.log('QF encoder done: WebCodecs missing');
      return res;
    }
    res.supported = await supportedList();
    Q.enc.cached = res.supported;
    var rows = res.supported.map(function (e) { return [e.label, e.codec, e.hardwareAcceleration, e.supported ? 'yes' : 'NO']; });
    var html = Q.table(rows, ['codec', 'string', 'hardwareAcceleration', 'supported']);
    Q.$('out-encoder').innerHTML = html;
    var c = pick(res.supported);
    if (!c) { res.note = 'No H.264 config is supported, so no encode was run.'; }
    else {
      Q.status('encoder', 'encoding ' + N + ' frames with ' + c.codec + ' ' + c.hardwareAcceleration + '...');
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H; var ctx = cv.getContext('2d');
      res.encode = { config: c };
      try { var r = await encodeRun(c, function (i) { draw(ctx, i); return cv; }); for (var k in r) res.encode[k] = r[k]; }
      catch (e) { res.encode.error = String(e); }
      var e2 = res.encode;
      html += '<h2>Real encode (' + c.codec + ', ' + c.hardwareAcceleration + ')</h2>' + Q.table([
        ['error', e2.error || 'none'], ['frames in / chunks out', N + ' / ' + e2.chunks_out], ['keyframes', e2.keyframes],
        ['encode frames/second (wall clock incl. flush, incl. drawing)', e2.fps_wall_incl_flush], ['wall ms', e2.wall_ms], ['of which canvas drawing ms', e2.draw_ms_total],
        ['mean chunk size (bytes)', e2.mean_chunk_bytes], ['total MB', e2.total_MB], ['mean bitrate Mbit/s', e2.mean_bitrate_Mbit_s], ['avc description bytes', e2.avc_description_bytes]]);
      Q.$('out-encoder').innerHTML = html;
    }
    var path = Q.save('encoder.json', res);
    Q.status('encoder', 'done' + (path ? ', saved ' + path : ', not saved (no bridge)'), res.encode && !res.encode.error ? 'ok' : 'bad');
    Q.log('QF encoder done: ' + (res.encode ? 'fps ' + res.encode.fps_wall_incl_flush + ' err ' + res.encode.error + ' ' + res.encode.config.hardwareAcceleration : res.note) + ' supported ' + res.supported.filter(function (x) { return x.supported; }).length + '/' + res.supported.length);
    return res;
  };
})();
