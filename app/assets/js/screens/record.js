// The reading screen (0.61). record.html?id=F&read=1: he reads the film out loud in one go, every section that still needs a
// take, in the film's order; &key=K: that section only (&takes=1: its takes, nothing recorded). 3-2-1, then the take runs;
// "Next part" ends it and begins the next one; "Again" reads this part once more; ✕ leaves. A take counts only when he ends
// it with Next part or Done (film.js begins, heard). The takes, the camera and the speed are behind ⋯, which stops the reading.
// Java (Recorder.java) does the camera, the microphone, the voice chain and the files, one take a section, and tells this
// page what it hears through window.onRec. The words move only while Java says he is speaking (PromptFollow.java).
(function () {
  var F = window.QFFilm, P = window.QFPrompter, store = window.QFStore.makeStore(), A = window.Android || null;
  var $ = function (id) { return document.getElementById(id); };
  function log(t) { try { if (A) A.log(String(t)); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function fail(m) { $('err').textContent = m ? String(m.message || m) : ''; if (m) log('QF record error ' + (m.message || m)); footVar(); }
  function hear(text, cls) { var h = $('hear'), same = h.textContent === text; h.className = cls || ''; if (!same) { h.textContent = text; footVar(); } }
  // The words end above the bottom part, whatever it says.
  function footVar() { document.body.style.setProperty('--foot', Math.ceil($('foot').getBoundingClientRect().height) + 'px'); }
  function numberOf(name) { return Number(String(name || '').slice(4)) || 0; }
  function isError(r) { return String(r).indexOf('error:') === 0; }

  var q = {}; location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (_, k, v) { q[k] = decodeURIComponent(v); });
  var film = null;
  try { film = store.load(q.id); } catch (e) { fail(e); }

  // ---- back to the film's page: right behind this one, or by its address ----
  var fromWrite = false; try { fromWrite = !!film && sessionStorage.getItem('qf.fromWrite') === film.id; } catch (e) {}
  function toWrite() {
    if (fromWrite && history.length > 1) { history.back(); return; }
    location.replace(film ? 'write.html?id=' + encodeURIComponent(film.id) : 'films.html');
  }
  $('b-close').addEventListener('click', function () { shut(); toWrite(); });

  // ---- the parts read here ----
  function takesOf(s) { try { return JSON.parse(A.takeList(film.id, s.key)); } catch (e) { return { pick: '', takes: [] }; } }
  // The number of the take the film would use, 0 when there is none that counts.
  // 0.68: a take of his voice only does not count for a section that shows him.
  function inUse(s) { var t = used(s); return t && t.counts && !P.noPicture(camOf(s), t) ? t.n : 0; }
  function used(s) {
    if (!A || !A.takeList) return null;
    var t = takesOf(s), n = numberOf(t.pick), k = t.takes.filter(function (x) { return numberOf(x.name) === n; })[0];
    return n ? { n: n, camera: (k && k.info || {}).camera, counts: !F.needsRedo(s, n) } : null;
  }
  var done = film ? film.sections.map(function (s) { return inUse(s) > 0; }) : [], parts = [], at = 0;
  if (film) film.sections.forEach(function (s, i) { if (q.read ? !done[i] && F.countWords(F.spoken(s)) : s.key === q.key) parts.push(i); });
  if (film && q.read && !parts.length) { toWrite(); return; }
  if (!parts.length) { fail('This section is not in the film any more. Go back with ✕.'); $('b-go').disabled = true; $('b-dots').disabled = true; return; }
  function sec() { return film.sections[parts[at]]; }
  function nameOf(s) { var l = F.label(film, film.sections.indexOf(s)); return s.kind === 'middle' ? 'Section ' + l : l; }
  function camOf(s) { var c = null; try { c = localStorage.getItem(P.cameraKey(film.id, s.key)); } catch (e) {} return P.cameraOf(s, c, used(s)); }
  function choose(s, c) { try { localStorage.setItem(P.cameraKey(film.id, s.key), c); } catch (e) {} done[film.sections.indexOf(s)] = inUse(s) > 0; }
  function save() { try { store.save(film); } catch (e) { fail(e); } }

  // ---- the words ----
  var wpm = P.WPM; try { wpm = Number(localStorage.getItem('qf.rec.wpm')) || P.WPM; } catch (e) {}
  var roll = $('roll'), prompt = $('prompt'), y = 0, last = 0, moving = false, begun = false, lens = false;
  function show() {
    var s = sec(), next = q.read && film.sections[parts[at + 1]];
    lens = camOf(s) !== 'none';
    document.body.classList.toggle('lens', lens); see();
    // 0.31.1: his text, or, when it is empty, his slide's words (film.js spoken).
    $('words').textContent = F.spoken(s).trim() || '(This section has no words yet.)';
    $('then').textContent = next ? 'Then: ' + P.firstWords(F.spoken(next), 5) : '';
    var bar = $('seg'); bar.textContent = '';
    film.sections.forEach(function (_, i) { bar.appendChild(el('i', i === parts[at] ? 'now' : done[i] ? 'done' : '')); });
    bar.setAttribute('aria-label', 'Part ' + (parts[at] + 1) + ' of ' + film.sections.length);
    document.title = 'QuickFilm read ' + nameOf(s);
    y = top(); place();
  }
  // See-through only while a camera is open for a part that is filmed.
  function see() { var on = lens && opened !== '' && opened !== 'none'; document.body.classList.toggle('cam', on); document.documentElement.classList.toggle('cam', on); }
  function top() { return lens ? 16 : 8; }
  // How far up the words go. Near the lens the line he reads stays at the top, to the last one. On the whole screen they move
  // only until the last line is seen: words that fit stand still.
  function end() { var h = $('words').offsetHeight; return Math.min(top(), lens ? top() - h + 40 : prompt.clientHeight - h - 16); }
  function place() { roll.style.transform = 'translateY(' + Math.round(y) + 'px)'; }
  // A finger moves the words up or down (when they run ahead of him); after it they go on from there.
  var fingerY = null;
  prompt.addEventListener('pointerdown', function (e) { fingerY = e.clientY; });
  prompt.addEventListener('pointermove', function (e) {
    if (fingerY === null) return;
    y = Math.min(top(), Math.max(end(), y + e.clientY - fingerY)); fingerY = e.clientY; place();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { prompt.addEventListener(n, function () { fingerY = null; }); });
  function frame(now) {
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if ((state === 'rec' || state === 'joining') && moving && begun) {
      y = Math.max(end(), Math.min(y, y - P.scrollSpeed($('words').textContent, wpm, $('words').offsetHeight) * dt));
      place();
    }
    requestAnimationFrame(frame);
  }

  // ---- the reading ----
  // idle: nothing runs. asking: Android asks for the microphone. count: 3-2-1. rec: a take runs and he reads. joining: the
  // next take is about to run (the microphone goes on, no word is lost). saving: a take is being closed.
  var state = 'idle', opened = '', ready = false, timer = null, want = false, counted = false, takeNo = 0, since = 0, then = null, ear = null;
  var TWICE_MS = 600, BEGUN_S = 3;   // a finger that taps twice skips no part; the words wait for his first word, at most 3 s (reasoned)
  function set(s) {
    state = s;
    var b = $('b-go'), again = $('b-again'), lastPart = at === parts.length - 1;
    document.body.classList.toggle('wait', s === 'count' || s === 'saving');
    $('count').hidden = s !== 'count';
    b.textContent = s === 'idle' || s === 'asking' ? '● Start' : lastPart ? 'Done' : 'Next part ›';
    b.disabled = !A || !A.recOpen || s === 'asking' || s === 'count' || s === 'saving';
    again.hidden = s === 'idle' || s === 'asking'; again.disabled = b.disabled;
    if (s === 'idle') { hear(''); plugged(); }
    see(); footVar();
  }
  // 3-2-1 while the microphone (and the camera) open. The take begins with the "1", so it runs before he speaks and the words
  // know the room (PromptFollow); the silence before his first word is cut when the film is made (Tighten.ends).
  function begin(say) {
    if (!A || !A.recOpen) { hear('Recording needs the phone. Here you can read the words.'); return; }
    fail('');
    var c = camOf(sec()), any = parts.slice(at).some(function (i) { return camOf(film.sections[i]) !== 'none'; });
    if (A.recPermission(any ? '1' : '0') === 'asking') { set('asking'); hear('QuickFilm asks for the microphone' + (any ? ' and the camera' : '')); return; }
    if (opened !== c) {
      var r = A.recOpen(c);
      if (isError(r)) { opened = ''; r = String(r).slice(6); halt(r.charAt(0).toUpperCase() + r.slice(1) + '. If another app is recording, close it, then tap Start.'); return; }
      opened = c; ready = c === 'none'; log('QF record open ' + c + ' ' + sec().key);
    }
    want = counted = begun = moving = false; takeNo = 0; ear = P.listener(); y = top(); place();
    set('count'); hear(say || 'Get ready'); tick(P.COUNT);
  }
  function tick(n) {
    $('count').textContent = n;
    if (n === 1) { want = true; startTake(); }
    if (state !== 'count') return;
    timer = setTimeout(function () { if (n > 1) { tick(n - 1); return; } counted = true; $('count').textContent = '…'; speak(); }, P.COUNT_MS);
  }
  function startTake() {
    if (state !== 'count' || !want || !ready || takeNo) return;
    keep(sec());
    var r = A.recStart(film.id, sec().key);
    if (isError(r)) { halt(String(r).slice(6)); return; }
    running(r); speak();
  }
  // The take that counts now stays the one in use until the new one is ended.
  function keep(s) { var n = inUse(s); if (n) A.takePick(film.id, s.key, 'take' + n); }
  function running(name) { takeNo = numberOf(name); F.begins(sec(), takeNo); save(); log('QF record start ' + name + ' ' + sec().key); }
  function speak() { if (state === 'count' && counted && takeNo) { since = 0; set('rec'); hear('Recording. Stumbled? Tap Again.'); } }
  // His word that this take is the one: it holds the section's words as they are, and the film uses it.
  function good() { var s = sec(); F.heard(s, takeNo); done[parts[at]] = true; A.takePick(film.id, s.key, 'take' + takeNo); save(); }
  $('b-go').addEventListener('click', function () {
    if (state === 'idle') { begin(); return; }
    if (state !== 'rec' || Date.now() - since < TWICE_MS) return;
    good();
    if (at === parts.length - 1) { set('saving'); hear('Saving'); then = function () { leave(); }; A.recStop(); return; }
    var n = film.sections[parts[at + 1]];
    if (camOf(n) === 'none' && A.recNext) {   // his voice only: the same microphone goes on, no count
      keep(n);
      var r = A.recNext(film.id, n.key);
      if (!isError(r)) { at++; opened = 'none'; running(r); begun = false; since = Date.now(); set('joining'); show(); return; }   // Java lets go of the camera
      log('QF record next refused: ' + r);
    }
    set('saving'); hear('Saving'); then = function () { at++; show(); begin(); }; A.recStop();
  });
  $('b-again').addEventListener('click', function () {
    if (state !== 'rec') return;
    set('saving'); hear('Saving'); then = function () { begin('Read it again. Nothing is lost.'); }; A.recStop();
  });
  // Lets go of the microphone and the camera; a take that runs is closed and kept, but does not count.
  function shut() {
    clearTimeout(timer); then = null; takeNo = 0; moving = false;
    if (opened && A && A.recClose) { try { A.recClose(); } catch (e) {} }
    opened = ''; ready = false; set('idle');
  }
  function halt(why) { shut(); fail(why); }
  // After the last part: the film's page says what is recorded (write.js).
  function leave() { shut(); try { sessionStorage.setItem('qf.read', q.read ? 'all' : sec().key); } catch (e) {} toWrite(); }

  // ---- 0.74: which microphone. Before a take: the one that is plugged in (asked every 2 s, so he can plug it in now); during
  // a take: the one Android really records from ({t: mic}). The phone's own is named in yellow. ----
  var outside = '';   // the name of a microphone plugged in, '' = none
  function mic(text, warn) { $('mic').textContent = text; $('mic').className = warn ? 'warn' : ''; footVar(); }
  function plugged() {
    if (!A || !A.recMic) return;
    outside = String(A.recMic());
    if (state === 'idle') mic(outside ? 'Microphone: ' + outside : 'No microphone plugged in. The phone\'s own will be used.', !outside);
  }
  function records(e) {
    if (e.own && outside) mic('Recording with the phone\'s own microphone, not with ' + outside + '.', true);
    else mic('Microphone: ' + (e.own ? 'the phone\'s own' : e.name), !!e.own);
    log('QF record microphone ' + (e.own ? 'own ' : '') + e.name);
  }
  setInterval(function () { if (state === 'idle' && !document.hidden) plugged(); }, 2000);
  plugged();

  // ---- what Java says ----
  window.onRecPermission = function (granted) {
    if (granted) { begin(); return; }
    set('idle'); fail('Without the microphone (and the camera, where the film shows you) nothing can be recorded. Allow them for QuickFilm in the phone\'s settings, then come back.');
  };
  window.onRec = function (e) {
    if (!e || !e.t) return;
    if (e.t === 'level') {
      moving = !!e.moving;
      if (state === 'rec' && (e.voice || e.seconds > BEGUN_S)) begun = true;   // not by the last sound of the part before (joining)
      if (state === 'rec' && ear) { var h = ear(e, Date.now()); hear(h.text, h.cls); }
    } else if (e.t === 'camera') {
      log('QF record camera ' + e.width + 'x' + e.height + ' ' + e.fps + ' fps rotation ' + e.rotation);
      ready = true; startTake();
    } else if (e.t === 'mic') records(e);
    else if (e.t === 'saved') saved(e);
    else if (e.t === 'error') halt(e.message);
    else if (e.t === 'closed') { if (opened) halt('This part was cut off. Start it again.'); }   // another app came to the front (MainActivity.onPause)
  };
  function saved(e) {
    var s = film.sections.filter(function (x) { return x.key === e.key; })[0], n = numberOf(e.take);
    if (s && !(e.seconds > 0) && !F.brokenOff(s, n)) {   // he ended it, but nothing came from the camera or the microphone
      F.begins(s, n); done[film.sections.indexOf(s)] = false; save(); fail(nameOf(s) + ' was not recorded: ' + (e.note || 'nothing came from the microphone'));
    } else if (e.note && s) fail(nameOf(s) + ': ' + e.note);
    log('QF record saved ' + e.key + ' ' + e.take + ' ' + e.seconds + ' s');
    if (state === 'joining') { set('rec'); show(); }
    if (state === 'saving' && then) { var f = then; then = null; f(); }
    if (!$('shade').hidden) sheet();
  }

  // ---- ⋯: the takes of this section, its camera, the speed of the words. Nothing is recorded meanwhile. ----
  $('b-dots').addEventListener('click', function () { shut(); sheet(); });
  function closeSheet() { $('shade').hidden = true; $('sheet').textContent = ''; }
  $('shade').addEventListener('click', function (e) { if (e.target === $('shade')) closeSheet(); });
  function sheet() {
    var box = $('sheet'), s = sec(), name = nameOf(s);
    box.textContent = ''; box.setAttribute('aria-label', name); box.appendChild(el('b', 't', name));
    var trio = el('div', 'trio');
    ['none', 'front', 'back'].forEach(function (c) {
      trio.appendChild(btn(P.CAMERA_NAME[c], camOf(s) === c ? 'on' : '', function () { choose(s, c); show(); sheet(); }));
    });
    box.appendChild(trio);
    var pair = el('div', 'pair'), nudge = function (d) { return function () { wpm = P.nudge(wpm, d); try { localStorage.setItem('qf.rec.wpm', String(wpm)); } catch (e) {} sheet(); }; };
    pair.appendChild(btn('Slower', '', nudge(-P.WPM_STEP))); pair.appendChild(el('span', '', wpm + ' words a minute')); pair.appendChild(btn('Faster', '', nudge(P.WPM_STEP)));
    box.appendChild(pair);
    if (A && A.takeList) takeRows(box, s);
    box.appendChild(btn('Close', 'main', closeSheet));
    $('shade').hidden = false;
  }
  function takeRows(box, s) {
    var t = takesOf(s), pick = numberOf(t.pick), none = !pick || F.brokenOff(s, pick);
    box.appendChild(el('div', 'small', !t.takes.length ? 'No takes yet.' : t.takes.length + (t.takes.length === 1 ? ' take, ' : ' takes, ') + (none ? 'none in use' : 'take' + pick + ' in use')));
    if (!none && P.noPicture(camOf(s), used(s))) box.appendChild(el('div', 'small bad', 'take' + pick + ' is only your voice. Record it again to be seen, or tap Use to keep it.'));
    else if (!none && F.needsRedo(s, pick)) box.appendChild(el('div', 'small bad', 'The text changed after this take. Record it again, or tap Use to keep it.'));
    t.takes.forEach(function (k) {
      var info = k.info || {}, n = numberOf(k.name), used = n === pick && !none, video = k.files.indexOf(k.name + '.mp4') >= 0;
      box.appendChild(el('div', 'what', k.name + (used ? ' (in use)' : '') + ': ' + (info.seconds != null ? info.seconds + ' s' : '?') + ', ' + (video ? (info.camera || '') + ' camera' : 'voice only')
        + (F.brokenOff(s, n) ? ', not finished' : '') + (info.note ? ', ' + info.note : '')));
      var row = el('div', 'pair');
      row.appendChild(btn('Use ' + k.name, used ? 'on' : '', function () {   // his word: this take is good for the text as it is now
        var r = A.takePick(film.id, s.key, k.name);
        if (isError(r)) { fail(String(r).slice(6)); return; }
        F.heard(s, n);
        // 0.68: the film shows what this take has. Only a picture he chose stays over a filmed take.
        if (info.camera === 'none' || !(P.pictured(s) && camOf(s) === 'none')) choose(s, info.camera || (video ? 'front' : 'none'));
        done[parts[at]] = true; save(); show(); sheet();
      }));
      row.appendChild(btn('Play ' + k.name, '', function () { play(s, k.name + (video ? '.mp4' : '.wav'), video); }));
      box.appendChild(row);
    });
  }
  function play(s, file, video) {
    var box = $('player-box'); box.textContent = '';
    var m = el(video ? 'video' : 'audio'); m.controls = true; m.autoplay = true; m.setAttribute('playsinline', '');
    // What the player says goes to the log (the emulator test reads it) and a failure to the page, with its code.
    m.addEventListener('loadedmetadata', function () { log('QF play ok ' + file + ' ' + m.duration + ' s' + (video ? ' ' + m.videoWidth + 'x' + m.videoHeight : '')); });
    m.addEventListener('error', function () {
      var c = m.error ? m.error.code : 0, why = m.error && m.error.message ? m.error.message : '';
      log('QF play error ' + file + ' ' + c + ' ' + why); fail(file + ' does not play (error ' + c + (why ? ': ' + why : '') + ')');
    });
    m.src = 'takes/' + encodeURIComponent(film.id) + '/' + encodeURIComponent(s.key) + '/' + file;
    box.appendChild(m); $('player').style.display = 'flex';
  }
  function closePlayer() { var m = $('player-box').firstChild; if (m) m.pause(); $('player-box').textContent = ''; $('player').style.display = 'none'; }
  $('b-close-player').addEventListener('click', closePlayer);
  // The phone's BACK (MainActivity asks first): the player, then the sheet; then it leaves the page.
  window.onBack = function () {
    if ($('player').style.display === 'flex') { closePlayer(); return true; }
    if (!$('shade').hidden) { closeSheet(); return true; }
    return false;
  };

  window.addEventListener('pagehide', shut);
  window.addEventListener('resize', function () { footVar(); y = Math.min(top(), Math.max(end(), y)); place(); });
  set('idle'); show(); requestAnimationFrame(frame);
  window.QFRecordPage = { state: function () { return state; }, y: function () { return y; }, cam: function () { return opened; } };
  var gone = store.lost();   // 0.60: Android took the page away and it is open again: he starts when he is ready
  if (gone) fail(gone); else if (q.takes) sheet(); else begin();
})();
