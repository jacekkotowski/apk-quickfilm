## QuickFilm 0.31: the camera moves towards the face (or the detail) in your photo

**What is new**
- Every photo's **subject** is found when the film is made, as on the desktop:
  - a **face**: the largest one in the photo, at the point between its eyes (Android's own face detector, no download);
  - **no face**: the part of the photo with the most detail (the desktop's rule, the same numbers).
- The camera's move **starts a third of the way towards the subject and pushes in close to it** (the desktop's 0.35 and 0.85), instead of always aiming at the middle. Pans, tilts, drifts and static sit nearer the subject too.
- With a depth map (2.5D) the subject is also the point that stays still while the rest moves.
- Unchanged: a tall photo still rises bottom to top over its whole height; the cover is still shown whole and still.
- The made film's log names the focus of each photo (face, detail) — no setting to change.

**Measured on the PC only:** the detail rule gives the desktop's point to 6 decimals on four test pictures; it takes about 1 s per photo on the PC. **Not tested on a phone**: the face detector, and how long the search takes there.
