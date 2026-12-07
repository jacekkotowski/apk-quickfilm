## QuickFilm 0.2: step 1, writing a film

**What is new**
- **Films** (button on the start page): a list of your films with their length target and words against the budget; New film, Open, Delete.
- **Write**: title, target length (1 min / 3 min / none), paste a text and split it into sections (intro, 1..n, outro), edit each section, add, remove and move sections. Words and seconds per section and in total, at 1.47 words a second. Over the budget is marked in red; your words are never changed.
- **Save** keeps the film on the phone; **Export** writes the desktop's text files (intro, narration, outro) into the app's folder.
- Polish letters work in titles and text.
- The prompts pack is inside the app (not used yet; AI comes in step 4).
- From this version releases come on their own after a green build on main.

**Try on the phone**
1. If 0.1 will not install over: uninstall QuickFilm once, then install 0.2 (from now on updates should install over, if the signing key is in place).
2. Start page > **Films** > **New film**. Type or paste a text with Polish letters, watch the word count, **Save**, go back, open it again.
3. **Export** and say whether the folder path it shows looks right.

**Known limits**
- Not tested on a phone. The CI emulator only checks that Films and New film open; typing, counting and saving are tested on a PC in headless Chrome (42 checks).
- The exported files cannot be shared off the phone yet.
- No camera, no recording, no film yet (steps 2 and 3).
