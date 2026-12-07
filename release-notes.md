## QuickFilm 0.5: camera takes get their sound

**What is fixed**
- Intro and outro (camera) takes: in 0.4 the outro played without sound and the intro did not play at all. Cause (from the code and your report): the front camera says it does not know which clock it times its frames with, so the app guessed the wrong one; the sound, timed on the other clock, fell outside the take, and the MP4 got no sound (or was not closed at all). Now the first camera frame decides the clock.

**Try on the phone**
1. Install over 0.4 (same key).
2. Record a new Intro with the front camera. Takes made with 0.4 stay broken; record new ones.
3. Check: the take plays, with sound in sync; the picture is upright.

**Known limits**
- Not tested on a phone. The clock choice is tested on a PC with made-up times only.
- The video is still stored 1920x1080 with a rotation flag. If it plays on its side, tell me; that is a separate fix.
- No picture, no slides, no MP4 of the whole film yet (step 3).
