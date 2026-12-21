"""Monta uma folha com os candidatos de ícone de localidade sobre areia, ampliados, para escolher.

Uso: python3 tools/folha_localidades.py <saida.png> [escala]
"""
import glob
import os
import sys

from PIL import Image, ImageDraw

SRC = os.path.join(os.path.dirname(__file__), "..", "assets", "localidades", "candidatos")
SAND = (217, 168, 108, 255)
INK = (42, 26, 20, 255)


def main(out: str, scale: int) -> None:
    files = sorted(glob.glob(os.path.join(SRC, "*.png")))
    rows: dict[str, list[str]] = {}
    for f in files:
        kind, _ = os.path.basename(f)[:-4].rsplit("_", 1)
        rows.setdefault(kind, []).append(f)
    cell = 64 * scale + 16
    label_w = 170
    cols = max(len(v) for v in rows.values())
    sheet = Image.new("RGBA", (label_w + cols * cell, len(rows) * (cell + 18)), SAND)
    draw = ImageDraw.Draw(sheet)
    for r, (kind, items) in enumerate(rows.items()):
        y = r * (cell + 18)
        draw.text((8, y + cell // 2), kind, fill=INK)
        for c, f in enumerate(sorted(items, key=lambda p: int(p.rsplit("_", 1)[1][:-4]))):
            im = Image.open(f).convert("RGBA")
            im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
            x = label_w + c * cell
            sheet.alpha_composite(im, (x + (cell - im.width) // 2, y + 8))
            draw.text((x + 4, y + cell + 2), os.path.basename(f)[:-4].rsplit("_", 1)[1], fill=INK)
    sheet.save(out)


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 3)
