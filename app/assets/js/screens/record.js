// The record page: the prompter, the meter, Start/Stop take, and the section's takes. Java (Recorder.java) does the
// camera, the microphone, the voice chain and the files; it tells this page what it hears through window.onRec.
// The words move only while Java says he is speaking (12 dB over the room, 0.8 s after: PromptFollow.java).
(function () {
  var F = window.QFFilm, P = window.QFPrompter, store = window.QFStore.makeStore(), A = window.Android || null;
  var $ = function (id) { return document.getElementById(id); };
  function log(t) { try { if (A) A.log(String(t)); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function fail(m) { $('err').textContent = m ? String(m.message || m) : ''; if (m) log('QF record error ' + (m.message || m)); }

  var q = {}; location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (_, k, v) { q[k] = decodeURIComponent(v); });
  var film = null, idx = -1;
  try { film = store.load(q.id); } catch (e) { fail(e); }
  if (film) film.sections.forEach(function (s, i) { if (s.key === q.key) idx = i; });
  if (!film || idx < 0) { fail('This section is not in the film any more. Go back to writing.'); if (film) $('b-back').href = 'write.html?id=' + encodeURIComponent(film.id); return; }
  $('b-back').href = 'write.html?id=' + encodeURIComponent(film.id);
  var sec = film.sections[idx], label = F.label(film, idx);
  var name = sec.kind === 'middle' ? 'Section ' + label : label, mids = film.sections.length - 2;
  // 0.35: the chip says where he is: "Section 2 of 3", "Intro", "Outro".
  $('name').textContent = sec.kind === 'middle' ? name + ' of ' + mids : name;
  // "‹ Write" goes back to the Write page he came from (Next replaced each record page, so it is right behind); opened
  // any other way, it goes there by its link.
  var fromWrite = false; try { fromWrite = sessionStorage.getItem('qf.fromWrite') === film.id; } catch (e) {}
  function toWrite() {
    if (fromWrite && history.length > 1) { history.back(); return; }
    location.replace('write.html?id=' + encodeURIComponent(film.id));
  }
  $('b-back').addEventListener('click', function (e) { e.preventDefault(); close(); toWrite(); });
  // "Next ›": the next section's prompter in place of this one (no going back between sections); after the last, Write.
  var next = film.sections[idx + 1];
  $('b-next').textContent = 'Next ›';
  $('b-next').addEventListener('click', function () {
    if (state === 'rec' || state === 'stopping') return;
    close();
    if (next) location.replace('record.html?id=' + encodeURIComponent(film.id) + '&key=' + encodeURIComponent(next.key));
    else toWrite();
  });
  // "⟲ Again": the words back to the start and a new take of this section (every take is kept).
  $('b-again').addEventListener('click', function () { if (state === 'ready') { y = startY; place(); $('b-rec').click(); } });
  document.title = 'QuickFilm record ' + name;

  // ---- the words ----
  var choiceKey = P.cameraKey(film.id, sec.key), choice = 'none';
  try { choice = localStorage.getItem(choiceKey) || 'none'; } catch (e) {}
  var cam = P.cameraFor(sec.kind, choice);
  var wpm = P.WPM; try { wpm = Number(localStorage.getItem('qf.rec.wpm')) || P.WPM; } catch (e) {}
  var words = $('words'), prompt = $('prompt'), y = 0, moving = false, state = 'closed', last = 0, startY = 0, haveTake = false;
  // 0.31.1: his text, or, when it is empty, his slide's words (film.js spoken).
  words.textContent = F.spoken(sec).replace(/^\s+|\s+$/g, '') || '(This section has no words yet.)';

  function layout() {
    var lens = cam !== 'none';
    prompt.className = lens ? 'lens' : 'full';
    document.body.className = lens ? 'cam' : '';
    document.documentElement.className = lens ? 'cam' : '';
    // Voice only: the paragraph starts in the upper part of the screen, above the panel.
    startY = lens ? 8 : 16;
    y = startY; place();
  }
  function place() { words.style.transform = 'translateY(' + Math.round(y) + 'px)'; }
  // A finger moves the words up or down (when they run ahead of him); after it, they go on from there.
  var fingerY = null;
  prompt.addEventListener('pointerdown', function (e) { fingerY = e.clientY; });
  prompt.addEventListener('pointermove', function (e) {
    if (fingerY === null) return;
    var end = startY - words.scrollHeight + 40;
    y = Math.min(startY, Math.max(end, y + e.clientY - fingerY)); fingerY = e.clientY; place();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { prompt.addEventListener(n, function () { fingerY = null; }); });
  function showWpm() { $('wpm').textContent = wpm + ' wpm'; }
  function frame(now) {
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (state === 'rec' && moving) {
      var h = words.scrollHeight, end = startY - h + 40;
      y = Math.max(end, y - P.scrollSpeed(words.textContent, wpm, h) * dt);
      place();
    }
    requestAnimationFrame(frame);
  }

  // ---- talking to Java ----
  function setState(s) {
    state = s;
    var b = $('b-rec');
    b.textContent = s === 'rec' ? 'Stop take' : 'Start take';
    b.className = s === 'rec' ? 'rec' : '';
    b.disabled = !(s === 'ready' || s === 'rec');
    document.querySelectorAll('#modes button, #takes button, #b-next, #b-again').forEach(function (x) { x.disabled = s === 'rec' || s === 'stopping'; });
    if (s === 'ready' && haveTake) $('b-again').style.visibility = '';
  }
  function open() {
    fail('');
    if (!A || !A.recOpen) { $('hear').textContent = 'Recording needs the phone. Here you can read the words.'; setState('closed'); return; }
    var p = A.recPermission(cam === 'none' ? '0' : '1');
    if (p === 'asking') { $('hear').textContent = 'QuickFilm asks for the microphone' + (cam === 'none' ? '' : ' and the camera'); return; }
    var r = A.recOpen(cam);
    if (String(r).indexOf('error:') === 0) { fail(String(r).slice(6)); setState('closed'); return; }
    $('hear').textContent = 'Listening';
    setState(cam === 'none' ? 'ready' : 'opening');
    log('QF record open ' + cam + ' ' + sec.key);
  }
  function close() { if (A && A.recClose) { try { A.recClose(); } catch (e) {} } setState('closed'); }
  window.onRecPermission = function (granted) {
    if (granted) open();
    else { $('hear').textContent = ''; fail('Without the microphone' + (cam === 'none' ? '' : ' and the camera') + ' nothing can be recorded. Allow them for QuickFilm in the phone\'s settings, then come back.'); }
  };
  window.onRecResume = function () { if (state === 'closed' && A && A.recOpen) open(); };
  window.onRec = function (e) {
    if (!e || !e.t) return;
    if (e.t === 'level') {
      moving = !!e.moving;
      var m = $('meter'); m.firstChild.style.width = Math.max(0, Math.min(100, (e.db + 70) / 60 * 100)) + '%';
      m.className = e.voice ? 'voice' : '';
      $('hear').textContent = e.clipped ? 'Too loud: move back from the phone' :
        state === 'rec' ? (e.room == null ? 'The words move until the room is known' : 'Room ' + e.room + ' dB, now ' + e.db + ' dB: ' + (moving ? 'the words move' : 'the words wait for you')) :
        'Now ' + e.db + ' dB';
      if (state === 'rec') $('clock').textContent = take + ' ' + fmt(e.seconds || 0);
    } else if (e.t === 'camera') {
      if (state === 'opening') setState('ready');
      log('QF record camera ' + e.width + 'x' + e.height + ' ' + e.fps + ' fps rotation ' + e.rotation);
    } else if (e.t === 'saved') {
      haveTake = true;
      setState(A ? 'ready' : 'closed');
      $('hear').textContent = e.take + ' saved: ' + e.seconds + ' s' + (e.frames ? ', ' + e.frames + ' frames' : '');
      if (e.note) fail(e.take + ': ' + e.note);
      heard(e.take);
      showTakes();
    } else if (e.t === 'error') {
      fail(e.message);
      if (state === 'opening') setState('closed');
    } else if (e.t === 'closed') {
      setState('closed'); moving = false; showTakes();
    }
  };
  var take = '';
  function fmt(s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }

  $('b-rec').addEventListener('click', function () {
    if (state === 'ready') {
      var r = A.recStart(film.id, sec.key);
      if (String(r).indexOf('error:') === 0) { fail(String(r).slice(6)); return; }
      fail(''); y = startY; place(); moving = false; take = String(r); $('clock').textContent = take + ' 0:00';
      setState('rec'); log('QF record start ' + r);
    } else if (state === 'rec') {
      setState('stopping'); $('hear').textContent = 'Saving the take'; A.recStop();
    }
  });
  $('b-slower').addEventListener('click', function () { wpm = P.nudge(wpm, -P.WPM_STEP); keepWpm(); });
  $('b-faster').addEventListener('click', function () { wpm = P.nudge(wpm, P.WPM_STEP); keepWpm(); });
  $('b-top').addEventListener('click', function () { y = startY; place(); });
  function keepWpm() { showWpm(); try { localStorage.setItem('qf.rec.wpm', String(wpm)); } catch (e) {} }

  // ---- camera choice (middle sections only) ----
  function modes() {
    var box = $('modes'); box.textContent = '';
    if (sec.kind !== 'middle') return;   // the intro and the outro are always the front camera
    var b = btn('Camera: ' + P.CAMERA_NAME[cam], cam === 'none' ? 'alt' : 'on', function () {
      if (state === 'rec') return;
      close(); choice = P.nextCamera(cam); cam = P.cameraFor(sec.kind, choice);
      try { localStorage.setItem(choiceKey, choice); } catch (e) {}
      layout(); modes(); open();
    });
    box.appendChild(b);
  }

  // ---- takes ----
  function numberOf(name) { return Number(String(name || '').slice(4)) || 0; }
  // 0.60: a new take holds the section's words as they are on this page (film.js heard), so a later change of the text is
  // noticed. A take he had chosen before, whose words are not the section's any more, gives way to it (else it would stay in use).
  function heard(take) {
    try {
      var pick = A && A.takeList ? JSON.parse(A.takeList(film.id, sec.key)).pick : '';
      if (pick && pick !== take && F.needsRedo(sec, numberOf(pick))) A.takePick(film.id, sec.key, take);
      F.heard(sec, numberOf(take)); store.save(film);
    } catch (e) { fail(e); }
  }
  function showTakes() {
    var box = $('takes'); box.textContent = '';
    if (!A || !A.takeList) return;
    var t;
    try { t = JSON.parse(A.takeList(film.id, sec.key)); } catch (e) { fail(e); return; }
    if (!t.takes.length) { box.appendChild(el('div', 'small', 'No takes yet.')); return; }
    box.appendChild(el('div', 'small', t.takes.length + (t.takes.length === 1 ? ' take' : ' takes') + ', using ' + t.pick));
    if (F.needsRedo(sec, numberOf(t.pick))) box.appendChild(el('div', 'small bad', 'The text changed after this take. Record it again, or tap Use to keep it.'));
    haveTake = true; if (state === 'ready') $('b-again').style.visibility = '';
    t.takes.forEach(function (k) {
      var row = el('div', 'take'), info = k.info || {};
      var video = k.files.indexOf(k.name + '.mp4') >= 0;
      row.appendChild(el('div', 'what', k.name + (k.name === t.pick ? ' (in use)' : '') + ': ' + (info.seconds != null ? info.seconds + ' s' : '?') +
        ', ' + (video ? (info.camera || '') + ' camera' : 'voice only') + (info.note ? ', ' + info.note : '')));
      var use = btn('Use ' + k.name, k.name === t.pick ? 'on' : 'alt', function () {
        var r = A.takePick(film.id, sec.key, k.name);
        if (String(r).indexOf('error:') === 0) { fail(String(r).slice(6)); return; }
        F.heard(sec, numberOf(k.name)); try { store.save(film); } catch (e) { fail(e); }   // his word: this take is good for the text as it is now
        showTakes();
      });
      row.appendChild(use);
      row.appendChild(btn('Play ' + k.name, 'alt', function () { play(k.name + (video ? '.mp4' : '.wav'), video); }));
      box.appendChild(row);
    });
    if (state === 'rec' || state === 'stopping') document.querySelectorAll('#takes button').forEach(function (x) { x.disabled = true; });
  }
  function play(file, video) {
    var box = $('player-box'); box.textContent = '';
    var m = el(video ? 'video' : 'audio'); m.controls = true; m.autoplay = true; m.setAttribute('playsinline', '');
    // What the player says goes to the log (the emulator test reads it) and a failure to the page, with its code.
    m.addEventListener('loadedmetadata', function () { log('QF play ok ' + file + ' ' + m.duration + ' s' + (video ? ' ' + m.videoWidth + 'x' + m.videoHeight : '')); });
    m.addEventListener('error', function () {
      var c = m.error ? m.error.code : 0, why = m.error && m.error.message ? m.error.message : '';
      log('QF play error ' + file + ' ' + c + ' ' + why); fail(file + ' does not play (error ' + c + (why ? ': ' + why : '') + ')');
    });
    m.src = 'takes/' + encodeURIComponent(film.id) + '/' + encodeURIComponent(sec.key) + '/' + file;
    box.appendChild(m); $('player').style.display = 'flex';
  }
  $('b-close-player').addEventListener('click', function () { var m = $('player-box').firstChild; if (m) m.pause(); $('player-box').textContent = ''; $('player').style.display = 'none'; });

  window.addEventListener('pagehide', close);
  layout(); modes(); showWpm(); setState('closed'); showTakes(); open();
  var gone = store.lost(); if (gone) fail(gone);   // 0.60: Android took the page away and it is open again
  requestAnimationFrame(frame);
  window.QFRecordPage = { state: function () { return state; }, y: function () { return y; }, cam: function () { return cam; } };
})();
