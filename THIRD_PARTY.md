# Third-party code in this repository

## onnxruntime-web 1.31.1 (step 0 depth test)

- What: the ONNX Runtime for web pages, used by `app/assets/depth/` to run the
  depth model in the WebView (backends wasm, WebGPU and WebGL from one module).
- From: npm, `npm pack onnxruntime-web@1.31.1`, folder `dist/`, unchanged.
- License: MIT, Copyright (c) Microsoft Corporation
  (https://github.com/microsoft/onnxruntime/blob/main/LICENSE).
- Files, in `app/assets/vendor/onnxruntime-web/`:

| file | bytes | sha256 |
|---|---:|---|
| `ort.all.min.mjs` | 823307 | `d95eb420c46e4e2b72a83aa906ff9a06baa9223a7809c8ce1c905b4c1ddedfa5` |
| `ort-wasm-simd-threaded.jsep.mjs` | 47250 | `7838b4b2e77d6f1a739cd0de800e7f18a089328b365e6af4d416a88a94fd7fd3` |
| `ort-wasm-simd-threaded.jsep.wasm` | 29520971 | `5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f` |

- The depth model itself is NOT in the repository: the page downloads it on
  the phone (Depth Anything V2 Small, onnx-community export, Apache-2.0).
