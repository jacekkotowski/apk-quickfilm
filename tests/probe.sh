#!/bin/bash
# Temporary (0.60): does a tap reach the page? 0.59 and 0.60, Play Services on and off, before and after uiautomator looked.
cd "$(dirname "$0")/.."
adb root > /dev/null 2>&1; sleep 3; timeout 60 adb wait-for-device; sleep 2
page() {
  local w=$(adb shell pidof pl.quickfilm | tr -d '\r')
  adb forward tcp:9333 localabstract:webview_devtools_remote_$w > /dev/null && timeout 30 python3 tests/page.py 9333 "$@"
  adb forward --remove tcp:9333 > /dev/null 2>&1
}
listen() { page js "window.__t=[];['touchstart','pointerdown','click'].forEach(function(n){addEventListener(n,function(e){__t.push(n+' '+(e.target.id||e.target.tagName))},true)});location.href.split('/').pop()+' '+innerWidth+'x'+innerHeight+' focus '+document.hasFocus()"; }
heard() { echo "  $1: $(page js "location.href.split('/').pop()+' heard '+JSON.stringify(window.__t)")"; }
start() { adb shell am force-stop pl.quickfilm; adb shell am start -n pl.quickfilm/.MainActivity > /dev/null; for i in 1 2 3 4 5 6 7 8 9 10; do sleep 1; [ "$(page js "document.readyState" 2> /dev/null)" = complete ] && break; done; sleep 1; }
try() {   # $1 = what it is
  echo "==== $1"
  start; echo "  page: $(listen)"; adb shell input tap 51 79; sleep 2; heard "tap before uiautomator"
  start; echo "  page: $(listen)"; adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
  adb shell input tap 51 79; sleep 2; heard "tap after uiautomator"
}
seen() { adb shell dumpsys input | tr -d '\r' | sed -n '/Input Dispatcher State/,$p' | grep -E "FocusedWindow|FocusedApp|name=|Window|dropped|Dropped|reason" | cut -c1-330 | head -30; }
adb install -r QuickFilm.apk > /dev/null
try "0.60, Play Services on"; seen
adb shell pm disable-user --user 0 com.google.android.gms
try "0.60, Play Services off"; seen
adb logcat -d | grep -E "InputDispatcher|InputReader|InputManager|ViewRootImpl|obscured|ANR in|Dropping" | cut -c1-260 | tail -25
adb uninstall pl.quickfilm > /dev/null; adb install QuickFilm59.apk > /dev/null
try "0.59, Play Services off"
exit 0
