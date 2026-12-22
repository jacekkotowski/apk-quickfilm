## QuickFilm 0.46: ☢️ Write can split a section

- **☢️ Write now answers its own list of sections** (intro, 1 … n, outro), so a section of yours holding several points comes back as several sections. Before, the app made your section numbers the only ones Gemini could answer and threw away any new one, so Write could not split anything, whatever its prompt said.
- An empty section in Gemini's answer is left out and named; an intro or outro it left out keeps your text.
- ☢️ Cut still answers exactly your sections.
- New for testing on the PC: `tests/live/ask.sh` sends the app's real Write, Cut or Slides request to the real Gemini and measures the answer.

Tested against the real Gemini on your paste (as one block): gemini-3.5-flash split it into 18 sections and kept your words (5 of 326 changed: dashes became commas). **gemini-3.5-flash-lite, the app's default, did not split it at all.** Not tested on a phone.
