"""Moldes das armas nos ângulos em que o boneco as segura, e o redesenho deles no PixelLab.

O molde fixa a silhueta, o tamanho e o ponto da mão de cada arma; o PixelLab (edit-images-v2) só refina a textura.
As armas são 35% maiores que o real, para dar para distinguir uma da outra no boneco.

Uso: python3 tools/32_moldes_armas.py folha              desenha os moldes, sem gastar
     python3 tools/32_moldes_armas.py gerar [semente]    25 gerações: só com o ok de kaleu
"""
import base64
import importlib
import io
import json
import math
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw  # noqa: E402

from pixellab import call, wait_job  # noqa: E402

armas = importlib.import_module("30_armas")
DIR = os.path.join(armas.DIR, "moldes")
SIZE, CELL, COLS = 512, 56, 9
BODY = 62 / 175  # pontos da arte por cm do boneco
W, M, K, G, L, T = "#8a5228", "#5b5f63", "#2f3134", "#4a5238", "#8d9296", "#a08a5c"


def R(c, a, b, x, y):
    return c, [(a, b), (x, b), (x, y), (a, y)]


def P(c, *p):
    return c, list(p)


# comprimento, punho, apoio da outra mão e as peças vistas de lado, em cm (x da coronha ao cano, y para baixo, 0 = cano)
GUNS = {
    "akm": (88, 30, 58, [P(W, (0, 2), (24, 0), (24, 6), (0, 12)), R(M, 24, -3, 52, 5), R(W, 52, -2, 68, 4), R(K, 68, -1, 88, 1), P(K, (80, -5), (83, -5), (83, 0), (80, 0)), P(W, (28, 5), (33, 5), (30, 15), (25, 15)), P(L, (42, 5), (50, 5), (60, 21), (52, 25))]),
    "m16": (100, 32, 66, [P(K, (0, -3), (26, -2), (26, 4), (0, 11)), R(M, 26, -3, 55, 5), P(K, (33, -11), (52, -11), (50, -7), (35, -7)), R(K, 33, -10, 36, -3), R(K, 48, -10, 51, -3), P(K, (55, -4), (80, -3), (80, 3), (55, 5)), R(M, 80, -1, 100, 1), P(K, (79, -10), (83, -10), (85, 0), (78, 0)), P(K, (30, 5), (35, 5), (32, 15), (27, 15)), P(M, (46, 5), (53, 5), (55, 18), (48, 18))]),
    "fn-fal": (109, 34, 68, [P(K, (0, 0), (28, -2), (28, 4), (0, 13)), R(M, 28, -4, 60, 5), P(W, (60, -3), (84, -2), (84, 3), (60, 4)), R(K, 84, -1, 109, 1), P(K, (32, 5), (37, 5), (34, 15), (29, 15)), R(K, 48, 5, 56, 21)]),
    "mosin-nagant": (123, 38, 70, [P(W, (0, 3), (34, -1), (38, 5), (0, 14)), P(W, (34, -1), (110, -1), (110, 3), (34, 5)), R(L, 36, -3, 123, -1), P(L, (44, -1), (47, -1), (49, 8), (46, 8))]),
    "uzi": (60, 37, 48, [R(K, 0, 0, 3, 9), R(K, 0, 1, 24, 3), R(M, 24, -4, 52, 4), R(K, 52, -1, 60, 1), R(K, 34, 4, 40, 16), R(L, 35, 16, 39, 28)]),
    "fn-p90": (50, 17, 32, [P(G, (0, -5), (38, -5), (40, 2), (32, 11), (0, 11)), R(T, 4, -9, 36, -5), R(K, 38, -3, 50, 1), P("#c8a574", (14, 3), (20, 3), (20, 8), (14, 8))]),
    "mg-42": (122, 36, 66, [P(W, (0, -2), (26, -3), (26, 4), (0, 11)), R(M, 26, -5, 60, 6), R(L, 60, -4, 112, 3), *[R(K, x, -2, x + 4, 1) for x in range(64, 108, 9)], R(K, 112, -3, 122, 2), P(K, (34, 6), (39, 6), (36, 16), (31, 16)), P("#c9a13a", (46, 6), (54, 6), (58, 22), (50, 22)), P(K, (98, 3), (101, 3), (94, 24), (91, 24))]),
    "cano-serrado": (55, 14, 34, [P(W, (0, 8), (16, -2), (20, 4), (6, 16)), R(M, 18, -4, 26, 5), R(W, 26, 1, 40, 5), R(L, 26, -5, 55, 1)]),
}
# Para onde o cano aponta, em graus no chão: 0 = leste, 90 = sul. Na mão, a arma vai atravessada, para mostrar o lado.
CARRY = {"south": 40, "south-east": 25, "east": 0, "north-east": -30, "north": -30}
AIM = {"south": 45, "south-east": 25, "east": 0, "north-east": -45, "north": -45}
# Colunas da folha. De costas e no tiro de frente, os ângulos retos (-145, -105 e 75) escondiam a arma e ficaram sem uso.
ANGLES = [-145, -105, -45, -30, 0, 25, 40, 45, 75]
TEXT = (
    "Sprite sheet of eight different weapons for a post-apocalyptic desert game, one weapon per row, each repeated at nine angles. Rows from top: "
    "AKM with orange-brown wooden stock and curved steel magazine; black M16 with carry handle; FN FAL with black stock and wooden "
    "handguard; long Mosin-Nagant wooden rifle; compact black Uzi; green FN P90; MG 42 with perforated barrel; sawed-off double barrel "
    "shotgun. Redraw each one as crisp detailed pixel art with worn steel and wood, dark outline, light from the upper left, keeping "
    "exactly the same silhouette, size, angle and position of every object. No hands, no people, no text."
)


def rgb(h, k=1.0):
    return tuple(min(255, int(int(h[i:i + 2], 16) * k)) for i in (1, 3, 5)) + (255,)


def scale(id):
    return min(1.35 * BODY, 52 / GUNS[id][0])


def project(id, angle):
    """Leva um ponto da arma (x ao longo dela, y para baixo, t de espessura) para a tela, em pontos da arte."""
    k, a, mid = scale(id), math.radians(angle), GUNS[id][0] / 2
    return lambda x, y, t=0: (k * ((x - mid) * math.cos(a) - t * math.sin(a)),
                              k * ((x - mid) * math.sin(a) * 0.55 + t * math.cos(a) * 0.55 + (y - 3) * 0.86))


def mold(id, angle):
    z = 10
    big = Image.new("RGBA", (CELL * z, CELL * z))
    d, at = ImageDraw.Draw(big), project(id, angle)
    side = 1 if math.cos(math.radians(angle)) >= 0 else -1  # qual lado da arma olha para a câmera
    for t, light in ((-2.5, 1.25), (-1.2, 1.1), (0, 0.85), (1.2, 0.85), (2.5, 1)):
        for c, pts in GUNS[id][3]:
            d.polygon([tuple((v + CELL / 2) * z for v in at(x, y, t * side)) for x, y in pts], fill=rgb(c, light))
    out, px = Image.new("RGBA", (CELL, CELL)), big.load()
    for y in range(CELL):
        for x in range(CELL):
            seen = Counter(px[x * z + i, y * z + j] for i in range(1, z, 2) for j in range(1, z, 2))
            solid = [(n, q) for q, n in seen.items() if q[3]]
            if sum(n for n, _ in solid) >= 10:
                out.putpixel((x, y), max(solid)[1])
    line = out.copy()
    for y in range(1, CELL - 1):
        for x in range(1, CELL - 1):
            if not out.getpixel((x, y))[3] and any(out.getpixel((x + a, y + b))[3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                line.putpixel((x, y), (30, 20, 16, 255))
    return line


def cell(row, col):
    return 4 + col * CELL, 32 + row * CELL


def sheet():
    os.makedirs(DIR, exist_ok=True)
    img = Image.new("RGBA", (SIZE, SIZE))
    for r, id in enumerate(GUNS):
        for c, angle in enumerate(ANGLES):
            img.paste(mold(id, angle), cell(r, c))
    img.save(os.path.join(DIR, "folha-molde.png"))


def generate(seed):
    before = armas.icons.balance()
    raw = base64.b64encode(open(os.path.join(DIR, "folha-molde.png"), "rb").read()).decode()
    r = call("POST", "/edit-images-v2", {
        "method": "edit_with_text", "edit_images": [{"image": {"type": "base64", "base64": raw, "format": "png"}, "width": SIZE, "height": SIZE}],
        "image_size": {"width": SIZE, "height": SIZE}, "description": TEXT, "no_background": True, "seed": seed})
    print("job", r.get("background_job_id"), flush=True)
    done = wait_job(r["background_job_id"], every=5, limit=1200)
    got = (done.get("last_response") or {}).get("images") or []
    print("saldo", before, "->", armas.icons.balance(), flush=True)
    if not got:
        raise SystemExit(json.dumps(done)[:900])
    raw = base64.b64decode((got[0].get("base64") or got[0]["image"]["base64"]).split(",")[-1])
    if got[0].get("type") == "rgba_bytes":
        w = got[0].get("width", SIZE)
        img = Image.frombytes("RGBA", (w, len(raw) // 4 // w), raw)
    else:
        img = Image.open(io.BytesIO(raw)).convert("RGBA")
    img.save(os.path.join(DIR, f"folha-{seed}.png"))


if __name__ == "__main__":
    if sys.argv[1] == "folha":
        sheet()
    elif sys.argv[1] == "gerar":
        generate(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
