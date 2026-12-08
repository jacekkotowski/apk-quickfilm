## QuickFilm 0.14: slides for voice sections (Title, Points, Number), and a leaner screen

**What is new**
- A voice section (camera None) can have a slide instead of the text card. On the Write screen pick "Slide: Title", "Slide: Points" or "Slide: Number" and fill its fields:
  - Title: a title, then the subtitle.
  - Points: 2 to 5 lines; the slide starts empty and each point is added in turn.
  - Number: the number, then its caption.
- Save draws the slide and shows its steps small under the fields, with the engine that drew it ("drawn with manim-web"). Make film draws any changed slide first, then makes the film.
- In the film each step comes in with a 0.4 s crossfade. Its moment is found as the captions' are: the speech in your take is found by its loudness and shared between the steps by the length of their text. Step 0 shows from the section's start.
- Every slide is a dark frame (the text card's colours, serif type). Long text is made smaller until it fits inside the frame, never cut off.
- A section with no slide, or one whose slide is not finished (one point, empty title), still shows the text card. Code, Chart and Diagram can be filled in but are not drawn yet (0.15 and 0.16); those sections show the text card too.

**Also in this version (made before the slides)**
- Leaner screens: thinner buttons and bars, less space, fewer help lines.
- The AI buttons are "☢️ Write" and "☢️ Cut".
- One camera button per section (None, Front, Back in turn), on the Write page and the record page. Your earlier camera choices are kept.
- The slide fields are saved in the film; films from 0.13 open unchanged.

**Try on the phone**
1. Install over 0.13 (same key).
2. Open a film, choose a voice section, pick "Slide: Points", type three lines, tap Save. Look at the small preview: is the text sharp?
3. Record that section reading the three points, then Make film. Do the points appear roughly as you start each one?

**Tested now**
- On the PC: the step times on a made-up take with two runs of speech, and spread evenly when no speech is found; the crossfade; the slide files (names, older steps removed, a missing step falls back to the card). In headless Chrome at your phone's pixel ratio: each kind is drawn by manim-web, one 1080x1920 picture per step, the text inside the margins, as sharp as plain canvas text (steepest edge 202 against 205 of 255), and the Write screen saves the steps and the preview.
- In the CI emulator (once this version is pushed; its result decides the release): a film whose section 1 has a Points slide of three points; a frame from the middle of each step is compared with that step's picture.

**Not tested on your phone**
- Whether the slide text is sharp on your screen and in the film (only measured in headless Chrome and the emulator).
- Whether the steps land on your sentences: the timing shares your speaking time by letters, so it is approximate, and it has only been run on the emulator's silent microphone and on a made-up take, never on real speech.
- manim-web on your phone's WebView. If it fails there, the slide is drawn with plain canvas text and the preview says "drawn with canvas".
