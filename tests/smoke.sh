#!/bin/bash
# Runs inside the emulator job: installs the APK, opens Films, New film, records every section, plays every take, makes the film.
# Pictures: smoke.png (start), smoke_films.png, smoke_write.png, smoke_record.png. logcat.txt is the log.
cd "$(dirname "$0")/.."
ADB=$(command -v adb); adb() { timeout 90 "$ADB" "$@"; }   # a dead emulator must not hang the job
adb root > /dev/null 2>&1; sleep 3; adb wait-for-device   # google_apis images allow root: the takes can be pulled
adb install -r QuickFilm.apk || exit 1
adb logcat -c
adb shell am start -n pl.quickfilm/.MainActivity
sleep 20
adb exec-out screencap -p > smoke.png
SIZE=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1)
H=${SIZE#*x}; W=${SIZE%x*}

# 0.35: the Write page's Make film bar is fixed at the bottom; a node behind it is not "on screen" (a tap there would
# hit Make film). LIM = the top of the bar (resource-id b-make, or b-step while a section has no take: 0.59; ids no other page has) in the last dump, else the screen.
lim() {
  local t=$(adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -E 'resource-id="(b-make|b-step)"' | head -1 \
    | sed -n 's/.*bounds="\[[0-9]*,\([0-9]*\)\]\[[0-9]*,[0-9]*\]".*/\1/p')
  echo $(( ${t:-$H} - 8 ))
}
# 0.35.1: the Write page's top bar is sticky; a node scrolled under it is not "on screen" either (0.35's run 1 tapped
# "Record 1" there, Slide 1 at y 24-38 under a bar to y 81, and the tap hit the bar). TOP = the bottom of the bar's
# lowest node (resource-id allow / recd, else title / status: ids only the Write page has) plus that node's own
# height for the bar's padding, in the last dump; 0 on other pages.
top_lim() {
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -E 'resource-id="(title|status|allow|recd)"' \
    | sed -n 's/.*bounds="\[[0-9]*,\([0-9]*\)\]\[[0-9]*,\([0-9]*\)\]".*/\1 \2/p' \
    | awk 'BEGIN { b = -1 } $2 > b { b = $2; t = $1 } END { if (b < 0) print 0; else print b + (b - t) }'
}
# Centre of the on-screen element with this text, as "x y"; "up" when it is under the top bar; empty when it is not
# visible.
find_text() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  local h=$H; [ "$1" = "Make film" ] || h=$(lim)
  local top=$(top_lim)
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep "text=\"$1\"" | head -1 \
    | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' \
    | awk -v h="$h" -v top="$top" '{ cy=($2+$4)/2; if (cy>0 && cy<=top) printf "up"; else if (cy>top && cy<h) printf "%d %d", ($1+$3)/2, cy }'
}
# Centre of the Nth text field (EditText) on screen, as "x y". The page's field order: title, intro, section 1, outro.
find_edit() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep 'class="android.widget.EditText"' | sed -n "$1p" \
    | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' \
    | awk -v h="$H" '{ cy=($2+$4)/2; if (cy>0 && cy<h) printf "%d %d", ($1+$3)/2, cy }'
}
# Centre of the on-screen node whose resource-id is the page's HTML id $1, as "x y".
find_id() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  local h=$(lim) top=$(top_lim)
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep "resource-id=\"$1\"" | head -1 \
    | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' \
    | awk -v h="$h" -v top="$top" '{ cy=($2+$4)/2; if (cy>top && cy<h) printf "%d %d", ($1+$3)/2, cy }'
}
# 0.38.1: scrolls until the node with resource-id $1 is on screen (between the top bar and b-make) and prints its
# centre as "x y"; "" after 12 tries. $2 is the id of a node that comes AFTER it on the page. uiautomator dumps only
# nodes visible on the screen, so a missing node can be above or below: once $2 has been seen (or $1 sat under the top
# bar) the page is scrolled up, else down; a node behind b-make scrolls down. 0.38's CI run, both tries: the old loop
# only scrolled down, the points field was above the screen (the only text fields in the dump: title and outro), and
# the fallback "the field above the outro's" was then the title. Short slow swipes (a fifth of the screen, 800 ms)
# leave no fling, so no field is jumped over.
seek_id() {
  local dir=down
  for i in $(seq 1 12); do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
    local h=$(lim) top=$(top_lim) xml=$(adb shell cat /sdcard/ui.xml | sed 's/></>\n</g')
    local at=$(echo "$xml" | grep "resource-id=\"$1\"" | head -1 \
      | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' \
      | awk -v h="$h" -v top="$top" '{ cy=($2+$4)/2; if (cy<=top) printf "up"; else if (cy>=h) printf "down"; else printf "%d %d", ($1+$3)/2, cy }')
    case "$at" in
      up) dir=up ;;
      down) dir=down ;;
      "") echo "$xml" | grep -q "resource-id=\"$2\"" && dir=up ;;
      *) echo "$at"; return 0 ;;
    esac
    if [ "$dir" = up ]; then adb shell input swipe $(( W / 2 )) $(( H * 4 / 10 )) $(( W / 2 )) $(( H * 6 / 10 )) 800
    else adb shell input swipe $(( W / 2 )) $(( H * 6 / 10 )) $(( W / 2 )) $(( H * 4 / 10 )) 800; fi
    sleep 2
  done
  echo "seek_id $1: not on screen after 12 scrolls (last direction $dir)" >&2
}
# Looks for the button up to 10 times (the page may still be loading), then taps it.
tap_text() {
  for i in $(seq 1 10); do
    P=$(find_text "$1" | tr -d "\r")
    if [ "$P" = "up" ]; then   # under the top bar: scroll the page down a little, not further up
      adb shell input swipe $(( W / 2 )) $(( H * 4 / 10 )) $(( W / 2 )) $(( H * 6 / 10 )) 300; sleep 2; continue
    fi
    if [ -n "$P" ]; then adb shell input tap $P; return 0; fi
    if [ "$i" -gt 2 ]; then adb shell input swipe $(( W / 2 )) $(( H * 7 / 10 )) $(( W / 2 )) $(( H * 3 / 10 )) 300; fi # below the screen: scroll
    sleep 3
  done
  echo "Could not find the button: $1. On screen (text, bounds):"
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -o 'text="[^"]\+"[^>]*bounds="[^"]*"' | sed 's/ resource-id.*bounds=/ /' | head -40
  return 1
}
# Opens a <select> (by its aria-label $1) and taps its option $2. The list is another window: a swipe does not help
# there, and a tap that came while the page still moved opens nothing, so the select is tapped again (0.59's run 1:
# "Slide: Points" never came).
pick_option() {
  for k in 1 2 3; do
    tap_text "$1" || return 1
    for i in 1 2 3 4; do
      sleep 2; P=$(find_text "$2" | tr -d "\r")
      if [ -n "$P" ] && [ "$P" != "up" ]; then adb shell input tap $P; return 0; fi
    done
    echo "$1: its list did not show $2 (try $k)"
  done
  return 1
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
# The app opens on the Films page. Typing, counting and saving are tested in tests/js/screens_test.js
# (headless Chrome); the emulator only checks that Films opens and New film opens Write.
if find_text "New film" > /dev/null || tap_text "New film" > /dev/null; then
  adb exec-out screencap -p > smoke_films.png
  if tap_text "New film"; then
    sleep 3
    adb exec-out screencap -p > smoke_write.png
  else rc=1; fi
else rc=1; fi
# BACK closes the keyboard, but with no keyboard up it is the WebView's back: the page goes to Films (2f77876's run:
# after the slide's points the Write page was gone and every later button "was not found"). So BACK only while the
# keyboard is shown, and the log says when it was not.
hide_keyboard() {
  if adb shell dumpsys input_method | grep -q "mInputShown=true"; then adb shell input keyevent 4
  else echo "The keyboard was not up (no BACK sent)"; fi
}
# A script for the intro and the outro, typed into their fields: the film gets captions. 0.35: by the field's HTML id
# (sec-0 intro, sec-2 outro), not "the 2nd and 4th text field": a new film opens Paste, whose field comes first.
# The field is looked for on screen, scrolling down; afterwards the page is scrolled back to the top.
type_into() {
  for i in $(seq 1 6); do
    P=$(find_id "$1")
    if [ -n "$P" ]; then adb shell input tap $P; sleep 1; adb shell input text "$2"; hide_keyboard; sleep 2; return 0; fi
    adb shell input swipe $(( W / 2 )) $(( H * 7 / 10 )) $(( W / 2 )) $(( H * 4 / 10 )) 300; sleep 2
  done
  echo "Text field $1 was not found"; return 1
}
to_top() { for i in 1 2 3 4 5; do adb shell input swipe $(( W / 2 )) $(( H * 3 / 10 )) $(( W / 2 )) $(( H * 8 / 10 )) 200; done; sleep 2; }
type_into sec-0 "Hello.%sThis%sis%sthe%sintro%sof%sthe%stest%sfilm.%sIt%shas%sthree%ssentences." || rc=1
to_top
type_into sec-2 "And%sthis%sis%sthe%soutro.%sThank%syou%sfor%swatching." || rc=1
to_top
# 0.14: section 1 (a voice take) gets a Points slide of three points, typed into its field (now the 4th; the outro is
# the 5th), one line each. Make film draws it (Canvas 2D), Maker shows its steps; tests/slide_seen.py checks the pixels.
# 0.28: the kind and its fields are in a panel that the button "Slide 1" opens.
# The WebView shows the <select> by its aria-label ("Slide of section 1", 0.14's run: "Slide: None" was never on
# screen); tapping it opens Android's list of the options, where "Slide: Points" is tapped.
if tap_text "Slide 1" && sleep 2 && pick_option "Slide of section 1" "Slide: Points"; then
  sleep 2
  # 0.31.2: by the field's own id (the WebView gives a node its HTML id as resource-id), not "the 4th field on screen":
  # 0.31.1's second run had scrolled the title off the top, the 4th field was the outro, and the points went there.
  # 0.38.1: seek_id scrolls both ways (the outro's field sec-2 comes after it); no fallback to another field.
  P=$(seek_id sl1-points sec-2 | tr -d "\r")
  if [ -n "$P" ]; then
    adb shell input tap $P; sleep 1
    adb shell input text "First%spoint"; adb shell input keyevent 66
    adb shell input text "Second%spoint"; adb shell input keyevent 66
    adb shell input text "Third%spoint"; hide_keyboard; sleep 2
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
    # 0.37: only the field with resource-id sl1-points counts. 0.36's run 1 typed the points into the film's title
    # ("Untitled filFirst point...m") and this check passed it, because it only refused the intro and outro fields.
    PT=$(adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep 'class="android.widget.EditText"' | grep "Third point" | head -1)
    case "$PT" in
      "") echo "The points did not reach their field"; rc=1 ;;
      *'resource-id="sl1-points"'*) echo "The points are in their field" ;;
      *) echo "The points went into another text field (id $(echo "$PT" | sed -n 's/.*resource-id="\([^"]*\)".*/\1/p')): $(echo "$PT" | sed -n 's/.* text="\([^"]*\)".*/\1/p')"; rc=1 ;;
    esac
  else echo "The points field was not found"; rc=1; fi
else echo "The slide picker was not found"; rc=1; fi
to_top
# Steps 2 and 3, the whole chain: a take of every kind is recorded, each one is played in the app's own player
# (the page logs "QF play ok" or "QF play error"), the film is made, played in the app, and checked with ffprobe and a
# full ffmpeg decode. The emulator's cameras are virtual and its microphone is silent, but files and players are real.
adb shell pm grant pl.quickfilm android.permission.RECORD_AUDIO
adb shell pm grant pl.quickfilm android.permission.CAMERA
# take <name to log> <file the player should get>: start, 4 s, stop, wait for "saved", play it.
take() {
  local n=$(adb logcat -d | grep -c "QF rec saved")
  sleep 3
  tap_text "Start take" || return 1
  sleep 4
  tap_text "Stop take" || return 1
  for i in $(seq 1 10); do [ "$(adb logcat -d | grep -c "QF rec saved")" -gt "$n" ] && break; sleep 2; done
  sleep 2
  local c=$(adb logcat -d | grep -c "QF play [a-z]* $2")
  tap_text "Play ${2%%.*}" || return 1
  for i in $(seq 1 15); do [ "$(adb logcat -d | grep -c "QF play [a-z]* $2")" -gt "$c" ] && break; sleep 2; done
  local said=$(adb logcat -d | grep "QF play [a-z]* $2" | tail -1)
  echo "$1: ${said:-the player said nothing about $2}"
  tap_text "Close player"
  case "$said" in *"QF play ok"*) return 0 ;; *) return 1 ;; esac
}
back() { adb shell input keyevent KEYCODE_BACK; sleep 4; }
if tap_text "Record Intro"; then
  sleep 6; adb exec-out screencap -p > smoke_record.png
  take Intro take1.mp4 || rc=1; back
else echo "Record Intro was not found"; rc=1; fi
if tap_text "Record 1"; then
  sleep 6
  take "Section 1 voice" take1.wav || rc=1
  # The one camera button cycles None -> Front -> Back (a second tap while the front camera opens is the back camera).
  if tap_text "Camera: None" && sleep 5 && tap_text "Camera: Front"; then sleep 6; take "Section 1 back camera" take2.mp4 || rc=1; else rc=1; fi
  tap_text "Use take1" || rc=1   # the film gets the voice card and the camera sections
  sleep 2; back
else echo "Record 1 was not found"; rc=1; fi
if tap_text "Record Outro"; then sleep 6; take Outro take1.mp4 || rc=1; back; else echo "Record Outro was not found"; rc=1; fi
# Every take as the app stored it, checked outside the app (is the file sound, or is it the app's player?).
rm -rf takes; adb pull /data/data/pl.quickfilm/files/films takes > /dev/null 2>&1
for f in $(find takes -name 'take*.mp4' -o -name 'take*.wav' | grep -v raw | sort); do
  E=$(ffmpeg -v error -i "$f" -f null - 2>&1 | head -3)
  echo "$f: $(stat -c %s "$f") B, $(ffprobe -v error -show_entries format=duration:stream=codec_name -of csv=p=0 "$f" | tr '\n' ' ') ${E:+DECODE ERROR: $E}"
  case "$f" in *.mp4) echo "  boxes: $(python3 -c 'import sys,struct
d=open(sys.argv[1],"rb").read(); i=0; o=[]
while i+8<=len(d):
  n,t=struct.unpack(">I4s",d[i:i+8])
  if n==1: n=struct.unpack(">Q",d[i+8:i+16])[0]
  elif n==0: n=len(d)-i
  o.append("%s@%d+%d"%(t.decode("latin1"),i,n))
  if n<8: o.append("BAD SIZE"); break
  i+=n
o.append("end %d"%len(d)); print(" ".join(o))' "$f")";; esac
done
grep "QF serve" <(adb logcat -d) | tail -30
if tap_text "Make film"; then
  if wait_log "QF film made\|QF film make failed" 300; then
    adb logcat -d | grep "QF film made\|QF film make failed" | tail -1
    adb logcat -d | grep -q "QF film make failed" && { echo "The film was not made"; rc=1; }
  else echo "Make film did not finish in 300 s"; rc=1; fi
  if wait_log "QF play [a-z]* film" 30; then adb logcat -d | grep "QF play [a-z]* film" | tail -1; else echo "The app's player said nothing about the film"; rc=1; fi
  adb logcat -d | grep -q "QF play error film" && { echo "The film does not play in the app"; rc=1; }
  adb logcat -d | grep "QF serve .*\.mp4" | grep -v "take[0-9]*\.mp4" | tail -10
  adb exec-out screencap -p > smoke_film.png
  F=$(adb shell ls /sdcard/Movies/QuickFilm/ | tr -d '\r' | head -1)
  if [ -n "$F" ] && adb pull "/sdcard/Movies/QuickFilm/$F" film.mp4 > /dev/null; then
    ls -l film.mp4
    ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,sample_rate,duration:format=duration -of compact film.mp4 || rc=1
    ffprobe -v error -show_entries stream_side_data=rotation -of compact film.mp4
    ERR=$(ffmpeg -v error -i film.mp4 -f null - 2>&1 | head -5)
    if [ -n "$ERR" ]; then echo "ffmpeg cannot decode the film: $ERR"; rc=1; else echo "ffmpeg decodes the whole film without an error"; fi
    [ "$(ffprobe -v error -select_streams v -show_entries stream=codec_name -of csv=p=0 film.mp4)" = "h264" ] || { echo "no H.264 picture"; rc=1; }
    [ "$(ffprobe -v error -select_streams a -show_entries stream=codec_name -of csv=p=0 film.mp4)" = "aac" ] || { echo "no AAC sound"; rc=1; }
    # Camera sections upright and not stretched: the film's first and last seconds against the intro and outro takes.
    END=$(ffprobe -v error -show_entries format=duration -of csv=p=0 film.mp4 | awk '{printf "%.1f", $1 - 1.5}')
    python3 tests/upright.py "$(find takes -path '*/intro/take1.mp4' | head -1)" film.mp4 1.0 || rc=1
    python3 tests/upright.py "$(find takes -path '*/outro/take1.mp4' | head -1)" film.mp4 "$END" || rc=1
    # Captions: the app's own log of where it put them, and the film's pixels in the middle of the intro's first one.
    adb logcat -d | grep "QF captions" | sed 's/.*QF captions/QF captions/'
    adb logcat -d | grep -q "QF captions Intro: [1-9]" || { echo "The intro got no captions"; rc=1; }
    MID=$(adb logcat -d | grep "QF captions Intro: " | tail -1 | grep -o '\[[0-9]*-[0-9]*' | head -1 | tr -d '[' | awk -F- '{printf "%.2f", ($1 + $2) / 2 / 24}')
    if [ -n "$MID" ]; then python3 tests/caption_seen.py "$(find takes -path '*/intro/take1.mp4' | head -1)" film.mp4 "$MID" || rc=1; fi
    # The slide: where Maker put its steps (its log), and the film's pixels in the middle of each step against the
    # step pictures the page saved.
    adb logcat -d | grep "QF slide" | sed 's/.*QF slide/QF slide/'
    SL=$(adb logcat -d | grep "QF slide 1: " | tail -1)
    rm -rf slides; adb pull /data/data/pl.quickfilm/files/films slides > /dev/null 2>&1
    SD=$(dirname "$(find slides -path '*/slide/step0.png' | head -1)")
    if [ -n "$SL" ] && [ -f "$SD/step0.png" ]; then
      cat "$SD/slide.json"; echo
      python3 tests/slide_seen.py film.mp4 "$SD" "$SL" || rc=1
    else echo "The film has no slide (Maker's log: ${SL:-nothing}; step pictures: ${SD:-none})"; rc=1; fi
  else echo "No film in Movies/QuickFilm"; rc=1; fi
else echo "Make film was not found"; rc=1; fi
# 0.39, slides plan step 0 (way A): one step's 24 frames drawn and encoded in the app's own WebView, time and size.
# A report only (tests/kit_frames.py); it passes or fails nothing.
WPID=$(adb shell pidof pl.quickfilm | tr -d '\r')
if [ -n "$WPID" ] && adb forward tcp:9333 localabstract:webview_devtools_remote_$WPID > /dev/null; then
  timeout 600 python3 tests/kit_frames.py 9333 || echo "kit_frames: no measurement"
  adb forward --remove tcp:9333 > /dev/null 2>&1
else echo "kit_frames: the WebView's DevTools socket was not forwarded (pid ${WPID:-none})"; fi
adb logcat -d > logcat.txt
grep "QF " logcat.txt | head -60
# Only the app's own crash counts (Android writes "Process: pl.quickfilm" under it). 0.39's run, both tries: the
# crash was uiautomator's own (thread UiAutomation, "Bad file descriptor", another PID) while the app ran on.
if grep -A1 "FATAL EXCEPTION" logcat.txt | grep -q "Process: pl.quickfilm"; then echo "The app crashed (FATAL EXCEPTION in logcat):"; grep -A12 "FATAL EXCEPTION" logcat.txt | head -30; rc=1
elif grep -q "FATAL EXCEPTION" logcat.txt; then echo "Another process crashed (not the app; named here, not failed):"; grep -A3 "FATAL EXCEPTION" logcat.txt | head -8; fi
if [ -z "$(adb shell pidof pl.quickfilm | tr -d '\r')" ]; then
  echo "The app process is gone. What Android says about it:"; rc=1
  # A WebView whose render process dies takes the app with it and leaves no FATAL EXCEPTION: who ended it is in the events.
  adb logcat -d -b main,system,crash,events | grep -i "am_proc_died\|am_kill\|am_crash\|am_low_memory\|lowmemorykiller\|render process\|renderer\|signal [0-9]* (SIG\|pl.quickfilm.*\(died\|kill\|crash\)" | tail -25
fi
exit $rc
