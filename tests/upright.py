"""Is the film's camera picture upright? Compares one film frame with the take's frames as a player shows them
(rotation flag applied), and with the same frames turned 90 degrees either way, all shrunk to 36x64 grey.
Prints the best correlation of each; exits 1 unless "upright" wins clearly.
Usage: python3 tests/upright.py take.mp4 film.mp4 film_second"""
import subprocess, sys

W, H = 36, 64


def frame(path, t, turn=""):
    vf = (turn + "," if turn else "") + "scale=%d:%d,format=gray" % (W, H)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1", "-vf", vf,
                          "-f", "rawvideo", "-"], capture_output=True).stdout
    return list(raw) if len(raw) == W * H else None


def corr(a, b):
    n = len(a); ma = sum(a) / n; mb = sum(b) / n
    sab = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    saa = sum((x - ma) ** 2 for x in a); sbb = sum((y - mb) ** 2 for y in b)
    return sab / (saa * sbb) ** 0.5 if saa > 0 and sbb > 0 else 0.0


take, film, at = sys.argv[1], sys.argv[2], float(sys.argv[3])
f = frame(film, at)
if f is None:
    print("upright: no film frame at %.1f s" % at); sys.exit(1)
best = {}
for name, turn in (("upright", ""), ("turned right", "transpose=1"), ("turned left", "transpose=2")):
    scores = [corr(f, g) for g in (frame(take, t / 2, turn) for t in range(0, 12)) if g is not None]
    best[name] = max(scores) if scores else 0.0
print("upright: film at %.1f s vs %s: %s" % (at, take, ", ".join("%s %.2f" % kv for kv in best.items())))
others = max(best["turned right"], best["turned left"])
if best["upright"] < 0.5 or best["upright"] < others + 0.1:
    print("The film's camera picture is NOT upright"); sys.exit(1)
print("The film's camera picture is upright")
