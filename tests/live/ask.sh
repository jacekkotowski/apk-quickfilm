#!/bin/bash
# The live Gemini test: the app's real request for Write, Cut or Slides sent to the real Gemini, the answer read by the app's
# own code and measured (tests/live/check.js). Needs a Gemini key: in a cloud session saved as the environment's network
# secret for generativelanguage.googleapis.com (header x-goog-api-key), elsewhere in GEMINI_KEY. Not part of tests/run.sh.
#   bash tests/live/ask.sh <write|cut|scene> <paste.txt or film.json> <60|180> [intro] [outro]
# Everything is kept in tests/live/out/<time>-<task>/: input.txt, request.json, reply.json, answer.json, check.txt.
set -e
export LC_ALL=C.UTF-8
cd "$(dirname "$0")/../.."
TASK=$1; SRC=$2; LEN=$3; shift 3
MODEL=${MODEL:-gemini-3.5-flash}
S=app/src/pl/quickfilm; O=out_test/live; mkdir -p $O
[ -f $O/pl/quickfilm/Live.class ] && [ $O/pl/quickfilm/Live.class -nt $S/Gemini.java ] || \
  javac -nowarn --release 11 -encoding UTF-8 -d $O $S/Gemini.java $S/Json.java tests/live/Live.java 2>&1 | grep -v "^Picked up" || true
D=tests/live/out/$(date +%H%M%S)-$TASK-$(basename "$SRC" .txt)-$MODEL-$$; mkdir -p $D
P=prompts/$TASK.md
ask() {   # $1 = round folder; the input is already in $1/input.txt
  java -cp $O pl.quickfilm.Live request $TASK $P $1/input.txt > $1/request.json
  for TRY in 1 2 3; do   # a busy Gemini (503) asked again up to twice, 3 s apart, as Gemini.ask does (0.45)
  CODE=$(curl -s -o $1/reply.json -w '%{http_code}' -X POST "https://generativelanguage.googleapis.com/v1beta/models/$MODEL:generateContent" \
    -H "Content-Type: application/json" -H "x-goog-api-key: ${GEMINI_KEY:-from-the-proxy}" --data-binary @$1/request.json --max-time 240 || true)
  [ "$CODE" = 503 ] && [ $TRY -lt 3 ] && { echo "(busy 503, asking again)"; sleep 3; } || break
  done
  java -cp $O pl.quickfilm.Live answer $TASK $1/input.txt $1/reply.json $CODE > $1/answer.json
  node tests/live/check.js $TASK $1/input.txt $1/answer.json $LEN | tee $1/check.txt
  echo "HTTP $CODE, model $MODEL, kept in $1"
}
node tests/live/input.js $TASK "$SRC" $LEN "$@" > $D/input.txt
ask $D
# Cut over the target: asked once more, as the page does (0.45).
if [ "$TASK" = cut ] && grep -q "OVER by" $D/check.txt; then
  mkdir -p $D/again; echo "--- over: asked once more ---"
  node tests/live/input.js cut "$SRC" $LEN "$@" again=$D/answer.json > $D/again/input.txt
  ask $D/again
fi
