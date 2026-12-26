#!/bin/bash
# One real request of the trial "Fill it for me" (fill.js, fill.md): busy (503) is asked again after a minute, at most 8 times.
#   GEMINI_KEY=... bash tests/live/fill.sh <case>     kept in tests/live/out/<time>-fill-<case>/
cd "$(dirname "$0")/../.."
MODEL=${MODEL:-gemini-3.5-flash}; D=tests/live/out/$(date +%H%M%S)-fill-$1; mkdir -p $D; cp tests/live/fill.md $D/
node tests/live/fill.js request $1 > $D/request.json || exit 1
for TRY in 1 2 3 4 5 6 7 8; do
  T0=$(date +%s)
  CODE=$(curl -s -o $D/reply.json -w '%{http_code}' -X POST "https://generativelanguage.googleapis.com/v1beta/models/$MODEL:generateContent" \
    -H "Content-Type: application/json" -H "x-goog-api-key: $GEMINI_KEY" --data-binary @$D/request.json --max-time 180)
  echo "try $TRY: HTTP $CODE after $(( $(date +%s) - T0 )) s"
  [ "$CODE" = 503 ] || break
  [ $TRY = 8 ] || sleep 60
done
[ "$CODE" = 200 ] && node tests/live/fill.js check $1 $D/reply.json | tee $D/check.txt || head -c 900 $D/reply.json
