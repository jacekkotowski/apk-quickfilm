## QuickFilm 0.23: every photo in 2.5D

**What is new**
- Every photo is 2.5D, as on the desktop: while the camera moves, near things slide past far ones. Nothing to switch on.
- How: before the film is made, the phone measures how near each part of each photo is (a depth map, Depth Anything V2 Small), once per photo, and keeps it beside the photo. A new photo gets a new map.
- The first time, the phone downloads the depth model once: **27 MB** (needs the internet that one time). Then about **9 s per photo** (measured on your phone in December, step 0); the screen may stop for that time, and Make film says which photo it is on.
- The numbers are the desktop's: strength 0.5 (what `film init` writes), the subject in the middle of the photo stays put, at most 10% of the window's width of camera travel counts. Halfway through a move the photo is exactly as before; the 2.5D grows towards the start and the end.
- If a depth map cannot be made (no internet for the first download, a broken map), that photo is flat and the made film says so under "Made".

**Try on the phone**
1. Install over 0.22 (same key).
2. A film with one or two photos, moves Pan or Push: Make film. The first time: the 27 MB download, then ~9 s per photo.
3. Watch: does the person in front slide across the background? Any tearing at the edges of near things?

**Tested now**
- On the PC: the camera numbers (PhotoT, 16 new checks: no shift at mid-move, travel capped at 10% of the window, near moves with the camera and far against it, the subject's depth as the median of a patch, a map older than its photo not used); the depth page's numbers (depth_test, 8 checks); Make film with a stub phone (screens_test, 5 new checks: the model downloaded first with its SHA-256, the map saved before the film is made, a current map not made again, a failed map leaves the photo flat and says so). Whole PC suite green.
- In Chromium on the PC: the real model on a real photo (518x924 map, 10.6 s a run); the shader text from Maker drawn with WebGL: no change at mid-move, the man in front sliding more than the trees behind at the start and the end.

**Not tested**
- On a phone at all: the download inside the app, the model in the phone's WebView, and Maker's shader on the phone's GPU.

0.22 (still in this version): a leaner Write screen.
0.21 (still in this version): Slide: Photo (Gallery / Take photo / Move), moved as on the desktop.
