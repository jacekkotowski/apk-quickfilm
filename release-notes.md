## QuickFilm 0.12: the intro upright on phones whose decoder turns the picture itself

**What is fixed**
- On your phone the intro was still turned 90 degrees and stretched in 0.11 (0.10's fix worked only on the emulator). Cause, reasoned from your report: your phone's decoder turns the take's picture by its rotation flag even when told not to, and the app turned it again. The app now looks at the first decoded picture: if the decoder has already turned it, the app only crops it. It writes which case it found in its log ("QF make Intro: decoder ...").

**Try on the phone**
1. Install over 0.11 (same key).
2. Make the film again. Is the intro upright and not stretched?

**Known limits**
- Not tested on your phone. On the CI emulator the decoder does not turn the picture, so the new branch runs only on phones like yours.

## Earlier: QuickFilm 0.11: captions

**What is new**
- Camera sections (intro, outro, any section filmed) get captions from your script, word for word: one line per sentence, a sentence over 7 words split evenly. The lines are laid on your speech in the take: the app finds where you speak by the sound level and gives each line a share of the speaking time by its length, so your pauses are gaps between captions. No speech model, offline.
- Look as on the desktop: white bold type with a soft shadow, centred, 4.2 % of the height, at most 84 % of the width, ending 10 % above the bottom; fades in and out over 0.4 s; held at most 4.5 s past the words, at least 1.2 s.
- Voice sections keep their card with the whole text, no captions over it (until the slide templates replace the card).

**Tested now (CI emulator, every release)**
- Everything from 0.10, plus: a three-paragraph script is typed and split, the film is made, the app logs where each caption went, and the film's pixels show a caption in the middle of the intro's first one.
- PC tests: splitting (Polish letters kept), speech found in a test sound, two lines on two runs of speech with the pause as a gap.

**Try on the phone**
1. Install over 0.10 (same key).
2. Make the film again and watch the intro and outro: is each caption on your words? Too early, too late?

**Known limits**
- Not tested on your phone. The emulator's microphone is virtual, so the placement on real speech is untested; if no speech is found the lines are spread over the whole section.
- A sentence you skipped or changed while recording shifts the lines after it.
- Still: no music, slide templates or photo moves yet.
