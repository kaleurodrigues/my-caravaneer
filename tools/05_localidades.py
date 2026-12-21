"""Gera candidatos de ícone para os tipos de localidade do mapa-múndi (PixelLab, pixflux).

Uso:
  python3 tools/05_localidades.py <tipo|todos> <quantas variações> [inicio]

Os arquivos vão para assets/localidades/candidatos/<tipo>_<n>.png. A paleta do guia de
estilo é forçada (color_image) e o fundo sai transparente.
"""
import base64
import io
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from pixellab import call  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "localidades", os.environ.get("PASTA", "candidatos"))

# Paleta do docs/estilo-visual.md.
PALETTE = [
    "f2d29b", "d9a86c", "b8643a", "8a4128", "5e2a1c", "2a1a14", "ffd27a", "f2914a",
    "a8a49a", "6e6a62", "3c3a36", "c46a3a", "8c3f22", "c9b48a", "7d8a6a", "4f5c55",
    "4fa3a5", "2f6b6e",
]

BASE = (
    "map icon seen from high top-down view, post-apocalyptic desert settlement, "
    "patched canvas, rusty scrap metal, sun-bleached cloth, adobe walls, on transparent background, "
    "no ground, compact, readable silhouette"
)

# Cada tipo: descrição e lado do quadro em px (os maiores pedem mais espaço para caber tudo).
TYPES = {
    "vilarejo-pequeno": (
        "tiny hamlet of exactly 3 small buildings: two patched canvas huts and one scrap-metal shack, "
        "no wall, a few crates between them",
        64,
    ),
    "vilarejo-medio": (
        "small village of exactly 6 buildings: huts of scrap metal, adobe and canvas around a well, "
        "no wall, small dirt paths",
        64,
    ),
    "vilarejo-grande": (
        "large village of exactly 9 buildings: adobe and scrap houses of different sizes, a water tank, "
        "drying cloth lines, a low wooden fence only in parts, no stone wall",
        80,
    ),
    "cidade": (
        "walled desert city: a low adobe and scrap-metal wall around exactly 12 buildings packed inside, "
        "houses of different heights, colorful cloth market awnings, a water tower, one gate",
        96,
    ),
    "forte-pequeno": (
        "small fort: a tall thick wall of stone and rusty metal plates, taller than a city wall, "
        "with exactly 2 buildings inside, a barracks and a watchtower, one heavy gate",
        80,
    ),
    "forte-medio": (
        "large fortress: a very tall massive wall of stone and riveted steel with corner bastions, "
        "with exactly 3 buildings inside, barracks, armory and a central keep, one heavy gate",
        96,
    ),
}


def palette_image() -> dict:
    img = Image.new("RGB", (len(PALETTE), 1))
    for i, h in enumerate(PALETTE):
        img.putpixel((i, 0), tuple(int(h[k : k + 2], 16) for k in (0, 2, 4)))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return {"type": "base64", "base64": base64.b64encode(buf.getvalue()).decode()}


def generate(kind: str, n: int) -> str:
    body = {
        "description": f"{TYPES[kind][0]}, {BASE}",
        "image_size": {"width": TYPES[kind][1], "height": TYPES[kind][1]},
        "view": "high top-down",
        "outline": "selective outline",
        "shading": "medium shading",
        "detail": "medium detail",
        "no_background": True,
        **({"color_image": palette_image()} if os.environ.get("PALETA") == "1" else {}),
        "seed": 1000 + n * 17 + list(TYPES).index(kind) * 101,
    }
    r = call("POST", "/create-image-pixflux", body)
    raw = r["image"]["base64"].split(",")[-1]
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, f"{kind}_{n}.png")
    with open(dest, "wb") as f:
        f.write(base64.b64decode(raw))
    return f"{dest} uso={r.get('usage')}"


if __name__ == "__main__":
    which = sys.argv[1]
    count = int(sys.argv[2])
    start = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    kinds = list(TYPES) if which == "todos" else [which]
    for kind in kinds:
        for n in range(start, start + count):
            print(generate(kind, n), flush=True)
