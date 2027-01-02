#!/bin/bash
# Compiles the Android-free classes (tests/core.txt) with the tests (T, RecT) and runs them on the PC, then the JS core tests.
set -e
# File names with Polish letters: Java on a PC writes them right only in a UTF-8 locale (Android always is one).
export LC_ALL=C.UTF-8
cd "$(dirname "$0")/.."
S=app/src/pl/quickfilm; O=out_test; rm -rf $O; mkdir -p $O
CORE=$(sed "s#^#$S/#" tests/core.txt)
javac -nowarn --release 11 -encoding UTF-8 -d $O $CORE tests/T.java tests/RecT.java tests/AiT.java tests/MixT.java tests/PhotoT.java tests/WordsT.java 2>&1 | grep -v "^Picked up" || true
[ -f $O/pl/quickfilm/T.class ] || { echo "Test compile failed"; exit 1; }
java -cp $O pl.quickfilm.T 2>&1 | grep -v "^Picked up"; [ "${PIPESTATUS[0]}" = 0 ]
# Step 2 (record): the voice chain at 48 kHz, the second gate, the prompter's follow, WAV, takes.
java -cp $O pl.quickfilm.RecT 2>&1 | grep -v "^Picked up"; [ "${PIPESTATUS[0]}" = 0 ]
# Step 4 (settings): Gemini request, answer and 429 against a local server, the prompt override rule.
java -cp $O pl.quickfilm.AiT 2>&1 | grep -v "^Picked up"; [ "${PIPESTATUS[0]}" = 0 ]
# 0.16: pauses shortened, music under the voice, the desktop's voice character, the film's music file.
java -cp $O pl.quickfilm.MixT 2>&1 | grep -v "^Picked up"; [ "${PIPESTATUS[0]}" = 0 ]
# 0.21: photo moves (the desktop's moves.py) and a section's photo file.
java -cp $O pl.quickfilm.PhotoT 2>&1 | grep -v "^Picked up"; [ "${PIPESTATUS[0]}" = 0 ]
# 0.29: his words timed (0.72: TinyASR, his text laid on what it heard), moved onto the film, captions and slide steps on them.
java -cp $O pl.quickfilm.WordsT 2>&1 | grep -v "^Picked up"; [ "${PIPESTATUS[0]}" = 0 ]
# The page's core (app/assets/js/core): plain node, no packages.
node tests/js/core_test.js
node tests/js/screens_test.js 1 & HALF=$!   # its two halves share nothing: at the same time
node tests/js/screens_test.js 2; wait $HALF
node tests/js/record_test.js
# 0.61: the film read out loud in one go (record.html), with a stand-in for the phone (tests/js/phone.js).
node tests/js/reading_test.js
# 0.60: making the film: what is said and where, the finished film found again, the phone kept awake, a page taken away.
node tests/js/making_test.js
node tests/js/slides_test.js
# 0.63: the library of pictures: the plots, the code templates (each one run for real by tests/codes/run.py; ran.json), what
# fits his words and what a filled form draws, and the screen "Slide N" opens.
node tests/js/plots_test.js
# 0.64: the shelves Tests and Map: every number checked against his films' own, every drawing inside the frame.
node tests/js/schemes_test.js
node tests/js/codes_test.js
node tests/js/library_test.js
# 0.65: what "☢️ Fill it for me" asks and what of the answer may go into the blanks (the five real answers are in it).
node tests/js/filling_test.js
node tests/js/pictures_test.js
# 0.75: the title and the notes for YouTube: his words, his numbers, his sources, YouTube's limits.
node tests/js/youtube_test.js
# 0.39: the slide kit (the desktop's frame rules and names) and recipes T02, T05, T07; stills in tests/out/kit-*.png.
node tests/js/kit_test.js
# 0.40: ☢️ Slides, Gemini's scene spec checked by rules (numbers from his text or computed, cue words in order, the frame).
node tests/js/scene_test.js
# 0.73: pictures of things: the drawings, their arrangements in every size, his words and capitals.
node tests/js/things_test.js
# 0.57: the patterns of write.md, cut.md and columns.md keep their own rules.
node tests/js/prompts_test.js
# 0.23: 2.5D, the depth page's numbers (the model itself runs only in a browser).
node tests/js/depth_test.js
# 0.70: DeepFilterNet3, the real networks against the official program's output on a sound made in the test.
node tests/js/clean_test.js
