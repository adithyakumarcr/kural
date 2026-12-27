"""Draws Kural 2's icon for the three systems into assets/kural-2/, from the mark in app/ui/src/parts/icons.js. Run it by hand
   when the mark changes (it needs Pillow) and commit the result: then no build needs a drawing program.
   scripts/app/test/package.test.js fails when the mark and these pictures no longer belong together."""
import json, os, re
from PIL import Image, ImageDraw
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); to = os.path.join(root, "assets", "kural-2")
MARK = json.loads(re.search(r"export const MARK = (\{.*?\});", open(os.path.join(root, "app", "ui", "src", "parts", "icons.js"), encoding="utf-8").read()).group(1))
def draw(body, corner, mark, n=2048):
    """a dark square with round corners; body, corner and mark: parts of the whole"""
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); a = (1 - body) / 2
    d.rounded_rectangle((n * a, n * a, n * (1 - a), n * (1 - a)), n * corner, fill="#0E1112"); s = n * mark / 16; o = n * (1 - mark) / 2
    for p, k in MARK["p"]: d.polygon([(o + float(x) * s, o + float(y) * s) for x, y in re.findall(r"([\d.]+) ([\d.]+)", p)], fill="#47CFD6" if k else "#E6E9EA")
    return im
os.makedirs(to, exist_ok=True); pic = draw(.92, .21, .54); small = lambda im, s: im.resize((s, s), Image.LANCZOS)
small(pic, 512).save(os.path.join(to, "kural.png"), optimize=True)
small(pic, 256).save(os.path.join(to, "kural.ico"), sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
for s in (70, 150): small(pic, s).save(os.path.join(to, f"tile-{s}.png"), optimize=True)
small(draw(824 / 1024, .18, .47), 1024).save(os.path.join(to, "kural.icns"))      # Apple's grid: the body is 824 of 1024
json.dump(MARK, open(os.path.join(to, "mark.json"), "w", encoding="utf-8"))
