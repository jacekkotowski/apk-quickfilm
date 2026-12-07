## QuickFilm 0.7: smaller buttons, prompter moved by finger

**What is new**
- Buttons on every screen are smaller: 44 px high instead of 56, less space at their sides.
- On the Record page, drag the words with your finger: up to skip ahead, down to go back (not above the start). When you let go they move on from there while you speak.

**Fixed in 0.5 (also in this one)**
- Intro and outro (camera) takes: in 0.4 the outro played without sound and the intro did not play at all. The front camera does not say which clock it times its frames with, the app guessed wrong, and the sound fell outside the take. Now the first camera frame decides the clock.

**Try on the phone**
1. Install over 0.4, 0.5 or 0.6 (same key).
2. Record a new Intro with the front camera (0.4 takes stay broken). Drag the words while recording.
3. Check: the take plays, with sound in sync; the picture is upright; the words follow your finger.

**Known limits**
- Not tested on a phone. The clock choice is tested on a PC with made-up times; the finger with simulated touches in desktop Chrome.
- The video is still stored 1920x1080 with a rotation flag. If it plays on its side, tell me; that is a separate fix.
- No picture, no slides, no MP4 of the whole film yet (step 3).
