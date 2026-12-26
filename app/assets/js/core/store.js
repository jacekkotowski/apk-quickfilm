// Where films are kept and where the export goes.
// On the phone: the bridge (window.Android.filmSave / filmLoad / filmList / filmRemove / exportFile),
// files under the app's files dir: films/<id>.json and export/<folder>/<file>.
// In desktop Chromium (no bridge): localStorage keys "qf.film.<id>"; the export is returned as text for a download.
// Needs film.js (window.QFFilm, or require('./film.js') in node).
(function (root) {
  'use strict';
  var F = (typeof module !== 'undefined' && module.exports) ? require('./film.js') : root.QFFilm;

  // makeStore(env): env = { android, storage } for tests; by default window.Android and window.localStorage.
  function makeStore(env) {
    env = env || {};
    var android = 'android' in env ? env.android : (typeof root.Android !== 'undefined' ? root.Android : null);
    var storage = 'storage' in env ? env.storage : (function () { try { return root.localStorage || null; } catch (e) { return null; } })();
    var listeners = {};

    function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return function () { off(name, fn); }; }
    function off(name, fn) { var l = listeners[name] || []; var k = l.indexOf(fn); if (k >= 0) l.splice(k, 1); }
    function emit(name, data) { (listeners[name] || []).slice().forEach(function (fn) { try { fn(data); } catch (e) {} }); }

    function bridgeError(r) { return typeof r === 'string' && r.indexOf('error:') === 0; }
    function key(id) { return 'qf.film.' + id; }

    // Saves the film (its JSON). Returns where: a file path on the phone, "localStorage" on the PC.
    function save(film) {
      var text = F.toJSON(film), where;
      if (android) {
        where = android.filmSave(film.id, text);
        if (bridgeError(where)) throw new Error('Not saved: ' + where.slice(6));
      } else if (storage) { storage.setItem(key(film.id), text); where = 'localStorage'; }
      else throw new Error('nowhere to save: no bridge and no localStorage');
      emit('saved', { id: film.id, where: where });
      return where;
    }

    // The film with this id, or null when there is none. Throws when the saved text is not a film.
    function load(id) {
      var text = android ? android.filmLoad(id) : (storage ? storage.getItem(key(id)) : null);
      if (bridgeError(text)) throw new Error(text);
      if (!text) return null;
      return F.fromJSON(text);
    }

    // Every saved film, newest change first, as [{id, title, length, updated, words}].
    // A file that is not a readable film is listed with error set, never dropped silently.
    function list() {
      var ids = [];
      if (android) {
        var r = android.filmList();
        if (bridgeError(r)) throw new Error(r);
        ids = JSON.parse(r || '[]');
      } else if (storage) {
        for (var i = 0; i < storage.length; i++) { var k = storage.key(i); if (k && k.indexOf('qf.film.') === 0) ids.push(k.slice(8)); }
      }
      return ids.map(function (id) {
        try {
          var f = load(id);
          return { id: id, title: f.title, length: f.length, updated: f.updated, words: F.budget(f).total.words };
        } catch (e) { return { id: id, title: id, error: String(e.message || e) }; }
      }).sort(function (a, b) { return String(b.updated || '').localeCompare(String(a.updated || '')); });
    }

    function remove(id) {
      if (android) { var r = android.filmRemove(id); if (bridgeError(r)) throw new Error(r.slice(6)); }
      else if (storage) storage.removeItem(key(id));
      emit('removed', { id: id });
    }

    // Writes the desktop's three files (a file that is null is removed from the folder, so an old copy cannot stay).
    // Returns F.exportFiles(film) plus where = the folder's path on the phone,
    // or null on the PC (there the caller offers the files' text as downloads).
    function exportFilm(film) {
      var ex = F.exportFiles(film), where = null;
      if (android) {
        Object.keys(ex.files).forEach(function (name) {
          var r = android.exportFile(ex.folder, name, ex.files[name] == null ? '' : ex.files[name]);
          if (bridgeError(r)) throw new Error(name + ': ' + r);
          where = r;
        });
      }
      ex.where = where;
      emit('exported', { id: film.id, folder: ex.folder, where: where, notes: ex.notes });
      return ex;
    }

    // 0.60: Android took the page away and the app has opened it again (MainActivity.onRenderProcessGone): what to tell
    // him, once; '' when nothing happened. What the page was doing comes from its own Android.busy("words s1a").
    var DOING = { slides: 'drawing the slides', download: 'getting ready to make the film', depth: 'making a photo\'s depth', words: 'timing your words' };
    function lost() {
      var r = android && android.pageLost ? String(android.pageLost()) : '', what;
      if (!r) return '';
      try { what = DOING[String(JSON.parse(r).doing || '').split(' ')[0]]; } catch (e) {}
      return 'The phone closed this page' + (what ? ' while it was ' + what : '') + ' and it was opened again. What you wrote and recorded is kept.' + (what ? ' Tap Make film to go on.' : '');
    }

    // 0.67: the app removed, once, what films deleted before 0.66 had left on the phone (Films.java clean); '' when nothing.
    function cleaned() {
      var r = android && android.cleaned ? String(android.cleaned()) : '', c, mb;
      if (!r) return '';
      try { c = JSON.parse(r); } catch (e) { return ''; }
      mb = c.bytes / 1e6;
      return 'Removed what ' + (c.films === 1 ? 'a deleted film' : c.films + ' deleted films') + ' had left on the phone: ' + (mb < 1 ? 'less than 1' : Math.round(mb)) + ' MB.';
    }

    return { cleaned: cleaned, hasBridge: !!android, save: save, load: load, list: list, remove: remove, exportFilm: exportFilm, lost: lost, on: on, off: off };
  }

  var api = { makeStore: makeStore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFStore = api;
})(typeof self !== 'undefined' ? self : this);
