#!/bin/bash
# Runs inside the emulator job: installs the APK, starts it, taps Device and Encoder, looks at the result.
# Pictures: smoke.png (start page), smoke_device.png, smoke_encoder.png, smoke_write.png, smoke_films.png. logcat.txt is the log, results.txt the saved files.
cd "$(dirname "$0")/.."
adb install -r QuickFilm.apk || exit 1
adb logcat -c
adb shell am start -n pl.quickfilm/.MainActivity
sleep 20
adb exec-out screencap -p > smoke.png
SIZE=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1)
H=${SIZE#*x}

# Centre of the on-screen element with this text, as "x y"; empty when it is not visible.
find_text() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep "text=\"$1\"" | head -1 \
    | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' \
    | awk -v h="$H" '{ cy=($2+$4)/2; if (cy>0 && cy<h) printf "%d %d", ($1+$3)/2, cy }'
}
# Centre of the Nth text field (EditText) on screen, as "x y". The page's field order: title, intro, section 1, outro.
find_edit() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep 'class="android.widget.EditText"' | sed -n "$1p" \
    | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' \
    | awk -v h="$H" '{ cy=($2+$4)/2; if (cy>0 && cy<h) printf "%d %d", ($1+$3)/2, cy }'
}
# Looks for the button up to 10 times (the page may still be loading), then taps it.
tap_text() {
  for i in $(seq 1 10); do
    P=$(find_text "$1")
    if [ -n "$P" ]; then adb shell input tap $P; return 0; fi
    sleep 3
  done
  echo "Could not find the button: $1"; return 1
}
# Waits until logcat holds this text (at most $2 seconds).
wait_log() {
  for i in $(seq 1 $(( $2 / 3 ))); do
    if adb logcat -d | grep -q "$1"; then return 0; fi
    sleep 3
  done
  return 1
}
rc=0
if tap_text "Device"; then
  wait_log "QF device done" 30 || { echo "Device test did not finish"; rc=1; }
else rc=1; fi
adb exec-out screencap -p > smoke_device.png
if tap_text "Encoder"; then
  wait_log "QF encoder done" 240 || echo "Encoder test did not finish in 240 s (the emulator has no hardware encoder)"
else rc=1; fi
adb exec-out screencap -p > smoke_encoder.png
# Step 1 screens: Films -> New film -> type three words into the intro (the total counts all sections) -> the count -> Save.
# (adb "input text" cannot type Polish letters; those are tested in tests/js/screens_test.js.)
if tap_text "Films" && tap_text "New film"; then
  sleep 3
  P=$(find_edit 2)
  if [ -z "$P" ]; then
    echo "Could not find the intro text field; screen height $H; text fields and labels with their bounds:"
    adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep 'EditText\|Intro\|Sections\|Paste' | grep -o 'text="[^"]*"\|class="[^"]*"\|bounds="[^"]*"'
    rc=1
  else adb shell input tap $P; fi
  sleep 2
  adb shell input text "one%stwo%sthree"
  sleep 2
  adb exec-out screencap -p > smoke_write.png
  if [ -z "$(for i in 1 2 3 4 5; do P=$(find_text "Total 3 / 265 words"); [ -n "$P" ] && { echo "$P"; break; }; sleep 2; done)" ]; then
    echo "The word count 'Total 3 / 265 words' did not show"; rc=1
  fi
  if tap_text "Save"; then
    wait_log "QF film saved" 30 || { echo "Save did not finish"; rc=1; }
  else rc=1; fi
else rc=1; fi
adb exec-out screencap -p > smoke_films.png
adb shell 'ls -l /sdcard/Android/data/pl.quickfilm/files/results/' > results.txt 2>&1
cat results.txt
adb shell 'cat /sdcard/Android/data/pl.quickfilm/files/results/device.json' | head -60
adb logcat -d > logcat.txt
grep "QF " logcat.txt | head -20
if grep -q "FATAL EXCEPTION" logcat.txt; then echo "The app crashed (FATAL EXCEPTION in logcat)"; rc=1; fi
if [ -z "$(adb shell pidof pl.quickfilm | tr -d '\r')" ]; then echo "The app process is gone"; rc=1; fi
if ! grep -q "device.json" results.txt; then echo "device.json was not saved"; rc=1; fi
exit $rc
