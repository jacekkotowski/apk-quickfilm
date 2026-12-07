## QuickFilm 0.3: the app opens on Films

**What is new**
- The app now opens straight on the **Films** list. The step-0 test pages (Device, Encoder, Frames, Depth, Slide, Share results) are removed, with their scripts, the test photo and the depth and slide pages. The measurements are finished. The three.js, onnxruntime-web and manim-web files stay in the app (needed in steps 3 and 5).
- App size: 14,590,583 B before (0.2), SIZE_AFTER B after (0.3).
- Writing, saving and exporting films work as in 0.2.

**Try on the phone**
1. Install 0.3 over 0.2 (it should update in place, same signing key).
2. The app opens on **Films**. Tap **New film**, type a text, **Save**, go back, open it again.

**Known limits**
- Not tested on a phone. The CI emulator only checks that Films opens and New film opens Write; typing, counting and saving are tested on a PC in headless Chrome.
- The exported files cannot be shared off the phone yet.
- No camera, no recording, no film yet (steps 2 and 3).
