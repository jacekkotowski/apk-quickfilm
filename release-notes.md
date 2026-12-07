## QuickFilm 0.4: step 2, recording

**What is new**
- **Record** on every section of the Write screen. Intro and outro: front camera, the text near the lens. Other sections: your voice, the text full screen.
- The prompter moves only while you speak: 12 dB above the room, and 0.8 s after you stop (as the desktop booth).
- Your voice goes through the voice chain at 48 kHz (low cut 80 Hz, denoise, +2.5 dB at 110 Hz, level, limiter, second gate, as on the desktop). The raw take is kept too.
- Every take is kept (take 1, take 2...); pick one with **Use**, listen with **Play**, record again any time.

**Try on the phone**
1. Install over 0.3 (same key). Allow the camera and the microphone when asked.
2. Record the **Intro** with the front camera, and one voice-only section.
3. Check: the video plays upright and the sound is in sync; the words wait when you are silent; your voice sounds right; a second take keeps the first.

**Known limits**
- Not tested on a phone. The sound chain is tested on a PC with synthetic signals only, not your voice.
- The video is stored 1920x1080 with a rotation flag (players show it upright), not as true 1080x1920 frames.
- No picture, no slides, no MP4 of the whole film yet (step 3).
