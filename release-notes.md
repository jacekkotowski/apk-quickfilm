## QuickFilm 0.19: Code, Chart and Diagram slides are drawn

**What is new**
- The three slide kinds that could be chosen on Write since 0.14 but were never drawn are now drawn (manim-web, one picture per step, as Title, Points and Number):
  - **Code**: code A at the top, a line, code B under it. Monospace, lines never wrapped, as large as fits (18-character lines at 72-80 px). A shows first; B appears when you say the cross word (the field "Word where the view moves from A to B"). Under the preview the app says whether it found that word in your text; if not, B comes after a share of your speech as long as A's code.
  - **Chart**: one row per step: the name, a yellow bar in proportion to the largest value, the value at its end. 2 to 11 lines "name: value", values 0 or more.
  - **Diagram**: a box per name, stacked in the order the names first appear; one arrow per line "A -> B" per step (with its new box). An arrow to the next box goes straight down; any other arrow goes out on its own lane on the right and back in. 1 to 11 lines.
- Everything stays inside the frame's margins: long names wrap, and the size shrinks until it fits.

**Try on the phone**
1. Install over 0.18 (same key).
2. A voice section: Slide: Code, A = a loop, B = one line, cross word = a word you say in that section. Save: the preview shows 2 steps and "B appears when you say the cross word". Make film: does B come on that word?
3. Slide: Chart with 3-5 lines, and Slide: Diagram with 3 lines: Save, look at the preview, Make film.

**Tested now**
- On the PC in headless Chrome (tests/js/slides_test.js, 63 checks, 29 new): each kind drawn by manim-web (not the fallback), every step adds to the picture, all pixels inside the margins, the same picture as Canvas 2D within 0.06-0.35 of 255 on average; bars in proportion; the cross word found only at a word's start; 11 long chart rows still fit, a 12th is refused. Whole PC suite green.

**Not tested**
- On a phone: the look of the three kinds at the phone's size, and B landing on the spoken cross word (the emulator's microphone is silent, so the CI cannot time it).

0.18 (still in this version): a film with music no longer runs out of memory.
