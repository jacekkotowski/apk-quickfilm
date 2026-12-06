"""Makes app/assets/test/photo.jpg: 3000x4000, a gradient, a 100 px grid, fine lines and small text,
so blur and resampling show. Run: python3 tools/make_test_photo.py (needs Pillow). Output is deterministic."""
import math
from PIL import Image, ImageDraw, ImageFont

W, H = 3000, 4000
im = Image.new("RGB", (W, H))
px = im.load()
for y in range(H):
    for x in range(W):
        px[x, y] = (int(255 * x / W), int(255 * y / H), int(255 * (1 - x / W) * 0.6 + 80))
d = ImageDraw.Draw(im)
for x in range(0, W + 1, 100):
    d.line([(x, 0), (x, H)], fill=(255, 255, 255) if x % 500 == 0 else (0, 0, 0), width=3 if x % 500 == 0 else 1)
for y in range(0, H + 1, 100):
    d.line([(0, y), (W, y)], fill=(255, 255, 255) if y % 500 == 0 else (0, 0, 0), width=3 if y % 500 == 0 else 1)
# fine radial lines (1 px) around the centre and a zone plate of thin rings
cx, cy = W // 2, H // 2
for a in range(0, 720):
    t = a * math.pi / 360
    d.line([(cx, cy), (cx + 1400 * math.cos(t), cy + 1400 * math.sin(t))], fill=(255, 255, 0), width=1)
for r in range(40, 1400, 6):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(0, 0, 0), width=1)
F = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
for size, y in ((220, 200), (110, 520), (60, 700), (36, 800), (24, 870), (16, 920), (11, 960)):
    f = ImageFont.truetype(F, size)
    d.text((120, y), "QuickFilm test photo 3000x4000 - sharp text?", font=f, fill=(255, 255, 255), stroke_width=1 if size > 40 else 0, stroke_fill=(0, 0, 0))
f = ImageFont.truetype(F, 90)
for gx in range(0, W, 500):
    for gy in range(0, H, 500):
        d.text((gx + 12, gy + 8), "%d,%d" % (gx, gy), font=f, fill=(255, 255, 255), stroke_width=3, stroke_fill=(0, 0, 0))
im.save("app/assets/test/photo.jpg", quality=85, optimize=True)
