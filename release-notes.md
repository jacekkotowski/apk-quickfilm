## QuickFilm 0.52: long labels wrap on two-sided slides

- **☢️ Slides, "a common answer vs the truth" (T11) and "two values on two dials" (T05): a label too wide for its side now wraps onto lines** instead of running off the side, which closed the slide. "more likely" (4.4 units wide, a side holds 3.7) becomes "more" / "likely"; a struck answer is struck on every line.
- One word wider than a side (about 7 letters, e.g. "independent") still cannot fit, because wrapping does not split words: such a slide stays closed and says so.
- The Slides prompt tells Gemini this. If you saved your own scene prompt on the phone, it still wins: Settings, Restore original.

Drawn on the PC in Chromium with the app's font: both slides inside the frame, no frame problems. Not tested on a phone.

From 0.51: a slide may use numbers from the whole script. From 0.50: gemini-3.5-flash by default; the free tier allows 20 requests a day per model.
