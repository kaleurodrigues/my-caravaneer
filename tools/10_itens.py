"""Ícones dos itens equipáveis, recortados da arte já feita no PixelLab (não gasta gerações).

As peças vestidas no corpo saem do 12_vestir_itens.py e do 04_spritesheets.py.

Uso: python3 tools/10_itens.py
Saída: public/sprites/itens/<item>.png (40 x 40).
"""
import os

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CHARS = os.path.join(ROOT, "public", "sprites", "personagens")
ICONS = os.path.join(ROOT, "public", "sprites", "itens")
ICON = 40


def rgba(path):
    return Image.open(path).convert("RGBA")


def icon(name, im):
    im = im.crop(im.getbbox())
    assert im.width <= ICON and im.height <= ICON, (name, im.size)
    frame = Image.new("RGBA", (ICON, ICON))
    frame.paste(im, ((ICON - im.width) // 2, (ICON - im.height) // 2))
    frame.save(os.path.join(ICONS, name + ".png"))


os.makedirs(ICONS, exist_ok=True)
for name, slot in (("camisa-lona", "camisa"), ("calca-lona", "calca")):
    icon(name, rgba(os.path.join(CHARS, "masculino", slot + "-inicial-parado.png")).crop((0, 0, 88, 88)))
