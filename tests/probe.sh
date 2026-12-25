#!/bin/bash
# Temporary (0.60): the Films page in the emulator, with Google Play Services on and off: what the page itself says.
cd "$(dirname "$0")/.."
adb root > /dev/null 2>&1; sleep 3; timeout 60 adb wait-for-device; sleep 2
unzip -l QuickFilm.apk | grep "assets/js/core/\|films.html"
adb install -r QuickFilm.apk || exit 1
page() {
  local w=$(adb shell pidof pl.quickfilm | tr -d '\r')
  adb forward tcp:9333 localabstract:webview_devtools_remote_$w > /dev/null && timeout 60 python3 tests/page.py 9333 "$@"
  adb forward --remove tcp:9333 > /dev/null 2>&1
}
look() {
  echo "==== $1"
  adb logcat -c; adb shell am force-stop pl.quickfilm; adb shell am start -n pl.quickfilm/.MainActivity; sleep $2
  page js "JSON.stringify({at: location.href, ready: document.readyState, counted: typeof QFCounted, film: typeof QFFilm, store: typeof QFStore, bridge: typeof Android, list: document.getElementById('list').textContent, where: document.getElementById('where').textContent, err: document.getElementById('err').textContent, got: performance.getEntriesByType('resource').map(function(r){return r.name.split('/').pop()+' '+Math.round(r.startTime)+'-'+Math.round(r.responseEnd)})})"
  page js "(function(){try{return 'lost() gives '+JSON.stringify(QFStore.makeStore().lost())}catch(e){return 'lost() throws '+e.message+' '+e.stack}})()"
  page js "(async function(){var o=[];for(const f of ['js/core/counted.js','js/core/film.js','js/core/store.js','js/screens/films.js']){try{var t=await (await fetch('/'+f)).text();try{new Function(t);o.push(f+' '+t.length+' reads well')}catch(e){o.push(f+' '+t.length+': '+e.name+' '+e.message)}}catch(e){o.push(f+' not fetched: '+e.message)}}return o.join('; ')})()"
  adb logcat -d | grep -i "CONSOLE\|QuickFilm\|cr_\|chromium\|AndroidRuntime" | cut -c1-400 | head -${3:-40}
}
look "Play Services on" 15
adb shell pm disable-user --user 0 com.google.android.gms
look "Play Services off, 15 s" 15
look "Play Services off, 40 s" 40 60
adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1
adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -o 'text="[^"]\+"[^>]*bounds="[^"]*"' | sed 's/ resource-id.*bounds=/ /' | head -20
exit 0
