"""Is a caption on the film at this moment? Counts near-white pixels in the caption band (70-92 % of the height)
of the film's frame and of the take's frame at the same moment (as a player shows it, scaled to 1080x1920).
Exits 1 unless the film has at least 1 % of the band more of them than the take.
Usage: python3 tests/caption_seen.py take.mp4 film.mp4 second"""
import subprocess, sys

W, H = 1080, 1920
Y0, Y1 = int(H * 0.70), int(H * 0.92)


def white(path, t):
    vf = "scale=%d:%d,crop=%d:%d:0:%d,format=gray" % (W, H, W, Y1 - Y0, Y0)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1", "-vf", vf,
                          "-f", "rawvideo", "-"], capture_output=True).stdout
    if len(raw) != W * (Y1 - Y0): return None
    return sum(1 for b in raw if b > 225) / len(raw)


take, film, at = sys.argv[1], sys.argv[2], float(sys.argv[3])
f, t = white(film, at), white(take, at)
if f is None or t is None:
    print("caption: no frame at %.2f s" % at); sys.exit(1)
print("caption: white in the caption band at %.2f s: film %.1f %%, take %.1f %%" % (at, 100 * f, 100 * t))
if f - t < 0.01:
    print("No caption on the film"); sys.exit(1)
print("A caption is on the film")
