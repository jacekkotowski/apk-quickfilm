// 0.63: what "Slide N" on the Write page opens, over the whole page: choose a picture (first what fits his text, drawn with
// his own numbers, then the shelves of js/core/library.js), then fill its blanks. For someone in a hurry: a picture instead
// of its name, his words can be tapped instead of typed, what may stay empty comes last, one button that knows what is next.
// Rules: only looking changes nothing. From the first thing he fills in, a whole picture is the section's slide; one that is
// not whole waits beside it (section.fill) and the film keeps the slide it had. The page says what changed, with Undo.
// The Write page lends its film, his photos and ☢️ Code (host, below); nothing here saves. Tests: tests/js/pictures_test.js.
(function () {
  'use strict';
  var F = window.QFFilm, L = window.QFLibrary, S = window.QFSlides, C = window.QFCodes, G = window.QFFilling, KIT = window.QFKit, Y = window.QFThings;
  var STEP_MS = 700;   // how long a step stays when he plays the picture
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function keep(b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); }); return b; }   // the keyboard stays as it is
  function mem(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function has(t) { return !!String(t || '').trim(); }
  function count(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function dpr() { return Math.min(3, window.devicePixelRatio || 1); }

  // host: {box, behind: [elements], film(), changed(), closed(i, text, before), photo: {url(s), ask(how, s), moves}, code(i, box, mine), ask(json) -> why not or '', toast(text, go), log(text)}
  function make(host) {
    var box = host.box, measure = KIT.canvasMeasure();
    var i = -1, view = '', direct = false, scroll = 0;   // the section, 'pictures' or 'fill', opened straight on its slide
    var before = '', first = '', was = '';               // the film when the sheet opened; the section's slide then, and before the picture now being filled
    var cur = null;                                      // that picture: {pic, v, ring, chosen, last, touched, mine, st, good}
    var head = el('div', 'picshead'), show = el('div', 'picshow'), body = el('div', 'picsbody'), foot = el('div', 'picsfoot');
    var back = btn('‹ Back', 'alt', function () { if (chest) unpick(); else if (view === 'fill') pictures(); else close(); }), name = el('b');
    head.appendChild(back); head.appendChild(name);
    [head, show, body, foot].forEach(function (e) { box.appendChild(e); });

    // ---- the section's slide ----
    var KEYS = ['slide', 'noSlide', 'photo', 'fill'];
    function sec() { return host.film().sections[i]; }
    function lab() { return F.label(host.film(), i); }
    function snap(s) { return JSON.stringify(KEYS.map(function (k) { return s[k] || null; })); }
    function restore(s, t) { JSON.parse(t).forEach(function (x, n) { if (x) s[KEYS[n]] = x; else delete s[KEYS[n]]; }); }
    // What the app would choose from his text, whatever the section has now.
    function auto() {
      var s = sec(), t = snap(s), r; KEYS.forEach(function (k) { delete s[k]; });
      r = F.slideOf(s, host.film()).slide; restore(s, t);
      return L.read(r);
    }
    // The picture the film shows now, {pic, v, own}, or null: only his words.
    function present() {
      if (host.face(sec())) return null;   // 0.68: it shows him
      var s = sec(), r = s.photo ? { pic: 'photo', v: {} } : s.slide ? L.read(s.slide) : s.noSlide ? null : auto();
      if (r) r.own = !!(s.photo || s.slide);
      return r;
    }
    function shown() { var p = present(); return p ? L.pic(p.pic).name : host.face(sec()) ? 'you' : 'only your words'; }
    function waiting() { var s = sec(); return s.fill ? L.read({ form: s.fill }) : null; }

    // ---- opening and closing ----
    // id: straight to this picture (☢️ Code's answer); else to the one that waits, to his own slide, or to the pictures.
    function open(at, id) {
      var s = host.film().sections[at], w, p;
      i = at; scroll = window.scrollY; before = F.toJSON(host.film()); first = snap(s);
      host.behind.forEach(function (e) { e.inert = true; }); document.documentElement.classList.add('picsopen');
      box.hidden = false; box.setAttribute('aria-label', 'Slide ' + lab());
      w = waiting(); p = present();
      if (id && !(w && w.pic === id) && !(p && p.own && p.pic === id)) fill(id, L.empty(id), false);
      else if (w) fill(w.pic, w.v, true); else if (p && p.own) fill(p.pic, p.v, true); else pictures();
      direct = view === 'fill';
      host.log('QF pictures ' + s.key + ' ' + (view === 'fill' ? cur.pic : view));
    }
    function close() {
      stop(); unpick();
      var s = sec(), at = i, a = JSON.parse(first), b = JSON.parse(snap(s)), w = waiting(), n = w ? L.missing(w.pic, w.v).length : 0, text = '', undo = null;
      if (JSON.stringify(a.slice(0, 3)) !== JSON.stringify(b.slice(0, 3))) {
        undo = before;
        text = 'Slide ' + lab() + (s.photo ? (a[2] ? ' changed.' : ' is now your photo.') : s.slide ? (a[0] && L.nameOf(a[0]) === shown() ? ' changed.' : ' is now ' + shown() + '.')
          : s.noSlide ? ' is off: the film shows only your words.' : host.face(s) ? ' is off: the film shows you.' : ' is left to the app: ' + shown() + '.');
      } else if (w && snap(s) !== first) text = L.pic(w.pic).name + (n ? ' still needs ' + count(n, 'blank') + '.' : ' is not ready.') + ' Until then the film shows ' + shown() + '.';
      i = -1; view = ''; cur = null; [show, body, foot].forEach(function (e) { e.textContent = ''; });
      box.hidden = true; host.behind.forEach(function (e) { e.inert = false; }); document.documentElement.classList.remove('picsopen');
      window.scrollTo(0, scroll);
      host.closed(at, text, undo);
    }
    // The phone's BACK goes back the way he came.
    function onBack() { if (i < 0) return false; if (chest) unpick(); else if (view === 'fill' && !direct) pictures(); else close(); return true; }

    // ---- 1: choose a picture ----
    function pictures() {
      stop(); view = 'pictures'; direct = false; cur = null;
      back.textContent = '‹ Back'; name.textContent = 'Slide ' + lab(); show.hidden = foot.hidden = true; body.textContent = ''; body.scrollTop = 0;
      var s = sec(), said = F.countWords(s.text) > 0, now = present(), w = waiting(), fits = said ? L.fits(s.text, { measure: measure, first: i === 1 }) : [];
      body.appendChild(el('div', 'saidline', said ? s.text : 'Write this section first, and the pictures that fit your words come up here.'));
      if (fits.length) {
        body.appendChild(el('h2', '', 'Fits your text'));
        body.appendChild(cards(fits.map(function (f) { return now && now.pic === f.pic ? now : f; }), now, w));
      }
      var bar = el('div', 'shelves'), place = el('div'), at = now && now.own ? L.pic(now.pic).shelf : fits.length ? L.pic(fits[0].pic).shelf : mem('qf.shelf');
      if (at === 'photo' || !L.SHELVES.some(function (x) { return x.id === at; })) at = 'plots';
      function shelf(id) {
        [].forEach.call(bar.children, function (b) { var on = b.dataset.shelf === id; b.className = on ? 'on' : 'alt'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        var all = L.onShelf(id).map(function (p) { return now && now.pic === p.id ? now : w && w.pic === p.id ? w : { pic: p.id, v: null }; });
        place.textContent = ''; place.appendChild((id === 'code' ? list : cards)(all, now, w));
      }
      L.SHELVES.forEach(function (x) {
        var b = btn(x.name, 'alt', function () { if (x.id === 'photo') { fill('photo', {}, !!s.photo); return; } mem('qf.shelf', x.id); shelf(x.id); });
        b.dataset.shelf = x.id; bar.appendChild(b);
      });
      body.appendChild(bar); body.appendChild(place); shelf(at);
      var a = auto(), quiet = el('div', 'quiet');
      var me = host.face(s);
      quiet.appendChild(choice('Me, on the front camera', '', me, null, 'front'));
      quiet.appendChild(choice('Let the app choose from my text', a ? L.pic(a.pic).name : 'no picture', !me && !s.slide && !s.noSlide && !s.photo, null, 'none'));
      quiet.appendChild(choice('No picture, only my words', '', !me && !!s.noSlide, { kind: 'none' }, 'none'));
      body.appendChild(quiet);
    }
    function choice(text, sub, on, slide, cam) {
      var b = btn('', on ? 'on' : 'alt', function () { F.setPhoto(host.film(), i, null); F.setSlide(host.film(), i, slide); host.changed(); host.filmAs(sec(), cam); close(); });
      b.appendChild(el('span', '', (on ? '✓ ' : '') + text)); if (sub) b.appendChild(el('span', 'small', sub));
      return b;
    }
    // A picture with his numbers, a card that is his slide already, or an empty form (his rows go over from the slide he has: bars -> curve).
    function choose(p, now, w) {
      var v = p.v || (w && L.carry(w.pic, w.v, p.pic)) || (now && now.own && now.pic !== 'photo' && L.carry(now.pic, now.v, p.pic)) || L.empty(p.pic);
      if (L.pic(p.pic).idea && !p.v) v.langs = L.langs(p.pic, langs());
      mem('qf.shelf', L.pic(p.pic).shelf);
      fill(p.pic, v, p === w || (p === now && now.own));
    }
    // The languages he names in his text, in his order; then the ones he chose last.
    function langs() { var l = C.langsIn(sec().text); return l.concat(String(mem('qf.langs') || '').split(',').filter(function (g) { return g && l.indexOf(g) < 0; })); }
    function cards(all, now, w) {
      var g = el('div', 'piccards');
      all.forEach(function (p) {
        var x = L.pic(p.pic), on = p === now, b = btn('', 'piccard' + (on ? ' on' : ''), function () { choose(p, now, w); }), c = el('canvas');
        b.title = x.when; b.appendChild(c); b.appendChild(el('span', '', (on ? '✓ ' : '') + x.name)); g.appendChild(b);
        c.width = Math.round(116 * dpr()); c.height = Math.round(c.width * 4 / 3);
        try { S.thumb(c, (p.v && L.state(p.pic, p.v, measure).slide) || L.state(p.pic, L.example(p.pic), measure).slide, sec().text); } catch (e) { host.log('QF picture ' + p.pic + ' ' + e.message); }
      });
      return g;
    }
    // Code looks alike when small, so its shelf is names.
    function list(all, now, w) {
      var g = el('div', 'names');
      all.forEach(function (p) { g.appendChild(btn((p === now ? '✓ ' : '') + L.pic(p.pic).name, p === now ? 'on' : 'alt', function () { choose(p, now, w); })); });
      return g;
    }

    // ---- 2: fill its blanks ----
    var inputs = {}, lines = null, canvas = null, tag = null, play = null, main = null, prob = null, note = null, help = null, keys = null, timer = null, frame = 0;
    function fill(id, v, mine) {
      stop(); view = 'fill'; was = snap(sec());
      cur = { pic: id, v: v, ring: null, chosen: false, last: null, touched: false, mine: mine, st: null, good: null };
      back.textContent = '‹ All pictures'; name.textContent = 'Slide ' + lab() + ': ' + L.pic(id).name;
      show.hidden = foot.hidden = false; [show, body, foot].forEach(function (e) { e.textContent = ''; }); body.scrollTop = 0; inputs = {}; lines = null;
      prob = el('div', 'bad'); keys = el('div', 'pickeys'); main = btn('', '', next); main.id = 'pics-main';
      var row = el('div', 'dockrow'); row.appendChild(keys); row.appendChild(main); foot.appendChild(prob); foot.appendChild(row);
      if (id === 'photo') { photo(''); return; }
      cur.v = L.tidy(id, v).v;
      if (L.pic(id).idea) cur.v.langs = L.langs(id, cur.v.langs || langs());
      canvas = el('canvas'); tag = el('span', 'pictag', 'Example'); play = btn('▶ Play', 'alt', steps); play.hidden = true;
      [canvas, tag, play].forEach(function (e) { show.appendChild(e); });
      var form = el('div', 'picform'), late = el('div', 'picform late');
      late.appendChild(el('div', 'small', 'You may add'));
      L.pic(id).parts.forEach(function (p) { (p.late ? late : form).appendChild(p.rows ? rows(p) : p.area ? area(p) : sentence(p)); });
      note = el('div', 'small picnote');
      help = id === 'code' || !F.countWords(sec().text) ? null : helper(); if (help) body.appendChild(help.el);
      body.appendChild(form); if (L.pic(id).idea) body.appendChild(languages()); body.appendChild(note); words();
      if (late.children.length > 1) body.appendChild(late);
      if (id === 'code') host.code(i, body, function () { return cur.v; });
      cur.ring = L.missing(id, cur.v)[0] || null; if (cur.ring && inputs[cur.ring] && inputs[cur.ring].dataset.sym) cur.ring = L.next(id, cur.v, null);
      sync(); after(); if (help) came();
    }
    // The section's slide follows the form, always from what the section had before it: a title that got a letter too long
    // never leaves its shorter beginning in the film.
    function commit() {
      var s = sec(); restore(s, was);
      if (cur.st.slide) F.setSlide(host.film(), i, cur.st.slide);
      else if (L.filled(cur.pic, cur.v)) F.setFill(host.film(), i, { pic: cur.pic, v: L.kept(cur.pic, cur.v) });
      else if (s.fill && s.fill.pic === cur.pic) F.setFill(host.film(), i, null);
      host.changed();
    }
    function touched() { cur.touched = true; after(); commit(); }
    function after() {
      var st = cur.st = L.state(cur.pic, cur.v, measure), n = st.missing.length;
      if (st.slide) cur.good = st.slide;
      main.textContent = n ? 'Fill ' + count(n, 'blank') : cur.touched || cur.mine ? 'Done' : 'Use it';
      main.className = n ? 'alt' : ''; main.disabled = !n && !st.slide; prob.textContent = st.problem; note.textContent = told(st); marks(st); if (help) helped();
      cancelAnimationFrame(frame); frame = requestAnimationFrame(function () { draw(); });
    }
    // The main button: the first empty blank; or the picture is the slide, and back to the page.
    function next() {
      if (cur.pic === 'photo') { if (!sec().photo) usePhoto('auto'); }
      else if (cur.st.missing.length) { var first = inputs[cur.st.missing[0]]; if (first.dataset.sym) pickSymbol(cur.st.missing[0]); else first.focus(); return; }
      else if (!cur.touched && !cur.mine) { cur.touched = true; commit(); }
      close();
    }
    // One line under the form: ☢️ Slides' idea, what the code needs, where a code board moves.
    function told(st) {
      var t = [], sl = st.slide, text = sec().text, his = cur.mine && !cur.touched ? sec().slide : null, p;
      if (his && his.idea) t.push('☢️ ' + his.idea);
      if (st.note) t.push(st.note);
      if (sl && sl.kind === 'code' && F.countWords(text)) {
        p = S.about(sl, text).parts;
        t.push(p.length === 2 ? 'The view moves to the second code when you say "' + p[1].split(/\s+/).slice(0, 3).join(' ') + '".'
          : cur.pic === 'code' ? 'Without that word the view moves in the middle of your words.'
            : 'The view moves to ' + C.LANGS[cur.v.langs[1]] + ' in the middle of your words. Say "' + C.LANGS[cur.v.langs[1]] + '" in your text to choose the moment.');
      }
      return t.join(' ');
    }

    // The picture, as large as its place allows; the example, pale, until his own is whole.
    function draw(step) {
      if (view !== 'fill' || cur.pic === 'photo') return;
      var own = cur.st.slide || cur.good, sl = own || L.state(cur.pic, L.example(cur.pic), measure).slide, a = S.about(sl, sec().text);
      var ratio = a.wide ? 8 / 9 : a.foot <= 1440 ? 4 / 3 : 16 / 9, w = Math.max(40, Math.min(show.clientWidth, show.clientHeight / ratio));   // the frame's last quarter is the captions'
      canvas.style.width = Math.floor(w) + 'px'; canvas.style.height = Math.floor(w * ratio) + 'px';
      canvas.width = Math.round(w * dpr()); canvas.height = Math.round(w * ratio * dpr());
      S.thumb(canvas, sl, sec().text, step, a);
      canvas.className = cur.st.slide ? '' : 'pale'; tag.hidden = !!own; play.hidden = a.steps < 2 || !cur.st.slide;
    }
    function steps() {
      if (!cur.st.slide) return;
      var n = S.about(cur.st.slide, sec().text).steps, k = 0;
      stop(); draw(0); timer = setInterval(function () { k++; if (k >= n) stop(); else draw(k); }, STEP_MS);
    }
    function stop() { clearInterval(timer); timer = null; }

    // ---- the form's parts ----
    function area(p) { var d = el('div', 'sentence area'), l = el('label', '', p.name), f = blank(p.area, false); l.setAttribute('for', f.id); d.appendChild(l); d.appendChild(f); return d; }
    function sentence(p) {
      var bits = p.say.split(/(\{\w+\})/).filter(has), many = bits.filter(function (t) { return t.charAt(0) === '{'; }).length > 1, d = el('div', 'sentence' + (many ? '' : ' one'));
      bits.forEach(function (t) { d.appendChild(t.charAt(0) === '{' ? blank(t.slice(1, -1), many) : el('span', '', t)); });
      return d;
    }
    function blank(id, inline) {
      var ask = L.pic(cur.pic).ask[id], b, f;
      if (ask && ask.kind === 'pick') {
        f = el('select', 'blank'); f.setAttribute('aria-label', ask.of.join(', ')); ask.of.forEach(function (t) { var o = el('option', '', t); o.value = t; f.appendChild(o); });
        f.addEventListener('change', function () { cur.v[id] = f.value; touched(); });
      } else if ((b = L.blanks(cur.pic, cur.v).filter(function (x) { return x.id === id; })[0]).kind === 'sym') {
        f = el('button', 'blank sym'); f.type = 'button'; f.dataset.sym = '1'; f.addEventListener('click', function () { pickSymbol(id); });
      } else {
        var large = b.kind === 'list' || b.kind === 'code';
        f = el(large ? 'textarea' : 'input', 'blank' + (b.opt ? ' opt' : '') + (b.kind === 'code' ? ' mono' : ''));
        if (!large) { f.type = 'text'; f.setAttribute('enterkeyhint', 'next'); f.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var n = L.next(cur.pic, cur.v, id); if (n) inputs[n].focus(); else f.blur(); } }); }
        if (b.kind === 'num' || b.kind === 'list') f.inputMode = 'decimal';
        if (b.kind !== 'text' || b.keys.length) { f.autocomplete = 'off'; f.setAttribute('autocapitalize', 'off'); f.spellcheck = false; }
        f.placeholder = b.eg; f.dataset.blank = id;
        f.addEventListener('input', function () { L.set(cur.v, id, f.value); cur.last = null; grow(); size(f); touched(); });
        f.addEventListener('focus', function () { cur.ring = id; cur.chosen = true; cur.last = null; ring(); keyRow(b); });
        f.addEventListener('blur', function () { keyRow(null); });
      }
      if (inline && !f.dataset.sym) f.dataset.inline = '1';
      f.id = 'f-' + id.replace(/\./g, '-'); inputs[id] = f; return f;
    }
    // A blank is as wide as its word, a text area as high as its lines.
    function size(f) {
      if (f.dataset.inline && f.placeholder != null) f.style.width = Math.max((f.value || f.placeholder).length, 2) + 2 + 'ch';
      if (f.tagName === 'TEXTAREA') f.rows = Math.max(2, Math.min(12, (f.value || f.placeholder).split('\n').length));
    }

    // ---- 0.74: a symbol's blank is a button with the drawing on it; a tap opens all the symbols, in groups, over the form ----
    var chest = null;   // {el, id, off} while they are open
    function symbolOn(name, off, px) {
      var c = el('canvas'), g = c.getContext('2d'), k = px * dpr(), t = document.createElement('canvas'), list = Y.fit(name, 0, 0, 2.6, 2.9, off ? KIT.DIM : KIT.ACCENT);
      if (off) list = list.concat(Y.cross(Y.boxOf(list)));
      c.width = c.height = Math.round(k); t.width = KIT.W; t.height = KIT.H; KIT.draw(t.getContext('2d'), { background: [], steps: [list] }, 0, 1);
      g.drawImage(t, KIT.W / 2 - 186, KIT.H / 2 - 186, 372, 372, 0, 0, c.width, c.height); return c;
    }
    function showSymbol(f, t) {
      if (f.dataset.shows === t) return;
      var off = t.charAt(0) === '-', n = off ? t.slice(1) : t; f.dataset.shows = t; f.textContent = '';
      if (Y.THINGS[n]) f.appendChild(symbolOn(n, off, 44)); else f.textContent = 'Pick';
      f.setAttribute('aria-label', Y.THINGS[n] ? 'Symbol: ' + Y.titleOf(n) + (off ? ', crossed out' : '') : 'Pick a symbol');
    }
    function pickSymbol(id) {
      var was = L.get(cur.v, id), now = was.replace(/^-/, ''), row = /^rows\./.test(id), d = el('div', 'chest'), top = el('div', 'bar');
      stop(); if (document.activeElement) document.activeElement.blur();
      chest = { el: d, id: id, off: was.charAt(0) === '-', title: name.textContent };
      name.textContent = 'Pick a symbol'; back.textContent = '‹ Back';
      if (row) {   // the ends of T21 and the two places of T23 are never crossed out
        var no = btn('', 'alt', function () { chest.off = !chest.off; said(); if (now) { L.set(cur.v, id, (chest.off ? '-' : '') + now); cur.last = null; sync(); touched(); } });
        var said = function () { no.textContent = (chest.off ? '✓ ' : '') + 'Crossed out'; no.className = chest.off ? 'on' : 'alt'; no.setAttribute('aria-pressed', chest.off ? 'true' : 'false'); };
        said(); top.appendChild(no); d.appendChild(top);
      }
      Y.GROUPS.forEach(function (q) {
        var g = el('div', 'symbols'); d.appendChild(el('h2', '', q.name));
        q.of.forEach(function (n) {
          var b = btn('', 'symbol' + (n === now ? ' on' : ''), function () { L.set(cur.v, id, (chest.off ? '-' : '') + n); cur.last = null; unpick(); grow(); sync(); touched(); });
          b.appendChild(symbolOn(n, false, 64)); b.appendChild(el('span', '', Y.titleOf(n))); g.appendChild(b);
        });
        d.appendChild(g);
      });
      show.hidden = body.hidden = foot.hidden = true; box.appendChild(d); d.scrollTop = 0;
      var on = d.querySelector('.symbol.on'); if (on) on.scrollIntoView({ block: 'center' });
    }
    function unpick() {
      var c = chest; chest = null; if (!c) return;
      box.removeChild(c.el); name.textContent = c.title; back.textContent = '‹ All pictures'; show.hidden = body.hidden = foot.hidden = false; draw();
    }

    // Rows of blanks, one more than he filled; the star marks the one that matters.
    function rows(p) {
      var d = el('div', 'picrows c' + p.rows.length + (p.star ? ' star' : '') + (p.rows[0][1] === 'sym' ? ' sym' : '')), h = el('div', 'picrow heads');
      lines = { el: d, part: p, all: [] };
      if (p.rows.length > 1) { p.rows.forEach(function (c) { h.appendChild(el('span', 'small', c[0])); }); d.appendChild(h); }
      return d;
    }
    function addLine() {
      var r = lines.all.length, d = el('div', 'picrow'), star = null;
      lines.part.rows.forEach(function (c, j) { var f = blank('rows.' + r + '.' + j, false); if (!f.dataset.sym) f.setAttribute('aria-label', c[0] + ' ' + (r + 1)); d.appendChild(f); });
      if (lines.part.star) { star = keep(btn('', 'starbtn', function () { cur.v.star = cur.v.star === r ? null : r; touched(); })); star.setAttribute('aria-label', 'Row ' + (r + 1) + ' is the one that matters'); d.appendChild(star); }
      lines.el.appendChild(d); lines.all.push({ el: d, star: star });
    }
    function used(r) { return !!cur.v.rows[r] && cur.v.rows[r].some(has); }
    // While he types no row goes away under his finger; there is only always one more to go on with.
    function grow() {
      if (!lines || !used(cur.v.rows.length - 1) || cur.v.rows.length >= lines.part.max) return;
      cur.v.rows.push(lines.part.rows.map(function () { return ''; })); addLine();
    }
    // The page's blanks as the form has them (after a tap; what he types is there already).
    function sync() {
      if (lines) {
        while (lines.all.length < cur.v.rows.length) addLine();
        while (lines.all.length > cur.v.rows.length) { var k = lines.all.length - 1; lines.part.rows.forEach(function (_, j) { delete inputs['rows.' + k + '.' + j]; }); lines.el.removeChild(lines.all.pop().el); }
      }
      Object.keys(inputs).forEach(function (id) {
        var m = /^rows\.(\d+)\.(\d+)$/.exec(id), t = m ? cur.v.rows[m[1]][m[2]] : cur.v[id], f = inputs[id];
        if (f.dataset.sym) { showSymbol(f, t || ''); return; }
        if (f.value !== (t || '')) f.value = t || '';
        size(f);
      });
      ring();
    }
    function marks(st) {
      Object.keys(inputs).forEach(function (id) { inputs[id].classList.toggle('todo', st.missing.indexOf(id) >= 0); });
      if (cur.pic === 'formula') { inputs.result.placeholder = L.worked('formula', has(cur.v.formula) ? cur.v : L.example('formula')); size(inputs.result); }
      if (!lines) return;
      var mark = st.slide && st.slide.params ? st.slide.params.mark : null, n = -1, to = '';
      lines.all.forEach(function (l, r) {
        if (used(r)) n++;
        if (l.star) { l.star.disabled = !used(r) || (!!st.slide && mark == null); l.star.textContent = l.star.disabled ? '' : '★'; l.star.className = 'starbtn' + ((mark == null ? cur.v.star === r : mark === n) ? ' on' : ''); }
        if (cur.pic === 'arrows') { if (r) inputs['rows.' + r + '.0'].placeholder = to; to = has(cur.v.rows[r][1]) ? cur.v.rows[r][1].trim() : to; }   // an empty "from" is where the arrow before came to
      });
    }
    // The blank the next tapped word goes into.
    function ring() { var on = !!body.querySelector('.flow'); Object.keys(inputs).forEach(function (id) { inputs[id].classList.toggle('ring', on && id === cur.ring); }); }
    // While a blank is written: the signs the keyboard hides, and the way out for its row.
    function keyRow(b) {
      keys.textContent = '';
      if (!b) return;
      var m = /^rows\.(\d+)\./.exec(b.id);
      b.keys.forEach(function (k) { keys.appendChild(keep(btn(k, 'alt', function () { var f = inputs[b.id]; f.setRangeText(k, f.selectionStart, f.selectionEnd, 'end'); f.dispatchEvent(new Event('input')); }))); });
      if (m) keys.appendChild(keep(btn('Remove row', 'alt', function () { cur.v = L.drop(cur.pic, cur.v, +m[1]); cur.last = null; sync(); touched(); })));
    }
    // A code board's two languages, in the order the film shows them.
    function languages() {
      var d = el('div', 'piclangs'), can = C.langsOf(L.pic(cur.pic).idea);
      function build() {
        d.textContent = '';
        ['First', 'Then'].forEach(function (t, side) {
          var row = el('div', 'bar'); row.appendChild(el('span', '', t));
          can.forEach(function (g) {
            var on = cur.v.langs[side] === g, b = btn(C.LANGS[g], on ? 'on' : 'alt', function () {
              var l = cur.v.langs.slice(); if (l[1 - side] === g) l[1 - side] = l[side]; l[side] = g;
              cur.v.langs = l; mem('qf.langs', l.join(',')); build(); touched();
            });
            b.setAttribute('aria-pressed', on ? 'true' : 'false'); row.appendChild(b);
          });
          d.appendChild(row);
        });
        d.appendChild(btn('Change the code by hand', 'alt', function () { fill('code', L.carry(cur.pic, cur.v, 'code'), false); }));
      }
      build(); return d;
    }

    // ---- 0.65: ☢️ Fill it for me. Gemini fills the empty blanks from his text (js/core/filling.js: only what stands there);
    // what he filled stays, one tap undoes it. He can go on while it is asked; an answer that comes after he left waits here. ----
    var job = null;   // {key, pic, text, answer} the picture asked for; the answer once it is here
    function helper() {
      var d = el('div', 'pichelp'), b = keep(btn('☢️ Fill it for me', 'alt', askFill)), m = el('div', 'small'), u = btn('Undo filling', 'alt', undoFill);
      m.setAttribute('role', 'status'); u.hidden = true; [b, m, u].forEach(function (e) { d.appendChild(e); });
      return { el: d, b: b, m: m, u: u, was: null };
    }
    function ours() { return !!job && !!cur && i >= 0 && job.key === sec().key && job.pic === cur.pic; }
    function helped() { var on = ours() && !job.answer; help.b.hidden = !on && (!!help.was || !G.room(cur.pic, cur.v)); help.b.disabled = on; }
    function helpSays(text, bad) { help.m.textContent = text; help.m.className = 'small' + (bad ? ' bad' : ''); }
    function askFill() {
      var t = sec().text, why = host.ask(G.ask(cur.pic, t));
      if (why) { helpSays(why, true); return; }
      job = { key: sec().key, pic: cur.pic, text: t, answer: '' }; help.was = null; help.u.hidden = true;
      helpSays('Asking Gemini... You can go on by hand.'); helped();
    }
    // The answer (or an error, or that a second model is asked) for the picture he asked about.
    function onFill(e) {
      if (!job) return;
      var here = view === 'fill' && ours();
      if (e.t === 'asking') { if (here) helpSays(e.message); return; }
      if (e.t === 'error') { var p = job; job = null; if (here) { helpSays(e.message, true); helped(); } else host.toast('☢️ ' + L.pic(p.pic).name + ': ' + e.message); return; }
      job.answer = e.answer;
      if (here) { came(); return; }
      var at = host.film().sections.map(function (s) { return s.key; }).indexOf(job.key), id = job.pic;
      if (at < 0) { job = null; return; }
      host.toast('☢️ ' + L.pic(id).name + ' for slide ' + F.label(host.film(), at) + ' is filled.', function () { if (i >= 0) close(); open(at, id); });
    }
    function came() {
      if (!ours()) return;
      if (!job.answer) { helpSays('Asking Gemini... You can go on by hand.'); return; }
      var j = job, got, r; job = null;
      if (j.text !== sec().text) { helpSays('Your text is another one now. Tap again to ask.', true); helped(); return; }
      got = G.read(j.pic, j.text, j.answer);
      if (!got) { helpSays('Gemini\'s answer could not be read.', true); helped(); return; }
      r = G.merge(j.pic, cur.v, got, measure);
      if (!r.n) { helpSays('Gemini found nothing in your text for the empty blanks.'); helped(); return; }
      help.was = JSON.stringify(cur.v); cur.v = r.v; cur.last = null; sync(); touched();
      var left = cur.st.missing; cur.ring = left[0] || cur.ring; ring();
      helpSays('Filled ' + count(r.n, 'blank') + '. Read them once.' + (left.length ? ' The rest is not in your text.' : '') + (r.long.length ? ' Too long for the picture, so left out: ' + r.long.join(', ') + '.' : '') + (r.check.length ? ' Your text does not say "' + r.check.join('" or "') + '": is it right?' : ''));
      help.u.hidden = false; helped(); host.log('QF filled ' + j.pic + ' ' + r.n + ', thrown out ' + got.out.length);
    }
    function undoFill() { if (!help.was) return; cur.v = JSON.parse(help.was); help.was = null; help.u.hidden = true; cur.last = null; sync(); touched(); helpSays('The blanks are as they were.'); }

    // ---- his words: a tap puts one into the ringed blank ----
    function words() {
      var toks = L.tokens(sec().text), d = el('div', 'picwords'), flow = el('div', 'flow');
      if (!toks.length) return;
      toks.forEach(function (t, k) {
        if (t.nl) flow.appendChild(el('br'));
        flow.appendChild(keep(btn(t.t, t.num ? 'word num' : 'word', function () { tap(toks, k); })));
      });
      d.appendChild(el('div', 'small', 'Your words. Tap one to put it in.')); d.appendChild(flow); body.appendChild(d);
    }
    function tap(toks, k) {
      var on = document.activeElement && document.activeElement.dataset.blank, r = L.put(cur.pic, cur.v, cur.ring || L.blanks(cur.pic, cur.v)[0].id, toks, k, cur.last, cur.chosen);
      cur.v = r.v; cur.ring = r.ring; sync();
      if (on && inputs[r.ring]) inputs[r.ring].focus({ preventScroll: true });   // he was typing: he can go on in the next blank
      cur.last = r.last; cur.chosen = false; touched();
    }

    // ---- his photo: from the gallery or the camera, and how it moves ----
    function photo(why) {
      var s = sec(), im = el('img'), form = el('div', 'picform'), move = el('select', 'blank'), msg = el('div', 'bad', why), none = el('div', 'small', window.Android ? '' : 'Photos need the phone.');
      show.textContent = body.textContent = ''; cur.has = false; im.alt = 'Photo of section ' + lab(); im.hidden = true; show.appendChild(im); show.appendChild(none);
      function ready() { main.textContent = sec().photo ? 'Done' : 'Use it'; main.disabled = !cur.has && !sec().photo; }
      im.addEventListener('load', function () { if (cur && cur.pic === 'photo') { cur.has = true; im.hidden = false; none.textContent = ''; ready(); } });
      im.addEventListener('error', function () { none.textContent = 'No photo yet.'; });
      if (window.Android) im.src = host.photo.url(s);
      [['photoPick', 'From the gallery'], ['photoTake', 'Take a photo']].forEach(function (x) { form.appendChild(btn(x[1], 'big', function () { msg.textContent = host.photo.ask(x[0], s); })); });
      F.PHOTO_MOVES.forEach(function (k) { var o = el('option', '', 'Move: ' + host.photo.moves[k]); o.value = k; o.selected = !!s.photo && k === s.photo.move; move.appendChild(o); });
      move.id = 'f-move'; move.setAttribute('aria-label', 'How the photo moves'); move.addEventListener('change', function () { usePhoto(move.value); ready(); });
      form.appendChild(move); form.appendChild(msg); body.appendChild(form); ready();
    }
    function usePhoto(move) { F.setPhoto(host.film(), i, { move: move }); host.changed(); }
    // The phone kept a photo for this section (the page has set it), or could not: why.
    function onPhoto(at, why) { if (i === at && view === 'fill' && cur.pic === 'photo') photo(why); }
    // The page has changed the section's slide while this is open (☢️ Code accepted).
    function again() { var p = i < 0 ? null : present(); if (p) fill(p.pic, p.v, true); }

    window.addEventListener('resize', function () {   // the keyboard comes or goes
      if (i < 0) return;
      draw(); var f = document.activeElement; if (f && f.dataset && f.dataset.blank) f.scrollIntoView({ block: 'center' });
    });
    return { open: open, onFill: onFill, onBack: onBack, onPhoto: onPhoto, again: again, at: function () { return i; } };
  }
  window.QFPictures = { make: make };
})();
