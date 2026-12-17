## QuickFilm 0.29.1: captions and slide steps on your own words (Whisper base)

**What is new**
- **Make film** now times every word of your takes before the film is made: Whisper base lays **your written text** on the picked take (no misheard words). Once per take; again only when you record a new take or change the text.
  - The first time it downloads Whisper base, **79 MB**, once (Wi-Fi if you can).
  - The screen may stop for a while on each section. How long on your phone is **not measured yet**.
- **Captions** start on your first word of each line and stay until your last word of it (0.1 s before, 0.3 s after, as on the desktop), spelt as you wrote them.
- **Slide steps** start on the first words of each step, when you say them. A step whose words you did not say is timed by its letters, as before, and the made film lists it.
- A word that Whisper puts in a silence is moved to where your voice starts again (the desktop's rule), so the start of a long take is right too.
- If Whisper cannot run, the film is still made, timed by letters as before, and says so under the film.
- **Settings > Whisper test** is gone (your decision: base, your own text).

**Measured on the PC, not on a phone:** on 64 s of read English, base with your text gave word starts a median 0.02 s (p90 0.07 s) from the desktop's Whisper.
