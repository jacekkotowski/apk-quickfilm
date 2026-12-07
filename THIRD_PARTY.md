# Third-party code

The Android app uses no libraries and ships no vendored files. (The step-0 test pages and their three.js, onnxruntime-web and manim-web files were removed in 0.3.)

CI uses the GitHub Action `reactivecircus/android-emulator-runner` (MIT) for the emulator smoke test. It is not part of the APK.
