"""Prévia grátis de uma animação vestida: em cima com a arma, embaixo sem.

Uso: python3 tools/41_previa_vestido.py <corpo> <arma> <animação> <saída.gif>    a arma vem retocada (tools/40)
"""
import glob
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
body, gun, anim, out = sys.argv[1:5]
BASE = os.path.join(ROOT, "assets", "personagens", body, "equipamento", "extraido")
NAMES = {"south": "Sul", "south-east": "Sudeste", "east": "Leste", "north-east": "Nordeste", "north": "Norte"}
CLOTHES = ["bare"] + [os.path.relpath(p, BASE) for n in ("bottoms-calca", "top-camisa", "hair-") for p in glob.glob(os.path.join(BASE, "items", n + "*"))]


def layer(folder, d, i):
    img = Image.open(sorted(glob.glob(os.path.join(folder, d, "*.png")))[i]).convert("RGBA")
    full = Image.new("RGBA", (150, 150))
    full.alpha_composite(img, ((150 - img.width) // 2, (150 - img.height) // 2))
    return full


def frame(d, i, armed):
    img = Image.new("RGBA", (150, 150))
    for piece in CLOTHES:
        img.alpha_composite(layer(glob.glob(os.path.join(BASE, piece, "animations", anim + "-*"))[0], d, i))
    if armed:
        img.alpha_composite(layer(os.path.join(ROOT, "assets", "armas", "itens", body, gun, anim), d, i))
    return img.crop((25, 38, 125, 118))


font = ImageFont.truetype(os.path.join(ROOT, "src", "ui", "fonts", "Jersey10.ttf"), 26)
pages = []
for i in range(8):
    page = Image.new("RGBA", (500, 160), (200, 165, 115, 255))
    for x, d in enumerate(NAMES):
        page.alpha_composite(frame(d, i, True), (x * 100, 0))
        page.alpha_composite(frame(d, i, False), (x * 100, 80))
    page = page.resize((1500, 480), 0)
    whole = Image.new("RGBA", (1500, 516), (38, 33, 29, 255))
    whole.paste(page, (0, 36))
    for x, t in enumerate(NAMES.values()):
        ImageDraw.Draw(whole).text((x * 300 + 150, 5), t, font=font, fill=(233, 196, 120), anchor="ma")
    pages.append(whole.convert("RGB").quantize(160))
pages[0].save(out, save_all=True, append_images=pages[1:], duration=100, loop=0)
