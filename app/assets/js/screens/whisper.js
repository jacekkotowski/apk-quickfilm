// The Whisper step 0 page (0.29): downloads a model once, runs it on one of his takes, shows how long it took and the word
// times, and saves everything (with the take at 16 kHz) as one file to share, so the PC can compare it with the desktop's
// Whisper on the same take. Changes nothing in his films. Removed again once step 0 has decided (as the depth test pages).
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var A = window.Android, F = window.QFFilm, W = window.QFWhisper, store = window.QFStore.makeStore();
  var takes = [], results = [], busy = false;
  function log(t) { try { if (A) A.log(String(t)); } catch (e) {} try { console.log(String(t)); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function fail(t) { $('err').textContent = String(t && t.message || t); }
  function mb(bytes) { return Math.round(bytes / 1e6); }
  function sizeOf(model) { return W.MODELS[model].files.reduce(function (a, f) { return a + f.bytes; }, 0); }

  if (!A || !A.download || !A.takeList) {
    fail('The Whisper test needs the phone: the models and your takes are kept in the app.');
    return;
  }

  // ---- 1. models: Java downloads each file once (kept when its SHA-256 matches) ----
  function getFile(f) {
    return new Promise(function (ok, bad) {
      window.onDownload = function (name, state, done, total) {
        if (name !== f.name) return;
        if (state === 'done') { ok(); return; }
        if (state === 'bad-sha' || state.indexOf('error') === 0) { bad(new Error(f.name + ' was not downloaded (' + state.replace(/^error:?/, '') + ')')); return; }
        $('dl').textContent = 'Downloading ' + f.name + ': ' + mb(done) + ' of ' + mb(total > 0 ? total : f.bytes) + ' MB';
      };
      var r = String(A.download(f.url, f.sha, f.name));
      if (r.indexOf('error:') === 0) bad(new Error(f.name + ' was not downloaded (' + r.slice(6) + ')'));
    });
  }
  function getModel(model) {
    var files = W.MODELS[model].files, k = 0;
    function next() {
      if (k >= files.length) { $('dl').textContent = 'Whisper ' + model + ' is on the phone (' + mb(sizeOf(model)) + ' MB).'; return Promise.resolve(); }
      return getFile(files[k++]).then(next);
    }
    return next();
  }

  // ---- 2. takes: every section of every film that has a picked take ----
  function loadTakes() {
    store.list().forEach(function (it) {
      if (it.error) return;
      var film; try { film = store.load(it.id); } catch (e) { return; }
      film.sections.forEach(function (s, i) {
        var t; try { t = JSON.parse(String(A.takeList(film.id, s.key))); } catch (e) { return; }
        if (!t.takes || !t.takes.length || !t.pick) return;
        takes.push({ film: film.id, title: film.title || film.id, key: s.key, label: F.label(film, i), pick: t.pick, text: s.text || '' });
      });
    });
    var sel = $('take'); sel.textContent = '';
    takes.forEach(function (t, i) { var o = el('option', '', t.title + ' / ' + t.label + ' (' + t.pick + ')'); o.value = String(i); sel.appendChild(o); });
    if (!takes.length) { var o = el('option', '', 'No takes yet: record a section first'); sel.appendChild(o); sel.disabled = true; }
    sel.onchange = showTake; showTake();
  }
  function current() { return takes[+$('take').value] || null; }
  function showTake() { var t = current(); $('take-text').textContent = t ? 'Your text: ' + t.text : ''; }

  // ---- 3. one test = Align (his words) then Transcribe (what he said), same model, same take ----
  function wordsLine(ws) { return ws.map(function (w) { return w.w + ' ' + w.s.toFixed(2); }).join(' · '); }
  function perMinute(r) { return (r.ms.total - r.ms.load) / 1000 / r.audio * 60; }
  function show(r) {
    var box = el('div', 'card');
    box.appendChild(el('div', '', r.model + ' / ' + r.mode + ': ' + r.audio.toFixed(1) + ' s of speech in ' + ((r.ms.total - r.ms.load) / 1000).toFixed(1)
      + ' s = ' + perMinute(r).toFixed(1) + ' s per minute (model load ' + (r.ms.load / 1000).toFixed(1) + ' s, once)'));
    box.appendChild(el('div', 'small', 'mel ' + r.ms.mel + ' ms, encoder ' + r.ms.enc + ' ms, decoder ' + r.ms.dec + ' ms, windows ' + r.windows));
    if (r.said) box.appendChild(el('div', 'small', 'Heard: ' + r.said));
    box.appendChild(el('div', 'small', wordsLine(r.words)));
    $('out').appendChild(box);
  }
  function test(model) {
    var t = current();
    if (busy || !t) return;
    busy = true; fail(''); setButtons();
    var wav = 'takes/' + encodeURIComponent(t.film) + '/' + encodeURIComponent(t.key) + '/' + encodeURIComponent(t.pick) + '.wav';
    var samples = null;
    function one(mode) {
      $('dl').textContent = 'Whisper ' + model + ': ' + (mode === 'align' ? 'timing your words' : 'listening') + ' ...';
      return W.run({ model: model, base: 'files/', wav: wav, mode: mode, text: t.text }).then(function (r) {
        samples = r.samples;
        var o = { model: model, mode: mode, film: t.film, key: t.key, take: t.pick, audio: r.audio, ms: r.ms, windows: r.windows, said: r.said, words: r.words };
        results.push(o); show(o);
        log('QF whisper ' + model + ' ' + mode + ' ' + r.audio + ' s audio, ' + JSON.stringify(r.ms));
      });
    }
    getModel(model).then(function () { return one('align'); }).then(function () { return one('transcribe'); }).then(function () {
      results[results.length - 1].wav16k = wavBase64(samples);
      $('dl').textContent = 'Done. Test the other model, or Save and share.';
    }).catch(function (e) { fail(e); log('QF whisper error ' + (e && e.message || e)); })
      .then(function () { busy = false; setButtons(); });
  }

  // ---- save and share: one JSON with every result and the take at 16 kHz (16-bit WAV, base64) ----
  function wavBase64(x) {
    var n = x.length, b = new Uint8Array(44 + 2 * n), v = new DataView(b.buffer), i;
    function s(o, t) { for (var k = 0; k < t.length; k++) b[o + k] = t.charCodeAt(k); }
    s(0, 'RIFF'); v.setUint32(4, 36 + 2 * n, true); s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, W.SR, true); v.setUint32(28, W.SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    s(36, 'data'); v.setUint32(40, 2 * n, true);
    for (i = 0; i < n; i++) v.setInt16(44 + 2 * i, Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), true);
    var out = '', CH = 0x8000;
    for (i = 0; i < b.length; i += CH) out += String.fromCharCode.apply(null, b.subarray(i, i + CH));
    return btoa(out);
  }
  function share() {
    var info = {}; try { info = JSON.parse(String(A.info())); } catch (e) {}
    var name = 'whisper-step0-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json';
    var r = String(A.saveResult(name, JSON.stringify({ when: new Date().toISOString(), phone: info, results: results })));
    if (r.indexOf('error:') === 0) { fail(r.slice(6)); return; }
    $('share-out').textContent = 'Saved ' + name + '. ' + String(A.share());
  }

  function setButtons() {
    var m = $('models'), t = $('tests'); m.textContent = ''; t.textContent = '';
    Object.keys(W.MODELS).forEach(function (k) {
      var g = btn('Get ' + k + ' (' + mb(sizeOf(k)) + ' MB)', 'alt', function () {
        if (busy) return; busy = true; fail(''); setButtons();
        getModel(k).catch(fail).then(function () { busy = false; setButtons(); });
      });
      var r = btn('Test ' + k, '', function () { test(k); });
      g.disabled = busy;
      r.disabled = busy || !takes.length;
      m.appendChild(g); t.appendChild(r);
    });
    $('b-share').disabled = busy || !results.length;
  }
  $('b-share').onclick = share;
  try { loadTakes(); } catch (e) { fail(e); }
  setButtons();
})();
