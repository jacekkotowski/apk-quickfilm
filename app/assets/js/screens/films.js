// The films screen: list, New film, Open, Delete (with a confirm in the page).
(function () {
  var F = window.QFFilm, store = window.QFStore.makeStore();
  var $ = function (id) { return document.getElementById(id); };
  var confirming = null; // id waiting for "Yes, delete"
  function log(t) { try { if (window.Android) window.Android.log(String(t)); } catch (e) {} try { console.log(String(t)); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }

  $('where').textContent = store.hasBridge ? 'Films are kept on this phone.' : 'No Android bridge (desktop browser): films are kept in this browser.';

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
      var bar = el('div', 'bar');
      if (!it.error) bar.appendChild(btn('Open ' + n, '', function () { location.href = 'write.html?id=' + encodeURIComponent(it.id); }));
      if (confirming === it.id) {
        bar.appendChild(el('span', 'red', 'Delete this film for good?'));
        bar.appendChild(btn('Yes, delete ' + n, 'danger', function () {
          try { store.remove(it.id); log('QF film deleted'); } catch (e) { $('err').textContent = 'Cannot delete: ' + e.message; }
          confirming = null; render();
        }));
        bar.appendChild(btn('Keep ' + n, 'alt', function () { confirming = null; render(); }));
      } else {
        bar.appendChild(btn('Delete ' + n, 'alt', function () { confirming = it.id; render(); }));
      }
      card.appendChild(bar);
      box.appendChild(card);
    });
  }

  $('b-new').addEventListener('click', function () {
    try {
      var f = F.newFilm('Untitled film', 180);
      store.save(f);
      log('QF film created');
      location.href = 'write.html?id=' + encodeURIComponent(f.id);
    } catch (e) { $('err').textContent = 'Cannot make a film: ' + e.message; }
  });
  render();
})();
