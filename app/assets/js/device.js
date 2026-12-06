// Test (a): the phone, from Android.info(), shown as a table and saved as device.json.
window.QF.runDevice = async function () {
  var Q = window.QF;
  Q.status('device', 'running...');
  var res = { test: 'device', appVersion: Q.VERSION, time: new Date().toISOString(), bridge: Q.hasBridge, browser: Q.browserFacts(), info: null };
  if (Q.hasBridge) {
    try { res.info = JSON.parse(window.Android.info()); } catch (e) { res.infoError = String(e); }
  } else {
    res.note = 'No Android bridge (a desktop browser): only the browser facts are available.';
  }
  var html = '';
  var i = res.info;
  if (i && !i.error) {
    html += Q.table([
      ['Phone', i.MANUFACTURER + ' ' + i.MODEL + ' (' + i.DEVICE + ')'],
      ['Chip', (i.SOC_MANUFACTURER ? i.SOC_MANUFACTURER + ' ' : '') + (i.SOC_MODEL || '') + ' / hardware ' + i.HARDWARE],
      ['Android', i.RELEASE + ' (SDK ' + i.SDK_INT + ')'],
      ['ABIs', i.SUPPORTED_ABIS.join(', ')],
      ['RAM total', (i.RAM_total_bytes / 1073741824).toFixed(2) + ' GiB'],
      ['CPU cores', i.cpu_cores],
      ['WebView', (i.webview.package || '?') + ' ' + (i.webview.version || '?')],
      ['App', i.app.package + ' ' + i.app.versionName + ' (' + i.app.versionCode + ')']
    ]);
    var rows = (i.encoders || []).map(function (e) {
      var profs = (e.profileLevels || []).map(function (p) { return p.profileName + (p.levelName !== '?' ? ' L' + p.levelName : ''); });
      var uniq = profs.filter(function (x, k) { return profs.indexOf(x) === k; });
      return [e.name, e.type, e.isHardwareAccelerated ? 'HW' : (e.isSoftwareOnly ? 'SW' : 'other'),
        e.supports_1080x1920 === undefined ? '-' : (e.supports_1080x1920 ? 'yes' : 'NO'),
        e.achievableFrameRate_1080x1920 ? e.achievableFrameRate_1080x1920.map(Q.r2).join('-') : (e.supportedFrameRate_1080x1920 ? 'sup ' + e.supportedFrameRate_1080x1920.map(Q.r2).join('-') : '-'),
        e.bitrateRange ? (e.bitrateRange[0] / 1e6).toFixed(2) + '-' + (e.bitrateRange[1] / 1e6).toFixed(1) + ' Mbit/s' : '-',
        uniq.join(', ')];
    });
    html += '<h2>Encoders</h2>' + Q.table(rows, ['name', 'type', 'kind', '1080x1920', 'fps at 1080x1920', 'bitrate', 'profiles/levels']);
  } else {
    html += '<div class="bad">' + Q.esc(res.note || (i && i.error) || res.infoError || 'no data') + '</div>';
  }
  html += '<h2>Browser</h2>' + Q.table([
    ['WebCodecs VideoEncoder', res.browser.webcodecs ? 'yes' : 'NO'],
    ['secure context', String(res.browser.secureContext)],
    ['WebGL', res.browser.webgl ? (res.browser.webgl.renderer + ' / max texture ' + res.browser.webgl.maxTextureSize) : 'none'],
    ['hardwareConcurrency', res.browser.hardwareConcurrency],
    ['deviceMemory (GB, capped by the browser)', res.browser.deviceMemoryGB]
  ]);
  Q.$('out-device').innerHTML = html;
  var path = Q.save('device.json', res);
  Q.status('device', 'done' + (path ? ', saved ' + path : ', not saved (no bridge)'), 'ok');
  Q.log('QF device done: ' + (i ? i.MANUFACTURER + ' ' + i.MODEL + ' SDK ' + i.SDK_INT + ' encoders ' + (i.encoders || []).length : 'no bridge'));
  return res;
};
