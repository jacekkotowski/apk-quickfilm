
## Step 0 (d): slide test (app/assets/slide, app/assets/vendor/manim-web)

| what | version | licence | where |
|---|---|---|---|
| manim-web (browser build + its two static chunks; three.js 0.186 is bundled inside) | 0.42.0, npm | MIT, (c) 2025 Narek Maloyan | app/assets/vendor/manim-web/ (LICENSE there) |
| Open Sans (sans text; stands in for Segoe UI) | @fontsource/open-sans 5.3.1 | SIL OFL 1.1 | app/assets/slide/fonts/ (LICENSE-OpenSans.txt) |
| JetBrains Mono (code; stands in for Consolas) | @fontsource/jetbrains-mono 5.3.1 | SIL OFL 1.1 | app/assets/slide/fonts/ (LICENSE-JetBrainsMono.txt) |
# Third-party code

The Android app uses no libraries. Vendored files (page code only):

| File | What | Licence | Source |
|---|---|---|---|
| `app/assets/vendor/three/three.module.js`, `three.core.js` | three.js 0.187.0, WebGL drawing of the frames | MIT (`THIRD_PARTY_three_LICENSE.md`) | `npm pack three@0.187.0`, files from `package/build/`. That version ships no `.min.js`, so these are the unminified module build. SHA-256 `104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341` (three.module.js), `613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578` (three.core.js) |

Other agents add their own vendored files (depth, slide) with their own lines here.

CI uses the GitHub Action `reactivecircus/android-emulator-runner` (MIT) for the emulator smoke test. It is not part of the APK.
