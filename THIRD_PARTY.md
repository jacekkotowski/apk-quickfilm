# Third-party code

The Android app uses no libraries. Vendored files (page code only):

| File | What | Licence | Source |
|---|---|---|---|
| `app/assets/vendor/three/three.module.js`, `three.core.js` | three.js 0.187.0, WebGL drawing of the frames | MIT (`THIRD_PARTY_three_LICENSE.md`) | `npm pack three@0.187.0`, files from `package/build/`. That version ships no `.min.js`, so these are the unminified module build. SHA-256 `104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341` (three.module.js), `613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578` (three.core.js) |

Other agents add their own vendored files (depth, slide) with their own lines here.

CI uses the GitHub Action `reactivecircus/android-emulator-runner` (MIT) for the emulator smoke test. It is not part of the APK.
