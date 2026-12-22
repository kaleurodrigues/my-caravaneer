"""Ícones dos itens equipáveis, recortados da arte já feita no PixelLab (não gasta gerações).

As peças vestidas no corpo saem do 12_vestir_itens.py e do 04_spritesheets.py.

Uso: python3 tools/10_itens.py
Saída: public/sprites/itens/<item>.png (40 x 40).
"""
import glob
import os

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
TEST = os.path.join(ROOT, "assets", "style-test", "equipamento")
CHARS = os.path.join(ROOT, "public", "sprites", "personagens")
ICONS = os.path.join(ROOT, "public", "sprites", "itens")
ICON = 40
# item -> pasta no teste de estilo
FROM_TEST = {
    "armadura-sucata": "top-armadura-de-sucata-*",
    "rifle-sucata": "hands-rifle-de-sucata-*",
}


def rgba(path):
    return Image.open(path).convert("RGBA")


def around(x, y):
    return [(x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]


def clean(im):
    """Apaga pixels soltos e troca os pontos brancos perdidos pela cor vizinha."""
    px = {(x, y): im.getpixel((x, y)) for x in range(im.width) for y in range(im.height) if im.getpixel((x, y))[3] >= 128}
    out = Image.new("RGBA", im.size)
    for p, c in px.items():
        near = [px[q] for q in around(*p) if q in px]
        if len(near) < 2:
            continue
        if min(c[:3]) > 200:
            dark = [q for q in near if min(q[:3]) <= 200]
            if not dark:
                continue
            c = dark[0]
        out.putpixel(p, c[:3] + (255,))
    return out


def icon(name, im):
    im = im.crop(im.getbbox())
    assert im.width <= ICON and im.height <= ICON, (name, im.size)
    frame = Image.new("RGBA", (ICON, ICON))
    frame.paste(im, ((ICON - im.width) // 2, (ICON - im.height) // 2))
    frame.save(os.path.join(ICONS, name + ".png"))


os.makedirs(ICONS, exist_ok=True)
for name, folder in FROM_TEST.items():
    side = "east" if name == "rifle-sucata" else "south"
    icon(name, clean(rgba(glob.glob(os.path.join(TEST, "items", folder, "rotations", side + ".png"))[0])))
for name, slot in (("camisa-lona", "camisa"), ("calca-lona", "calca")):
    icon(name, rgba(os.path.join(CHARS, "masculino", slot + "-inicial-parado.png")).crop((0, 0, 88, 88)))
