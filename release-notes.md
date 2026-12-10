## QuickFilm 0.21: a photo on a section, moved as on the desktop

**What is new**
- A voice section (camera None) has **Slide: Photo** in its picker. Under it:
  - **Gallery <section>**: the phone's photo picker; **Take photo <section>**: the camera app (asks for the camera once).
  - The photo is kept in the app, turned upright and resized (its 9:16 window 1350 px wide, no side over 4096 px). It is shown small under the buttons.
  - **Move**: Auto (the default) or your own: Push in, Pull out, Pan left/right, Tilt up/down, Drift left/right, Rise, Static.
- One photo per section; a section has a photo or a slide, not both.
- Auto chooses as the desktop does (film/ffilm/moves.py): never two moves of one family back to back, a photo narrower than 9:16 by more than 0.9 rises bottom to top. Your own move is always kept, also on a tall photo.
- The desktop's numbers: push 0.16, pan 0.13, drift 0.045, roll 0.5 degrees, start at scale 1.06, show 85 % of the move (then the cut), sine in-out.
- Your captions are shown over a photo, as over a camera section (a card or slide shows your words already and has none).

**Try on the phone**
1. Install over 0.20 (same key).
2. A film with three voice sections: Slide: Photo on each, one from Gallery, one with Take photo, one tall (a screenshot). Leave Move on Auto. Make film. Do the moves differ from one section to the next; does the tall one rise?
3. Set one to Pan left, Make film again: does it pan left?

**Tested now**
- On the PC: the moves and the window (PhotoT, 37 new: the desktop's numbers, each move's start and end, easing, the window kept inside the photo with roll, no two of one family, his move kept, tall photos), the photo's kept size and file (in PhotoT); the film model (core_test, 7 new); the Write screen with a stub phone: Slide: Photo, Gallery, Take photo, the preview, a failed copy, the move saved and sent to Make film (screens_test, 9 new). Whole PC suite green.

**Not tested**
- Picking, taking and keeping a photo, and the film's picture (Java with Android: only compiled, in the CI).
- On a phone at all.

0.20 (still in this version): ☢️ Code writes a code slide from your words.
