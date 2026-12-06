// Test (c): three.js 1080x1920 frame, a 3000x4000 photo as a textured plane, camera window moving as the desktop's moves do.
(function () {
  var Q = window.QF;
  var W = 1080, H = 1920, N = 240, BASE = 1.06, PAN = 0.13, PH = 1920, PW = 1440; // photo plane: height fits the frame

  function sineEase(t) { return 0.5 * (1 - Math.cos(Math.PI * t)); }

  Q.runFrames = async function () {
    Q.status('frames', 'running...');
    var res = { test: 'frames', appVersion: Q.VERSION, time: new Date().toISOString(), bridge: Q.hasBridge,
      settings: { width: W, height: H, frames: N, BASE: BASE, PAN: PAN, photo: 'test/photo.jpg 3000x4000' } };
    try {
      var THREE = await import('../vendor/three/three.module.js');
      var canvas = Q.$('prev'); canvas.hidden = false;
      var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
      renderer.setPixelRatio(1); renderer.setSize(W, H, false);
      var gl = renderer.getContext();
      res.gl = { drawingBuffer: gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight, maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
      var t0 = performance.now();
      var tex = await new THREE.TextureLoader().loadAsync('test/photo.jpg');
      res.texture_load_ms = Q.r2(performance.now() - t0);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      var scene = new THREE.Scene();
      scene.add(new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: tex })));
      var cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -10, 10);
      var px = new Uint8Array(4);
      function frame(i) {
        var e = sineEase(i / (N - 1)), cx = (e - 0.5) * PAN * W, w = W / BASE, h = H / BASE;
        cam.left = cx - w / 2; cam.right = cx + w / 2; cam.top = h / 2; cam.bottom = -h / 2; cam.updateProjectionMatrix();
        renderer.render(scene, cam);
      }
      var f0 = performance.now(); frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      res.first_render_ms_incl_texture_upload = Q.r2(performance.now() - f0);
      for (var w0 = 0; w0 < 20; w0++) { frame(w0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }

      Q.status('frames', 'render only, ' + N + ' frames...');
      await Q.sleep(30);
      var per = [], s = performance.now();
      for (var i = 0; i < N; i++) { var a = performance.now(); frame(i); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); per.push(performance.now() - a); }
      var wall = performance.now() - s, st = Q.stats(per);
      res.render_only = { frames: N, wall_ms: Q.r2(wall), fps: Q.r2(N / wall * 1000), ms_mean: Q.r2(st.mean), ms_p95: Q.r2(st.p95), ms_max: Q.r2(st.max), sync: 'readPixels 1 px after each frame' };

      if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
        res.render_plus_encode = { note: 'WebCodecs missing, route A cannot be measured.' };
      } else {
        var list = Q.enc.cached || await Q.enc.supportedList();
        var c = Q.enc.pick(list);
        if (!c) res.render_plus_encode = { note: 'No H.264 config supported.' };
        else {
          Q.status('frames', 'render + encode (' + c.codec + ' ' + c.hardwareAcceleration + ')...');
          await Q.sleep(30);
          var r = await Q.enc.encodeRun(c, function (i) { frame(i); return canvas; });
          r.config = c; r.fps = r.fps_wall_incl_flush; res.render_plus_encode = r;
        }
      }
    } catch (e) { res.error = String(e && e.stack || e); }
    var rp = res.render_plus_encode || {}, ro = res.render_only || {};
    var rows = [['error', res.error || 'none'], ['GL', JSON.stringify(res.gl)], ['texture load ms', res.texture_load_ms], ['first render ms (texture upload)', res.first_render_ms_incl_texture_upload],
      ['render-only frames/second', ro.fps], ['render-only ms mean / p95 / max', ro.ms_mean + ' / ' + ro.ms_p95 + ' / ' + ro.ms_max],
      ['render + encode frames/second', rp.fps], ['render + encode wall ms', rp.wall_ms], ['render + encode error / note', rp.error || rp.note || 'none'],
      ['mean chunk bytes / total MB', rp.mean_chunk_bytes + ' / ' + rp.total_MB]];
    Q.$('out-frames').innerHTML = Q.table(rows);
    var path = Q.save('frames.json', res);
    Q.status('frames', 'done' + (path ? ', saved ' + path : ', not saved (no bridge)'), res.error ? 'bad' : 'ok');
    Q.log('QF frames done: render ' + ro.fps + ' fps, render+encode ' + rp.fps + ' fps, error ' + res.error);
    return res;
  };
})();
