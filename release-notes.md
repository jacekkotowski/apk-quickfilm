## QuickFilm 0.30: code in two columns, the view moving from A to B on your words

**What is new**
- A **Code** slide is now one wide board: **code A on the left, code B on the right**, each as big as a whole screen.
- In the film the view **holds on A, moves across to B and holds on B**, as the desktop's `columns` move does (2.0 s across, A and B shown 4 % closer than a whole column, opening out to one column while it moves).
- The move is **centred on the moment you start talking about B**:
  - the word in "Word where the view moves from A to B", if it is in your text;
  - otherwise the **empty line** in your text: what you say above it is about A, below it about B.
  - The time comes from Whisper (your words, 0.29.1); without word times it is estimated from the letters, and the film says so.
  - With neither a cross word nor an empty line the view moves in the middle of the section (0.375 of it on A, 0.375 on B), and the slide's preview says so.
- Not on the desktop: the move is kept at least 2 s from the section's start and end, so A and B are each seen whole for a second at least. A section shorter than 4 s moves by the clock.

**Not tested on a phone.** The film drawing (Maker) is first built by CI; the pan was tested on the PC only.
