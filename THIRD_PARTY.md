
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

## onnxruntime-web 1.31.1 (2.5D since 0.23; was the step 0 depth test)

- What: the ONNX Runtime for web pages, used by `app/assets/js/core/depth.js` to run the
  depth model in the WebView (wasm, 1 thread; WebGPU gave broken maps on his phone).
- From: npm, `npm pack onnxruntime-web@1.31.1`, folder `dist/`, unchanged.
- License: MIT, Copyright (c) Microsoft Corporation
  (https://github.com/microsoft/onnxruntime/blob/main/LICENSE).
- Files, in `app/assets/vendor/onnxruntime-web/`:

| file | bytes | sha256 |
|---|---:|---|
| `ort.all.min.mjs` | 823307 | `d95eb420c46e4e2b72a83aa906ff9a06baa9223a7809c8ce1c905b4c1ddedfa5` |
| `ort-wasm-simd-threaded.jsep.mjs` | 47250 | `7838b4b2e77d6f1a739cd0de800e7f18a089328b365e6af4d416a88a94fd7fd3` |
| `ort-wasm-simd-threaded.jsep.wasm` | 29520971 | `5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f` |

- The depth model itself is NOT in the repository or the APK: Java downloads it once on
  the phone, before the first film with a photo (Depth Anything V2 Small, onnx-community
  export, int8 `onnx/model_quantized.onnx`, 27258801 bytes, sha256
  `fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d`, Apache-2.0),
  kept as `files/depth-small-int8.onnx`.
