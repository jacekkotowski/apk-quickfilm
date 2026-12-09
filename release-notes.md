## QuickFilm 0.18: a film with music no longer runs out of memory

**What is fixed**
- "The film was not made: Failed to allocate a 210763792 byte allocation" with music. 0.16 and 0.17 read the whole music file (up to 15 minutes) into memory and copied it several times over, and measured its loudness with one number per sample. Now the music is read piece by piece and only as much as the film needs (the film plus 60 s, because the track's quiet start is cut off), and its loudness is summed per 100 ms. The sound of the mix does not change: the piece-by-piece reading gives exactly the same samples, and the loudness is the same within 0.0001 dB (both checked against the old code).

**Try on the phone**
1. Install over 0.17 (same key).
2. The same film with the same music: Make film. Is it made, and is the music audible in the pauses, lower while you speak?

**Tested now**
- On the PC (tests/MixT.java, 43 checks, 7 new): 44.1, 48, 22.05 and 32 kHz, mono to 6 channels, read in pieces equals read whole; a 20 s track read for a 5 s need keeps 5 s. A 3 min film with 10 min of stereo 44.1 kHz music fed in pieces is mixed inside a 100 MB Java heap (your phone allows 256 MB).

**Not tested**
- Decoding your own music file on the phone (the emulator in the CI has no music file).

0.17 (still in this version): Write and Cut with AI answer exactly your sections, never empty one, and send less to Gemini.
