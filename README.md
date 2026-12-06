# QuickFilm (apk-quickfilm)

A thin Android app for quick narrated films: vertical 1080×1920, 24 fps, H.264 MP4
for YouTube or just a file. A face intro, slides timed to the voice, photos or
footage with the voice over them, a closing; a teleprompter; a word budget for
1 min / 3 min / no limit. Online it asks Gemini (free key) or Claude for the
text; offline everything else still works.

**State: step 0, a throwaway measuring app (version 0.0).** The plan is in
`ai-film-lab-v2`: `docs/plans/2026-12-06/PLAN-phone-film-app.md`. Step 0 makes no
film. It measures the phone so that the plan's choices (route A or B, 2.5D or
not) rest on numbers.

Download (private repo: open it while signed in to GitHub):
https://github.com/jacekkotowski/apk-quickfilm/releases/latest/download/QuickFilm.apk

On the phone, in this order, waiting for each to say "done":
1. **Device**: phone, Android, RAM, WebView version, every H.264/HEVC/AV1/AAC encoder.
2. **Encoder**: WebCodecs H.264/HEVC support at 1080x1920, 24 fps, 10 Mbit/s, then a real
   encode of 240 frames (10 s): frames per second, mean chunk size, total MB (about a minute).
3. **Frames**: three.js with a 3000x4000 photo under a moving window: render-only
   frames per second, then render + encode together.
4. **Depth** and **Slide**: only if enabled in the build you installed.
5. **Share results**: saves `results.json` and opens the share sheet with every file in
   the results folder. Send that back (`results.json` holds all three tests).

Built the way Stash Reader (`apk-news-reader`) and FlatRaster
(`apk-codec2flatraster`) are: no Gradle (aapt2, javac, d8, zipalign,
apksigner), a WebView page for the screens, Java for camera, sound, network
and the MP4.

## Prompts

`prompts/` is a copy of `ai-film-lab-v2/prompts/`, kept identical: edit there
first, then copy here. How to use them by hand or from code: `prompts/README.md`.

## Signing

The key is in the private `apk-signing-keys` repository, folder
`apk-quickfilm` (`quickfilm.keystore`, `signing.env`). Never commit either
here. CI reads the secrets `KEYSTORE_B64` and `KS_PASS` (set).
