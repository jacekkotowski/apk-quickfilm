// The prompter's arithmetic, from the desktop booth (ai-film-lab-v2 film/ffilm/booth.py). No DOM.
// In node: require('./prompter.js'); in the page: window.QFPrompter.
(function (root) {
  'use strict';
  // booth.py line 56-58: a deliberately gentle reading speed, changed in steps of 10 between 40 and 260.
  var WPM = 105, WPM_STEP = 10, WPM_MIN = 40, WPM_MAX = 260;

  // booth.py scroll_speed (line 367): pixels per second from the reading speed. textPx is the height of the words only.
  function scrollSpeed(text, wpm, textPx) {
    var words = Math.max(1, String(text || '').split(/\s+/).filter(function (w) { return w.length > 0; }).length);
    var seconds = words / Math.max(1, wpm) * 60;
    return textPx / seconds;
  }
  function nudge(wpm, delta) { return Math.max(WPM_MIN, Math.min(WPM_MAX, wpm + delta)); }

  // 0.68, his words: "it is very seldom or never that I use nothing, just voice". Which camera a section is filmed with:
  // the one he chose for it (choice); else none when it has a picture he chose; else as its take in use was filmed; else the
  // front camera (his face, the text near the lens). A slide the app would pick from the text alone is no picture he chose.
  // take = {camera, counts} of the take in use, or null.
  function pictured(s) { return !!(s && (s.slide || s.photo)); }
  function cameraOf(s, choice, take) {
    if (CAMERA_NAME[choice]) return choice;
    if (pictured(s)) return 'none';
    if (take && (take.camera === 'front' || take.camera === 'back')) return take.camera;
    return take && take.counts && take.camera === 'none' ? 'none' : 'front';
  }
  // A take that is only his voice cannot be the take of a section that shows him. (A filmed one does for a picture: its voice.)
  function noPicture(camera, take) { return camera !== 'none' && !!take && take.camera === 'none'; }
  // The choice is kept per film and section (localStorage 'qf.rec.cam.<film>.<key>', 'none' | 'back' | 'front'); a film
  // without a choice is 'none'.
  function cameraKey(filmId, key) { return 'qf.rec.cam.' + filmId + '.' + key; }
  var CAMERA_NAME = { none: 'Voice only', front: 'Front camera', back: 'Back camera' };

  // 0.61: the count before he reads, the desktop booth's: 3, 2, 1, a second each (booth.py COUNT_FROM, tick_count).
  var COUNT = 3, COUNT_MS = 1000;
  // 0.61: the first words of the next part, so that he knows what comes ("" when it has none).
  function firstWords(text, n) {
    var w = String(text || '').split(/\s+/).filter(function (x) { return x.length > 0; });
    return w.slice(0, n).join(' ') + (w.length > n ? ' …' : '');
  }
  // 0.61: what the page says about the sound while he reads, in words, not dB. "Good sound" = a voice at least 12 dB over the
  // room has been heard (room is known: PromptFollow.java). Nothing over NO_SOUND in the first 2.5 s (the booth's time,
  // tick_rec: "no sound yet -- is the microphone muted?") is a microphone switched off in Android's settings: it gives zeros,
  // and no room is that quiet (PromptFollow's NO_READING). NO_VOICE_S and LOUD_MS are reasoned, not measured.
  // Give it every level event {db, room, clipped, seconds} and the time in ms; one listener for takes that follow each other.
  // Every text fits one line of a phone 320 px wide (18 px), so the page does not jump.
  var NO_SOUND = -100, NO_SOUND_S = 2.5, NO_VOICE_S = 5, LOUD_MS = 2000;
  function listener() {
    var sound = false, loudAt = -Infinity;
    return function (e, now) {
      if (e.db != null && e.db > NO_SOUND) sound = true;
      if (e.clipped) loudAt = now;
      if (now - loudAt < LOUD_MS) return { text: 'Too loud. Move back a little.', cls: 'warn' };
      if (e.room != null) return { text: 'Good sound', cls: 'good' };
      if (!sound && e.seconds >= NO_SOUND_S) return { text: 'No sound. Microphone off?', cls: 'warn' };
      if (e.seconds >= NO_VOICE_S) return { text: 'No voice yet. Come closer.', cls: 'warn' };
      return { text: 'Recording. Stumbled? Tap Again.', cls: '' };
    };
  }

  var api = { WPM: WPM, WPM_STEP: WPM_STEP, WPM_MIN: WPM_MIN, WPM_MAX: WPM_MAX, scrollSpeed: scrollSpeed, nudge: nudge, cameraOf: cameraOf, pictured: pictured, noPicture: noPicture,
    cameraKey: cameraKey, CAMERA_NAME: CAMERA_NAME, COUNT: COUNT, COUNT_MS: COUNT_MS, firstWords: firstWords, listener: listener };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFPrompter = api;
})(this);
