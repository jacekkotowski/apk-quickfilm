## QuickFilm 0.26: the film's title on the cover, as on the desktop

0.26 adds to 0.25 one thing: the opening card now carries the film's title, written the way the desktop writes it on its opening card (film/ffilm/cover.py).

**What is new**
- The title is the film's name as you typed it on the Write page. A blank title writes nothing.
- Set as large as fits: from 17 % of the height down in 6 % steps, at most 3 lines, each inside 86 % of the width, the block at most 30 % of the height; a line break you typed is kept.
- At the bottom, 7 % above the edge, centred, white with a black shadow, over a dark gradient (0.78) that fades in above the type. The desktop's numbers, all of them.
- The face is the phone's regular one (the desktop uses Segoe UI regular).
- Everything from 0.25 stays: the cover 2.0 s, whole 9:16, still, flat; 2.5D on every photo (27 MB model once, about 9 s per photo).

**Try on the phone**
1. Install over 0.25 (same key).
2. A film with a cover picture: Make film.
3. Watch: the first 2 s are your picture with the film's title at the bottom, then the intro. Then the 0.23/0.24 checks: the 27 MB download, ~9 s per photo, does the person in front slide across the background?

**Tested now**
- On the PC: the desktop's title numbers, the card carrying the film's title, a blank title writing nothing, the first size (17 %), the 7 % margin, a long title made smaller to 3 lines inside the width and the block limit, a typed line break kept, the gradient's rows (PhotoT, 8 new). Whole PC suite green.
- Measured once against the desktop with the same font (DejaVu Sans), three titles: the same size and the same line breaks; the block's top 0 to 3 px apart (whole-pixel font metrics on the desktop).
- Not tested: the card drawn by the phone (Maker is compiled in CI, the smoke test on the emulator does not pick a cover), anything on your phone.
