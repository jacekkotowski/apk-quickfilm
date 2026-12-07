# QuickFilm

Hand-built Android APK, no Gradle: aapt2, javac, d8, zipalign, apksigner (`build.sh`). WebView UI in `app/assets`, a small `@JavascriptInterface` bridge named `Android` in `MainActivity`. Package `pl.quickfilm`. Modelled on Stash Reader (`apk-news-reader`) and FlatRaster (`apk-codec2flatraster`); leave those repos untouched.

**Step 0 (measurements) is finished and its test pages are removed (0.3).** The plan is `ai-film-lab-v2/docs/plans/2026-12-06/PLAN-phone-film-app.md`. Build nothing beyond the plan step asked for.

- Pages are served from the APK at `https://appassets.local/<path>` (assets) and `https://appassets.local/files/<name>` (filesDir), intercepted in `MainActivity` (no androidx loader). `Serve.java` holds the MIME and path rules.
- Bridge (all return String): `info()`, `download(url, sha256, name)` with `window.onDownload(name, state, done, total)`, `saveResult(name, text)`, `savePng(name, base64)`, `share()`, `log(text)`; films (step 1, `Films.java`): `filmSave`, `filmLoad`, `filmList`, `filmRemove`, `exportFile`. The page's film model is `app/assets/js/core/` (API in its `API.md`, tests `tests/js/core_test.js` in `tests/run.sh`). A page must also run without it (desktop Chromium): feature-detect `window.Android`.
- Layout: `app/assets/films.html`, `write.html`, `css/screens.css`, `js/screens/` (step 1 screens, tested by `tests/js/screens_test.js` in headless Chrome), `js/core/`, `vendor/` (three, onnxruntime-web, manim-web: kept for steps 3 and 5, listed in `THIRD_PARTY.md`). The app opens on `films.html`. Java in `app/src/pl/quickfilm/`; `Serve.java`, `Download.java` and `Films.java` have no Android imports and are tested on the PC (`bash tests/run.sh`, list in `tests/core.txt`).
- No third-party libraries in the app. Vendored JS only, listed in `THIRD_PARTY.md` with licence and SHA-256.
- minSdk 29, target 36, Java 11 source level: avoid `List.of`, `Map.of`, `String.isBlank`, `strip`, `repeat`.
- All network calls happen in Java on background threads. The page never `fetch()`es the internet; the WebView blocks network loads.
- Never commit `*.keystore` or `signing.env`; never print a password. The key is in the private repo `apk-signing-keys/apk-quickfilm/`. CI reads secrets `KEYSTORE_B64` and `KS_PASS` and falls back to a throwaway key.
- Don't call anything working unless the CI run for that exact commit is green. State plainly what was not tested on a phone.
- A release is made by the workflow on every green push to main: tag `v<versionName>` from the manifest, once per version, made by GitHub (no tag push needed; a pushed tag `v*` still works). Raise `versionCode`/`versionName` and rewrite `release-notes.md` with every release.
- Plain English in docs and commit messages. The smoke script taps by text (`tests/smoke.sh`), so a button's text must be unique on the page.
