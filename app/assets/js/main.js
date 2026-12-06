// The start page: buttons, the optional pages from the other agents, the shared results.json.
(function () {
  var Q = window.QF;
  Q.$('bridge').textContent = Q.hasBridge ? 'Android bridge: yes.' : 'Android bridge: no (desktop browser), results are shown only.';
  var busy = false;
  function wire(id, fn, name) {
    Q.$(id).addEventListener('click', async function () {
      if (busy) return; busy = true;
      try { await fn(); } catch (e) { Q.status(name, 'failed: ' + e, 'bad'); Q.log('QF ' + name + ' failed: ' + e); }
      busy = false;
    });
  }
  wire('b-device', Q.runDevice, 'device');
  wire('b-encoder', Q.runEncoder, 'encoder');
  wire('b-frames', Q.runFrames, 'frames');

  // Pages from other agents: only live when the file is in this build.
  [['depth', 'depth/depth.html'], ['slide', 'slide/slide.html']].forEach(function (p) {
    fetch(p[1], { method: 'GET' }).then(function (r) {
      if (r.ok) { Q.$('b-' + p[0]).disabled = false; Q.$('b-' + p[0]).onclick = function () { location.href = p[1]; }; }
      else Q.$('s-' + p[0]).textContent = 'not in this build';
    }).catch(function () { Q.$('s-' + p[0]).textContent = 'not in this build'; });
  });

  Q.$('b-share').addEventListener('click', function () {
    var all = { app: 'QuickFilm', version: Q.VERSION, time: new Date().toISOString(), bridge: Q.hasBridge,
      device: Q.loadSaved('device.json'), encoder: Q.loadSaved('encoder.json'), frames: Q.loadSaved('frames.json') };
    var text = JSON.stringify(all, null, 2), out = Q.$('out-share');
    if (Q.hasBridge) {
      var path = window.Android.saveResult('results.json', text);
      var r = window.Android.share();
      out.textContent = 'Saved ' + path + '. Share: ' + r + '. Not run yet: ' + ['device', 'encoder', 'frames'].filter(function (k) { return !all[k]; }).join(', ') + '.';
    } else {
      out.innerHTML = '<pre>' + Q.esc(text) + '</pre>';
    }
    Q.log('QF share pressed');
  });

  // For the desktop: index.html?run=device,encoder,frames runs them in order.
  var m = /[?&]run=([a-z,]+)/.exec(location.search);
  if (m) (async function () {
    var seq = m[1].split(',');
    for (var i = 0; i < seq.length; i++) { var f = { device: Q.runDevice, encoder: Q.runEncoder, frames: Q.runFrames }[seq[i]]; if (f) await f(); }
    document.title = 'QF-DONE';
  })();
})();
