"""Gera os ícones de localidade de cada facção (PixelLab, pixflux).

Uso:
  python3 tools/08_faccoes.py <faccao|todas> <tipo|todos> <quantas> [inicio]

Saída em assets/localidades/faccoes/<faccao>/<tipo>_<n>.png.
"""
import base64
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from pixellab import call  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "localidades", "faccoes")

BASE = (
    "map icon seen from high top-down view, post-apocalyptic desert settlement, "
    "on transparent background, no ground, compact, readable silhouette"
)

# Identidade visual de cada facção: materiais, formas e cores que se repetem em todos os tipos.
FACTIONS = {
    "xerifes": (
        "frontier lawmen town style: whitewashed adobe buildings with flat roofs, wooden plank porches, "
        "wooden palisade fences, a stone jailhouse, a sheriff star sign, faded blue painted doors and awnings"
    ),
    "nomades": (
        "desert nomad camp style: round and long patched canvas tents in many colors, striped cloth awnings, "
        "camel pens with rope fences, rugs and baskets, wooden poles, no solid walls of stone"
    ),
    "aguadeiros": (
        "water baron style: sand-colored mud brick buildings with domes, big round cisterns, tall water towers, "
        "wells with windmills, copper and rusty pipes connecting buildings, small teal water pools"
    ),
    "sucateiros": (
        "scavenger mechanic style: shacks of rusty corrugated scrap metal sheets, old car and truck wrecks reused "
        "as buildings, cranes, smokestacks, tire piles, orange rust and dark oily metal"
    ),
    "legiao": (
        "militarist legion style: grey concrete bunkers and blocky buildings, barbed wire fences, sandbag walls, "
        "gun towers, dark grey and olive drab, red banners"
    ),
}

# Tipo: (descrição, lado do quadro). Mesmo tamanho dos ícones atuais.
TYPES = {
    "vilarejo-pequeno": ("tiny hamlet of exactly 3 small buildings, no wall", 64),
    "vilarejo-medio": ("small village of exactly 6 buildings around a central yard, no wall", 64),
    "vilarejo-grande": ("large village of exactly 9 buildings of different sizes, only a partial low fence", 80),
    "cidade": ("walled city: a wall around exactly 12 buildings packed inside, a market, one gate", 96),
    "forte-pequeno": ("small fort: a tall thick wall with exactly 2 buildings inside and a watchtower, one heavy gate", 80),
    "forte-medio": ("large fortress: very tall massive wall with corner towers, exactly 3 buildings inside and a central keep, one heavy gate", 96),
}


def generate(faction: str, kind: str, n: int) -> str:
    dest = os.path.join(OUT, faction, f"{kind}_{n}.png")
    if os.path.exists(dest):
        return f"{dest} já existe"
    desc, size = TYPES[kind]
    body = {
        "description": f"{desc}, {FACTIONS[faction]}, {BASE}",
        "image_size": {"width": size, "height": size},
        "view": "high top-down",
        "outline": "selective outline",
        "shading": "medium shading",
        "detail": "medium detail",
        "no_background": True,
        "seed": 5000 + n * 17 + list(TYPES).index(kind) * 101 + list(FACTIONS).index(faction) * 1009,
    }
    r = call("POST", "/create-image-pixflux", body)
    raw = r["image"]["base64"].split(",")[-1]
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "wb") as f:
        f.write(base64.b64decode(raw))
    return f"{dest} uso={r.get('usage')}"


if __name__ == "__main__":
    fs = list(FACTIONS) if sys.argv[1] == "todas" else [sys.argv[1]]
    ks = list(TYPES) if sys.argv[2] == "todos" else [sys.argv[2]]
    count = int(sys.argv[3])
    start = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    for f in fs:
        for k in ks:
            for n in range(start, start + count):
                try:
                    print(generate(f, k, n), flush=True)
                except Exception as e:  # noqa: BLE001
                    print(f"FALHOU {f} {k} {n}: {e}", flush=True)
