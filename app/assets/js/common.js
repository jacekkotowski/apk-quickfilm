// Shared helpers. The page runs with or without the Android bridge (window.Android).
window.QF = (function () {
  var VERSION = '0.0';
  var hasBridge = typeof window.Android !== 'undefined' && !!window.Android;

  function log(t) { try { if (hasBridge) window.Android.log(String(t)); } catch (e) {} try { console.log(String(t)); } catch (e) {} }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function status(name, text, cls) { var e = $('st-' + name); e.textContent = text; e.className = 'small ' + (cls || ''); }

  // A table from [[key, value], ...] rows. Values are escaped text.
  function table(rows, head) {
    var h = head ? '<tr>' + head.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr>' : '';
    return '<table>' + h + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
  }

  // Saves a result as <file> in the app's results folder (bridge) and in localStorage (for results.json).
  function save(file, obj) {
    var text = JSON.stringify(obj, null, 2), path = null;
    try { localStorage.setItem('qf.' + file, text); } catch (e) {}
    if (hasBridge) path = window.Android.saveResult(file, text);
    return path;
  }
  function loadSaved(file) { try { var t = localStorage.getItem('qf.' + file); return t ? JSON.parse(t) : null; } catch (e) { return null; } }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function stats(a) {
    var s = a.slice().sort(function (x, y) { return x - y; });
    var sum = 0; for (var i = 0; i < a.length; i++) sum += a[i];
    return { n: a.length, mean: sum / a.length, p50: s[Math.floor(s.length * 0.5)], p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))], max: s[s.length - 1] };
  }
  function r2(x) { return Math.round(x * 100) / 100; }

  // Browser-side facts that explain the numbers (GPU name, texture size).
  function browserFacts() {
    var f = { userAgent: navigator.userAgent, hardwareConcurrency: navigator.hardwareConcurrency, deviceMemoryGB: navigator.deviceMemory || null,
      webcodecs: typeof VideoEncoder !== 'undefined', secureContext: window.isSecureContext, origin: location.origin };
    try {
      var c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
      if (gl) {
        var d = gl.getExtension('WEBGL_debug_renderer_info');
        f.webgl = { version: gl.getParameter(gl.VERSION), renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
          vendor: d ? gl.getParameter(d.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR), maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
      } else f.webgl = null;
    } catch (e) { f.webgl = { error: String(e) }; }
    return f;
  }

  return { VERSION: VERSION, hasBridge: hasBridge, log: log, $: $, esc: esc, status: status, table: table, save: save, loadSaved: loadSaved,
    sleep: sleep, stats: stats, r2: r2, browserFacts: browserFacts };
})();
