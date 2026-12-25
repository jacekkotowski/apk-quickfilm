"""Is a caption on the film at this moment? Counts the pixels of a caption's own colours, near white and the lit word's yellow
(Maker.CAPTION_LIT), in the caption band (70-92 % of the height) of the film's frame and of the take's frame at the same
moment (as a player shows it, scaled to 1080x1920). Exits 1 unless the film has at least 0.5 % of the band more of them than
the take: "Hello." alone is 1.1 %, all of it yellow while it is said (0.61's run 51747764985 counted only white and missed it).
Usage: python3 tests/caption_seen.py take.mp4 film.mp4 second"""
import subprocess, sys

W, H = 1080, 1920
Y0, Y1 = int(H * 0.70), int(H * 0.92)


def seen(path, t):
    vf = "scale=%d:%d,crop=%d:%d:0:%d,format=rgb24" % (W, H, W, Y1 - Y0, Y0)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1", "-vf", vf,
                          "-f", "rawvideo", "-"], capture_output=True).stdout
    n = W * (Y1 - Y0)
    if len(raw) != 3 * n: return None
    white = yellow = 0
    for r, g, b in zip(raw[0::3], raw[1::3], raw[2::3]):
        if r > 225 and g > 225 and b > 225: white += 1
        elif r > 225 and 180 < g < 236 and b < 130: yellow += 1
    return white / n, yellow / n


take, film, at = sys.argv[1], sys.argv[2], float(sys.argv[3])
f, t = seen(film, at), seen(take, at)
if f is None or t is None:
    print("caption: no frame at %.2f s" % at); sys.exit(1)
print("caption: in the caption band at %.2f s: film %.1f %% white, %.1f %% the lit word's yellow; take %.1f %% and %.1f %%"
      % (at, 100 * f[0], 100 * f[1], 100 * t[0], 100 * t[1]))
if sum(f) - sum(t) < 0.005:
    print("No caption on the film"); sys.exit(1)
print("A caption is on the film")
