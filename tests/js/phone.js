// The phone for the tests of the reading screen and of the Write page's takes: window.Android as Recorder.java, Takes.java and
// Films.java answer it. A film is sessionStorage "film.<id>"; set __open, __perm, __seconds, __saveMs, __camMs, __note, __countMs.
'use strict';
// The stand-in. Takes in sessionStorage, so they are still there on the next page; __calls = what the page asked for.
module.exports = `(function(){
  var get = function(k, d){ return JSON.parse(sessionStorage.getItem(k) || d); }, put = function(k, v){ sessionStorage.setItem(k, JSON.stringify(v)); };
  var open = '', take = null, say = function(e, ms){ setTimeout(function(){ if (window.onRec) window.onRec(e); }, ms || 0); };
  window.__calls = []; window.__open = 'ok'; window.__perm = 'yes'; window.__seconds = 3.2; window.__saveMs = 30;
  function fresh(key){ var all = get('takes', '{}'), l = all[key] = all[key] || [], n = 'take' + (l.length + 1); l.unshift({name: n, files: [n + '.wav'], info: null}); put('takes', all); return {key: key, name: n, cam: open}; }
  function end(t){ var all = get('takes', '{}'); all[t.key].forEach(function(k){ if (k.name === t.name) k.info = {camera: t.cam, seconds: __seconds}; }); put('takes', all);
    return {t: 'saved', key: t.key, take: t.name, seconds: __seconds, frames: 0, note: window.__note || ''}; }
  window.Android = {
    log: function(){ return 'ok'; }, filmSave: function(id, json){ sessionStorage.setItem('film.' + id, json); return '/films/' + id + '.json'; },
    filmLoad: function(id){ return sessionStorage.getItem('film.' + id) || ''; }, filmList: function(){ return '[]'; }, filmRemove: function(){ return 'ok'; }, exportFile: function(){ return '/x'; },
    pageLost: function(){ var n = sessionStorage.getItem('lost') || ''; sessionStorage.removeItem('lost'); return n; },
    recPermission: function(c){ __calls.push('perm ' + c); return __perm; },
    recMic: function(){ return window.__mic || ''; },
    recOpen: function(c){ __calls.push('open ' + c); if (__open !== 'ok') return __open; open = c; if (c !== 'none') say({t: 'camera', camera: c, width: 1920, height: 1080, fps: 30, rotation: 270}, window.__camMs || 20); return 'ok'; },
    recStart: function(id, key){ if (!open) return 'error:not open'; if (take) return 'error:a take is running'; take = fresh(key); __calls.push('start ' + key + ' ' + open); return take.name; },
    recNext: function(id, key){ if (!take) return 'error:no take is running'; __calls.push('next ' + key); var old = take; open = 'none'; var n = fresh(key); take = null; setTimeout(function(){ take = n; if (window.onRec) window.onRec(end(old)); }, __saveMs); return n.name; },
    recStop: function(){ if (!take) return 'error:no take is running'; __calls.push('stop'); var t = take; setTimeout(function(){ take = null; if (window.onRec) window.onRec(end(t)); }, __saveMs); return 'stopping'; },
    recClose: function(){ if (open) __calls.push('close'); open = ''; if (take) { var t = take; take = null; say(end(t)); } return 'ok'; },
    takeList: function(id, key){ var l = get('takes', '{}')[key] || [], p = get('picks', '{}')[key]; return JSON.stringify({pick: p || (l.length ? l[0].name : ''), takes: l}); },
    takePick: function(id, key, t){ var p = get('picks', '{}'); p[key] = t; put('picks', p); return 'ok'; }
  };
  // The count is a second a number; here 60 ms, so that the test is quick (the page asks prompter.js for it).
  var q; Object.defineProperty(window, 'QFPrompter', {configurable: true, get: function(){ return q; }, set: function(v){ q = v; q.COUNT_MS = window.__countMs || 60; }});
})();`;
