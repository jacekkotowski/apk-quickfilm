"""0.39, plan 2026-12-20 step 0 (way A, §4): time and size of one slide step's frames, measured inside the app's own
WebView on the emulator. smoke.sh forwards the WebView's DevTools socket (MainActivity turns WebView debugging on) to
127.0.0.1:PORT; this script loads js/core/kit.js and recipes.js into the open page and runs QFKit.measureFrames on two
steps of the scr-accuracy slide: the population (10,000 dots, the heaviest) and gauge B (light). It only reports: the
numbers decide way A or B, they pass or fail nothing. Python standard library only (a minimal WebSocket client).

    python3 tests/kit_frames.py PORT
"""
import base64
import json
import os
import socket
import struct
import sys
import urllib.request

CASES = [52, 231, 1134, 2374, 2702, 3007, 3539, 3805, 3867, 4608, 6079, 6848, 6849, 7015, 7776, 7849, 8275, 8396, 8643, 9590]
JS = """new Promise(function (ok, bad) {
  function load(i) {
    var l = ['js/core/kit.js', 'js/core/recipes.js'];
    if (i === l.length) return run();
    var e = document.createElement('script'); e.src = '/' + l[i]; e.onload = function () { load(i + 1); };
    e.onerror = function () { bad(new Error('cannot load ' + l[i])); }; document.body.appendChild(e);
  }
  function run() {
    var m = QFKit.canvasMeasure();
    var g = QFRecipes.T05({ a: { value: 94.99, words: ['screening', 'test'] }, b: { value: 99.8, words: ['always', 'healthy'] }, scale: [90, 100] });
    var pop = QFRecipes.T02({ n: 10000, k: 20, cases: CASES, top: 0.5, height: 4.5, dot: 0.02, caseDot: 0.06 });
    var sc = { background: [QFKit.title('95% accurate?', m)], steps: [g[0], pop[0], g[1]] };
    ok(JSON.stringify({ population: QFKit.measureFrames(sc, 1, 24), gauge: QFKit.measureFrames(sc, 2, 24),
      font: QFKit.fontPx(56) + 'px: ' + Math.round(m('healthy pregnancies', QFKit.fontPx(56))) + ' px wide (desktop 956)' }));
  }
  load(0);
})""".replace("CASES", json.dumps(CASES))


def ws_connect(url):
    host, rest = url[len("ws://"):].split("/", 1)
    h, p = host.split(":")
    s = socket.create_connection((h, int(p)), timeout=300)
    key = base64.b64encode(os.urandom(16)).decode()
    s.sendall(("GET /%s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
               "Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n" % (rest, host, key)).encode())
    head = b""
    while b"\r\n\r\n" not in head:
        head += s.recv(1)
    if b" 101 " not in head.split(b"\r\n")[0]:
        raise RuntimeError("no WebSocket: " + head.decode(errors="replace"))
    return s


def ws_send(s, text):
    data = text.encode()
    mask = os.urandom(4)
    n = len(data)
    head = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n)
                            if n < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", n))
    s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))


def recv_exact(s, n):
    out = b""
    while len(out) < n:
        c = s.recv(n - len(out))
        if not c:
            raise RuntimeError("the WebSocket closed")
        out += c
    return out


def ws_recv(s):
    msg = b""
    while True:
        b0, b1 = recv_exact(s, 2)
        n = b1 & 0x7F
        if n == 126:
            n = struct.unpack(">H", recv_exact(s, 2))[0]
        elif n == 127:
            n = struct.unpack(">Q", recv_exact(s, 8))[0]
        msg += recv_exact(s, n)
        if b0 & 0x80:
            return msg.decode()


def main(port):
    pages = json.load(urllib.request.urlopen("http://127.0.0.1:%s/json" % port, timeout=30))
    page = [t for t in pages if t.get("type") == "page" and "appassets" in t.get("url", "")]
    if not page:
        print("kit_frames: no app page in DevTools: %s" % [t.get("url") for t in pages])
        return 1
    s = ws_connect(page[0]["webSocketDebuggerUrl"])
    ws_send(s, json.dumps({"id": 1, "method": "Runtime.evaluate",
                           "params": {"expression": JS, "awaitPromise": True, "returnByValue": True}}))
    while True:
        m = json.loads(ws_recv(s))
        if m.get("id") == 1:
            break
    r = m.get("result", {})
    if "exceptionDetails" in r:
        print("kit_frames: the page failed: %s" % json.dumps(r["exceptionDetails"])[:400])
        return 1
    v = json.loads(r["result"]["value"])
    for name in ("population", "gauge"):
        f = v[name]
        print("Way A on the emulator, %s step: %d frames 1080x1920 PNG, %d B (%d B a frame), %d ms to draw and encode"
              " (%d ms a frame); ends checked: %s" % (name, f["frames"], f["bytes"], f["bytes"] // f["frames"], f["ms"],
                                                      f["ms"] / f["frames"], f["firstDiffers"] and f["lastIsStill"]))
    print("Kit font on the emulator: %s" % v["font"])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
