## QuickFilm 0.0: measures your phone

**What it is**
- A throwaway test app. It makes no films. It measures the phone: its video encoders, how fast the WebView encodes 1080x1920 H.264, and how fast it draws frames of a photo under a moving window.

**Try on the phone**
1. Install, open. Tap **Device**, then **Encoder** (about a minute), then **Frames**.
2. Tap **Depth** and **Slide** if they are enabled in this build.
3. Tap **Share results** and send `results.json` back.

**Known limits**
- Not tested on a phone. The CI emulator has no hardware encoder; its numbers say nothing about your phone.
