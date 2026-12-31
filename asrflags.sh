# TinyASR (0.72, in place of Whisper base): third_party/tinyasr-c2e03f2 (github.com/dkaraush/tinyasr at c2e03f2, Apache 2.0, unchanged
# upstream files), built by cargo as a static library for each processor type, then linked by clang with jni/asrjni.c into libasr.so
# (16 KB pages). Needs rustup with the Android targets. The English model and Silero VAD (about 32 MB, gzipped) are fetched once from
# the same commit into third_party/tinyasr-models/ (not in git) and go into the APK as assets/asr/*.gz; Asr.java unpacks them.
# The same library as Codec2 Recorder and Little Kanban.
ASR=third_party/tinyasr-c2e03f2; ASRM=third_party/tinyasr-models
ASR_URL=https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/models
ASR_SUMS="7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20  en-es-it-pt.tzf.gz
4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13  silero_vad.onnx.gz"
asr_models() { # fetches and checks the model files once
 mkdir -p $ASRM
 for f in $(echo "$ASR_SUMS" | awk '{print $2}'); do
  if [ ! -f $ASRM/$f ]; then curl -fsSL -o $ASRM/$f.part $ASR_URL/$f && mv -f $ASRM/$f.part $ASRM/$f || true; fi
 done
 (cd $ASRM && echo "$ASR_SUMS" | sha256sum -c --quiet) || { echo "TinyASR models: download or checksum failed"; return 1; }
}
asr_lib() { # out-dir abi clang-target
 local o=$1 abi=$2 tgt=$3 rt
 case $abi in arm64-v8a) rt=aarch64-linux-android;; x86_64) rt=x86_64-linux-android;; esac
 (cd $ASR && CARGO_TARGET_DIR=../../build-asr cargo build -q --release --features c-api --target $rt) || return 1
 $TC/clang --target=$tgt -O2 -fPIC -shared -fvisibility=hidden -I$ASR/include -Wl,-z,max-page-size=16384 -Wl,--no-undefined -Wl,--gc-sections \
  -Wl,--exclude-libs,ALL -o $o/lib/$abi/libasr.so jni/asrjni.c build-asr/$rt/release/libtinyasr.a -llog -lm -ldl
 $TC/llvm-strip --strip-unneeded $o/lib/$abi/libasr.so
}
