// 0.75: "☢️ YouTube text", opened from the finished film (write.js): the title and the notes, ready to copy, over the whole page.
// The first time the app's own version stands there at once (his title, his first sentence, his sources) while Gemini writes
// (js/core/youtube.js, prompts/notes.md). Both boxes can be changed and are kept with the film (film.youtube). Three buttons:
// Copy title, Copy notes, and small below them "☢️ Write it again".
(function (root) {
  'use strict';
  function make(o) {
    var Y = root.QFYouTube, box = o.box, title, notes, countT, countN, say, again, asked = '', before = null, back = null;
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function btn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
    function num(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); }
    function opened() { return !box.hidden; }
    function counts() {
      [[title, countT, Y.TITLE_MAX], [notes, countN, Y.NOTES_MAX]].forEach(function (x) {
        var n = x[0].value.length, over = n > x[2];
        x[1].textContent = num(n) + ' / ' + num(x[2]) + (over ? ': YouTube takes ' + num(n - x[2]) + ' fewer' : '');
        x[1].className = 'count' + (over ? ' over' : '');
      });
      title.style.height = 'auto'; title.style.height = (title.scrollHeight + 2) + 'px';
    }
    function kept() { o.film().youtube = { title: title.value, notes: notes.value }; o.changed(); }
    function show(t) { title.value = t.title; notes.value = t.notes; counts(); }
    function tell(text, cls, old) {
      say.textContent = ''; say.className = 'small ' + (cls || ''); say.appendChild(el('span', '', text));
      if (old) say.appendChild(btn('Put the old one back', 'alt', function () { show(old); kept(); tell(''); }));
    }
    // YouTube refuses < and >: a typed one is changed at once. A title is one line.
    function typed(e, one) {
      var at = e.selectionStart, t = e.value.replace(/</g, '‹').replace(/>/g, '›'); if (one) t = t.replace(/\n/g, ' ');
      if (t !== e.value) { e.value = t; e.setSelectionRange(at, at); }
      counts(); kept();
    }
    function copy(what, e, b) {
      var name = b.textContent;
      function done(r) {
        if (String(r).indexOf('error:') === 0) { tell('Not copied: ' + String(r).slice(6), 'bad'); return; }
        b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = name; }, 2000); o.log('QF youtube copied ' + what);
      }
      if (root.Android && root.Android.copyText) { done(root.Android.copyText(e.value)); return; }
      if (root.navigator.clipboard) root.navigator.clipboard.writeText(e.value).then(function () { done('ok'); }, function (x) { done('error:' + x.message); }); else done('error:no clipboard here');
    }
    function request() {
      var f = o.film(), r = o.ask(Y.ask(f));
      if (r) { tell(r + (f.youtube ? '' : ' This is made from your own words; you can change it.'), 'bad'); return; }
      asked = f.id; before = f.youtube ? { title: f.youtube.title, notes: f.youtube.notes } : null; again.disabled = true;
      tell('Gemini is writing it. This can take two minutes.');
    }
    function open() {
      var f = o.film(), head = el('div', 'picshead'), main = el('div', 'yt');
      back = document.activeElement; box.textContent = '';
      head.appendChild(btn('‹ Back', 'alt', close)); head.appendChild(el('b', '', 'YouTube text')); box.appendChild(head);
      function part(name, label, id, one) {
        var row = el('div', 'ythead'), l = el('label', '', label), c = el('span', 'count'), t = el('textarea'); t.id = id; l.htmlFor = id; if (one) t.rows = 1;
        row.appendChild(l); row.appendChild(c); var b = btn('Copy ' + name, '', function () { copy(name, t, b); }); row.appendChild(b);
        t.addEventListener('input', function () { before = null; typed(t, one); });
        main.appendChild(row); main.appendChild(t); return [t, c];
      }
      var a = part('title', 'Title', 'yt-title', true), b = part('notes', 'Notes', 'yt-notes', false);
      title = a[0]; countT = a[1]; notes = b[0]; countN = b[1];
      say = el('div', 'small'); say.id = 'yt-say'; say.setAttribute('role', 'status'); main.insertBefore(say, main.firstChild);
      again = btn('☢️ Write it again', 'alt again', request); main.appendChild(again);
      box.appendChild(main); box.hidden = false; o.behind.forEach(function (e) { e.inert = true; });
      show(f.youtube || Y.plain(f, o.seconds()));
      if (asked === f.id) { again.disabled = true; tell('Gemini is writing it. This can take two minutes.'); } else if (!f.youtube) request();
    }
    function close() { box.hidden = true; box.textContent = ''; o.behind.forEach(function (e) { e.inert = false; }); if (back && back.focus) back.focus(); }
    // {t: asking|done|error, answer, message, by}. What he typed while Gemini wrote is not lost: "Put the old one back".
    function onAnswer(e) {
      if (e.t === 'asking') { if (opened()) tell(e.message); return; }
      var f = o.film(), mine = asked === f.id; asked = ''; if (again) again.disabled = false;
      var r = e.t === 'error' ? null : Y.read(f, e.answer, o.seconds()), old = opened() && f.youtube ? { title: title.value, notes: notes.value } : f.youtube || before;
      if (!mine) return;
      if (!r) { if (opened()) tell((e.t === 'error' ? e.message : 'Gemini\'s answer could not be read.') + (old ? '' : ' This is made from your own words; you can change it.'), 'bad'); return; }
      f.youtube = { title: r.title, notes: r.notes }; o.changed();
      var news = (e.by ? e.by + ' ' : '') + 'Read it once before you paste it.'
        + (r.out.length ? ' Left out, with a number that is not in your text: ' + r.out.join(' ') : '') + (r.left ? ' ' + r.left + ' lines left out for YouTube\'s limit.' : '');
      if (opened()) { show(r); tell(news, '', old); } else o.toast('The YouTube text is ready: Watch film, then ☢️ YouTube text.');
      o.log('QF youtube text ' + r.title.length + ' ' + r.notes.length);
    }
    return { open: open, onBack: function () { var was = opened(); if (was) close(); return was; }, onAnswer: onAnswer };
  }
  root.QFYouTubeScreen = { make: make };
})(window);
