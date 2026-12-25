#!/bin/bash
# Temporary (work branch): the emulator test once, with 0.61's app (old) or this one (new); then a phone that is full.
cd "$(dirname "$0")/.."
[ "$1" = old ] && cp QuickFilm-old.apk QuickFilm.apk
[ "$1" = new ] && export FULL=$2
timeout 1500 bash tests/smoke.sh; echo "PROBE $1 $2: exit $?"
exit 0
