"""Ícones de 16 x 16 dos atributos (desenhados à mão aqui, sem PixelLab).

Uso: python3 tools/11_atributos.py
Saída: public/sprites/hud/atributo-<id>.png
"""
import os

from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "sprites", "hud")
COLORS = {
    "k": "2a1a14",
    "h": "f0a07a", "m": "c9553a", "d": "8a3222",  # braço
    "y": "ffe08a", "a": "f2b03a", "b": "b8742a",  # raio
    "t": "5fb8b4", "s": "2f6b6e", "w": "f4e6c4",  # alvo
    "o": "e8853c", "r": "a8522a",  # raposa
}
ART = {
    # Braço flexionado.
    "vigor": """
...hhhh.......
..hmmmmh......
..mmmmmd......
..mmddd.......
..hmmd........
..hmmd..hhh...
..hmmd.hmmmh..
..hmmmhmmmmmd.
..hmmmmmmmmmd.
..mmmmmmmmmmd.
...mmmmmmmmdd.
....dddmmmmdd.
.........ddd..
""",
    # Raio.
    "reflexos": """
.......yyyy..
......yyya...
.....yyya....
....yyya.....
...yyyaaaa...
..yyyyyyab...
..bbbyyab....
....yyab.....
....yab......
...yab.......
...ab........
..ab.........
..b..........
""",
    # Alvo.
    "pontaria": """
....tttttt....
..tttttttttt..
.tttwwwwwwttt.
.ttwwwwwwwwtt.
ttwwwttttwwwtt
ttwwttttttwwtt
ttwwttwwttwwtt
ttwwttwwttwwts
ttwwttttttwwts
ttwwwttttwwwss
.ttwwwwwwwwts.
.tttwwwwwwtss.
..tttttttsss..
....ttssss....
""",
    # Cabeça de raposa.
    "astucia": """
.o..........o.
.oo........oo.
.oro......oro.
.orro....orro.
.oooooooooooo.
.oooooooooooo.
oookooooookooo
oookkooookkooo
wwoooooooooowr
.wwwoooooowwr.
..wwwoooowwr..
....wwoowr....
.....wkkr.....
......kk......
""",
}

for name, art in ART.items():
    rows = art.strip().split("\n")
    w, h = len(rows[0]), len(rows)
    assert all(len(r) == w for r in rows) and w <= 14 and h <= 14, name
    px = {(x, y): c for y, r in enumerate(rows) for x, c in enumerate(r) if c != "."}
    im = Image.new("RGBA", (16, 16))
    ox, oy = (16 - w) // 2, (16 - h) // 2
    for x, y in {(x + dx, y + dy) for x, y in px for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))}:
        c = COLORS[px.get((x, y), "k")]
        im.putpixel((x + ox, y + oy), tuple(int(c[i : i + 2], 16) for i in (0, 2, 4)) + (255,))
    im.save(os.path.join(OUT, f"atributo-{name}.png"))
