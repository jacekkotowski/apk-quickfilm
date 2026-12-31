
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

## DeepFilterNet3 (0.70: the room taken out from under his words)

- What: three networks (encoder, band gains, deep filter), run by `app/assets/js/core/clean.js` in onnxruntime-web. The
  arithmetic around them in clean.js follows the project's libDF (`lib.rs`, `tract.rs`), rewritten in JavaScript.
- From: https://github.com/Rikorose/DeepFilterNet commit 7b14b89, `models/DeepFilterNet3_onnx.tar.gz`, files unchanged.
- License: MIT or Apache-2.0, code and weights, at our choice: MIT, Copyright (c) 2021 Hendrik Schroeter
  (`THIRD_PARTY_deepfilternet_LICENSE.md`).

| file in `app/assets/vendor/deepfilternet3/` | bytes | sha256 |
|---|---:|---|
| `enc.onnx` | 1954042 | `7c5399d3da8a50ebef1c1a0ae421b33376aa5e45d0e92df16da7e83c9c131916` |
| `erb_dec.onnx` | 3292397 | `ab669a1d10afe20911728b33053a452071042317a90581092b325da7b2f9d895` |
| `df_dec.onnx` | 3340803 | `23114ce3b0f6464b763ee62f7bb8aab6b2a129a21eabd5bcfe59413db05f278a` |

## Removed

- manim-web 0.42.0 (MIT) and the step 0 (d) fonts: removed in 0.28. Slides are drawn with Canvas 2D, which drew
  the same layout (mean difference 0.06-0.56 of 255 on the four test slides, measured at c13a748).

## TinyASR (0.72: when his words are said, in place of Whisper base)

- Source: github.com/dkaraush/tinyasr at commit c2e03f26442ab2e4b9e14c3919a85eede2f86d84, Apache-2.0 (`third_party/tinyasr-c2e03f2/LICENSE`),
  unchanged upstream files, built by cargo and linked with `jni/asrjni.c` into `lib/<abi>/libasr.so` (`asrflags.sh`). The same
  library as Codec2 Recorder and Little Kanban. Approved by him as an exception to "no third-party libraries in the app" (2026-12-31).
- Models in the APK (`assets/asr/`), fetched by the build from the same commit, not in git (SHA-256 in `asrflags.sh`):
  `en-es-it-pt.tzf.gz` (32201841 bytes) and `silero_vad.onnx.gz` (Silero VAD, MIT).
