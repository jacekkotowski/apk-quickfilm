#!/bin/bash
# Temporary (work branch): the emulator test twice in the same emulator with the setting that lived; and why the second film "was not made".
# $1 = 1..3: the first film is removed behind Android's back (rm as root); 4..6: it stays in the gallery when the app is installed again.
cd "$(dirname "$0")/.."
films() { timeout 30 adb shell content query --uri content://media/external/video/media --projection _id:_data:owner_package_name:is_pending | cut -c1-200; timeout 20 adb shell ls -la /sdcard/Movies/QuickFilm; }
for n in 1 2; do
  echo "PROBE pass $n begins $(date -u +%T)"
  timeout 900 bash tests/smoke.sh; r=$?
  if timeout 20 adb shell echo up 2> /dev/null | grep -q up; then echo "PROBE pass $n: exit $r, the emulator lives $(date -u +%T)"
  else echo "PROBE pass $n: exit $r, THE EMULATOR IS GONE $(date -u +%T)"; exit 0; fi
  echo "WHY $(timeout 30 adb logcat -d | grep -A14 "QF film make failed" | grep -v CONSOLE | cut -c1-220 | head -24)"
  echo "FILMS after pass $n"; films
  if [ $n = 1 ]; then
    timeout 60 adb uninstall pl.quickfilm
    [ "$1" -le 3 ] && timeout 20 adb shell rm -rf /sdcard/Movies/QuickFilm
    echo "FILMS before pass 2"; films; rm -rf takes slides film.mp4
  fi
done
exit 0
