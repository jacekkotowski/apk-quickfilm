## QuickFilm 0.27: your voice at 1.25x, as on the desktop; AI Write gives one section per point

**What is new**
- **Speed.** Every section plays 1.25 times as fast as you spoke, as the desktop does (record.py REC_SPEED = 1.25 since 2026-10-05; it was 1.2 before). Your voice keeps its pitch. A camera section's picture runs 1.25 times as fast with it, so your face stays on your words. Captions, slides and music follow the faster voice. Your takes are not changed: the faster copy is a separate file next to each take. The cover stays 2.0 s.
- **AI Write splits into points.** The Write prompt now asks for one section per point of your draft: a section of yours that holds several points comes back split, one point per section, in your order; two of your points are never merged. You still see the new division before Accept. If you saved your own version of the Write prompt in Settings, yours is still used: remove it there to get the new one.
- Everything from 0.26 stays: the cover with the film's title, 2.5D photos.

**Try on the phone**
1. Install over 0.26 (same key).
2. Make film on a film you already made: it should be about a fifth shorter, your voice faster but not higher, your face in step with your words.
3. Write with AI on a draft where one section lists three points: three sections should come back.

**Tested now**
- On the PC: 1.25 is the desktop's number; a 4.0 s take becomes 3.2 s; a 180 Hz tone stays 180 Hz, and a 150 Hz voice with an overtone stays 150 Hz; loudness within 0.5 dB; no clicks at the joins; frame 24 of a camera section shows the take at 1.25 s; the section points at fast-take2.wav and the take is unchanged; the cover is not sped up (MixT, 10 new). The Write request asks for one section per point (screens_test). Whole PC suite green. 60 s of sound is sped up in 0.7 to 1.1 s on the PC.
- Not tested: on a phone (speed of the stretch there, the sound of a real voice, the face in step), and Gemini's answer to the new prompt.
