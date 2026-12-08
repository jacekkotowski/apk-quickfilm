"""Does the film show each slide step where Maker says it does? For every step, takes the film's frame in the middle of
the step (after its 0.4 s crossfade) and compares it with every step picture the page saved, all shrunk to 270x480
grey, on the pixels where the steps differ (the text a step adds). Exits 1 unless each frame is nearest its own step
and within 20 of 255 of it on average there.
The step times come from Maker's log line: "QF slide 1: points, 4 steps at frames [0, 10, 30, 63] of 96, film frame 120, ...".
Usage: python3 tests/slide_seen.py film.mp4 slide_folder "<that log line>" """
import os, re, subprocess, sys

W, H, FPS, FADE = 270, 480, 24, 10


def grey(args):
    raw = subprocess.run(["ffmpeg", "-v", "error"] + args + ["-frames:v", "1", "-vf", "scale=%d:%d,format=gray" % (W, H),
                          "-f", "rawvideo", "-"], capture_output=True).stdout
    return raw if len(raw) == W * H else None


def diff(a, b, mask):
    return sum(abs(a[i] - b[i]) for i in mask) / max(1, len(mask))


film, folder, line = sys.argv[1], sys.argv[2], sys.argv[3]
m = re.search(r"steps at frames \[([0-9, ]*)\] of (\d+), film frame (\d+)", line)
if not m:
    print("slide: no step times in the log line: %s" % line); sys.exit(1)
starts = [int(x) for x in m.group(1).split(",")]
frames, first = int(m.group(2)), int(m.group(3))
steps = [grey(["-i", os.path.join(folder, "step%d.png" % k)]) for k in range(len(starts))]
if any(s is None for s in steps):
    print("slide: a step picture is missing in %s" % folder); sys.exit(1)
# where the steps differ by more than 40 grey levels: the text each step adds
mask = [i for i in range(W * H) if max(p[i] for p in steps) - min(p[i] for p in steps) > 40]
print("slide: %d steps, %d pixels differ between them (of %d)" % (len(steps), len(mask), W * H))
ok = len(mask) > 0
for k, s in enumerate(starts):
    end = starts[k + 1] if k + 1 < len(starts) else frames
    mid = (s + (FADE if k else 0) + end) / 2.0
    t = (first + int(mid) + 0.5) / FPS
    f = grey(["-ss", "%.4f" % t, "-i", film])
    if f is None:
        print("slide: no film frame at %.2f s" % t); ok = False; continue
    d = [diff(f, p, mask) for p in steps]
    best = min(range(len(d)), key=lambda i: d[i])
    print("slide step %d at %.2f s (frame %d of the section): difference to the steps %s" % (k, t, int(mid), " ".join("%.1f" % x for x in d)))
    if best != k or d[k] > 20:
        print("  The film does NOT show step %d there" % k); ok = False
if not ok:
    sys.exit(1)
print("The film shows every slide step at its time")
