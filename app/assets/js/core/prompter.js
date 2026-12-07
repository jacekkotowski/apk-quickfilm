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
  // a middle section is his voice over a picture: no camera unless he chooses the back camera.
  function cameraFor(kind, choice) {
    if (kind === 'intro' || kind === 'outro') return 'front';
    return choice === 'back' ? 'back' : 'none';
  }

  var api = { WPM: WPM, WPM_STEP: WPM_STEP, WPM_MIN: WPM_MIN, WPM_MAX: WPM_MAX, scrollSpeed: scrollSpeed, nudge: nudge, cameraFor: cameraFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.QFPrompter = api;
})(this);
