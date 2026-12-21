"""Gera candidatos do cenário do menu inicial (PixelLab, pixflux).

Uso:
  python3 tools/07_menu.py <camada|todos> <quantas variações> [inicio]

Camadas:
  fundo  - céu de pôr do sol, sol, ruínas no horizonte e dunas de trás (opaco)
  frente - faixa de dunas da frente, com o céu transparente (passa por cima da caravana)

Saída em assets/menu/candidatos/<camada>_<n>.png.
"""
import base64
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from pixellab import call  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "menu", "candidatos")

STYLE = "pixel art, 16-bit game background, post-apocalyptic desert, warm palette of dusty purple sky, golden orange, sand and rust brown"

# camada: (descrição, largura, altura, fundo transparente)
LAYERS = {
    "fundo": (
        "wide side-view landscape at sunset: gradient sky from deep purple at the top to orange at the horizon, "
        "a few thin glowing clouds, a large setting sun low on the right half, distant silhouettes of ruined "
        "broken skyscrapers, leaning power poles and a half buried rusty bus on the horizon, rolling orange and tan sand dunes "
        "lit by the sun in the lower third, getting darker rust brown toward the bottom, no people, no animals, no text",
        400, 240, False,
    ),
    "dunas": (
        "wide side-view desert landscape at sunset made of many layered sharp sand dunes, smooth curved dune crests "
        "with thin bright golden rim light along each ridge, a big pale yellow sun setting between distant dunes in the "
        "right half, dusky purple and magenta sky with soft bands, distant small ruined towers on the horizon, "
        "dunes getting darker purple toward the bottom, empty flat dune ground in the lower third, no people, no animals, no text",
        400, 240, False,
    ),
    "frente": (
        "isolated foreground ground layer for a side-scrolling game: one long low wavy band of dark rust brown "
        "sand dune running across the whole width at the bottom, thin light orange rim along the wavy top edge, "
        "subtle dithered shading, nothing above the dune, no sun, no sky, no clouds, no mountains, no people, no text",
        400, 96, True,
    ),
}


def generate(layer: str, n: int) -> str:
    desc, w, h, transparent = LAYERS[layer]
    body = {
        "description": f"{desc}, {STYLE}",
        "image_size": {"width": w, "height": h},
        "shading": "detailed shading",
        "detail": "highly detailed",
        "no_background": transparent,
        "seed": 5000 + n * 17 + list(LAYERS).index(layer) * 101,
    }
    r = call("POST", "/create-image-pixflux", body)
    raw = r["image"]["base64"].split(",")[-1]
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, f"{layer}_{n}.png")
    with open(dest, "wb") as f:
        f.write(base64.b64decode(raw))
    return f"{os.path.basename(dest)} uso={r.get('usage')}"


if __name__ == "__main__":
    which = sys.argv[1]
    count = int(sys.argv[2])
    start = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    for layer in list(LAYERS) if which == "todos" else [which]:
        for n in range(start, start + count):
            print(generate(layer, n), flush=True)
