#!/bin/bash
# Builds QuickFilm.apk. Needs ANDROID_SDK_ROOT and signing.env (KS_FILE=..., KS_PASS=...).
set -e
cd "$(dirname "$0")"
S=${ANDROID_SDK_ROOT:?Set ANDROID_SDK_ROOT to your Android SDK}
[ -f signing.env ] || { echo "signing.env is missing"; exit 1; }
. ./signing.env
BT=$S/build-tools/36.0.0; J=$S/platforms/android-36/android.jar; O=out; rm -rf $O; mkdir -p $O/classes $O/res
# 0.72: TinyASR (asrflags.sh) for his words' times, for 64-bit ARM phones and the x86_64 emulator. The NDK from ANDROID_NDK_ROOT, else
# the newest in the SDK; cargo with the Android targets (rustup target add aarch64-linux-android x86_64-linux-android).
NDK=${ANDROID_NDK_ROOT:-${ANDROID_NDK_LATEST_HOME:-$(ls -d $S/ndk/* 2>/dev/null | sort -V | tail -1)}}
TC=$(echo $NDK/toolchains/llvm/prebuilt/*/bin); [ -x "$TC/clang" ] || { echo "No Android NDK found (set ANDROID_NDK_ROOT)"; exit 1; }
. ./asrflags.sh
asr_models
for pair in "arm64-v8a aarch64-linux-android29" "x86_64 x86_64-linux-android29"; do set -- $pair; mkdir -p $O/lib/$1; asr_lib $O $1 $2; done
for a in arm64-v8a x86_64; do [ -f $O/lib/$a/libasr.so ] || { echo "libasr.so for $a did not build"; exit 1; }; done
$BT/aapt2 compile --dir app/res -o $O/res/res.zip
# The prompts pack goes into the APK as assets/prompts/ (one copy in the repo: prompts/), TinyASR's models as assets/asr/.
cp -r app/assets $O/assets && cp -r prompts $O/assets/prompts && mkdir -p $O/assets/asr && cp $ASRM/*.gz $O/assets/asr/
$BT/aapt2 link -o $O/base.apk -I $J --manifest app/AndroidManifest.xml --min-sdk-version 29 --target-sdk-version 36 -A $O/assets $O/res/res.zip
javac -nowarn --release 11 -encoding UTF-8 -classpath $J -d $O/classes app/src/pl/quickfilm/*.java 2>&1 | grep -v "^Picked up\|^Note" || true
[ -n "$(find $O/classes -name 'MainActivity.class')" ] || { echo "Java compile failed"; exit 1; }
$BT/d8 --release --lib $J --min-api 29 --output $O $(find $O/classes -name '*.class') 2>&1 | grep -v "^Picked up" || true
cp $O/base.apk $O/u.apk; (cd $O && zip -q u.apk classes.dex && zip -q -r u.apk lib)
$BT/zipalign -f -p 4 $O/u.apk $O/a.apk
$BT/apksigner sign --ks "$KS_FILE" --ks-pass "pass:$KS_PASS" --out QuickFilm.apk $O/a.apk 2>&1 | grep -v "^Picked up" || true
$BT/apksigner verify QuickFilm.apk 2>&1 | grep -v "^Picked up\|WARNING" || true
ls -la QuickFilm.apk; unzip -l QuickFilm.apk | grep "lib/.*\.so"
