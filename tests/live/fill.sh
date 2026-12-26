#!/bin/bash
# One real request of "☢️ Fill it for me" (fill.js has the texts), with the app's own request and reading. Busy (503): asked
# again after a minute, at most 8 times. Ask Jacek before spending requests.
#   GEMINI_KEY=... bash tests/live/fill.sh <case>     kept in tests/live/out/<time>-fill-<case>/
cd "$(dirname "$0")/../.."
MODEL=${MODEL:-gemini-3.5-flash-lite}; S=app/src/pl/quickfilm; O=out_test/live; D=tests/live/out/$(date +%H%M%S)-fill-$1; mkdir -p $D $O
javac -nowarn --release 11 -encoding UTF-8 -d $O $S/Gemini.java $S/Json.java tests/live/Live.java 2>&1 | grep -v "^Picked up"
node tests/live/fill.js input $1 > $D/input.txt || exit 1
java -cp $O pl.quickfilm.Live request fill prompts/fill.md $D/input.txt > $D/request.json 2>/dev/null || exit 1
[ "$2" = dry ] && { echo "$D/request.json"; exit; }
for TRY in 1 2 3 4 5 6 7 8; do
  T0=$(date +%s)
  CODE=$(curl -s -o $D/reply.json -w '%{http_code}' -X POST "https://generativelanguage.googleapis.com/v1beta/models/$MODEL:generateContent" \
    -H "Content-Type: application/json" -H "x-goog-api-key: $GEMINI_KEY" --data-binary @$D/request.json --max-time 180)
  echo "try $TRY: HTTP $CODE after $(( $(date +%s) - T0 )) s"
  [ "$CODE" = 503 ] || break
  [ $TRY = 8 ] || sleep 60
done
java -cp $O pl.quickfilm.Live answer fill $D/input.txt $D/reply.json $CODE > $D/answer.json 2>/dev/null
node tests/live/fill.js check $1 $D/answer.json | tee $D/check.txt
