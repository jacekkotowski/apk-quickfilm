## QuickFilm 0.16: long pauses cut, music under your voice, the desktop's voice character

**What is new**
- Long pauses are cut, as on the desktop: in a voice section (no camera), a pause of 0.6 s or more inside the take is shortened to 0.4 s, with a 5 ms fade at each join. Pauses at the very start or end, short breaths and camera sections are left alone. Your take is never changed: the film uses a shorter copy (tight-takeN.wav).
- Music: Write has a "Music" row. "Pick music" opens the phone's file picker (mp3, m4a, ogg, wav...); the track is kept with the film. "Make film" puts it under your voice with the desktop's numbers: brought to your voice's loudness, its quiet start and end cut off, repeated with a 5 s crossfade if the film is longer (at most 12 times), volume 0.6, 2 s fade in and out, and ducked while you speak (music_duck 0.5). "No music" removes it.
- Voice character: every new take gets the desktop's three filters after both gates: chest +2 dB (shelf at 180 Hz), consonants +2 dB at 3200 Hz, softer top -2.5 dB (shelf at 9000 Hz). Takes recorded with 0.15 or earlier keep their sound.

**Try on the phone**
1. Install over 0.15 (same key).
2. Record a voice section with two long pauses (count to three in silence). Make film: are the pauses short, and do the joins sound clean?
3. Pick a music file, Make film: is the music audible in the pauses, lower while you speak, and not too loud or too quiet?
4. Record a new take and compare it with an old one: warmer, clearer consonants, softer top?

**Tested now**
- On the PC (tests/MixT.java, 36 checks): a 1.5 s pause becomes 0.4 s; 0.5 s pauses, pauses at the start or end, and takes with under 12 dB between room and voice are kept; joins fade to silence; camera sections untouched; the take unchanged. Loudness: a -20 dBFS 1 kHz sine reads -23.0 LUFS. The ducking matches ffmpeg's sidechaincompress on the same signals (10.0 dB measured with ffmpeg, 10.05 dB here). The three voice filters measured at +2.0 / +2.0 / -2.5 dB. In headless Chrome: the Music row with a stub phone.

**Not tested**
- On a phone: the file picker, decoding your music file, the sound of the mix and of the new voice character. The emulator's microphone is silent, so the CI cannot hear any of it. Whether the phone's own treble and consonant lifts plus the new +2 dB at 3200 Hz are too much together is not measured.
