## QuickFilm 0.9: camera takes and the film play

**What is fixed**
- Camera takes (intro, outro, a middle section with the back camera) and the made film failed to play, or played only sometimes ("data source error"). Cause, measured on the CI emulator: Android's WebView skips to the start of a byte range by itself, and the app had already skipped there, so the player got the wrong bytes whenever it jumped ahead in an MP4. The files themselves were sound (ffmpeg decodes all of them). The app now hands WebView the file from its start and lets it skip once.
- If a take or the film still does not play, the page now says so with the player's error code.

**Tested now (CI emulator, every release)**
- A take of every kind is recorded (front camera, voice only, back camera), each one is played in the app, the film is made, played in the app, and checked with ffprobe and a full ffmpeg decode.

**Try on the phone**
1. Install over 0.8 (same key).
2. Play an old camera take of the intro and the middle section; make the film again and play it on the Write screen and in the gallery.

**Known limits**
- Not tested on your phone. The emulator's cameras and microphone are virtual.
- Still from 0.8: no captions, music, slide templates or photo moves yet; voice sections show their words on a card.
