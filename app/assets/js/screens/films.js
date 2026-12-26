// The films screen: list, New film; tap a film to open it, swipe it right to delete (0.35; it asks first).
(function () {
  var F = window.QFFilm, store = window.QFStore.makeStore();
  var $ = function (id) { return document.getElementById(id); };
  var confirming = null; // id waiting for "Yes, delete"
  function log(t) { try { if (window.Android) window.Android.log(String(t)); } catch (e) {} try { console.log(String(t)); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }

  $('where').textContent = store.hasBridge ? '' : 'No Android bridge (desktop browser): films are kept in this browser.';
  var gone = store.lost(); if (gone) { $('where').textContent = gone; $('where').className = 'small bad'; }   // 0.60: Android took the page away

  var swept = store.cleaned(); if (swept && !gone) $('where').textContent = swept;   // 0.67

  function lengthText(l) { return l === 60 ? '1 min' : l === 180 ? '3 min' : 'no length limit'; }

  function render() {
    var box = $('list'), items;
    box.textContent = '';
    try { items = store.list(); } catch (e) { $('err').textContent = 'Cannot list films: ' + e.message; return; }
    if (!items.length) { box.appendChild(el('p', 'small', 'No films yet. Tap "New film".')); return; }
    items.forEach(function (it, k) {
      var n = k + 1, card = el('div', 'card film');
      card.appendChild(el('div', 't', it.title));
      if (it.error) {
        card.appendChild(el('div', 'small bad', 'Cannot be read: ' + it.error));
      } else {
        var allowed = it.length ? Math.round(it.length * F.RATE) : null, over = allowed != null && it.words > allowed;
        var line = el('div', 'small');
        line.appendChild(document.createTextNode('Target ' + lengthText(it.length) + ' · '));
        line.appendChild(el('span', over ? 'red' : '', it.words + (allowed != null ? ' / ' + allowed : '') + ' words'));
        card.appendChild(line);
      }
      // 0.35: tap the card to open the film; swipe it right to delete (neon red, asks), as a section on the Write page.
      var bar = el('div', 'bar');
      if (confirming === it.id) {
        card.classList.add('swipe');
        bar.appendChild(el('span', 'red', 'Delete this film for good? Its recordings and pictures go too. A film in your gallery stays.'));
        bar.appendChild(btn('Yes, delete ' + n, 'danger', function (e) {
          e.stopPropagation();
          try { store.remove(it.id); log('QF film deleted'); } catch (x) { $('err').textContent = 'Cannot delete: ' + x.message; }
          confirming = null; render();
        }));
        bar.appendChild(btn('Keep ' + n, 'alt', function (e) { e.stopPropagation(); confirming = null; render(); }));
      }
      swipeCard(card, it, n);
      card.appendChild(bar);
      box.appendChild(card);
    });
    box.appendChild(el('div', 'small', 'Tap a film to open it; swipe it right to delete it.'));
  }

  // A finger on a film's card: a tap opens it; a swipe right past SWIPE_ASK of its width asks before deleting,
  // a shorter one springs back. The first LOCK pixels decide between a swipe and the page's own scroll.
  var SWIPE_ASK = 0.35, LOCK = 8;
  function swipeCard(card, it, n) {
    var x0 = 0, y0 = 0, dx = 0, mode = null, down = false;
    card.addEventListener('pointerdown', function (e) { if (e.button > 0 || confirming) return; down = true; x0 = e.clientX; y0 = e.clientY; dx = 0; mode = null; });
    card.addEventListener('pointermove', function (e) {
      if (!down) return;
      var mx = e.clientX - x0, my = e.clientY - y0;
      if (!mode) { if (Math.abs(mx) < LOCK && Math.abs(my) < LOCK) return; mode = Math.abs(mx) > Math.abs(my) && mx > 0 ? 'swipe' : 'none'; if (mode === 'swipe') try { card.setPointerCapture(e.pointerId); } catch (x) {} }
      if (mode !== 'swipe') return;
      dx = Math.max(0, mx); var a = Math.min(1, dx / ((card.offsetWidth || 1) * SWIPE_ASK));
      card.style.transform = 'translateX(' + Math.round(dx) + 'px)';
      card.style.borderColor = 'rgba(255, 45, 95, ' + a.toFixed(2) + ')';
      card.style.boxShadow = '0 0 ' + Math.round(18 * a) + 'px rgba(255, 45, 95, ' + (0.9 * a).toFixed(2) + ')';
      e.preventDefault();
    });
    function up() {
      if (!down) return; down = false;
      if (mode !== 'swipe') return;
      card.style.transform = ''; card.style.borderColor = ''; card.style.boxShadow = '';
      if (dx >= (card.offsetWidth || 1) * SWIPE_ASK) { confirming = it.id; render(); }
    }
    card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
    card.addEventListener('click', function () {
      if (mode === 'swipe' || mode === 'none' || confirming || it.error) { mode = null; return; }
      location.href = 'write.html?id=' + encodeURIComponent(it.id);
    });
  }

  $('b-new').addEventListener('click', function () {
    try {
      var f = F.newFilm('Untitled film', 180);
      store.save(f);
      // 0.58: the last music and cover he chose come along (Films.java inherit); a failed copy never stops the new film.
      if (window.Android && window.Android.filmInherit) {
        var got = String(window.Android.filmInherit(f.id));
        if (/\bcover\b/.test(got) && got.indexOf('error:') !== 0) { F.setCover(f, true); store.save(f); }
      }
      log('QF film created');
      location.href = 'write.html?id=' + encodeURIComponent(f.id);
    } catch (e) { $('err').textContent = 'Cannot make a film: ' + e.message; }
  });
  render();
})();
