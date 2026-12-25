#!/bin/bash
# Temporary (work branch): the emulator test up to three times in the same emulator; how often does the emulator program die, with which settings?
cd "$(dirname "$0")/.."
for n in 1 2 3; do
  echo "PROBE pass $n begins $(date -u +%T)"
  timeout 900 bash tests/smoke.sh; r=$?
  if timeout 20 adb shell echo up 2> /dev/null | grep -q up; then echo "PROBE pass $n: exit $r, the emulator lives $(date -u +%T)"
  else echo "PROBE pass $n: exit $r, THE EMULATOR IS GONE $(date -u +%T)"; pgrep -a qemu | cut -c1-120; exit 0; fi
  timeout 60 adb uninstall pl.quickfilm; timeout 20 adb shell rm -rf /sdcard/Movies/QuickFilm; rm -rf takes slides film.mp4
done
exit 0
