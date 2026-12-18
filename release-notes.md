## QuickFilm 0.32: move sections with your finger, swipe right to remove

**What is new**
- **Move a section:** hold its title row ("⠇ Section 2") and drag it up or down. It lifts and floats under your finger while the others make room; let go and it stays there. Only the middle sections move; the intro and outro stay first and last.
- **Remove a section:** swipe its title row to the right. The section glows neon red as it goes; swipe past about a third of its width and it asks: "Remove this section?" (or "This section has words. Remove it?"). **Yes, remove** takes it out; **Keep** puts it back. A shorter swipe springs back.
- A film keeps at least one middle section: the last one springs back and says so.
- The ↑ ↓ ✕ buttons are gone: the row under each section is Record, Camera, Slide.

**Also in this release (0.31.1 was never released)**
- **Points in the prompter:** a section with no text of its own but with points (or a title, a number, chart lines) on its slide now shows those words in the prompter when you record it, and Whisper times them. The empty text box says "Empty: you will read the words of Slide N."
- **Word times only on speech:** when Whisper's word times do not sit on the speech of the take (a silent or failed take), they are not used: captions and slide steps go by letters, and the made film says why. (0.31.1's test on the emulator, whose microphone is silent, got slide steps at frames 0, 10, 133 and 134.)

**Tested in Chrome on the PC with a mouse and in the CI emulator; moving and swiping with a finger were not tested on a phone.**
