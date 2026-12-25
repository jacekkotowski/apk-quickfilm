// The write screen: title, length, paste and split, editable sections with live word counts, saved by itself (0.35), Export.
// His words are never changed here: the page only passes the text to the core (which only normalises line ends
// and Unicode form) and marks what is over the budget.
(function () {
  var F = window.QFFilm, P = window.QFPrompter, store = window.QFStore.makeStore();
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
  if (!film) { fail('No such film. Go back to "‹ Films".'); document.querySelectorAll('.wrap button, #dock button').forEach(function (b) { b.disabled = true; }); return; }

  function status(text, cls) { var s = $('status'); s.textContent = text; s.className = 'count ' + (cls || ''); }
  // 0.35: no Save button. Every change is saved by itself AUTOSAVE_MS after the last one (and before Record, Make film,
  // Export and leaving the page); the slides are drawn then, as Save drew them before.
  var AUTOSAVE_MS = 800, saveTimer = null;
  function touchDirty() {
    dirty = true; status('Saving…', ''); ok(); if (!undoing) toast(); if (took) tally();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; if (!dirty) return; try { save(); drawSlides().catch(fail); } catch (e) { fail(e); } }, AUTOSAVE_MS);
  }

  // ---- the numbers: only counts and colours, the text is untouched. 0.60: whole seconds, and a section's share only
  // where words have to go: in a film that fits a card says "20 words", in one that is too long "45 / 38 words". ----
  function refreshNumbers() {
    var b = F.budget(film), t = b.total;
    var tot = $('total');
    tot.textContent = 'Total ' + t.words + (t.allowed != null ? ' / ' + t.allowed : '') + ' words';
    tot.className = 'count' + (t.over ? ' over' : '');
    // Seconds of speech at the desktop's rate, against the target: the top bar's first number and its bar.
    var al = $('allow');
    al.textContent = Math.round(t.seconds) + (b.limitSeconds ? ' / ' + b.limitSeconds : '') + ' s';
    al.title = 'At ' + b.rate + ' words per second';
    al.className = 'count' + (t.over ? ' over' : '');
    $('fill').style.width = (b.limitSeconds ? Math.min(100, t.seconds / b.limitSeconds * 100) : 0) + '%';
    $('progress').className = 'progress' + (t.over ? ' over' : '');
    $('progress').style.visibility = b.limitSeconds ? '' : 'hidden';
    // 0.59: too long: "12 s too long · Cut" stands in place of the seconds and the bar, and only then.
    var cut = $('b-cut'); cut.hidden = !t.over; al.hidden = !!t.over; $('progress').hidden = !!t.over;
    if (t.over) cut.textContent = overBy() + ' s too long · Cut';
    b.sections.forEach(function (s, i) {
      if (!counts[i]) return;
      counts[i].textContent = s.words + (s.over ? ' / ' + s.allowed : '') + (s.words === 1 && !s.over ? ' word' : ' words');
      counts[i].className = 'count' + (s.over ? ' over' : '');
      cards[i].classList.toggle('over', !!s.over);
      var text = film.sections[i].text;
      overs[i].textContent = s.over && s.overStart >= 0 ? 'Over the budget from here: ' + text.slice(s.overStart) : '';
    });
  }

  function overBy() { var b = F.budget(film); return b.limitSeconds ? Math.max(1, Math.ceil(b.total.seconds - b.limitSeconds)) : 0; }
  // ---- 0.59: a sheet of big choices from the bottom; a tap outside closes it ----
  function closeSheet() { $('shade').hidden = true; $('sheet').textContent = ''; }
  function sheet(title, options) {
    var box = $('sheet'); box.textContent = ''; box.setAttribute('aria-label', title);
    box.appendChild(el('b', 't', title));
    options.forEach(function (o) { box.appendChild(btn(o.text, '', function () { closeSheet(); o.fn(); })); box.appendChild(el('div', 'small', o.sub)); });
    $('shade').hidden = false;
  }
  $('shade').addEventListener('click', function (e) { if (e.target === $('shade')) closeSheet(); });
  window.onBack = function () { var open = !$('shade').hidden; if (open) closeSheet(); return open; };   // the phone's BACK (MainActivity)
  function under(e) { window.scrollBy(0, e.getBoundingClientRect().top - topBar() - 8); }
  // Too long: one button, two ways. By hand: the section furthest over its share opens with the cursor where the extra words begin.
  $('b-cut').addEventListener('click', function () {
    sheet('Cut ' + overBy() + ' seconds', [
      { text: '☢️ Cut it for me', sub: 'You see every change before you accept it.', fn: function () { askAi('cut'); under($('ai-msg')); } },
      { text: 'I\'ll cut it myself', sub: 'Opens the longest section where the extra words begin.', fn: function () {
        var best = 0, secs = F.budget(film).sections, by = function (s) { return s.words - s.allowed; };
        secs.forEach(function (s, i) { if (by(s) > by(secs[best])) best = i; });
        var ta = areas[best], at = secs[best].overStart >= 0 ? secs[best].overStart : ta.value.length;
        ta.focus({ preventScroll: true }); ta.setSelectionRange(at, at); under(cards[best]);
      } }]);
  });
  // ---- 0.59: "Section 1 split. Undo" for UNDO_MS, gone with the next change ----
  var UNDO_MS = 10000, undoing = false, toastTimer = null;
  function toast(text, before) {
    var box = $('toast'); clearTimeout(toastTimer); box.textContent = ''; box.hidden = !text;
    if (!text) return;
    box.appendChild(el('span', '', text));
    if (before) box.appendChild(btn('Undo', '', function () { try { film = F.fromJSON(before); toast(); touchDirty(); renderSections(); ok(); log('QF undo'); } catch (e) { fail(e); } }));
    toastTimer = setTimeout(function () { toast(); }, UNDO_MS);
  }
  function changed(text, before) {
    undoing = true; try { touchDirty(); } finally { undoing = false; }
    renderSections(); toast(text, before); ok();
  }
  // The number of a section's newest take, 0 for none (film.js split and join mark the takes made before the change).
  function newestTake(key) {
    if (!window.Android || !window.Android.takeList) return 0;
    try { return JSON.parse(window.Android.takeList(film.id, key)).takes.reduce(function (n, t) { return Math.max(n, Number(String(t.name).slice(4)) || 0); }, 0); } catch (e) { return 0; }
  }
  function redoNote(s) { return s.redo ? ' Record ' + F.label(film, film.sections.indexOf(s)) + ' again.' : ''; }
  // Under the section being written: split it at the cursor, or join it with its neighbour.
  function editRow(i, card, ta) {
    var row = el('div', 'bar editrow'), n = film.sections.length, j = i === n - 1 ? i - 1 : i;
    var hint = el('span', 'small');
    function add(text, fn) { var b = btn(text, 'alt', fn); b.addEventListener('pointerdown', function (e) { e.preventDefault(); }); row.appendChild(b); }   // the text keeps its cursor
    add('Split here', function () {
      try {
        var before = F.toJSON(film), name = F.label(film, i), s = film.sections[i], at = F.splitSection(film, i, ta.selectionStart, newestTake);
        if (at < 0) { hint.textContent = 'First tap in the text where the new section should begin.'; return; }
        try { if (s.kind === 'middle') localStorage.setItem(P.cameraKey(film.id, film.sections[at].key), cameraOf(s)); } catch (x) {}
        log('QF split ' + i); changed((s.kind === 'middle' ? 'Section ' : '') + name + ' split in two.' + redoNote(s), before);
      } catch (e) { fail(e); }
    });
    if (F.canJoin(film, j)) add('Join ' + F.label(film, j) + ' + ' + F.label(film, j + 1), function () {
      try {
        var before = F.toJSON(film), names = F.label(film, j) + ' and ' + F.label(film, j + 1), r = F.joinSections(film, j, newestTake);
        log('QF join ' + j); changed(names + ' joined.' + (r.lost ? ' One slide or photo was left out.' : '') + redoNote(film.sections[j]), before);
      } catch (e) { fail(e); }
    });
    row.appendChild(hint);
    ta.addEventListener('focus', function () { cards.forEach(function (c) { c.classList.toggle('editing', c === card); }); hint.textContent = ''; });
    return row;
  }

  // ---- title and length ----
  function renderLength() {
    [['len-60', 60], ['len-180', 180], ['len-none', null]].forEach(function (p) {
      var b = $(p[0]); b.className = film.length === p[1] ? 'on' : 'alt';
      b.setAttribute('aria-pressed', film.length === p[1] ? 'true' : 'false');
    });
    summary();
  }
  // 0.35: the folded settings in one line: "1 min · No music · No cover · ☢️ AI ›".
  function summary() {
    var len = film.length === 60 ? '1 min' : film.length === 180 ? '3 min' : 'No limit', mus = 'No music';
    try { if (window.Android && window.Android.musicName) mus = String(window.Android.musicName(film.id)) || 'No music'; } catch (e) {}
    $('more-sum').textContent = len + ' · ' + (mus === 'No music' ? mus : '♪ ' + mus) + ' · ' + (film.cover ? 'Cover' : 'No cover') + ' · ☢️ AI ›';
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
    readTakes();
    film.sections.forEach(function (s, i) {
      var card = el('div', 'card'), head = el('div', 'head'), name = F.label(film, i);
      head.appendChild(el('b', '', name));
      var cnt = el('span', 'count', ''); head.appendChild(cnt);
      card.appendChild(head);
      var ta = el('textarea'); ta.id = 'sec-' + i; ta.value = s.text; placeholderOf(ta, i);
      ta.setAttribute('aria-label', (i === 0 ? 'Intro' : i === n - 1 ? 'Outro' : 'Section ' + name) + ' text');
      ta.addEventListener('input', function () { F.setText(film, i, ta.value); touchDirty(); refreshNumbers(); grow(ta); slideStat(i); takeStat(i); placeholderOf(ta, i); });
      card.appendChild(ta);
      var ov = el('div', 'overtext'); card.appendChild(ov);
      card.appendChild(editRow(i, card, ta));
      // One row: Record, "✓ take 2" / "not recorded", and on the right the slide: "Slide N",
      // its kind and its last step small (0.35; the camera is chosen on the Record screen). 0.32: fingers on the header.
      var bar = recordRow(i);
      bar.className = 'bar ctl';
      card.appendChild(bar);
      card.appendChild(staleRow(i));
      if (i > 0 && i < n - 1) {
        var sb = slideBox(i, card), open = sb.querySelector('.slideopen');
        if (open) bar.appendChild(open);
        else { var ck = el('span', 'slidekind', P.CAMERA_NAME[cameraOf(s)]); bar.appendChild(ck); }
        fingers(card, head, i, bar);   // 0.32: move by the header, swipe right to remove
        card.appendChild(sb);
      }
      box.appendChild(card);
      areas.push(ta); cards.push(card); counts.push(cnt); overs.push(ov);
      grow(ta); takeStat(i);
    });
    refreshNumbers(); tally();
  }
  // 0.35: how many sections have a take: "2 of 5 recorded" at the top. On the PC (no phone) nothing is said. 0.60: counted
  // again with every change, because a take whose words are no longer the section's does not count (film.js needsRedo).
  var took = null;   // which sections have a take that still fits their text; null without the phone
  function tally() {
    took = phoneTakes() ? film.sections.map(function (s) { return !!takesOf(s); }) : null;
    $('recd').textContent = took ? took.filter(Boolean).length + ' of ' + took.length + ' recorded' : '';
    nextStep();
  }
  // 0.59: one main button that knows the next step. The film cannot be made while a section has no take (Cut.plan). 0.61: a
  // section with nothing to read is asked for first ("Write 2"); then everything that has no take is read out loud in one go;
  // "Make film" comes after the last one.
  var next = -1, toRead = [];
  function nextStep() {
    var open = took ? film.sections.map(function (_, i) { return i; }).filter(function (i) { return !took[i]; }) : [];
    var empty = open.filter(function (i) { return !F.countWords(F.spoken(film.sections[i])); });
    toRead = empty.length ? [] : open; next = empty.length ? empty[0] : open.length ? open[0] : -1;
    var b = $('b-step'); b.hidden = next < 0; $('b-make').hidden = next >= 0;
    cards.forEach(function (c, i) { c.classList.toggle('next', i === next); });
    if (next >= 0) b.textContent = empty.length ? 'Write ' + F.label(film, next) : open.length === film.sections.length ? '● Read it out loud'
      : open.length === 1 ? '● Record ' + F.label(film, next) : '● Record the other ' + open.length;
  }
  $('b-step').addEventListener('click', function () {
    if (next < 0) return;
    if (toRead.length) { openReading('&read=1'); return; }
    areas[next].focus({ preventScroll: true }); under(cards[next]);
  });
  // 0.31.1: an empty middle section with words on its own slide reads them (film.js spoken); its text box says so.
  function placeholderOf(ta, i) {
    var s = film.sections[i];
    ta.placeholder = s && !F.countWords(s.text) && F.countWords(F.spoken(s)) ? 'Empty: you will read the words of Slide ' + F.label(film, i) + '.' : '';
  }
  // A section's text box is as tall as its text (at least the stylesheet's 64 px), so short sections take little room.
  function grow(ta) { ta.style.height = 'auto'; if (ta.scrollHeight) ta.style.height = (ta.scrollHeight + 2) + 'px'; }
  // ---- record (step 2): one Record button per section, and its takes as the phone has them ----
  var picks = {};   // section key -> its take in use ("take2", '' none), read when the sections are drawn: typing asks the phone nothing
  function phoneTakes() { return !!(window.Android && window.Android.takeList); }
  function readTakes() {
    picks = {};
    if (phoneTakes()) film.sections.forEach(function (s) {
      try { var t = JSON.parse(window.Android.takeList(film.id, s.key)); picks[s.key] = t.takes.length ? String(t.pick || t.takes[0].name) : ''; } catch (e) { picks[s.key] = ''; }
    });
  }
  function takeNo(s) { return Number((picks[s.key] || '').slice(4)) || 0; }
  // The take in use ("take2"), '' when the section has none, when it holds other words (0.60: his text changed after it; a
  // split or a join: 0.59), or without the phone.
  function takesOf(s) { return takeNo(s) && !F.needsRedo(s, takeNo(s)) ? picks[s.key] : ''; }
  // "✓ take 2", "not recorded", or, 0.60, the line under the row: "The text changed after take 2." and his way out: "Keep 3 as recorded".
  function takeStat(i) {
    var s = film.sections[i], st = $('takestat-' + i), row = $('stale-' + i), n = takeNo(s), good = !!takesOf(s);
    var off = !n || F.brokenOff(s, n);   // 0.61: no take that he ended himself
    if (st) { st.textContent = !phoneTakes() ? '' : good ? '✓ take ' + n : off ? 'not recorded' : ''; st.className = 'takestat' + (good ? ' done' : ''); st.disabled = !n; }
    if (row) { row.hidden = off || good; row.firstChild.textContent = 'The text changed after take ' + n + '.'; }
  }
  function staleRow(i) {
    var row = el('div', 'bar stale'); row.id = 'stale-' + i; row.hidden = true;
    row.appendChild(el('span'));
    row.appendChild(btn('Keep ' + F.label(film, i) + ' as recorded', 'alt', function () {
      var s = film.sections[i]; F.heard(s, takeNo(s)); touchDirty(); takeStat(i); log('QF take kept ' + s.key + ' ' + takeNo(s));
    }));
    return row;
  }
  // The camera of a middle section (the same stored choice as on the record page): None is voice only.
  function cameraOf(s) { var c = 'none'; try { c = localStorage.getItem(P.cameraKey(film.id, s.key)) || 'none'; } catch (e) {} return P.cameraFor(s.kind, c); }
  // The reading screen (record.js): everything that still needs a take (&read=1), one section (&key=K), its takes (&takes=1).
  function openReading(what) {
    try {
      clearTimeout(saveTimer); save();
      try { sessionStorage.setItem('qf.fromWrite', film.id); } catch (x) {}   // its ✕ goes back here
      location.href = 'record.html?id=' + encodeURIComponent(film.id) + what;
    } catch (e) { fail(e); }
  }
  function keyOf(i) { return '&key=' + encodeURIComponent(film.sections[i].key); }
  function recordRow(i) {
    var bar = el('div', 'bar'), name = i > 0 && i < film.sections.length - 1 ? 'section ' + F.label(film, i) : 'the ' + F.label(film, i).toLowerCase();
    var st = btn('', 'takestat', function () { openReading(keyOf(i) + '&takes=1'); }); st.id = 'takestat-' + i; st.setAttribute('aria-label', 'Takes of ' + name);
    bar.appendChild(btn('Record ' + F.label(film, i), 'alt', function () { openReading(keyOf(i)); }));
    bar.appendChild(st);
    bar.appendChild(el('span', 'grow'));
    return bar;
  }
  // ---- slide (0.14): a voice section (camera None) may have a template instead of the text card. 0.28: Auto (the
  // default) picks it from his text (film.js autoSlide); the kind and its fields sit in a panel that "Slide N" opens,
  // so the page shows one row per section. Next to the button: what the film will show, and the last step small. ----
  var KIND_NAME = { auto: 'Auto', none: 'None', photo: 'Photo', title: 'Title', points: 'Points', number: 'Number', code: 'Code', chart: 'Chart', diagram: 'Diagram', scene: '☢️ Idea' };
  function field(box, id, labelText, value, multi, onInput) {
    var lab = el('label', '', labelText); lab.setAttribute('for', id);
    var f = multi ? el('textarea') : el('input'); f.id = id; if (!multi) f.type = 'text';
    f.value = value; if (multi) f.style.minHeight = '80px';
    f.addEventListener('input', function () { onInput(f.value); });
    box.appendChild(lab); box.appendChild(f); return f;
  }
  var openSlide = {};   // section key -> its panel is open
  // What the section will show, in a few words: "Auto: Points", "Auto: no slide", "Chart", "None", "Photo".
  function slideStat(i) {
    var s = film.sections[i], st = $('slidestat-' + i);
    if (!st || !s) return;
    var o = F.slideOf(s, film), auto = !s.photo && !s.slide && !s.noSlide;
    // 0.35: the kind only, small ("Points", "Title", "No slide"); "Auto:" is said inside the panel.
    st.textContent = s.photo ? 'Photo' : auto ? (o.slide ? KIND_NAME[o.slide.kind] : 'No slide') : s.noSlide ? 'No slide' : KIND_NAME[s.slide.kind];
    st.title = auto ? 'Auto: picked from your text' : '';
    var why = $('slideauto-' + i);
    if (why) why.textContent = !auto ? '' : o.slide ? 'Picked from your text: ' + KIND_NAME[o.slide.kind] + '. Choose a kind to change it.'
      : 'Your text has no lines, arrows, "name: number" lines or a single number, so the film shows the text card. Choose a kind to make a slide.';
    var th = $('slidethumb-' + i), r = previews[s.key];
    if (th) { th.textContent = ''; if (r && r.pngs.length) { var im = el('img'); im.src = r.pngs[r.pngs.length - 1]; im.alt = ''; im.className = r.columns ? 'thumb board' : 'thumb'; th.appendChild(im); } else th.appendChild(el('span', 'none')); }
  }
  // 0.35: the panel opens under the card and closes with "Slide N" or with "Done N" at its bottom; closing puts the
  // card's header back where it was on the screen when the panel opened (at least under the top bar), so the page
  // does not land on later sections.
  var headAt = {};   // section key -> the header's top on the screen when its panel opened
  function topBar() { var t = $('top'); return t ? Math.ceil(t.getBoundingClientRect().height) : 0; }
  function slideBox(i, card) {
    var s = film.sections[i], box = el('div', 'slidebox'), lab = F.label(film, i);
    if (cameraOf(s) !== 'none') return box;   // a camera section shows its own picture
    var sl = s.slide, kind = s.photo ? 'photo' : sl ? sl.kind : s.noSlide ? 'none' : 'auto';
    var panel = el('div', 'slidepanel'); panel.id = 'slidepanel-' + i;
    var head = el('span', 'slideopen');
    function toggle(open) {
      var h = card ? card.querySelector('.head') : null;
      if (open && h) headAt[s.key] = h.getBoundingClientRect().top;
      openSlide[s.key] = open; panel.style.display = open ? '' : 'none'; openBtn.className = open ? 'on' : 'alt';
      openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (!open && h) {
        var want = Math.max(topBar(), headAt[s.key] != null ? headAt[s.key] : topBar());
        window.scrollBy(0, h.getBoundingClientRect().top - want);
      }
    }
    var openBtn = btn('Slide ' + lab, openSlide[s.key] ? 'on' : 'alt', function () { toggle(!openSlide[s.key]); });
    openBtn.setAttribute('aria-expanded', openSlide[s.key] ? 'true' : 'false');
    var stat = el('span', 'slidekind'); stat.id = 'slidestat-' + i;
    var thumb = el('span', 'slidethumb'); thumb.id = 'slidethumb-' + i;
    stat.addEventListener('click', function () { toggle(!openSlide[s.key]); });
    thumb.addEventListener('click', function () { toggle(!openSlide[s.key]); });
    head.appendChild(openBtn); head.appendChild(stat); head.appendChild(thumb);
    box.appendChild(head);
    panel.style.display = openSlide[s.key] ? '' : 'none';
    box.appendChild(panel);
    var pick = el('select'); pick.id = 'slide-' + i; pick.setAttribute('aria-label', 'Slide of section ' + lab);
    // 0.40: "☢️ Idea" (a scene made by ☢️ Slides) is listed only while the section has one: it cannot be made by hand.
    Object.keys(KIND_NAME).forEach(function (k) { if (k === 'scene' && kind !== 'scene') return; var o = el('option', '', 'Slide: ' + KIND_NAME[k]); o.value = k; if (k === kind) o.selected = true; pick.appendChild(o); });
    panel.appendChild(pick);
    var autoWhy = el('div', 'small'); autoWhy.id = 'slideauto-' + i; panel.appendChild(autoWhy);
    var fields = el('div'), problems = el('div', 'overtext slideprob');
    // The fields are text boxes; what is parsed from them is saved in the film. A chart or diagram line that does not parse is named, and not saved.
    function put(next) {
      try { F.setSlide(film, i, next); touchDirty(); } catch (e) { fail(e); return; }
      if ($('sec-' + i)) placeholderOf($('sec-' + i), i);
      var cur = film.sections[i].slide, msg = F.slideProblems(cur);
      if (cur && cur.kind === 'chart') msg = msg.concat(F.parseChart(chartText).bad.map(function (b) { return 'Line ' + b.line + ' is not "name: value": ' + b.text; }));
      if (cur && cur.kind === 'diagram') msg = msg.concat(F.parseDiagram(diagramText).bad.map(function (b) { return 'Line ' + b.line + ' is not "A -> B": ' + b.text; }));
      problems.textContent = msg.join(' ');
      slideStat(i);
    }
    var chartText = sl && sl.kind === 'chart' ? sl.rows.map(function (r) { return r.label + ': ' + r.value; }).join('\n') : '';
    var diagramText = sl && sl.kind === 'diagram' ? sl.edges.map(function (e) { return e.from + ' -> ' + e.to; }).join('\n') : '';
    function build() {
      fields.textContent = ''; var p = 'sl' + i + '-', cur = film.sections[i].slide || {};
      if (kind === 'photo') { photoFields(i, fields); problems.textContent = ''; return; }
      if (kind === 'title') {
        field(fields, p + 'title', 'Title', cur.title || '', false, function (v) { cur.title = v; put({ kind: 'title', title: cur.title || '', subtitle: cur.subtitle || '' }); });
        field(fields, p + 'subtitle', 'Subtitle', cur.subtitle || '', false, function (v) { cur.subtitle = v; put({ kind: 'title', title: cur.title || '', subtitle: cur.subtitle || '' }); });
      } else if (kind === 'points') {
        field(fields, p + 'points', 'Points (one per line, 2 to 5)', (cur.points || []).join('\n'), true, function (v) { put({ kind: 'points', points: v.split('\n').filter(function (x) { return x.trim(); }) }); });
      } else if (kind === 'number') {
        field(fields, p + 'number', 'Number', cur.number || '', false, function (v) { cur.number = v; put({ kind: 'number', number: cur.number || '', caption: cur.caption || '' }); });
        field(fields, p + 'caption', 'Caption', cur.caption || '', false, function (v) { cur.caption = v; put({ kind: 'number', number: cur.number || '', caption: cur.caption || '' }); });
      } else if (kind === 'code') {
        var upd = function () { put({ kind: 'code', a: cur.a || '', b: cur.b || '', cross: cur.cross || '' }); };
        field(fields, p + 'a', 'Code A (lines up to ' + F.CODE_MAX + ' characters)', cur.a || '', true, function (v) { cur.a = v; upd(); });
        field(fields, p + 'b', 'Code B', cur.b || '', true, function (v) { cur.b = v; upd(); });
        field(fields, p + 'cross', 'Word where the view moves from A to B', cur.cross || '', false, function (v) { cur.cross = v; upd(); });
        var bar = el('div', 'bar'); bar.appendChild(btn('☢️ Code ' + F.label(film, i), 'alt', function () { askCode(i); })); fields.appendChild(bar);
        var cout = el('div'); cout.id = 'codeai-' + i; fields.appendChild(cout);
      } else if (kind === 'scene') {
        fields.appendChild(el('div', 'small', 'Made by ☢️ Slides: ' + (cur.idea || '') + ' Choose another kind to replace it.'));
        (cur.cues || []).forEach(function (c, k) { fields.appendChild(el('div', 'small', 'Step ' + (k + 1) + ' on "' + c + '"' + ((cur.shows || [])[k] ? ': ' + cur.shows[k] : ''))); });
      } else if (kind === 'chart') {
        field(fields, p + 'rows', 'Lines "name: value"', chartText, true, function (v) { chartText = v; put({ kind: 'chart', rows: F.parseChart(v).rows }); });
      } else if (kind === 'diagram') {
        field(fields, p + 'edges', 'Lines "A -> B"', diagramText, true, function (v) { diagramText = v; put({ kind: 'diagram', edges: F.parseDiagram(v).edges }); });
      }
      var cs = film.sections[i].slide;
      problems.textContent = F.slideProblems(cs).join(' ');
      slideStat(i);
    }
    pick.addEventListener('change', function () {
      var old = film.sections[i].slide;
      if (pick.value === 'scene' && !(old && old.kind === 'scene')) { pick.value = kind; return; }   // the scene he left is gone
      kind = pick.value;
      if (kind === 'photo') { F.setPhoto(film, i, film.sections[i].photo || { move: 'auto' }); touchDirty(); build(); return; }
      if (film.sections[i].photo) F.setPhoto(film, i, null);
      if (kind === 'auto') F.setSlide(film, i, null);
      else if (kind === 'none') F.setSlide(film, i, { kind: 'none' });
      else if (!old || old.kind !== kind) F.setSlide(film, i, { kind: kind });
      touchDirty(); build();
    });
    var prev = el('div', 'slideprev'); prev.id = 'slideprev-' + i;
    panel.appendChild(fields); panel.appendChild(problems); panel.appendChild(prev);
    var done = el('div', 'bar'); done.appendChild(btn('Done ' + lab, '', function () { toggle(false); })); panel.appendChild(done);
    showPreview(prev, s.key);
    // The panel is not in the page yet: slideStat finds its parts by id once renderSections has added the card.
    build();
    setTimeout(function () { slideStat(i); }, 0);
    return box;
  }

  // ---- photo (0.21): a voice section may show a photo, moved as on the desktop (Moves.java). The phone copies the picked or
  // taken photo to films/<film>/<key>/photo.jpg (upright, resized) and answers window.onPhoto({t: set|cancel|error, key}). ----
  var MOVE_NAME = { auto: 'Auto', push_in: 'Push in', pull_out: 'Pull out', pan_left: 'Pan left', pan_right: 'Pan right', tilt_up: 'Tilt up',
    tilt_down: 'Tilt down', drift_left: 'Drift left', drift_right: 'Drift right', rise: 'Rise (a tall photo)', static: 'Static' };
  var photoSeen = {};   // key -> a number that changes when the phone kept a new photo (the picture is re-read)
  function photoFields(i, box) {
    var s = film.sections[i], lab = F.label(film, i), bar = el('div', 'bar');
    function ask(how) {
      var has = !!(window.Android && window.Android[how]), m = $('photoprev-' + i);
      if (!has) { if (m) m.textContent = 'Photos need the phone.'; return; }
      var r = String(window.Android[how](film.id, s.key));
      if (r.indexOf('error:') === 0 && m) { m.textContent = 'The photo was not kept: ' + r.slice(6); }
    }
    bar.appendChild(btn('Gallery ' + lab, 'alt', function () { ask('photoPick'); }));
    bar.appendChild(btn('Take photo ' + lab, 'alt', function () { ask('photoTake'); }));
    box.appendChild(bar);
    var mv = el('select'); mv.id = 'move-' + i; mv.setAttribute('aria-label', 'Move of the photo of section ' + lab);
    F.PHOTO_MOVES.forEach(function (k) { var o = el('option', '', 'Move: ' + MOVE_NAME[k]); o.value = k; if (k === (s.photo && s.photo.move)) o.selected = true; mv.appendChild(o); });
    mv.addEventListener('change', function () { F.setPhoto(film, i, { move: mv.value }); touchDirty(); });
    box.appendChild(mv);
    var prev = el('div', 'slideprev'); prev.id = 'photoprev-' + i; box.appendChild(prev);
    showPhoto(i);
  }
  function showPhoto(i, note) {
    var box = $('photoprev-' + i), s = film.sections[i];
    if (!box || !s) return;
    box.textContent = '';
    if (!window.Android) { box.appendChild(el('div', 'small', 'Photos need the phone.')); return; }
    var im = el('img'); im.alt = 'Photo of section ' + F.label(film, i); im.style.width = '64px'; im.style.height = '114px'; im.style.objectFit = 'cover'; im.style.border = '1px solid #4a5868';
    var msg = el('div', 'small' + (note ? ' bad' : ''), note || '');
    im.addEventListener('error', function () { im.style.display = 'none'; if (!note) msg.textContent = 'No photo yet: Gallery or Take photo.'; });
    im.src = 'takes/' + encodeURIComponent(film.id) + '/' + encodeURIComponent(s.key) + '/photo.jpg?v=' + (photoSeen[s.key] || 0);
    box.appendChild(im); box.appendChild(msg);
  }
  // ---- the cover (0.25): his picture for the film's first 2.0 s, picked or taken like a photo, kept by the phone as
  // films/<film>/cover/photo.jpg (the same window.onPhoto answer, key "cover"). ----
  function renderCover() {
    var bar = $('cover-bar');
    bar.textContent = '';
    function ask(how) {
      if (!(window.Android && window.Android[how])) { $('coverprev').textContent = 'A cover needs the phone.'; return; }
      var r = String(window.Android[how](film.id, F.COVER_KEY));
      if (r.indexOf('error:') === 0) $('coverprev').textContent = 'The cover was not kept: ' + r.slice(6);
    }
    bar.appendChild(btn('Gallery cover', 'alt', function () { ask('photoPick'); }));
    bar.appendChild(btn('Take photo cover', 'alt', function () { ask('photoTake'); }));
    if (film.cover) bar.appendChild(btn('No cover', 'alt', function () { F.setCover(film, false); if (window.Android && window.Android.coverOff) window.Android.coverOff(); touchDirty(); renderCover(); }));
    showCover(); summary();
  }
  function showCover(note) {
    var box = $('coverprev');
    box.textContent = '';
    if (!film.cover && !note) return;
    var msg = el('div', 'small' + (note ? ' bad' : ''), note || '');
    if (film.cover && window.Android) {
      var im = el('img'); im.alt = 'Cover'; im.style.width = '64px'; im.style.height = '114px'; im.style.objectFit = 'cover'; im.style.border = '1px solid #4a5868';
      im.addEventListener('error', function () { im.style.display = 'none'; if (!note) msg.textContent = 'The cover picture is missing: Gallery cover or Take photo cover.'; });
      im.src = 'takes/' + encodeURIComponent(film.id) + '/' + F.COVER_KEY + '/photo.jpg?v=' + (photoSeen[F.COVER_KEY] || 0);
      box.appendChild(im);
    }
    box.appendChild(msg);
  }
  window.onPhoto = function (ev) {
    var i = -1;
    film.sections.forEach(function (s, k) { if (s.key === ev.key) i = k; });
    if (ev.key === F.COVER_KEY) {
      if (ev.t === 'set') { photoSeen[ev.key] = (photoSeen[ev.key] || 0) + 1; F.setCover(film, true); touchDirty(); renderCover(); log('QF cover kept ' + ev.w + 'x' + ev.h); }
      else if (ev.t === 'error') { showCover('The cover was not kept: ' + (ev.message || 'unknown error')); log('QF cover error ' + ev.message); }
      return;
    }
    if (i < 0) return;
    if (ev.t === 'set') { photoSeen[ev.key] = (photoSeen[ev.key] || 0) + 1; showPhoto(i); log('QF photo kept ' + ev.key + ' ' + ev.w + 'x' + ev.h); }
    else if (ev.t === 'error') { showPhoto(i, 'The photo was not kept: ' + (ev.message || 'unknown error')); log('QF photo error ' + ev.key + ' ' + ev.message); }
  };

  // ---- drawing the slides (js/core/slides.js): on Save and before Make film. Each ready slide is drawn once per
  // change, its steps saved to films/<film>/<key>/slide/ on the phone; a section without one gets the text card. ----
  var S = window.QFSlides, drawn = {}, previews = {}, drawQueue = Promise.resolve();
  function showPreview(box, key) {
    box = box || null; if (!box) return;
    box.textContent = '';
    var r = previews[key];
    if (!r) return;
    var row = el('div', 'bar');
    r.pngs.forEach(function (png, k) {
      var im = el('img'); im.src = png; im.alt = 'Step ' + k; im.style.width = r.columns ? '128px' : '64px'; im.style.height = '114px'; im.style.border = '1px solid #4a5868';
      row.appendChild(im);
    });
    box.appendChild(row);
    box.appendChild(el('div', 'small', r.steps + (r.steps === 1 ? ' step' : ' steps') + (r.auto ? ', picked from your text' : '')));
    // 0.30: the code board: the camera holds on A, pans to B on his words, holds on B.
    if (r.kind === 'code') box.appendChild(el('div', 'small' + (r.cross ? '' : ' bad'), r.cross
      ? 'The view moves from A to B when you say "' + r.parts[1].split(/\s+/).slice(0, 3).join(' ') + '".'
      : 'Your text has neither the cross word nor an empty line, so the view moves from A to B in the middle of the section.'));
  }
  function drawOne(i) {
    var s = film.sections[i], o = F.slideOf(s, film), sl = o.slide, br = window.Android && window.Android.savePng ? window.Android : null;
    // 0.28: a picked slide (Auto) only for a voice section; a camera section shows his face.
    if (o.auto && cameraOf(s) !== 'none') sl = null;
    // A code board's pan is timed by his words around the cross word (or his empty line), so his text is part of what was drawn.
    var ready = !!sl && S.KINDS.indexOf(sl.kind) >= 0 && !F.slideProblems(sl).length, sig = ready ? JSON.stringify(sl) + (sl.kind === 'code' ? '|' + s.text : '') : '';
    if (drawn[s.key] === sig) return Promise.resolve();
    if (!ready) {
      if (br) S.remove(br, film.id, s.key);
      delete previews[s.key]; drawn[s.key] = ''; showPreview($('slideprev-' + i), s.key); slideStat(i);
      return Promise.resolve();
    }
    return S.render(sl, { said: s.text }).then(function (r) {
      if (br) S.save(br, film.id, s.key, r);
      r.auto = o.auto; previews[s.key] = r; drawn[s.key] = sig; showPreview($('slideprev-' + i), s.key); slideStat(i);
      log('QF slide drawn ' + s.key + ' ' + r.kind + ' ' + r.steps + ' steps' + (o.auto ? ' (picked from the text)' : ''));
    }, function (e) {
      if (br) S.remove(br, film.id, s.key);
      delete previews[s.key]; drawn[s.key] = '';
      throw new Error('Section ' + F.label(film, i) + ': the slide was not drawn (' + (e && e.message || e) + '); the film shows the text card.');
    });
  }
  // One drawing at a time, in section order. A slide that cannot be drawn does not stop the ones after it (0.56); the
  // faults come together at the end.
  function drawSlides() {
    drawQueue = drawQueue.catch(function () {}).then(function () {
      var p = Promise.resolve(), faults = [];
      film.sections.forEach(function (s, i) { if (i > 0 && i < film.sections.length - 1) p = p.then(function () { return drawOne(i); }).catch(function (e) { faults.push(String(e && e.message || e)); }); });
      return p.then(function () { if (faults.length) throw new Error(faults.join(' ')); });
    });
    return drawQueue;
  }
  // ---- 0.32: fingers on a middle section's header. Up or down: the section floats under the finger and the others
  // make room; let go and it is moved there (only among the middle sections). Right: it glows neon red; let go past
  // SWIPE_ASK of its width and it asks before removing (Keep puts it back); a shorter swipe springs back. Intro and
  // outro have no gestures. The first LOCK pixels decide between moving and swiping. ----
  var SWIPE_ASK = 0.35, LOCK = 8, EDGE = 60;
  function fingers(card, head, i, bar) {
    head.classList.add('grip');
    head.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      // No text selection and no browser drag of selected text: either cancels the finger (pointercancel).
      e.preventDefault(); try { window.getSelection().removeAllRanges(); } catch (x) {}
      var x0 = e.clientX, y0 = e.clientY, s0 = window.scrollY, mode = null, target = i, w = card.offsetWidth || 1, dxNow = 0, mids = [], gapPx = 0;
      try { head.setPointerCapture(e.pointerId); } catch (x) {}
      function startDrag() {
        cards.forEach(function (c, k) { var r = c.getBoundingClientRect(); mids[k] = r.top + window.scrollY + r.height / 2; });
        var r = card.getBoundingClientRect(), next = cards[i + 1] ? cards[i + 1].getBoundingClientRect() : null;
        gapPx = next ? next.top - r.top - r.height : 10;
        card.classList.add('lifted');
        cards.forEach(function (c, k) { if (k !== i) c.classList.add('moving'); });
      }
      function dragTo(clientY) {
        if (clientY < EDGE) window.scrollBy(0, -12); else if (clientY > window.innerHeight - EDGE) window.scrollBy(0, 12);
        var dy = clientY - y0 + window.scrollY - s0, centre = mids[i] + dy, h = card.offsetHeight + gapPx;
        target = i;
        for (var k = 1; k < cards.length - 1; k++) {
          if (k < i && centre < mids[k]) target = Math.min(target, k);
          if (k > i && centre > mids[k]) target = Math.max(target, k);
        }
        card.style.transform = 'translateY(' + Math.round(dy) + 'px) scale(1.02)';
        cards.forEach(function (c, k) {
          if (k === i) return;
          c.style.transform = target < i && k >= target && k < i ? 'translateY(' + h + 'px)' : target > i && k > i && k <= target ? 'translateY(' + (-h) + 'px)' : '';
        });
      }
      function swipeTo(dx) {
        dxNow = dx;
        var a = Math.min(1, dx / (w * SWIPE_ASK));
        card.style.transform = 'translateX(' + Math.round(dx) + 'px)';
        card.style.borderColor = 'rgba(255, 45, 95, ' + a.toFixed(2) + ')';
        card.style.boxShadow = '0 0 ' + Math.round(18 * a) + 'px rgba(255, 45, 95, ' + (0.9 * a).toFixed(2) + ')';
      }
      function clear() { cards.forEach(function (c) { c.classList.remove('lifted', 'moving'); c.style.transform = ''; c.style.boxShadow = ''; c.style.borderColor = ''; }); }
      function move(ev) {
        var dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!mode) {
          if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) return;
          mode = Math.abs(dy) >= Math.abs(dx) ? 'drag' : dx > 0 ? 'swipe' : 'none';
          if (mode === 'drag') startDrag();
        }
        if (mode === 'drag') dragTo(ev.clientY);
        else if (mode === 'swipe') swipeTo(Math.max(0, dx));
        if (mode !== 'none') ev.preventDefault();
      }
      function up() {
        head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
        if (mode === 'drag') {
          clear();
          if (target !== i) { try { F.moveSection(film, i, target); touchDirty(); renderSections(); ok(); } catch (x) { fail(x); } }
        } else if (mode === 'swipe') {
          if (dxNow < w * SWIPE_ASK) { card.classList.add('moving'); clear(); return; }
          if (film.sections.length - 2 < 2) { card.classList.add('moving'); clear(); fail('A film keeps at least one middle section, so this one cannot be removed.'); return; }
          clear(); card.classList.add('swipe'); askRemove(i, bar);
        }
      }
      head.addEventListener('pointermove', move); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
    });
  }
  function doRemove(i) { try { F.removeSection(film, i); touchDirty(); renderSections(); ok(); } catch (e) { fail(e); } }
  function askRemove(i, bar) {
    bar.textContent = '';
    bar.appendChild(el('span', 'red', F.countWords(F.spoken(film.sections[i])) > 0 ? 'This section has words. Remove it?' : 'Remove this section?'));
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
    clearTimeout(saveTimer); saveTimer = null;
    var where = store.save(film);
    dirty = false; status('Saved ✓', 'ok'); log('QF film saved ' + film.id);
    return where;
  }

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
        
        Object.keys(ex.files).forEach(function (name) { if (ex.files[name] != null) out.appendChild(download(name, ex.files[name])); });
      }
      var written = Object.keys(ex.files).filter(function (k) { return ex.files[k] != null; });
      out.appendChild(el('div', 'small', 'Files: ' + (written.join(', ') || 'none (the film has no words)')));
      ex.notes.forEach(function (n) { out.appendChild(el('div', 'small bad', n)); });
      ok();
    } catch (e) { fail(e); }
  });

  // ---- make the film (step 3: Cut.java + Maker.java on the phone). 0.60: what it is doing, how far it is and what went
  // wrong stand right above the main button (#make-out in the dock), wherever the page is scrolled. ----
  var working = false;   // from the tap on Make film until the film is there or a fault is
  function makeMsg(text, cls, done) {
    var out = $('make-out'); out.textContent = '';
    if (!text) return;
    out.appendChild(el('div', cls || '', text));
    if (done != null) { var b = el('div', 'progress'), f = el('div'); f.style.width = Math.round(Math.max(0, Math.min(1, done)) * 100) + '%'; b.appendChild(f); out.appendChild(b); }
    if (working) out.appendChild(el('div', 'small', 'You can put the phone down. The screen stays on until the film is ready.'));
  }
  function work(on) { working = on; $('b-make').disabled = on; $('b-watch').disabled = on; if (!on) busy(''); }
  // The phone keeps the screen on while the page is busy, and if it takes the page away meanwhile, the page opened again
  // can say what it was doing (store.js lost). Taken away twice at the same work: that work is left out, and the film says so.
  function busy(what) { if (window.Android && window.Android.busy) window.Android.busy(what); }
  function tooOften(what) { return !!(window.Android && window.Android.lostTimes) && Number(window.Android.lostTimes(what)) >= 2; }
  var TWICE = 'the phone closed this page twice while it did that';

  // ---- 2.5D (0.23): every photo gets a depth map (js/core/depth.js) before the film is made, once per photo. The model
  // is downloaded once by Java (27 MB). A photo whose map cannot be made is drawn flat, and the film says so. ----
  var depthNotes = [];
  function depthModel() {
    var A = window.Android, M = window.QFDepth.MODEL;
    return new Promise(function (ok, bad) {
      window.onDownload = function (name, state, done, total) {
        if (name !== M.name) return;
        if (state === 'done') { ok(); return; }
        if (state.indexOf('error') === 0) { bad(new Error('the depth model was not downloaded (' + state.replace(/^error:?/, '') + ')')); return; }
        makeMsg('Photos need a download, once: ' + Math.round(done / 1e6) + ' of ' + Math.round((total > 0 ? total : M.bytes) / 1e6) + ' MB');
      };
      var r = String(A.download(M.url, M.sha, M.name));
      if (r.indexOf('error:') === 0) bad(new Error('the depth model was not downloaded (' + r.slice(6) + ')'));
    });
  }
  function depthPhotos() {
    var A = window.Android, D = window.QFDepth;
    if (!A || !A.depthState || !D) return Promise.resolve();
    var need = [];
    film.sections.forEach(function (s, i) { if (s.photo && String(A.depthState(film.id, s.key)) === 'needed') need.push(i); });
    if (!need.length) return Promise.resolve();
    if (tooOften('depth')) { depthNotes.push('The photos are flat: ' + TWICE + '.'); log('QF depth left out'); return Promise.resolve(); }
    busy('download'); makeMsg('Getting the photos ready');
    return depthModel().then(function () {
      var p = Promise.resolve();
      need.forEach(function (i, n) {
        var s = film.sections[i], lab = F.label(film, i);
        p = p.then(function () {
          busy('depth ' + s.key); makeMsg('Getting the photos ready: ' + (n + 1) + ' of ' + need.length + ' (about 9 s each)');
          return new Promise(function (go) { setTimeout(go, 60); });   // let the message show before the model holds the page
        }).then(function () {
          return D.make('takes/' + encodeURIComponent(film.id) + '/' + encodeURIComponent(s.key) + '/photo.jpg?v=' + Date.now(), 'files/' + D.MODEL.name);
        }).then(function (r) {
          var w = String(A.depthSave(film.id, s.key, r.png));
          if (w.indexOf('error:') === 0) throw new Error(w.slice(6));
          log('QF depth ' + s.key + ' ' + r.w + 'x' + r.h + ' in ' + r.ms + ' ms');
        }).catch(function (e) {
          depthNotes.push('Section ' + lab + ': the photo is flat, its depth was not made (' + (e && e.message || e) + ').');
          log('QF depth error ' + s.key + ' ' + (e && e.message || e));
        });
      });
      return p;
    }, function (e) {
      depthNotes.push('The photos are flat: ' + (e && e.message || e) + '.');
      log('QF depth error ' + (e && e.message || e));
    });
  }
  // ---- 0.29: his words timed by Whisper base (js/core/whisper.js), once per take and text, before the film is made:
  // align = HIS TEXT laid on the picked take (no misheard words). Saved beside the take (Words.java); Maker puts the
  // captions and the slide steps on those times. Measured on the PC only: base, align, median 0.02 s from the desktop.
  var MODEL = 'base';
  function whisperModel() {
    var A = window.Android, files = window.QFWhisper.MODELS[MODEL].files, k = 0, before = 0;
    var all = files.reduce(function (n, f) { return n + f.bytes; }, 0);
    function one(f) {
      return new Promise(function (ok, bad) {
        window.onDownload = function (name, state, done, total) {
          if (name !== f.name) return;
          if (state === 'done') { before += f.bytes; ok(); return; }
          if (state === 'bad-sha' || state.indexOf('error') === 0) { bad(new Error('Whisper was not downloaded (' + state.replace(/^error:?/, '') + ')')); return; }
          makeMsg('Captions need a download, once: ' + Math.round((before + done) / 1e6) + ' of ' + Math.round(all / 1e6) + ' MB');
        };
        var r = String(A.download(f.url, f.sha, f.name));
        if (r.indexOf('error:') === 0) bad(new Error('Whisper was not downloaded (' + r.slice(6) + ')'));
      });
    }
    function next() { return k >= files.length ? Promise.resolve() : one(files[k++]).then(next); }
    return next();
  }
  function timeWords() {
    var A = window.Android, W = window.QFWhisper;
    if (!A || !A.wordsState || !A.wordsSave || !W) return Promise.resolve();
    var need = [];
    film.sections.forEach(function (s, i) { if (String(A.wordsState(film.id, s.key, F.spoken(s))) === 'needed') need.push(i); });
    if (!need.length) return Promise.resolve();
    function note(i, why) {
      depthNotes.push('Section ' + F.label(film, i) + ': captions and slide timed by letters, the words were not timed (' + why + ').');
      log('QF words error ' + film.sections[i].key + ' ' + why);
    }
    if (tooOften('words')) { depthNotes.push('Captions and slides are timed by letters: ' + TWICE + '.'); log('QF words left out'); return Promise.resolve(); }
    busy('download'); makeMsg('Finding your words');
    return whisperModel().then(function () {
      var p = Promise.resolve();
      need.forEach(function (i, n) {
        var s = film.sections[i], pick = '';
        p = p.then(function () {
          try { pick = JSON.parse(String(A.takeList(film.id, s.key))).pick || ''; } catch (e) {}
          if (!pick) throw new Error('no picked take');
          busy('words ' + s.key); makeMsg('Finding your words: ' + (n + 1) + ' of ' + need.length);
          return new Promise(function (go) { setTimeout(go, 60); });
        }).then(function () {
          var wav = 'takes/' + encodeURIComponent(film.id) + '/' + encodeURIComponent(s.key) + '/' + encodeURIComponent(pick) + '.wav';
          return W.run({ model: MODEL, base: 'files/', wav: wav, mode: 'align', text: F.spoken(s) });
        }).then(function (r) {
          var w = String(A.wordsSave(film.id, s.key, JSON.stringify({ take: pick, text: F.spoken(s), model: MODEL, audio: r.audio, ms: r.ms, words: r.words })));
          if (w.indexOf('error:') === 0) throw new Error(w.slice(6));
          log('QF words ' + s.key + ' ' + r.words.length + ' words, ' + r.audio + ' s in ' + r.ms.total + ' ms');
        }).catch(function (e) { note(i, e && e.message || e); });
      });
      return p;
    }, function (e) { need.forEach(function (i) { note(i, e && e.message || e); }); });
  }
  $('b-make').addEventListener('click', function () {
    try { save(); } catch (e) { fail(e); return; }
    ok();
    if (!window.Android || !window.Android.filmMake) { makeMsg('Making the film needs the phone.', 'bad'); return; }
    work(true); busy('slides'); makeMsg('Drawing the slides');
    depthNotes = [];
    // 0.56: a slide not drawn (a false one, say) shows the text card, as its message says; the film is made and names it.
    drawSlides().catch(function (e) { depthNotes.push(String(e && e.message || e)); }).then(depthPhotos).then(timeWords).then(function () {
      var secs = film.sections.map(function (s, i) { return { kind: s.kind, key: s.key, label: F.label(film, i), text: F.spoken(s), photo: s.photo ? s.photo.move : '' }; });
      if (film.cover) secs.unshift({ kind: 'cover', key: F.COVER_KEY, label: 'Cover', text: '', photo: '' });   // 0.25: the opening card
      // 0.60: the notes go with the film (made.json), so they are there when he opens it another day.
      var r = String(window.Android.filmMake(film.id, film.title, JSON.stringify(secs), JSON.stringify(depthNotes)));
      if (r.indexOf('error:') === 0) { work(false); makeMsg(r.slice(6), 'bad'); return; }
      busy(''); makeMsg('Making the film: 0%', '', 0);   // from here Java keeps the screen on
      log('QF film make ' + film.id);
    }).catch(function (e) { work(false); makeMsg(String(e && e.message || e), 'bad'); log('QF error ' + (e && e.message || e)); });
  });
  window.onMake = function (e) {
    if (e.id != null && e.id !== film.id) return;   // another film's
    if (e.t === 'progress') { if (!working) work(true); makeMsg('Making the film: ' + Math.round(e.done * 100) + '%', '', e.done); return; }
    work(false);
    if (e.t === 'error') { makeState(); makeMsg('The film was not made: ' + e.message, 'bad'); return; }
    makeMsg(''); watchFilm();
  };
  // Is this film being made just now ("making"), or why was it not made while he was away ("error:...", told once)?
  function makeState() { return window.Android && window.Android.makeState ? String(window.Android.makeState(film.id)) : ''; }

  // ---- 0.60: the finished film stays with its film (Made.java: its file, its place in the gallery, what was said about
  // it). It opens over the page: when it is ready, and later with "Watch film" beside the main button. ----
  function madeFilm() {
    try { return window.Android && window.Android.filmMade ? JSON.parse(String(window.Android.filmMade(film.id)) || 'null') : null; } catch (e) { return null; }
  }
  function watchFilm() {
    var f = madeFilm(), box = $('sheet');
    $('b-watch').hidden = !f;
    if (!f) { fail('The finished film is not on the phone. Make it again.'); return; }
    box.textContent = ''; box.setAttribute('aria-label', 'The finished film');
    var v = el('video'); v.controls = true; v.setAttribute('playsinline', ''); v.preload = 'metadata';
    // What the player says goes to the log (the emulator test reads it) and a failure under the film, with its code.
    v.addEventListener('loadedmetadata', function () { log('QF play ok film ' + v.duration + ' s ' + v.videoWidth + 'x' + v.videoHeight); });
    v.addEventListener('error', function () {
      var c = v.error ? v.error.code : 0, why = v.error && v.error.message ? v.error.message : '';
      log('QF play error film ' + c + ' ' + why); said.textContent = 'The film does not play here (error ' + c + (why ? ': ' + why : '') + ').' + (f.where ? ' It is in your gallery.' : '');
    });
    v.src = f.file + '?t=' + f.at;
    var said = el('div', 'bad'), place = el('div', 'small');
    // 0.62: a finished film the gallery did not take is a finished film; Share film puts it there when it can.
    function where() {
      f = madeFilm() || f;
      place.className = f.where ? 'small' : 'small bad';
      place.textContent = f.where ? 'It is in your gallery: ' + f.where : 'It is not in your gallery: ' + f.refused + '. It is kept in the app; Share film puts it there.';
    }
    box.appendChild(v); box.appendChild(said);
    box.appendChild(btn('Share film', 'main', function () {
      var r = String(window.Android.filmShare(film.id));
      if (r.indexOf('error:') === 0) said.textContent = 'The film cannot be shared: ' + r.slice(6);
      else if (/cannot be shared/.test(said.textContent)) said.textContent = '';   // it can now; what the player said stays
      where();
    }));
    box.appendChild(btn('Close film', '', closeSheet));
    box.appendChild(place); where();
    (f.notes || []).forEach(function (n) { box.appendChild(el('div', 'small bad', n)); });
    $('shade').hidden = false;
  }
  $('b-watch').addEventListener('click', function () { ok(); watchFilm(); });

  // ---- Gemini (step 4): "Write with AI" and "Cut with AI". The answer is only shown; his text changes on Accept and not before. ----
  var asking = null;   // the task in flight
  var cutFirst = null; // 0.45: Cut's first answer ({changed, words}) while it is asked once more
  var TASKS = { write: 'Write', cut: 'Cut', scene: 'Slides' };
  function aiBusy(on) { ['b-ai-write', 'b-cut', 'b-ai-slides'].forEach(function (id) { var b = $(id); if (b) b.disabled = on; }); }
  function aiMsg(text, cls) { var m = $('ai-msg'); m.textContent = text; m.className = 'small ' + (cls || ''); }
  function aiInput(task) { return F.aiInput(film, task); }   // 0.45: in film.js, so the live Gemini test sends the same
  function askAi(task) {
    $('ai-out').textContent = '';
    if (!window.Android || !window.Android.geminiAsk) { aiMsg('AI help needs the phone.', 'bad'); return; }
    if (!hasWords()) { aiMsg('Write something first: the AI works on your text.', 'bad'); return; }
    if (task === 'cut' && F.budget(film).total.allowed == null) { aiMsg('Choose a target length (1 min or 3 min) first: there is nothing to cut to.', 'bad'); return; }
    var r = String(window.Android.geminiAsk(task, aiInput(task)));
    if (r.indexOf('error:') === 0) { aiMsg(r.slice(6), 'bad'); return; }
    asking = task; aiMsg('Asking Gemini (' + TASKS[task] + ')... this can take a minute.');
    aiBusy(true); log('QF gemini ask ' + task);
  }
  $('b-ai-write').addEventListener('click', function () { askAi('write'); });

  function oneLine(t) { t = String(t == null ? '' : t); return t.length > 400 ? t.slice(0, 400) + '...' : t; }
  function showAnswer(task, a) {
    var out = $('ai-out'); out.textContent = '';
    var plan = F.answerPlan(a.sections || []);
    var secs = [plan.intro].concat(plan.mids, [plan.outro]), names = ['intro'].concat(plan.mids.map(function (t, k) { return String(k + 1); }), ['outro']);
    if (!(a.sections || []).length) secs = [];
    out.appendChild(el('h2', '', 'Gemini suggests (' + TASKS[task] + ')'));

    out.appendChild(el('h2', '', 'Changed or cut'));
    var ch = a.changed || [];
    if (!ch.length) out.appendChild(el('div', 'small', 'Nothing was changed or cut.'));
    ch.forEach(function (c) {
      var card = el('div', 'card');
      card.appendChild(el('b', '', (c.where ? c.where + ': ' : '') + (c.what || 'changed')));
      if (c.was) card.appendChild(el('div', 'small', 'Was: ' + oneLine(c.was)));
      if (c.now) card.appendChild(el('div', 'small', 'Now: ' + oneLine(c.now)));
      if (c.why) card.appendChild(el('div', 'small', 'Why: ' + oneLine(c.why)));
      out.appendChild(card);
    });
    out.appendChild(el('h2', '', 'New text'));
    var words = secs.reduce(function (n, t) { return n + F.countWords(t); }, 0), allowed = F.budget(film).total.allowed;
    if (!secs.length) {
      out.appendChild(el('div', 'small bad', 'Gemini gave no new text, only the list above.'));
    } else {
      var fits = allowed == null || words <= allowed;
      out.appendChild(el('div', 'small' + (fits ? '' : ' bad'), words + (allowed != null ? ' / ' + allowed : '') + ' words (now ' + F.budget(film).total.words + ')'
        + (fits ? '' : '. Still over the target by ' + (words - allowed) + ' words.')));
      if (plan.dropped) out.appendChild(el('div', 'small', plan.dropped + (plan.dropped === 1 ? ' empty section is' : ' empty sections are') + ' left out.'));
      secs.forEach(function (t, i) {
        var card = el('div', 'card');
        card.appendChild(el('b', '', names[i]));
        var p = el('div', 'newtext', t); p.style.whiteSpace = 'pre-wrap'; card.appendChild(p);
        out.appendChild(card);
      });
    }
    var bar = el('div', 'bar');
    var acc = btn('Accept', '', function () { acceptAnswer(plan); });
    acc.disabled = !secs.length;
    bar.appendChild(acc);
    bar.appendChild(btn('Reject', 'alt', function () { out.textContent = ''; aiMsg('Rejected. Your text is as it was.'); log('QF gemini rejected'); }));
    out.appendChild(bar);
  }
  // Same number of middle sections: each text goes into its own section (its takes and slide stay). Otherwise the middle
  // sections are made again, one per answer section; empty ones are left out (film.js applyAnswer).
  function acceptAnswer(plan) {
    try {
      var same = plan.mids.length === film.sections.length - 2;
      F.applyAnswer(film, plan);
      touchDirty(); renderSections(); ok();
      $('ai-out').textContent = '';
      aiMsg(same ? 'Accepted. Your text now has the new words.' : 'Accepted. The sections were made again from the new text.');
      log('QF gemini accepted');
    } catch (e) { fail(e); }
  }
  // ---- 0.20: ☢️ Code. Gemini writes one code slide's A, B and cross word from the section's text (the columns prompt).
  // His text is sent word for word and never changed; the fields change on Accept only, and Accept is closed while a line
  // is over 18 characters or the cross word is not in his text (film.js codeProposal). ----
  var codeAt = null;   // the section the Code answer is for
  function codeInput(i) {
    var s = film.sections[i], sl = s.slide || {}, mine = (sl.a || '').trim() || (sl.b || '').trim();
    return 'FORMAT: json\nLENGTH: none (one slide; its narration below is already written)\nSERIES / AUDIENCE: (not given)\n'
      + 'CODE, FORMULAS OR STEPS (in order): ' + (mine ? '\nA:\n' + (sl.a || '') + '\nB:\n' + (sl.b || '') : '(not given: take them from my narration)') + '\n'
      + 'NOTES: One slide only. My narration below is fixed: do not change, cut or add a word of it, and write no narration. '
      + 'Write column A (what the narration says first) and column B (what it says next) as code, at most 6 lines each, at most '
      + F.CODE_MAX + ' characters a line. cross_word: one word copied exactly from my narration, from the first sentence about B, a word not said before it. '
      + 'Keep my code where I gave it; anything you change in it goes in changed.\n'
      + 'MY NARRATION OF THIS SLIDE (fixed, word for word):\n' + s.text;
  }
  function codeMsg(i, text, cls) { var o = $('codeai-' + i); if (!o) return null; o.textContent = ''; if (text) o.appendChild(el('div', 'small ' + (cls || ''), text)); return o; }
  function askCode(i) {
    if (!window.Android || !window.Android.geminiAsk) { codeMsg(i, 'AI help needs the phone.', 'bad'); return; }
    if (!F.countWords(film.sections[i].text)) { codeMsg(i, 'Write this section first: the code is made from your words.', 'bad'); return; }
    if (asking) { codeMsg(i, 'Gemini is still answering the last request.', 'bad'); return; }
    var r = String(window.Android.geminiAsk('columns', codeInput(i)));
    if (r.indexOf('error:') === 0) { codeMsg(i, r.slice(6), 'bad'); return; }
    asking = 'columns'; codeAt = i; codeMsg(i, 'Asking Gemini (Code)... this can take a minute.');
    aiBusy(true); log('QF gemini ask columns');
  }
  function showCode(i, a) {
    var name = F.label(film, i), prop = F.codeProposal(a, film.sections[i].text, S.splitAt), out = codeMsg(i);
    if (!out) return;
    out.appendChild(el('h2', '', 'Gemini suggests (Code ' + name + ')'));
    (a.changed || []).forEach(function (c) {
      var card = el('div', 'card');
      card.appendChild(el('b', '', (c.where ? c.where + ': ' : '') + (c.what || 'changed')));
      if (c.was) card.appendChild(el('div', 'small', 'Was: ' + oneLine(c.was)));
      if (c.why) card.appendChild(el('div', 'small', 'Why: ' + oneLine(c.why)));
      out.appendChild(card);
    });
    [['A', prop.slide.a], ['B', prop.slide.b], ['Word where B begins', prop.slide.cross]].forEach(function (p) {
      var card = el('div', 'card'); card.appendChild(el('b', '', p[0]));
      var t = el('div', 'newtext', p[1]); t.style.whiteSpace = 'pre'; t.style.fontFamily = 'monospace'; card.appendChild(t);
      out.appendChild(card);
    });
    if (prop.problems.length) out.appendChild(el('div', 'small bad', prop.problems.join(' ') + ' Not accepted as it is: Reject, or ask again.'));
    var bar = el('div', 'bar');
    var acc = btn('Accept code ' + name, '', function () {
      try { F.setSlide(film, i, prop.slide); touchDirty(); renderSections(); ok(); log('QF gemini accepted columns'); } catch (e) { fail(e); }
    });
    acc.disabled = prop.problems.length > 0;
    bar.appendChild(acc);
    bar.appendChild(btn('Reject code ' + name, 'alt', function () { codeMsg(i); log('QF gemini rejected columns'); }));
    out.appendChild(bar);
  }

  // ---- 0.40: ☢️ Slides. One request for the film (prompts/scene.md): for each middle section Gemini names the one idea, a
  // recipe (T02, T05, T07), its numbers as formulas and one cue word a step. js/core/scene.js checks each by rules (numbers
  // from his text or computed, cue words in his text in order, the frame); a section's slide changes on its Accept only,
  // and Accept is closed while anything is wrong. His text is sent word for word and never changed. ----
  var Q = window.QFScene, KIT = window.QFKit;
  function slidesInput() { return F.aiInput(film, 'scene'); }
  function askSlides() {
    $('ai-out').textContent = '';
    if (!window.Android || !window.Android.geminiAsk) { aiMsg('AI help needs the phone.', 'bad'); return; }
    var any = film.sections.some(function (s, i) { return i > 0 && i < film.sections.length - 1 && F.countWords(s.text); });
    if (!any) { aiMsg('Write the middle sections first: the slides are made from your words.', 'bad'); return; }
    if (asking) { aiMsg('Gemini is still answering the last request.', 'bad'); return; }
    var r = String(window.Android.geminiAsk('scene', slidesInput()));
    if (r.indexOf('error:') === 0) { aiMsg(r.slice(6), 'bad'); return; }
    asking = 'scene'; aiMsg('Asking Gemini (Slides)... this can take a minute.');
    aiBusy(true); log('QF gemini ask scene');
  }
  $('b-ai-slides').addEventListener('click', askSlides);
  function stills(scene) {
    var row = el('div', 'bar'), c = document.createElement('canvas'); c.width = KIT.W; c.height = KIT.H;
    var g = c.getContext('2d');
    scene.steps.forEach(function (st, k) {
      KIT.draw(g, scene, k, 1);
      var im = el('img'); im.src = c.toDataURL('image/png'); im.alt = 'Step ' + (k + 1); im.style.width = '64px'; im.style.height = '114px'; im.style.border = '1px solid #4a5868';
      row.appendChild(im);
    });
    return row;
  }
  function showSlides(a) {
    var out = $('ai-out'), measure = KIT.canvasMeasure(), shown = 0;
    out.textContent = '';
    out.appendChild(el('h2', '', 'Gemini suggests (Slides)'));
    (a.sections || []).forEach(function (spec) {
      var i = Number(spec.id);
      if (!(i >= 1 && i <= film.sections.length - 2) || String(i) !== String(spec.id)) return;
      var s = film.sections[i], name = F.label(film, i), prop = Q.proposal(spec, s.text, measure, film.sections.map(function (x) { return x.text || ''; }).join('\n')), card = el('div', 'card');
      if (cameraOf(s) !== 'none') { prop.problems.unshift('This section shows your camera, so it has no slide.'); }
      card.id = 'slideai-' + i; shown++;
      card.appendChild(el('b', '', 'Slide ' + name + (prop.slide ? ': ' + prop.slide.recipe + ', ' + Q.RECIPES[prop.slide.recipe].name : '')));
      if (spec.idea) card.appendChild(el('div', 'small', 'Idea: ' + oneLine(spec.idea)));
      if (prop.slide) prop.slide.cues.forEach(function (c, k) { card.appendChild(el('div', 'small', 'Step ' + (k + 1) + ' on "' + c + '"' + (prop.slide.shows[k] ? ': ' + oneLine(prop.slide.shows[k]) : ''))); });
      if (prop.scene) card.appendChild(stills(prop.scene));
      if (prop.problems.length) card.appendChild(el('div', 'small bad', prop.problems.join(' ') + (prop.slide ? ' Not accepted as it is: Reject, or ask again.' : '')));
      var bar = el('div', 'bar');
      var acc = btn('Accept slide ' + name, '', function () {
        try {
          F.setSlide(film, i, prop.slide); touchDirty(); renderSections(); ok();
          card.textContent = ''; card.appendChild(el('div', 'small', 'Accepted: slide ' + name + ' is now this picture.')); log('QF gemini accepted scene ' + name);
        } catch (e) { fail(e); }
      });
      acc.disabled = !prop.slide || prop.problems.length > 0;
      bar.appendChild(acc);
      bar.appendChild(btn('Reject slide ' + name, 'alt', function () { card.textContent = ''; card.appendChild(el('div', 'small', 'Rejected: slide ' + name + ' stays as it was.')); log('QF gemini rejected scene ' + name); }));
      card.appendChild(bar);
      out.appendChild(card);
    });
    if (!shown) out.appendChild(el('div', 'small bad', 'Gemini gave no slide for your sections.'));
  }

  // 0.57: which model answered, first line of the answer.
  function saidBy(out, by) { if (out && by) out.insertBefore(el('div', 'small', by), out.firstChild); }
  window.onGemini = function (e) {
    if (e.t === 'asking') { if (e.task === 'columns') codeMsg(codeAt, e.message); else aiMsg(e.message); return; }   // still waiting: the second model
    asking = null; aiBusy(false);
    if (e.task === 'columns') {
      var i = codeAt; codeAt = null;
      if (e.t === 'error') { codeMsg(i, e.message, 'bad'); return; }
      var c;
      try { c = JSON.parse(e.answer); } catch (x) { codeMsg(i, 'Gemini\'s answer could not be read.', 'bad'); return; }
      showCode(i, c); saidBy($('codeai-' + i), e.by); return;
    }
    if (e.task === 'scene') {
      if (e.t === 'error') { aiMsg(e.message, 'bad'); return; }
      var sc;
      try { sc = JSON.parse(e.answer); } catch (x) { aiMsg('Gemini\'s answer could not be read.', 'bad'); return; }
      aiMsg(''); showSlides(sc); saidBy($('ai-out'), e.by); return;
    }
    var first = cutFirst; cutFirst = null;
    if (e.t === 'error') { aiMsg(e.message, 'bad'); return; }
    var a;
    try { a = JSON.parse(e.answer); } catch (x) { aiMsg('Gemini\'s answer could not be read.', 'bad'); return; }
    // 0.45: Cut's words counted here. Over the target the first time: asked once more with the cut text; never a third time.
    var allowed = F.budget(film).total.allowed, plan = F.answerPlan(a.sections || []);
    var words = [plan.intro].concat(plan.mids, [plan.outro]).reduce(function (n, t) { return n + F.countWords(t); }, 0);
    if (e.task === 'cut' && allowed != null && words > allowed && !first && plan.mids.length === film.sections.length - 2) {
      var tmp = F.fromJSON(F.toJSON(film)); F.applyAnswer(tmp, plan);
      var r = String(window.Android.geminiAsk('cut', F.aiInput(tmp, 'cut', { over: words })));
      if (r.indexOf('error:') !== 0) {
        cutFirst = { changed: a.changed || [], words: words, by: e.by };
        asking = 'cut'; aiBusy(true); log('QF gemini ask cut again ' + words + '/' + allowed);
        aiMsg('Gemini\'s cut is ' + words + ' words, ' + (words - allowed) + ' over ' + allowed + '. Asking once more...');
        return;
      }
    }
    if (first) a.changed = first.changed.concat(a.changed || []);
    aiMsg(first && words > allowed ? 'Asked twice; still over the target by ' + (words - allowed) + ' words. Cut the rest yourself or Reject.' : '', first && words > allowed ? 'bad' : '');
    showAnswer(e.task, a);
    saidBy($('ai-out'), first && first.by && first.by !== e.by ? 'First cut: ' + first.by + ' Second: ' + e.by : e.by);
  };

  // ---- music (0.16): one track under the voices, ducked while he talks (Music.java). The phone keeps it with the film. ----
  function musicShow(name, cls) {
    var m = $('music-name'), has = !!(window.Android && window.Android.musicName);
    m.textContent = !has ? 'Music needs the phone.' : name != null ? name : (String(window.Android.musicName(film.id)) || 'none');
    m.className = 'count ' + (cls || '');
    $('b-music').disabled = !has; $('b-music-off').disabled = !has || m.textContent === 'none';
    summary();
  }
  $('b-music').addEventListener('click', function () {
    var r = String(window.Android.musicPick(film.id));
    if (r.indexOf('error:') === 0) { musicShow(r.slice(6), 'bad'); return; }
    $('b-music').disabled = true; $('music-name').textContent = 'Choosing…';
  });
  $('b-music-off').addEventListener('click', function () {
    var r = String(window.Android.musicRemove(film.id));
    if (r.indexOf('error:') === 0) { musicShow(r.slice(6), 'bad'); return; }
    log('QF music removed'); musicShow();
  });
  window.onMusic = function (e) {
    if (e.t === 'error') { musicShow('The music was not kept: ' + e.message, 'bad'); $('b-music').disabled = false; return; }
    if (e.t === 'set') log('QF music ' + e.name);
    musicShow();
  };
  musicShow();

  // Keep the words if the page is left with unsaved changes.
  function flush() { if (dirty) { try { save(); } catch (e) {} } }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  // A film from before step 2 has just been given section keys: keep them, so its takes find their section. 0.60: and a take
  // made before 0.60 does not say which words it has: the text as it is now is taken for them, so the next change is noticed.
  readTakes();
  var old = film.sections.filter(function (s) { return takeNo(s) && !(s.said && typeof s.said[takeNo(s)] === 'string') && !F.needsRedo(s, takeNo(s)); });
  old.forEach(function (s) { F.heard(s, takeNo(s)); });
  if (film.keysAdded || old.length) { try { save(); } catch (e) { fail(e); } }
  // Coming back from the record page through the back button's page cache: the film and its takes as they are now.
  window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });
  // The top bar's height: a focused field is scrolled to just under it (css scroll-margin-top / scroll-padding-top).
  function topVar() { document.documentElement.style.setProperty('--top', (topBar() + 6) + 'px'); }
  window.addEventListener('resize', topVar);
  // A film with no words yet: the fold is open on Paste and ☢️ Write.
  if (!hasWords()) { $('more').open = true; $('paste-box').open = true; }
  renderLength(); renderCover(); renderSections(); topVar(); status('Saved ✓', 'ok');
  // 0.60: the bar at the bottom grows with what it says: a field is scrolled to above it (css scroll-padding-bottom).
  function dockVar() { document.documentElement.style.setProperty('--dock', Math.ceil($('dock').getBoundingClientRect().height) + 'px'); }
  if (window.ResizeObserver) new window.ResizeObserver(dockVar).observe($('dock'));
  dockVar();
  // The page is open again: is its film being made, was it made or did it fail meanwhile, and did the phone close the page?
  var st = makeState(), gone = store.lost();
  $('b-watch').hidden = !madeFilm();
  if (st === 'making') { work(true); makeMsg('Making the film', '', 0); }
  else if (st.indexOf('error:') === 0) makeMsg('The film was not made: ' + st.slice(6), 'bad');
  if (gone) { fail(gone); log('QF page back: ' + gone); }
  // 0.61: back from the reading screen after its last part: what is recorded now, said once.
  var read = null; try { read = sessionStorage.getItem('qf.read'); sessionStorage.removeItem('qf.read'); } catch (e) {}
  if (read && took) {
    var n = took.filter(Boolean).length, one = film.sections.map(function (s) { return s.key; }).indexOf(read);
    if (one >= 0) { if (took[one]) toast((film.sections[one].kind === 'middle' ? 'Section ' : '') + F.label(film, one) + ': the new take is used.'); }
    else toast((n === took.length ? 'All ' + n : n + ' of ' + took.length) + ' parts are recorded.');
  }
})();
