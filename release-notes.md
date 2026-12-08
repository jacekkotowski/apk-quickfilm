## QuickFilm 0.10: the film's camera picture is upright

**What is fixed**
- In a made film, camera sections were turned 90 degrees and stretched (your test of 0.9). Cause: the take's picture was turned twice, once by the app and once by Android's decoder, which reads the same rotation flag; the two turns cancelled, so the stored sideways picture was squeezed into the upright frame. The decoder is now told not to turn it.

**Tested now (CI emulator, every release)**
- Everything from 0.9, plus: the film's first and last seconds are compared with the intro and outro takes as a player shows them, and the check fails unless the picture is upright.

**Try on the phone**
1. Install over 0.9 (same key).
2. Make the film again (films made with 0.9 stay sideways) and play it on the Write screen and in the gallery.

**Known limits**
- Not tested on your phone. The emulator's cameras and microphone are virtual.
- The middle section's back-camera take is not in the upright check (only intro and outro are).
- Still: no captions, music, slide templates or photo moves yet; voice sections show their words on a card.
