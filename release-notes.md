## QuickFilm 0.1: depth test, second round

**What changed since 0.0** (only the Depth page; Device, Encoder, Frames and Slide are as they were)
- Every run now logs its raw output: lowest, highest, mean, NaN and Infinity counts. A run whose output holds NaN or Infinity, or has no spread, is marked **map broken**. In 0.0 the webgpu maps came out black or noisy and the page still showed their times.
- A fourth backend, **webgpu-noopt**: webgpu with onnxruntime's graph optimisation off. If its maps are right, the fault is in the fused nodes, not in the GPU.
- The Depth page is served with the cross-origin isolation headers (COOP, COEP). If the WebView honours them, the page says `crossOriginIsolated true` and runs wasm on 4 threads instead of 1.

**Try on the phone**
1. Install over 0.0 (the model files stay; no new download).
2. Open **Depth**, tap **Run all** (about 8 minutes), then **Save results**.
3. Send the log, or `depth.json` and the `depth_*.png` files from the results folder.

**Known limits**
- Not tested on a phone. The CI emulator does not open the Depth page.
- Android WebView may not support cross-origin isolation at all (a Chromium thread from 2021 says it did not support COOP). Then the page still says `crossOriginIsolated false` and 1 thread; that is the answer, not a fault.
