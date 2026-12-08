// The write screen: title, length, paste and split, editable sections with live word counts, Save, Export.
// His words are never changed here: the page only passes the text to the core (which only normalises line ends
// and Unicode form) and marks what is over the budget.
(function () {
  var F = window.QFFilm, store = window.QFStore.makeStore();
  var $ = function (id) { return document.getElementById(id); };
  var film = null, dirty = false, areas = [], cards = [], counts = [], overs = [];

  function log(t) { try { if (window.Android) window.Android.log(String(t)); } catch (e) {} try { console.log(String(t)); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function fail(e) { $('err').textContent = String(e && e.message || e); log('QF error ' + (e && e.message || e)); }
  function ok() { $('err').textContent = ''; }

  var m = /[?&]id=([^&]+)/.exec(location.search);
  var id = m ? decodeURIComponent(m[1]) : null;
  try { film = id ? store.load(id) : null; } catch (e) { fail(e); }
  if (!film) { fail('No such film. Go back to "All films".'); document.querySelector('.wrap').querySelectorAll('button').forEach(function (b) { b.disabled = true; }); return; }

  function status(text, cls) { var s = $('status'); s.textContent = text; s.className = 'count ' + (cls || ''); }
  function touchDirty() { dirty = true; status('Not saved', 'over'); }

  // ---- the numbers: only counts and colours, the text is untouched ----
  function fmt(x) { return String(Math.round(x * 10) / 10); }
  function refreshNumbers() {
    var b = F.budget(film), t = b.total;
    var tot = $('total');
    tot.textContent = 'Total ' + t.words + (t.allowed != null ? ' / ' + t.allowed : '') + ' words';
    tot.className = 'count' + (t.over ? ' over' : '');
    $('allow').textContent = b.limitSeconds
      ? 'About ' + fmt(t.seconds) + ' s of speech at ' + b.rate + ' words per second; the target is ' + b.limitSeconds + ' s.' + (t.over ? ' Over by ' + (-t.left) + ' words.' : ' ' + t.left + ' words left.')
      : 'No length limit: ' + t.words + ' words, about ' + fmt(t.seconds) + ' s of speech.';
    b.sections.forEach(function (s, i) {
      if (!counts[i]) return;
      counts[i].textContent = s.words + (s.allowed != null ? ' / ' + s.allowed : '') + ' words';
      counts[i].className = 'count' + (s.over ? ' over' : '');
      cards[i].className = 'card' + (s.over ? ' over' : '');
      var text = film.sections[i].text;
      overs[i].textContent = s.over && s.overStart >= 0 ? 'Over the budget from here: ' + text.slice(s.overStart) : '';
    });
  }

  // ---- title and length ----
  function renderLength() {
    [['len-60', 60], ['len-180', 180], ['len-none', null]].forEach(function (p) {
      var b = $(p[0]); b.className = film.length === p[1] ? 'on' : 'alt';
      b.setAttribute('aria-pressed', film.length === p[1] ? 'true' : 'false');
    });
  }
  $('title').value = film.title;
  $('title').addEventListener('input', function () { F.setTitle(film, $('title').value); touchDirty(); });
  [['len-60', 60], ['len-180', 180], ['len-none', null]].forEach(function (p) {
    $(p[0]).addEventListener('click', function () { F.setLength(film, p[1]); renderLength(); refreshNumbers(); touchDirty(); });
  });

  // ---- sections ----
  function renderSections() {
    var box = $('sections'), n = film.sections.length;
    box.textContent = ''; areas = []; cards = []; counts = []; overs = [];
    film.sections.forEach(function (s, i) {
      var card = el('div', 'card'), head = el('div', 'head'), name = F.label(film, i);
      head.appendChild(el('b', '', i === 0 || i === n - 1 ? name : 'Section ' + name));
      var cnt = el('span', 'count', ''); head.appendChild(cnt);
      card.appendChild(head);
      var ta = el('textarea'); ta.id = 'sec-' + i; ta.value = s.text;
      var lab = el('label', '', (i === 0 ? 'Intro' : i === n - 1 ? 'Outro' : 'Section ' + name) + ' text'); lab.setAttribute('for', ta.id);
      ta.addEventListener('input', function () { F.setText(film, i, ta.value); touchDirty(); refreshNumbers(); });
      card.appendChild(lab); card.appendChild(ta);
      var ov = el('div', 'overtext'); card.appendChild(ov);
      card.appendChild(recordRow(i));
      if (i > 0 && i < n - 1) {
        var bar = el('div', 'bar');
        var up = btn('Up ' + name, 'alt', function () { F.moveSection(film, i, i - 1); touchDirty(); renderSections(); });
        var down = btn('Down ' + name, 'alt', function () { F.moveSection(film, i, i + 1); touchDirty(); renderSections(); });
        var rm = btn('Remove ' + name, 'alt', function () {
          if (F.countWords(film.sections[i].text) > 0) { askRemove(i, bar); return; }
          doRemove(i);
        });
        if (i === 1) up.disabled = true;
        if (i === n - 2) down.disabled = true;
        if (n - 2 < 2) rm.disabled = true;
        bar.appendChild(up); bar.appendChild(down); bar.appendChild(rm);
        card.appendChild(bar);
      }
      box.appendChild(card);
      areas.push(ta); cards.push(card); counts.push(cnt); overs.push(ov);
    });
    refreshNumbers();
  }
  // ---- record (step 2): one Record button per section, and its takes as the phone has them ----
  function takesText(key) {
    if (!window.Android || !window.Android.takeList) return '';
    try {
      var t = JSON.parse(window.Android.takeList(film.id, key));
      if (!t.takes.length) return 'No takes yet';
      return t.takes.length + (t.takes.length === 1 ? ' take' : ' takes') + ', using ' + t.pick;
    } catch (e) { return ''; }
  }
  function recordRow(i) {
    var s = film.sections[i], bar = el('div', 'bar');
    bar.appendChild(btn('Record ' + F.label(film, i), '', function () {
      try { save(); location.href = 'record.html?id=' + encodeURIComponent(film.id) + '&key=' + encodeURIComponent(s.key); } catch (e) { fail(e); }
    }));
    bar.appendChild(el('span', 'count', takesText(s.key)));
    return bar;
  }
  function doRemove(i) { try { F.removeSection(film, i); touchDirty(); renderSections(); ok(); } catch (e) { fail(e); } }
  function askRemove(i, bar) {
    bar.textContent = '';
    bar.appendChild(el('span', 'red', 'This section has words. Remove it?'));
    bar.appendChild(btn('Yes, remove ' + F.label(film, i), 'danger', function () { doRemove(i); }));
    bar.appendChild(btn('Keep ' + F.label(film, i), 'alt', function () { renderSections(); }));
  }
  $('b-add').addEventListener('click', function () {
    try { var at = F.addSection(film); touchDirty(); renderSections(); areas[at].focus(); ok(); } catch (e) { fail(e); }
  });

  // ---- paste and split ----
  function hasWords() { return film.sections.some(function (s) { return F.countWords(s.text) > 0; }); }
  function doSplit() {
    var text = $('paste').value;
    film.sections = F.split(text, { intro: $('o-intro').checked, outro: $('o-outro').checked });
    film.updated = new Date().toISOString();
    $('split-ask').textContent = '';
    touchDirty(); renderSections(); ok();
  }
  $('b-split').addEventListener('click', function () {
    var ask = $('split-ask'); ask.textContent = '';
    if (!F.paragraphs($('paste').value).length) { fail('There is nothing to split: paste some text first.'); return; }
    if (!hasWords()) { doSplit(); return; }
    ask.appendChild(el('span', 'red', 'This replaces the sections you have now.'));
    ask.appendChild(btn('Yes, replace', 'danger', doSplit));
    ask.appendChild(btn('Cancel split', 'alt', function () { ask.textContent = ''; }));
  });

  // ---- save and export ----
  function save() {
    var where = store.save(film);
    dirty = false; status('Saved', 'ok'); log('QF film saved ' + film.id);
    return where;
  }
  $('b-save').addEventListener('click', function () { try { save(); ok(); } catch (e) { fail(e); } });

  function download(name, text) {
    var a = el('a', 'btn alt', 'Download ' + name);
    a.href = URL.createObjectURL(new Blob([F.utf8(text)], { type: 'text/plain;charset=utf-8' }));
    a.download = name; a.style.margin = '4px 8px 4px 0';
    return a;
  }
  $('b-export').addEventListener('click', function () {
    var out = $('export-out'); out.textContent = '';
    try {
      save();
      var ex = store.exportFilm(film);
      log('QF film exported ' + (ex.where || 'pc'));
      out.appendChild(el('h2', '', 'Exported'));
      if (ex.where) { out.appendChild(el('div', 'small', 'Folder on the phone:')); out.appendChild(el('pre', '', ex.where)); }
      else {
        out.appendChild(el('div', 'small', 'Desktop browser: download the files.'));
        Object.keys(ex.files).forEach(function (name) { if (ex.files[name] != null) out.appendChild(download(name, ex.files[name])); });
      }
      var written = Object.keys(ex.files).filter(function (k) { return ex.files[k] != null; });
      out.appendChild(el('div', 'small', 'Files: ' + (written.join(', ') || 'none (the film has no words)')));
      ex.notes.forEach(function (n) { out.appendChild(el('div', 'small bad', n)); });
      ok();
    } catch (e) { fail(e); }
  });

  // ---- make the film (step 3: Cut.java + Maker.java on the phone) ----
  function makeMsg(text, cls) { var out = $('make-out'); out.textContent = ''; out.appendChild(el('div', 'small ' + (cls || ''), text)); return out; }
  $('b-make').addEventListener('click', function () {
    try { save(); } catch (e) { fail(e); return; }
    if (!window.Android || !window.Android.filmMake) { makeMsg('Making the film needs the phone.', 'bad'); return; }
    var secs = film.sections.map(function (s, i) { return { kind: s.kind, key: s.key, label: F.label(film, i), text: s.text }; });
    var r = String(window.Android.filmMake(film.id, film.title, JSON.stringify(secs)));
    if (r.indexOf('error:') === 0) { makeMsg(r.slice(6), 'bad'); return; }
    $('b-make').disabled = true; makeMsg('Making the film: 0%');
    log('QF film make ' + film.id);
  });
  window.onMake = function (e) {
    if (e.t === 'progress') { makeMsg('Making the film: ' + Math.round(e.done * 100) + '% (' + e.what + ')'); return; }
    $('b-make').disabled = false;
    if (e.t === 'error') { makeMsg('The film was not made: ' + e.message, 'bad'); return; }
    var out = makeMsg('Made: ' + e.seconds + ' s, ' + (e.bytes / 1e6).toFixed(1) + ' MB, in ' + Math.round(e.ms / 1000) + ' s. Saved to ' + e.where + '.', 'ok');
    var v = el('video'); v.controls = true; v.setAttribute('playsinline', ''); v.preload = 'metadata';
    // What the player says goes to the log (the emulator test reads it) and a failure under the film, with its code.
    v.addEventListener('loadedmetadata', function () { log('QF play ok film ' + v.duration + ' s ' + v.videoWidth + 'x' + v.videoHeight); });
    v.addEventListener('error', function () {
      var c = v.error ? v.error.code : 0, why = v.error && v.error.message ? v.error.message : '';
      log('QF play error film ' + c + ' ' + why); out.appendChild(el('div', 'small bad', 'The film does not play here (error ' + c + (why ? ': ' + why : '') + ')'));
    });
    v.src = e.file + '?t=' + Date.now();
    v.style.width = '100%'; v.style.maxHeight = '70vh'; v.style.background = '#000';
    out.appendChild(v);
    out.appendChild(btn('Share film', '', function () { var r = String(window.Android.filmShare()); if (r.indexOf('error:') === 0) fail(r.slice(6)); }));
  };

  // Keep the words if the page is left with unsaved changes.
  function flush() { if (dirty) { try { save(); } catch (e) {} } }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  // A film from before step 2 has just been given section keys: keep them, so its takes find their section.
  if (film.keysAdded) { try { save(); } catch (e) { fail(e); } }
  // Coming back from the record page (also from the back button's page cache): show the takes as they are now.
  window.addEventListener('pageshow', function (e) { if (e.persisted) renderSections(); });
  renderLength(); renderSections(); status('Saved', 'ok');
})();
