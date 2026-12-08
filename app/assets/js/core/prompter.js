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

  // Which camera a section is filmed with: intro and outro face him (front, text near the lens);
  // a middle section is his voice over a picture ('none') unless he chooses the front or the back camera.
  function cameraFor(kind, choice) {
    if (kind === 'intro' || kind === 'outro') return 'front';
    return choice === 'back' || choice === 'front' ? choice : 'none';
  }
  // The one camera button of a middle section: Front -> Back -> None -> Front. The choice is kept per film and section
  // (localStorage 'qf.rec.cam.<film>.<key>', 'none' | 'back' as before, 'front' new); a film without a choice is 'none'.
  var CAMERA_NAME = { front: 'Front', back: 'Back', none: 'None' };
  function nextCamera(choice) { return choice === 'front' ? 'back' : choice === 'back' ? 'none' : 'front'; }
  function cameraKey(filmId, key) { return 'qf.rec.cam.' + filmId + '.' + key; }

  var api = { WPM: WPM, WPM_STEP: WPM_STEP, WPM_MIN: WPM_MIN, WPM_MAX: WPM_MAX, scrollSpeed: scrollSpeed, nudge: nudge, cameraFor: cameraFor,
    CAMERA_NAME: CAMERA_NAME, nextCamera: nextCamera, cameraKey: cameraKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFPrompter = api;
})(this);
