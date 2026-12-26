"""Cadeado pequeno, em pixels, dos itens bloqueados na loja. Desenhado por código: não gasta gerações.

Uso: python3 tools/42_cadeado.py    -> public/sprites/loja/bloqueado.png
"""
import os

from PIL import Image

ART = """
...kkkk...
..kssssk..
.kskkkksk.
.ksk..ksk.
.ksk..ksk.
kkkkkkkkkk
kgggggggok
kggkkkkgok
kgggkkggok
kgggkkggok
kgooooooDk
kkkkkkkkkk
""".strip().splitlines()
COLORS = {"k": "#1c1410", "s": "#a8a49a", "g": "#d9a441", "o": "#a8702a", "D": "#7a4b1c"}
img = Image.new("RGBA", (len(ART[0]), len(ART)))
for y, row in enumerate(ART):
    for x, c in enumerate(row):
        if c in COLORS:
            img.putpixel((x, y), tuple(int(COLORS[c][i:i + 2], 16) for i in (1, 3, 5)) + (255,))
img.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "sprites", "loja", "bloqueado.png"))
