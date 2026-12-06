# QuickFilm (apk-quickfilm)

A thin Android app for quick narrated films: vertical 1080×1920, 24 fps, H.264 MP4
for YouTube or just a file. A face intro, slides timed to the voice, photos or
footage with the voice over them, a closing; a teleprompter; a word budget for
1 min / 3 min / no limit. Online it asks Gemini (free key) or Claude for the
text; offline everything else still works.

**State: nothing built.** The plan is in `ai-film-lab-v2`:
`docs/plans/2026-12-06/PLAN-phone-film-app.md`. Next: step 0, a throwaway APK
that measures the phone (encoders, frame speed, manim-web text, depth time).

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
here. CI reads the secrets `KEYSTORE_B64` and `KS_PASS` (not set yet).
