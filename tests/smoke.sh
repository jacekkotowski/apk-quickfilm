#!/bin/bash
# Runs inside the emulator job: installs the APK, opens Films, New film, records every section, plays every take, makes the film.
# Pictures: smoke.png (start), smoke_films.png, smoke_write.png, smoke_pictures.png (the pictures "Slide 1" opens), smoke_fill.png
# (the blanks of one), smoke_count.png, smoke_record.png, smoke_part.png. logcat.txt is the log.
cd "$(dirname "$0")/.."
# Every call of adb. A dead emulator must not hang the job: when a call has taken all its 90 s and the emulator has gone, the
# run ends there (0.58's try 1 and a trial of 0.61 waited 24 and 23 minutes in such calls, 90 s each).
ADB=$(command -v adb); TOP=$$; trap 'exit 1' TERM
adb() {
  timeout 90 "$ADB" "$@"; local r=$?
  if [ $r = 124 ] && [ -z "$ENDING" ] && declare -F still_here > /dev/null; then still_here "adb $1 took 90 s"; fi
  return $r
}
adb root > /dev/null 2>&1; sleep 3   # google_apis images allow root: the takes can be pulled
# "adb root" starts the emulator's adb again; once (run 51662590321, try 1) it stayed "offline": the wait ran into its
# limit and the install failed. So the connection is made again until the emulator answers.
for i in 1 2 3 4 5; do
  timeout 30 "$ADB" wait-for-device && [ "$(adb shell echo up 2> /dev/null | tr -d '\r')" = up ] && break
  echo "The emulator does not answer after adb root (try $i): connecting again"
  if [ "$i" -lt 3 ]; then adb reconnect offline; else adb kill-server; adb start-server; fi > /dev/null 2>&1
  sleep 5
done
adb install -r QuickFilm.apk || exit 1
# A WebView draws an emoji (the page's ☢️) with the emoji font of Google Play Services when it can. The emulator's old
# WebView keeps that file open, and Android ends an app together with the process whose file it holds. Play Services
# starts itself again in a fresh emulator, and the app went with it (run 51662590321, try 2: "depends on provider
# com.google.android.gms/.fonts.provider.FontsProvider in dying proc"). WebView 158, his phone's, closes the file
# (ai-film-lab-v2 docs/tech/android-webview.md). 0.59 told the WebView not to (--disable-features=GMSCoreEmoji), but both
# tries of its run still held the file (held, below). QuickFilm uses nothing of Play Services, so 0.60 turns it off here.
# Turning it off makes a notification pop up over the top of the screen, and it takes the taps there: "New film" opened
# nothing in both tries of 0.60's first run (51735026842). Measured in run 51739906898: the window NotificationShade over
# the app at [16,0][304,169], no touch in the page, with 0.59's app too. So nothing pops up over the app any more.
adb shell settings put global heads_up_notifications_enabled 0
adb shell pm disable-user --user 0 com.google.android.gms
adb shell dumpsys webviewupdate | grep -i "current webview package"
adb logcat -c
adb shell am start -n pl.quickfilm/.MainActivity
sleep 20
adb exec-out screencap -p > smoke.png
SIZE=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1)
H=${SIZE#*x}; W=${SIZE%x*}

# 0.35: the Write page's Make film bar is fixed at the bottom; a node behind it is not "on screen" (a tap there would
# hit Make film). LIM = the top of the bar in the last dump, else the screen: the highest of the ids only the Write page has
# (b-make, or b-step while a section has no take: 0.59; 0.60: what is said above them, toast and make-out, and dock itself).
lim() {
  local t=$(adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -E 'resource-id="(dock|make-out|toast|b-watch|b-make|b-step)"' \
    | sed -n 's/.*bounds="\[[0-9]*,\([0-9]*\)\]\[[0-9]*,[0-9]*\]".*/\1/p' | sort -n | head -1)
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
  local h=$H; case "$1" in "Make film"|"Watch film"|"● "*) ;; *) h=$(lim) ;; esac   # these are in the bar ("● Read it out loud")
  local top=$(top_lim)
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep "text=\"$1\"\|content-desc=\"$1\"" | head -1 \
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
# Ends the run at once when nothing can go on: the app's process has gone (nothing starts it again), or the emulator
# itself no longer answers (0.58's try 1, run 51656960561: it stopped after the second take, and the script looked for
# buttons for 29 more minutes). $1 says what the script was doing. A WebView whose render process dies takes the app with it and
# leaves no FATAL EXCEPTION, and so does another app whose file it holds: who ended it is in Android's events.
still_here() {
  local s k ENDING=1
  for k in 1 2 3; do
    s=$(timeout 20 "$ADB" shell 'echo "up $(pidof pl.quickfilm)"' 2> /dev/null | tr -d '\r')
    case "$s" in "up "?*) return 0 ;; "up "*) break ;; esac   # "up " alone: the emulator answers, the app is not there
    sleep 5
  done
  {
    echo "The run ends here ($1)."
    if [ -z "$s" ]; then echo "The emulator does not answer any more"
    else
      echo "The app process is gone. What Android says about it:"
      adb logcat -d -b main,system,crash,events | grep -i "am_proc_died\|am_kill\|am_crash\|am_low_memory\|lowmemorykiller\|render process\|renderer\|signal [0-9]* (SIG\|pl.quickfilm.*\(died\|kill\|crash\)" | tail -25
      adb logcat -d > logcat.txt; grep "QF " logcat.txt | grep -v CONSOLE | tail -15
    fi
  } >&2
  kill -s TERM $TOP   # the whole script, also when this was asked inside $( )
  exit 1
}
# The app's own page, asked through the WebView's DevTools (tests/page.py): "page js <a line of JavaScript>", "page crash".
page() {
  local w=$(adb shell pidof pl.quickfilm | tr -d '\r')
  adb forward tcp:9333 localabstract:webview_devtools_remote_$w > /dev/null && timeout 60 python3 tests/page.py 9333 "$@"
  local r=$?; adb forward --remove tcp:9333 > /dev/null 2>&1; return $r
}
# The windows that lie over the app and take taps (a notification, a system dialog), from Android's own list, the top one first.
over() {
  adb shell dumpsys input | tr -d '\r' | sed -n '/Input Dispatcher State/,$p' | grep -E "^ *[0-9]+: name='.*touchableRegion=" | sed '/pl\.quickfilm/,$d' \
    | grep -v "Gesture Monitor\|StatusBar'\|NOT_VISIBLE\|touchableRegion=<empty>" \
    | sed "s/.*name='\([^']*\)'.*touchableRegion=\(.*\), ownerPid.*/Over the app lies \1; it takes the taps at \2./"
}
# What the app holds from other apps (it ends when they end); after the pages with an emoji have been drawn.
held() {
  adb shell dumpsys activity providers | tr -d '\r' | awk '
    /ContentProviderRecord\{/ { p = $0; sub(/.*ContentProviderRecord\{[^ ]* u[0-9]+ /, "", p); sub(/\}.*/, "", p) }
    /-> [0-9]+:/ { n++ }
    /-> [0-9]+:pl\.quickfilm/ { sub(/^ *-> /, ""); print "The app holds " p " (" $0 ")"; if (p ~ /com\.google\.android\.gms/) g++ }
    END { print "Files or data of Google Play Services held by the app: " g + 0 " (of " n + 0 " connections in the emulator)" }'
}
# Looks for the button up to 10 times (the page may still be loading), then taps it.
tap_text() {
  for i in $(seq 1 10); do
    [ "$i" = 1 ] || still_here "looking for $1"
    P=$(find_text "$1" | tr -d "\r")
    if [ "$P" = "up" ]; then   # under the top bar: scroll the page down a little, not further up
      adb shell input swipe $(( W / 2 )) $(( H * 4 / 10 )) $(( W / 2 )) $(( H * 6 / 10 )) 300; sleep 2; continue
    fi
    if [ -n "$P" ]; then adb shell input tap $P; return 0; fi
    if [ "$i" -gt 2 ]; then adb shell input swipe $(( W / 2 )) $(( H * 7 / 10 )) $(( W / 2 )) $(( H * 3 / 10 )) 300; fi # below the screen: scroll
    sleep 3
  done
  echo "Could not find the button: $1. $(over) On screen (text, bounds):"
  adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -o 'text="[^"]\+"[^>]*bounds="[^"]*"' | sed 's/ resource-id.*bounds=/ /' | head -40
  return 1
}
# Waits until logcat holds this text (at most $2 seconds).
wait_log() {
  for i in $(seq 1 $(( $2 / 3 ))); do
    if adb logcat -d | grep -q "$1"; then return 0; fi
    still_here "waiting for $1"
    sleep 3
  done
  return 1
}
rc=0
# The app opens on the Films page. Typing, counting and saving are tested in tests/js/screens_test.js
# (headless Chrome); the emulator only checks that Films opens and New film opens Write.
# Every later step needs the film: without it the run ends here (0.60's first run looked for the Write page's buttons on
# Films to its very end).
new_film() {
  for k in 1 2 3; do
    tap_text "New film" || return 1
    wait_log "QF film created" 9 && return 0
    echo "New film was tapped and no film was made (try $k). $(over)"
  done
  return 1
}
find_text "New film" > /dev/null; adb exec-out screencap -p > smoke_films.png
if ! new_film; then
  echo "The run ends here: New film opens nothing. The page: $(page js "location.href + ' ' + (document.getElementById('err') || {}).textContent")"
  adb logcat -d > logcat.txt; grep "QF " logcat.txt | tail -15; exit 1
fi
sleep 3; adb exec-out screencap -p > smoke_write.png
held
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
# 0.14: section 1 (a voice take) gets a Points slide of three points. Make film draws it (Canvas 2D), Maker shows its
# steps; tests/slide_seen.py checks the pixels. 0.63: "Slide 1" opens the pictures over the whole page (the page behind is
# inert: none of its nodes is in uiautomator's list, so there is no bar to look out for); the shelf "Words", the picture
# "Points", then its blanks, each a field with its own id (f-rows-0-0, ...). Enter goes to the next blank.
# Kept from before: a field is found by its id, never "the 4th field" (0.31.1 typed the points into the outro); in 6 of 19
# tries the list lacked a field that the page had (0.59), so the page itself is asked then; and only the right field
# counts at the end (0.36 typed the points into the film's title and passed).
slide_shown() {
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  adb shell cat /sdcard/ui.xml | tr -d '\r' | sed 's/></>\n</g' | grep -E 'resource-id="(slidestat-1|pics-main|f-[a-z0-9-]*)"' \
    | sed -n 's/.* text="\([^"]*\)".*resource-id="\([^"]*\)".*bounds="\([^"]*\)".*/\2 "\1" \3;/p' | tr '\n' ' '
}
if tap_text "Slide 1" && sleep 2 && tap_text "Words" && sleep 2; then
  adb exec-out screencap -p > smoke_pictures.png
  P=""
  for n in 1 2 3; do
    tap_text "Points" || break
    sleep 2
    echo "Points tapped (try $n). On the screen: $(slide_shown)"
    P=$(seek_id f-rows-0-0 pics-main | tr -d "\r"); [ -n "$P" ] && break
    ASK=$(page js "(function(){var f=document.getElementById('f-rows-0-0');if(!f)return 'no field, '+document.querySelector('.picshead b').textContent;f.scrollIntoView({block:'center'});f.focus();return 'focused, '+Math.round(f.getBoundingClientRect().height)+' px high'})()")
    echo "The page itself says: $ASK"
    case "$ASK" in focused*) P=focused; break ;; esac
  done
  if [ -n "$P" ]; then
    [ "$P" = focused ] || adb shell input tap $P; sleep 1
    adb shell input text "First%spoint"; adb shell input keyevent 66; sleep 1
    adb shell input text "Second%spoint"; adb shell input keyevent 66; sleep 1
    adb shell input text "Third%spoint"; sleep 1; adb exec-out screencap -p > smoke_fill.png
    hide_keyboard; sleep 2
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
    PT=$(adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep 'class="android.widget.EditText"' | grep "Third point" | head -1)
    if [ -z "$PT" ] && page js "document.getElementById('f-rows-2-0').value" | grep -q "^Third point$"; then PT='resource-id="f-rows-2-0"'; fi
    case "$PT" in
      "") echo "The points did not reach their blanks. On the screen: $(slide_shown)"; rc=1 ;;
      *'resource-id="f-rows-2-0"'*) echo "The points are in their blanks" ;;
      *) echo "The points went into another text field (id $(echo "$PT" | sed -n 's/.*resource-id="\([^"]*\)".*/\1/p')): $(echo "$PT" | sed -n 's/.* text="\([^"]*\)".*/\1/p')"; rc=1 ;;
    esac
    if tap_text "Done" && sleep 2; then
      echo "After Done: $(slide_shown)"
      slide_shown | grep -q 'slidestat-1 "Points"' || page js "document.getElementById('slidestat-1').textContent" | grep -q "^Points$" || { echo "Section 1 does not have the Points slide"; rc=1; }
    else rc=1; fi
  else echo "The first blank of Points was not found"; rc=1; fi
else echo "The pictures of section 1 did not open"; rc=1; fi
to_top
# Steps 2 and 3, the whole chain: a take of every kind is recorded, each one is played in the app's own player
# (the page logs "QF play ok" or "QF play error"), the film is made, played in the app, and checked with ffprobe and a
# full ffmpeg decode. The emulator's cameras are virtual and its microphone is silent, but files and players are real.
adb shell pm grant pl.quickfilm android.permission.RECORD_AUDIO
adb shell pm grant pl.quickfilm android.permission.CAMERA
said() { adb logcat -d | grep -c "$1"; }
# Waits until the log has said $1 at least $2 times (at most $3 seconds).
wait_said() {
  for i in $(seq 1 $(( $3 / 2 ))); do
    [ "$(said "$1")" -ge "$2" ] && return 0
    [ $(( i % 5 )) = 0 ] && still_here "waiting for $1"
    sleep 2
  done
  echo "The log never said: $1 ($2 times). The last lines:"; adb logcat -d | grep "QF " | tail -8; return 1
}
back() { adb shell input keyevent KEYCODE_BACK; sleep 4; }
# 0.61: the film read in one go. The intro is filmed (3-2-1, front camera); "Next part" goes on with section 1 on the same
# microphone, his voice only; before the outro it counts again for the camera; "Done" goes back to the film's page.
read_all() {
  tap_text "● Read it out loud" || return 1
  sleep 2; adb exec-out screencap -p > smoke_count.png
  wait_said "QF rec start take1 front" 1 60 || return 1
  sleep 5; adb exec-out screencap -p > smoke_record.png
  tap_text "Next part ›" || return 1
  wait_said "QF rec goes on" 1 30 || return 1
  adb logcat -d | grep "QF rec goes on" | tail -1 | sed 's/.*QF rec/Next part: QF rec/'
  sleep 5; adb exec-out screencap -p > smoke_part.png
  tap_text "Next part ›" || return 1
  wait_said "QF rec start take1 front" 2 60 || return 1
  sleep 5
  tap_text "Done" || return 1
  wait_said "QF rec saved" 3 30
}
read_all || { echo "The film was not read to the end"; rc=1; }
sleep 4
# play <the button that opens the takes> <file>...: each one in the app's own player; the takes stay open.
play() {
  local r=0 f c line; tap_text "$1" || return 1; echo "$1:"; shift; sleep 3
  for f in "$@"; do
    c=$(said "QF play [a-z]* $f")
    tap_text "Play ${f%%.*}" || { r=1; continue; }
    for i in $(seq 1 15); do [ "$(said "QF play [a-z]* $f")" -gt "$c" ] && break; sleep 2; done
    line=$([ "$(said "QF play [a-z]* $f")" -gt "$c" ] && adb logcat -d | grep "QF play [a-z]* $f" | tail -1)
    echo "  ${line:-the player said nothing about $f}"
    tap_text "Close player"
    case "$line" in *"QF play ok"*) ;; *) r=1 ;; esac
  done
  return $r
}
play "Takes of the intro" take1.mp4 || rc=1
back; back   # the takes, then the page
play "Takes of the outro" take1.mp4 || rc=1
back; back
# Section 1 once more, with the back camera; then his own choice: the first take (the film gets the voice card).
if play "Takes of section 1" take1.wav; then
  tap_text "Back camera" && tap_text "Close" && tap_text "● Start" && wait_said "QF rec start take2 back" 1 60 && sleep 5 && tap_text "Done" \
    && wait_said "QF rec saved" 4 30 && sleep 4 && play "Takes of section 1" take2.mp4 && tap_text "Use take1" || { echo "Section 1 with the back camera failed"; rc=1; }
  sleep 2; back; back
else rc=1; fi
# Every take as the app stored it, checked outside the app (is the file sound, or is it the app's player?).
rm -rf takes; adb pull /data/data/pl.quickfilm/files/films takes > /dev/null 2>&1
for f in $(find takes -name 'take*.mp4' -o -name 'take*.wav' | grep -v raw | sort); do
  E=$(ffmpeg -v error -i "$f" -enc_time_base -1 -f null - 2>&1 | head -3)   # -1: the file's own clock; else ffmpeg rounds a camera's uneven times to its frame rate and complains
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
# 0.61: how loud the microphone was and the voice made of it, every quarter of a second (dBFS). A report only.
levels() {
  python3 -c 'import sys, array, math
a = array.array("h"); a.frombytes(open(sys.argv[1], "rb").read()[44:]); n = 12000
print(" ".join("%.0f" % (10 * math.log10(sum(x * x for x in a[i:i + n]) / n / 32768 ** 2 + 1e-12)) for i in range(0, len(a) - n + 1, n)))' "$1"
}
for f in $(find takes -name 'take*.raw.wav' | sort); do echo "$f: microphone $(levels "$f")"; echo "   voice $(levels "${f%.raw.wav}.wav")"; done
grep "QF serve" <(adb logcat -d) | tail -30
adb logcat -d | grep "QF rec microphone is" | sed 's/.*QF rec/QF rec/' | sort | uniq -c   # 0.74: the microphone Android gave
adb logcat -d | grep "QF rec microphone ready" | sed 's/.*QF rec/QF rec/' | tr '\n' ';'; echo   # 0.61: when the voice chain began (VoiceChain.START_S)
# 0.60: does Android hold the screen on now (FLAG_KEEP_SCREEN_ON, seen as the window manager's wake lock)? A report only.
screen_held() { adb shell dumpsys power | grep -q "SCREEN_BRIGHT_WAKE_LOCK" && echo yes || echo no; }
# Make film as he does it: when Android takes the page while it works for the film, the app opens it again and asks for one
# more tap (0.60). It happened in 0.61's run 51747764985, and the script waited for a film nobody had asked for again.
make_film() {
  local k i n
  for k in 1 2 3; do
    n=$(said "QF page lost"); tap_text "Make film" || return 1
    [ $k = 1 ] && { sleep 5; echo "The screen is held on while the page works for the film: $(screen_held)"; }
    for i in $(seq 1 100); do
      [ "$(said "QF film make")" -gt 0 ] && { echo "The screen is held on while the phone makes the film: $(screen_held)"; return 0; }
      if [ "$(said "QF page lost")" -gt "$n" ]; then
        echo "The page was lost before the film (Make film tapped $k times): $(adb logcat -d | grep "QF page lost" | tail -1)"; sleep 8; continue 2
      fi
      [ $(( i % 5 )) = 0 ] && still_here "waiting for the film to be begun"
      sleep 3
    done
    echo "The film was not begun in 300 s. The page says: $(page js "document.getElementById('dock').innerText")"; return 0
  done
  echo "The page was lost three times before the film"
}
if make_film; then
  if wait_log "QF film made\|QF film make failed" 300; then
    adb logcat -d | grep "QF film made\|QF film make failed" | tail -1
    adb logcat -d | grep -q "QF film make failed" && { echo "The film was not made"; rc=1; }
  else echo "Make film did not finish in 300 s"; rc=1; fi
  if wait_log "QF play [a-z]* film" 30; then adb logcat -d | grep "QF play [a-z]* film" | tail -1; else echo "The app's player said nothing about the film"; rc=1; fi
  adb logcat -d | grep -q "QF play error film" && { echo "The film does not play in the app"; rc=1; }
  adb logcat -d | grep "QF serve .*\.mp4" | grep -v "take[0-9]*\.mp4" | tail -10
  adb exec-out screencap -p > smoke_film.png
  echo "The screen is held on when the film is ready: $(screen_held)"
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
    # 0.70: every take went through DeepFilterNet in the app's own WebView, and Make film used the result.
    adb logcat -d | grep "QF clean" | sed 's/.*QF clean/QF clean/' | tr -d '\r'
    adb logcat -d | grep -q "QF clean [^ ]* [0-9.]* s in" || { echo "No take was cleaned"; rc=1; }
    adb logcat -d | grep -q "QF clean .*: clean-take" || { echo "The film does not play a cleaned voice"; rc=1; }
    adb logcat -d | grep -q "QF clean error\|QF clean left out" && { echo "A take was not cleaned"; rc=1; }
    adb logcat -d | grep -q "QF space around the voice" || { echo "No room around the voice"; rc=1; }   # 0.71
    # 0.69: the film's loudness as ffmpeg measures it against what the app says it made, and the camera's brighter shadows.
    LOUD=$(adb logcat -d | grep "QF loudness" | tail -1 | tr -d '\r' | sed 's/.*QF loudness //'); echo "The app's loudness: $LOUD"
    HEARD=$(ffmpeg -hide_banner -nostats -i film.mp4 -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | grep -o '[-0-9.]* LUFS'); echo "ffmpeg's: $HEARD"
    [ -n "$LOUD" ] || { echo "The app did not level the film's sound"; rc=1; }
    WANT=$(echo "$LOUD" | sed -n 's/.*now \([-0-9.]*\) LUFS/\1/p')
    if [ -n "$WANT" ]; then awk -v a="$WANT" -v b="${HEARD% LUFS}" 'BEGIN { d = a - b; exit !(d < 1 && d > -1) }' || { echo "The film is not as loud as the app says"; rc=1; }; fi
    adb logcat -d | grep -q "QF look: brighter shadows" || { echo "The brighter shadows were not built"; rc=1; }
    # Captions: the app's own log of where it put them, and the film's pixels in the middle of the intro's longest one (0.61:
    # not the first: it can be over in 4 frames, on the camera's first pictures, whose white hid it from the check).
    adb logcat -d | grep "QF captions" | sed 's/.*QF captions/QF captions/'
    adb logcat -d | grep -q "QF captions Intro: [1-9]" || { echo "The intro got no captions"; rc=1; }
    MID=$(adb logcat -d | grep "QF captions Intro: " | tail -1 | grep -o '[[ ][0-9]*-[0-9]* ' | tr -d '[ ' | awk -F- '$2 - $1 > n { n = $2 - $1; m = ($1 + $2) / 48 } END { if (n) printf "%.2f", m }')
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
# 0.62: a film the gallery refuses is a finished film all the same. Android gives up after 32 files of one name, so 31 empty
# ones are put beside the first film; made again, the film must be in the gallery with the day and time in its name (0.61
# said "not made", and the film was nowhere).
made_again() {
  local n l f b
  adb shell 'i=1; while [ $i -le 31 ]; do touch "/sdcard/Movies/QuickFilm/Untitled film ($i).mp4"; i=$((i+1)); done; echo "Films of one name in the gallery: $(ls /sdcard/Movies/QuickFilm | wc -l)"'
  n=$(said "QF film made\|QF film make failed"); back   # BACK closes the film that is shown
  tap_text "Make film" && wait_said "QF film made\|QF film make failed" $(( n + 1 )) 240 || return 1
  l=$(adb logcat -d | grep "QF film made\|QF film make failed" | tail -1 | tr -d '\r'); echo "Made again: ${l#*QuickFilm: }"
  f=$(echo "$l" | sed -n 's/.*QF film made \(Untitled film [0-9-]* [0-9.]*\.mp4\) [0-9]* B .*/\1/p'); b=$(echo "$l" | sed -n 's/.*\.mp4 \([0-9]*\) B .*/\1/p')
  if [ -n "$f" ] && [ "$(adb shell stat -c %s "'/sdcard/Movies/QuickFilm/$f'" | tr -d '\r')" = "$b" ]; then echo "The gallery took it as \"$f\", $b B"
  else echo "The film made again is not in the gallery"; adb logcat -d | grep -A4 "QF film make failed\|QF film not in the gallery\|QF gallery" | tail -12; return 1; fi
}
made_again || rc=1
# 0.60: Android may take the page's process for its memory. Here it is ended on purpose: the app must stay, open the page
# again, say so, and still have the finished film; BACK closes the film first, then goes to Films (there is no history).
APP=$(adb shell pidof pl.quickfilm | tr -d '\r'); PLAYED=$(adb logcat -d | grep -c "QF play ok film"); BACKS=$(said "QF page back")
echo "The page's process is ended on purpose: $(page crash)"
if wait_said "QF page back" $(( BACKS + 1 )) 60; then
  adb logcat -d | grep "QF page " | grep -v CONSOLE | cut -c7-14,32-   # with the time: a page can also be lost as the app starts
  [ "$(adb shell pidof pl.quickfilm | tr -d '\r')" = "$APP" ] || { echo "The app itself was started again"; rc=1; }
  sleep 3; adb exec-out screencap -p > smoke_back.png
  if tap_text "Watch film"; then
    for i in $(seq 1 10); do [ "$(adb logcat -d | grep -c "QF play ok film")" -gt "$PLAYED" ] && break; sleep 2; done
    if [ "$(adb logcat -d | grep -c "QF play ok film")" -gt "$PLAYED" ]; then echo "The film opens again on the page opened again"
    else echo "The film did not open again"; rc=1; fi
    back; [ -n "$(find_text "Watch film")" ] || { echo "BACK did not close the film and stay on its page"; rc=1; }
    back; [ -n "$(find_text "New film")" ] || { echo "BACK from the page opened again did not go to Films"; rc=1; }
  else rc=1; fi
else echo "The page was not opened again after its process ended"; rc=1; fi
# 0.39, slides plan step 0 (way A): one step's 24 frames drawn and encoded in the app's own WebView, time and size.
# A report only (tests/kit_frames.py); it passes or fails nothing.
WPID=$(adb shell pidof pl.quickfilm | tr -d '\r')
if [ -n "$WPID" ] && adb forward tcp:9333 localabstract:webview_devtools_remote_$WPID > /dev/null; then
  timeout 600 python3 tests/kit_frames.py 9333 || echo "kit_frames: no measurement"
  adb forward --remove tcp:9333 > /dev/null 2>&1
else echo "kit_frames: the WebView's DevTools socket was not forwarded (pid ${WPID:-none})"; fi
# 0.66: a film deleted by finger takes its takes, slides and the app's finished copy with it; the gallery keeps its film.
F=/data/data/pl.quickfilm/files
no_leftovers() {
  # a copy of the film's files without its text, put aside: what a delete before 0.66 left behind (old_leftovers, below)
  adb shell "cd $F; i=\$(basename \$(ls films/*.json | head -1) .json); mkdir aside && cp -a films/\$i aside/fold0000000001 && cp -a made/\$i.mp4 aside/ && mv aside/\$i.mp4 aside/fold0000000001.mp4"
  local p n before after left
  before=$(adb shell "ls $F/films/*.json | wc -l" | tr -d '\r'); n=$(adb shell "ls /sdcard/Movies/QuickFilm | wc -l" | tr -d '\r')
  echo "Before the delete: $before films, $(adb shell "du -sk $F/films $F/made" | tr -d '\r' | awk '{ s += $1 } END { print s }') kB"
  p=$(find_text "Untitled film"); [ -n "$p" ] || { echo "No film's card to delete on the screen"; return 1; }
  adb shell input swipe $(( W / 8 )) ${p#* } $(( W * 7 / 8 )) ${p#* } 500; sleep 2
  tap_text "Yes, delete 1" || return 1
  wait_log "QF film deleted" 20 || { echo "The film was not deleted"; return 1; }
  after=$(adb shell "ls $F/films/*.json 2> /dev/null | wc -l" | tr -d '\r')
  left=$(adb shell "cd $F; for d in films/*/ made/*.mp4; do [ -e \$d ] || continue; b=\$(basename \$d .mp4); [ \$b = kept ] || [ -f films/\$b.json ] || echo \$d; done" | tr -d '\r')
  echo "After it: $after films, $(adb shell "du -sk $F/films $F/made" | tr -d '\r' | awk '{ s += $1 } END { print s }') kB; left behind: ${left:-nothing}"
  [ "$after" = $(( before - 1 )) ] && [ -z "$left" ] && [ "$(adb shell "ls /sdcard/Movies/QuickFilm | wc -l" | tr -d '\r')" = "$n" ]
}
no_leftovers || { echo "Deleting a film: not as it should be"; rc=1; }
# 0.67: the app opened for the first time after the update removes what was left, says so, and leaves the new film alone.
old_leftovers() {
  adb shell "cd $F; mv aside/fold0000000001 films/ && mv aside/fold0000000001.mp4 made/ && rmdir aside; rm -f cleaned.txt; ls -d films/fold0000000001/* made/*" | tr -d '\r'
  tap_text "New film" || return 1; sleep 4
  adb shell am force-stop pl.quickfilm; sleep 1; adb shell am start -n pl.quickfilm/.MainActivity > /dev/null
  wait_log "QF cleaned" 30 || { echo "The app did not clean up"; return 1; }
  adb logcat -d | grep "QF cleaned" | sed 's/.*QF cleaned/QF cleaned/'
  # looked for again and again, with the time it took: one look 4 s after the start found nothing in run 51927150541, try 1
  local t0=$SECONDS said=
  while [ -z "$said" ] && [ $(( SECONDS - t0 )) -lt 40 ]; do
    sleep 2; adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
    said=$(adb shell cat /sdcard/ui.xml | grep -o "Removed what a deleted film had left on the phone: [0-9]* MB\." | head -1)
  done
  echo "The Films page after $(( SECONDS - t0 )) s: ${said:-does not say it}"
  if [ -z "$said" ]; then adb shell cat /sdcard/ui.xml | grep -o 'text="[^"]\+"' | head -20; adb logcat -d | grep "QF page\|Displayed pl.quickfilm\|QF cleaned" | tail -8; return 1; fi
  [ "$(adb shell "cd $F; ls -d films/fold* made/fold* 2> /dev/null | wc -l; ls films/*.json | wc -l" | tr -d '\r' | tr '\n' ' ')" = "0 1 " ] || { adb shell "ls $F/films $F/made"; return 1; }
}
old_leftovers || { echo "What was left by a film deleted earlier: not as it should be"; rc=1; }
adb logcat -d > logcat.txt
grep "QF " logcat.txt | head -60
# Only the app's own crash counts (Android writes "Process: pl.quickfilm" under it). 0.39's run, both tries: the
# crash was uiautomator's own (thread UiAutomation, "Bad file descriptor", another PID) while the app ran on.
if grep -A1 "FATAL EXCEPTION" logcat.txt | grep -q "Process: pl.quickfilm"; then echo "The app crashed (FATAL EXCEPTION in logcat):"; grep -A12 "FATAL EXCEPTION" logcat.txt | head -30; rc=1
elif grep -q "FATAL EXCEPTION" logcat.txt; then echo "Another process crashed (not the app; named here, not failed):"; grep -A3 "FATAL EXCEPTION" logcat.txt | head -8; fi
still_here "the end"
exit $rc
