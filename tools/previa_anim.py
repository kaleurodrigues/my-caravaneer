"""Prévia das animações: uma folha por corpo e animação, uma linha por direção."""
import glob
import os
import sys

from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..", "assets", "personagens")
DIRS = ["south", "south-east", "east", "north-east", "north"]
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "previews")
os.makedirs(OUT, exist_ok=True)

for body in ("masculino", "feminino"):
    for anim in sorted(os.listdir(os.path.join(ROOT, body, "animations"))):
        rows = []
        for d in DIRS:
            frames = sorted(glob.glob(os.path.join(ROOT, body, "animations", anim, d, "*.png")))
            rows.append([Image.open(f).convert("RGBA") for f in frames])
        w, h = rows[0][0].size
        cols = max(len(r) for r in rows)
        sheet = Image.new("RGBA", (w * cols, h * len(rows)), (60, 50, 45, 255))
        for y, r in enumerate(rows):
            for x, im in enumerate(r):
                sheet.alpha_composite(im, (x * w, y * h))
        sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(os.path.join(OUT, f"{body}-{anim}.png"))
        print(body, anim, w, h, [len(r) for r in rows])
