## QuickFilm 0.22: a leaner Write screen

**What is new**
- Buttons and lists are thinner: 28 px tall (were 38), 14 px text, less space between them; cards, boxes and borders tighter.
- A section's controls are one row: Record, Camera, Slide, then **↑ ↓ ✕** (were Up / Down / Remove on their own rows). **✕ always asks** "Remove this section?" before removing.
- A section's text box is as tall as its text (at least 64 px; was 100 px); the "Section 1 text" label is gone (the card's name says it).
- The top bar shows the seconds of speech against the target (`· 7.5 / 180 s`) instead of the long sentence under the length buttons. The labels "Target length" and "Music" are gone; 1 min / 3 min / No limit and ☢️ Write / ☢️ Cut share one row.
- Measured in Chromium at 393 px wide, a film of intro + 2 sections + outro: the Write page is 1174 px tall (was 1927 px); the Films page 233 px (was 289).

**Try on the phone**
1. Install over 0.21 (same key).
2. Open a film: are the buttons easy enough to hit? Tap ✕ on a section: does it ask first?

**Tested now**
- On the PC: the Write screen with a stub phone (screens_test, 8 new checks: every button at most 30 px, one row of controls, the seconds in the top bar, ✕ asks on an empty section). Whole PC suite green.

**Not tested**
- On a phone at all (the WebView's own fonts may make the buttons a few px taller or shorter).

0.21 (still in this version): Slide: Photo (Gallery / Take photo / Move), moved as on the desktop.
0.20 (still in this version): ☢️ Code writes a code slide from your words.
