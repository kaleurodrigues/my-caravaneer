"""Gera candidatos das peças do HUD do mapa-múndi (PixelLab, pixflux).

Uso:
  python3 tools/06_hud.py <peça|todos> <quantas variações> [inicio]

Saída em assets/hud/candidatos/<peça>_<n>.png.
"""
import base64
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from pixellab import call  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "hud", "candidatos")

STYLE = (
    "pixel art game UI, post-apocalyptic desert, rusty scrap metal, sun-bleached paint, "
    "warm sand and rust palette, dark brown outline"
)

# peça: (descrição, largura, altura, fundo transparente)
PIECES = {
    "placa": (
        "flat front view of a square rusty riveted metal plate panel used as a UI window background, "
        "thick worn metal border with rivets at the corners and along the edges, darker plain brushed "
        "metal in the middle, fills the entire image edge to edge",
        64, 64, False,
    ),
    "botao": (
        "flat front view of a small rectangular raised metal UI button, rusty steel plate with beveled "
        "lighter top edge and darker bottom edge, four tiny rivets, plain center, isolated object",
        64, 32, True,
    ),
    "botao-apertado": (
        "flat front view of a small rectangular pressed-in metal UI button, rusty steel plate sunk in, "
        "darker beveled top edge and lighter bottom edge, warm orange glow in the center, four tiny rivets, "
        "fills the entire image",
        64, 32, False,
    ),
    "icone-relogio": ("UI icon of a small brass pocket watch, front view, centered", 32, 32, True),
    "icone-moeda": ("UI icon of a stack of two old scrap metal coins with a hole in the middle, centered", 32, 32, True),
    "icone-tenda": ("UI icon of a small patched canvas tent with a campfire, centered", 32, 32, True),
    "icone-ampulheta": ("UI icon of an hourglass with sand, rusty metal frame, centered", 32, 32, True),
    "icone-bussola": ("UI icon of a round brass compass, front view, centered", 32, 32, True),
    "icone-engrenagem": ("UI icon of a rusty metal gear cog, front view, centered", 32, 32, True),
    "icone-pausa": ("UI icon of a pause symbol, two thick vertical rusty metal bars, centered", 32, 32, True),
    "icone-parar": ("UI icon of a red octagonal stop sign, rusty and dented, centered", 32, 32, True),
    "icone-agua": ("UI icon of a dented metal water canteen with a cork, a drop of blue water, centered", 32, 32, True),
    "icone-comida": ("UI icon of a burlap food sack tied with rope with a loaf of bread, centered", 32, 32, True),
    "icone-remedio": ("UI icon of a small rusty first aid tin box with a red cross, centered", 32, 32, True),
    "icone-feno": ("UI icon of a small bale of golden hay tied with twine, centered", 32, 32, True),
    "icone-combustivel": ("UI icon of a dented red metal fuel jerrycan, centered", 32, 32, True),
    "icone-eletricidade": ("UI icon of a yellow lightning bolt over a small rusty car battery, centered", 32, 32, True),
}


def generate(piece: str, n: int) -> str:
    desc, w, h, transparent = PIECES[piece]
    body = {
        "description": f"{desc}, {STYLE}",
        "image_size": {"width": w, "height": h},
        "outline": "single color black outline",
        "shading": "medium shading",
        "detail": "medium detail",
        "no_background": transparent,
        "seed": 3000 + n * 13 + list(PIECES).index(piece) * 97,
    }
    r = call("POST", "/create-image-pixflux", body)
    raw = r["image"]["base64"].split(",")[-1]
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, f"{piece}_{n}.png")
    with open(dest, "wb") as f:
        f.write(base64.b64decode(raw))
    return f"{os.path.basename(dest)} uso={r.get('usage')}"


if __name__ == "__main__":
    which = sys.argv[1]
    count = int(sys.argv[2])
    start = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    for piece in list(PIECES) if which == "todos" else [which]:
        for n in range(start, start + count):
            print(generate(piece, n), flush=True)
