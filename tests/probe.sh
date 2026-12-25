#!/bin/bash
# Temporary (0.60): the Films page as smoke.sh meets it (Play Services off before the app's first start): does the tap on New film arrive?
cd "$(dirname "$0")/.."
adb root > /dev/null 2>&1; sleep 3; timeout 60 adb wait-for-device; sleep 2
adb install -r QuickFilm.apk || exit 1
page() {
  local w=$(adb shell pidof pl.quickfilm | tr -d '\r')
  adb forward tcp:9333 localabstract:webview_devtools_remote_$w > /dev/null && timeout 60 python3 tests/page.py 9333 "$@"
  adb forward --remove tcp:9333 > /dev/null 2>&1
}
ask() { echo "$1: $(page js "JSON.stringify({at: location.href, list: (document.getElementById('list')||{}).textContent, err: (document.getElementById('err')||{}).textContent, focus: document.hasFocus(), seen: document.visibilityState, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, heard: window.__t})")"; }
listen() { page js "window.__t=[];['touchstart','pointerdown','touchcancel','pointercancel','click'].forEach(function(n){addEventListener(n,function(e){var p=e.touches&&e.touches[0]||e;__t.push(n+' '+Math.round(p.clientX)+','+Math.round(p.clientY)+' on '+(e.target.id||e.target.tagName))},true)});window.addEventListener('error',function(e){__t.push('error '+e.message)});'listening'"; }
dump() { adb shell uiautomator dump /sdcard/ui.xml 2>&1 | head -3 | cut -c1-200; adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -o 'text="[^"]\+"[^>]*bounds="[^"]*"' | sed 's/ resource-id.*bounds=/ /' | head -12; }
windows() { adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" | head -3; }
try() {
  echo "==== $1"
  adb logcat -c; adb shell am force-stop pl.quickfilm; adb shell am start -n pl.quickfilm/.MainActivity; sleep 20
  ask "after 20 s"; listen; windows
  dump; dump
  adb shell input tap 51 79; sleep 3; ask "after the tap"; windows
  case "$(page js location.href)" in *films.html) adb shell input tap 51 79; sleep 3; ask "after a second tap" ;; esac
  case "$(page js location.href)" in *films.html) page js "document.getElementById('b-new').click()"; sleep 2; ask "after a click by script" ;; esac
  adb logcat -d | grep -i "CONSOLE\|QuickFilm:\|AndroidRuntime\|InputDispatcher\|ANR \|not responding\|obscur\|untrusted" | cut -c1-300 | head -30
}
adb shell pm disable-user --user 0 com.google.android.gms
try "Play Services off from the start"
try "the same again"
adb shell pm enable com.google.android.gms; sleep 5
try "Play Services on"
exit 0
