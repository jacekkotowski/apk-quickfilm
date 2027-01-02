// The settings screen: the Gemini key and model, and the prompts pack (his edits are kept on the phone).
// The page only ever sees a masked copy of the key. Without the phone (desktop browser) there is nothing to set.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var A = window.Android, current = null, info = null, loaded = '';
  // 0.55: a prompt goes by the ☢️ button that uses it; evidence.md and youtube.md have no button and come last by file name.
  var USED = { 'write.md': '☢️ Write', 'cut.md': '☢️ Cut', 'scene.md': '☢️ Slides', 'columns.md': '☢️ Code', 'fill.md': '☢️ Fill it for me', 'notes.md': '☢️ YouTube text' }, ORDER = Object.keys(USED);
  function nameOf(n) { return USED[n] || n; }
  function place(n) { var i = ORDER.indexOf(n); return i < 0 ? ORDER.length : i; }
  function log(t) { try { if (A) A.log(String(t)); } catch (e) {} try { console.log(String(t)); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fail(t) { $('err').textContent = String(t); }
  function isErr(r) { return String(r).indexOf('error:') === 0; }

  if (!A || !A.settingsGet) {
    fail('Settings need the phone: the key and the prompts are kept in the app.');
    [].slice.call(document.querySelectorAll('button,input,textarea')).forEach(function (b) { b.disabled = true; });
    return;
  }

  function load() {
    var r = String(A.settingsGet());
    if (isErr(r)) { fail(r.slice(6)); return; }
    info = JSON.parse(r);
    $('key').value = info.keyMasked;
    $('key-state').textContent = info.keySet ? 'A key is saved. Paste a new one to replace it.' : 'No key yet. Get a free one at aistudio.google.com.';
    $('model').value = info.model;
    $('b-clear-key').disabled = !info.keySet;
    renderList();
  }

  function renderList() {
    var box = $('prompt-list'); box.textContent = '';
    info.prompts.slice().sort(function (a, b) { return place(a.name) - place(b.name); }).forEach(function (p) {
      var b = el('button', current === p.name ? 'on' : 'alt', nameOf(p.name));
      b.type = 'button'; b.addEventListener('click', function () { openPrompt(p.name); });
      box.appendChild(b);
      if (p.mine) box.appendChild(el('span', 'count', 'yours'));
    });
  }

  // 0.55: changes not saved yet are saved when he opens another prompt or leaves the page (an empty text is not).
  function keep() {
    var t = $('prompt-text').value;
    if (!current || t === loaded || !t.trim()) return;
    var r = String(A.promptSave(current, t));
    if (isErr(r)) { fail(r.slice(6)); return; }
    loaded = t; info.prompts.forEach(function (p) { if (p.name === current) p.mine = true; }); log('QF prompt saved ' + current);
  }

  function openPrompt(name) {
    keep();
    var r = String(A.promptGet(name));
    if (isErr(r)) { fail(r.slice(6)); return; }
    fail(''); current = name;
    $('prompt-box').hidden = false;
    $('prompt-label').textContent = 'Prompt ' + (USED[name] ? USED[name] + ' (' + name + ')' : name + ' (no button uses it)');
    $('prompt-text').value = r; loaded = $('prompt-text').value;
    $('prompt-out').textContent = info.prompts.filter(function (p) { return p.name === name; })[0].mine ? 'This is your version.' : 'This is the original that came with the app.';
    renderList();
  }

  $('b-save-set').addEventListener('click', function () {
    var r = String(A.settingsSave($('key').value, $('model').value));
    if (isErr(r)) { fail(r.slice(6)); return; }
    fail(''); load(); $('set-out').textContent = 'Saved.'; log('QF settings saved');
  });
  $('b-clear-key').addEventListener('click', function () {
    var r = String(A.settingsClearKey());
    if (isErr(r)) { fail(r.slice(6)); return; }
    fail(''); load(); $('set-out').textContent = 'The key was removed.';
  });
  $('b-save-prompt').addEventListener('click', function () {
    var r = String(A.promptSave(current, $('prompt-text').value));
    if (isErr(r)) { fail(r.slice(6)); return; }
    loaded = $('prompt-text').value;
    fail(''); load(); $('prompt-out').textContent = 'Saved. This is your version now.'; log('QF prompt saved ' + current);
  });
  $('b-restore').addEventListener('click', function () {
    var r = String(A.promptReset(current));
    if (isErr(r)) { fail(r.slice(6)); return; }
    var t = String(A.promptGet(current));
    fail(''); load(); $('prompt-text').value = t; loaded = $('prompt-text').value; $('prompt-out').textContent = 'Restored: the original is back.'; log('QF prompt restored ' + current);
  });
  window.addEventListener('pagehide', keep);
  load();
  if (location.hash === '#prompts') $('prompts').scrollIntoView();
})();
