#!/usr/bin/env python3
"""Generate FactBadge extension icons (16/32/48/128 PNG) + public/favicon.svg."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "extension", "icons")
PUB = os.path.join(ROOT, "public")
os.makedirs(OUT, exist_ok=True)
os.makedirs(PUB, exist_ok=True)

GREEN = (4, 120, 87, 255)
WHITE = (255, 255, 255, 255)

S = 512
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=GREEN)


def pt(x, y):
    return (x / 24.0 * S, y / 24.0 * S)


shield = [(12, 3.4), (5.4, 6.2), (5.4, 11.2), (6.6, 14.3), (9.0, 17.2), (12, 19.8), (15.0, 17.2), (17.4, 14.3), (18.6, 11.2), (18.6, 6.2)]
pts = [pt(x, y) for x, y in shield]
d.line(pts + [pts[0]], fill=WHITE, width=int(S * 0.075), joint="curve")
check = [pt(8.8, 12.0), pt(11.2, 14.4), pt(15.4, 9.8)]
d.line(check, fill=WHITE, width=int(S * 0.085), joint="curve")
for x, y in check:
    r = S * 0.042
    d.ellipse([x - r, y - r, x + r, y + r], fill=WHITE)

for size in (16, 32, 48, 128):
    img.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, f"icon{size}.png"))

svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#047857"/>
  <path d="M32 12 17 18v12c0 8.4 5.8 15.2 15 18 9.2-2.8 15-9.6 15-18V18L32 12Z" fill="none" stroke="#fff" stroke-width="3.6" stroke-linejoin="round"/>
  <path d="m25 32 5 5 10-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
'''
open(os.path.join(PUB, "favicon.svg"), "w", encoding="utf-8").write(svg)
print("icons written:", sorted(os.listdir(OUT)))
