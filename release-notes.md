## QuickFilm 0.45: a pasted text is split into sections again

- **Split now works on a paste with no blank lines.** Before, Split cut only at blank lines, so your 11-line paste (one point a line, no blank line) became ONE section of 326 words, all of it in the intro. Now a paste with no blank line at all is split at every line break: your paste becomes the intro, 9 sections and the outro. A paste with blank lines splits at the blank lines, as before.
- Zero-width spaces (invisible characters some apps put into copied text) are dropped from your text.
- The text sent to Gemini by ☢️ Write, ☢️ Cut and ☢️ Slides is built in one place (`film.js`), so the PC can send exactly what the phone sends.

Tested: the PC suite, and your pasted text of 2026-12-22 run through the split. **Not tested on a phone.**
