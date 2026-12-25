"""0.60: the app's page in the emulator, through the WebView's DevTools (MainActivity turns WebView debugging on).
smoke.sh forwards the socket to 127.0.0.1:PORT. Python standard library only (the WebSocket client of kit_frames.py).

    python3 tests/page.py PORT js "document.title"     prints what this line of JavaScript gives on the open page
    python3 tests/page.py PORT crash                   ends the page's own process, as Android does when it needs its memory
"""
import json
import sys
import urllib.request

from kit_frames import ws_connect, ws_recv, ws_send


def open_page(port):
    pages = [t for t in json.load(urllib.request.urlopen("http://127.0.0.1:%s/json" % port, timeout=30)) if t.get("type") == "page"]
    mine = [t for t in pages if "appassets" in t.get("url", "")] or pages
    if not mine:
        raise RuntimeError("no page in DevTools")
    s = ws_connect(mine[0]["webSocketDebuggerUrl"])
    s.settimeout(30)
    return s


def js(port, line):
    s = open_page(port)
    ws_send(s, json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {"expression": line, "awaitPromise": True, "returnByValue": True}}))
    while True:
        m = json.loads(ws_recv(s))
        if m.get("id") == 1:
            r = m.get("result", {})
            if "exceptionDetails" in r:
                raise RuntimeError("the page says: " + json.dumps(r["exceptionDetails"])[:300])
            return r.get("result", {}).get("value")


def crash(port):
    s = open_page(port)
    ws_send(s, json.dumps({"id": 1, "method": "Page.crash"}))
    s.settimeout(10)
    while True:
        try:
            m = json.loads(ws_recv(s))
        except (OSError, RuntimeError) as e:   # a page that is gone: a closed socket or silence
            return "the page does not answer any more (%s)" % (e or type(e).__name__)
        if m.get("method") == "Inspector.targetCrashed":
            return "the page's process has ended"
        if m.get("id") == 1 and "error" in m:
            raise RuntimeError("the page was not ended: " + json.dumps(m["error"]))


if __name__ == "__main__":
    try:
        print(js(sys.argv[1], sys.argv[3]) if sys.argv[2] == "js" else crash(sys.argv[1]))
    except (OSError, RuntimeError) as e:
        print("page.py: %s" % e)
        sys.exit(1)
