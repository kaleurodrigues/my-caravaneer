"""Chapa em pixel art para botões de qualquer tamanho, no estilo do menu inicial (21_botoes_pixel.py).

São duas partes, ampliadas 2x: a moldura, usada em nove pedaços que se repetem sem esticar, e o
miolo, que se repete atrás do texto. A moldura grande tem ferrugem e rebites nas pontas; a pequena
é só a quina da chapa, para sobrar lugar ao texto. Cada moldura tem VERSIONS versões, com ferrugem,
amassados e parafusos diferentes (apertados, enferrujados ou faltando); o miolo é uma folha grande e
cada versão mostra um pedaço dela. Quem escolhe a versão de cada botão é src/ui/plates.ts.
Uso: python3 tools/23_chapa_botoes.py
"""
import math
import random
from PIL import Image

OUT = 'public/sprites/loja/'
INK = (18, 11, 8)
VERSIONS = 8  # o mesmo número de src/ui/plates.ts
STEEL = [(33, 29, 28), (44, 39, 37), (54, 48, 45), (66, 59, 54), (86, 78, 70), (116, 106, 94)]
RUST = [(52, 35, 28), (76, 51, 40), (98, 64, 48), (120, 78, 54), (142, 97, 64)]


def paint(v, r):
    if r > 0.5:
        k = 1 + (r > 0.64) + (r > 0.82) + (1 if v > 2.6 else -1 if v < 1 else 0)
        return RUST[max(0, min(4, k))]
    return STEEL[max(0, min(5, round(v)))]


def fill(w, h, seed):
    rnd = random.Random(seed)
    lvl = [[2.35 + rnd.choice([-0.4, 0, 0, 0, 0.4]) for _ in range(w)] for _ in range(h)]
    rust = [[rnd.uniform(0, 0.2) for _ in range(w)] for _ in range(h)]
    for _ in range(w * h // 90):
        x, y, n, d = rnd.randrange(w), rnd.randrange(h), rnd.randint(4, 12), rnd.choice([-0.6, 0.6, 0.5])
        for k in range(n):
            for t in range(rnd.randint(1, 3)):
                lvl[(y + t) % h][(x + k) % w] += d * 0.7
    for _ in range(w * h // 420):
        x, y = rnd.randrange(w), rnd.randrange(h)
        for k in range(rnd.randint(3, 8)):
            lvl[y][(x + k) % w] += 1.2
    for _ in range(w * h // 700):
        x, y, s = rnd.randrange(w), rnd.randrange(h), rnd.uniform(1.5, 3)
        for b in range(-3, 4):
            for a in range(-5, 6):
                rust[(y + b) % h][(x + a) % w] += max(0, 1 - ((a / 1.7) ** 2 + b * b) ** 0.5 / s) * 0.6
    return lvl, rust, rnd


# Miolo: folha grande, com manchas de ferrugem espalhadas, escorridos e riscos compridos.
W, H = 288, 96
lvl, rust, rnd = fill(W, H, 7)
for _ in range(52):
    x, y = rnd.randrange(W), rnd.randrange(H)
    # Cada mancha é um punhado de pingos vizinhos, para a beirada sair irregular.
    for _ in range(rnd.randint(4, 11)):
        cx, cy, s = x + rnd.gauss(0, 7), y + rnd.gauss(0, 3), rnd.uniform(1.5, 4)
        for b in range(-5, 6):
            for a in range(-7, 8):
                d = math.hypot((a + int(cx) - cx) / 1.5, b + int(cy) - cy)
                rust[(int(cy) + b) % H][(int(cx) + a) % W] += max(0, 1 - d / s) * rnd.uniform(0.2, 0.7)
    for _ in range(rnd.randint(0, 2)):
        dx = int(x + rnd.gauss(0, 6))
        for k in range(rnd.randint(4, 10)):
            rust[(y + k) % H][dx % W] += rnd.uniform(0.2, 0.5)
# O miolo fica no marrom escuro: os tons vivos são só das pontas.
rust = [[min(v, 0.95) for v in row] for row in rust]
for _ in range(40):
    x, y, n = rnd.randrange(W), rnd.randrange(H), rnd.randint(8, 26)
    slope, d = rnd.choice([-0.4, -0.25, 0, 0.2, 0.35]), rnd.choice([1.6, 1.2, -1.2])
    for k in range(n):
        yy = int(y + k * slope)
        lvl[yy % H][(x + k) % W] += d
        lvl[(yy + 1) % H][(x + k) % W] -= abs(d) * 0.4
img = Image.new('RGB', (W, H))
for y in range(H):
    for x in range(W):
        img.putpixel((x, y), paint(lvl[y][x], rust[y][x]))
img.save(OUT + 'chapa-miolo.png')


def screw(img, x, y, kind, rnd, inside):
    """Parafuso de 3 x 3 com fenda; `kind`: novo, enferrujado ou faltando (só o furo, escorrendo)."""
    def put(a, b, c):
        if inside(x + a, y + b):
            img.putpixel((x + a, y + b), (*c, 255))
    if kind == 'faltando':
        for b in range(2):
            for a in range(2):
                put(a, b, (8, 5, 4))
        for a, b in ((2, 0), (2, 1), (0, 2), (1, 2)):
            put(a, b, RUST[2])
        put(0, 3, RUST[1])
        return
    hi, mid, lo = (STEEL[5], STEEL[4], STEEL[3]) if kind == 'novo' else (RUST[4], RUST[3], RUST[2])
    face = [[hi, hi, mid], [hi, mid, lo], [mid, lo, lo]]
    slot = rnd.choice([((0, 1), (1, 1), (2, 1)), ((1, 0), (1, 1), (1, 2)), ((0, 0), (1, 1), (2, 2)), ((2, 0), (1, 1), (0, 2))])
    for b in range(3):
        for a in range(3):
            put(a, b, INK if (a, b) in slot else face[b][a])
    for a, b in ((3, 1), (3, 2), (1, 3), (2, 3)):
        put(a, b, INK)


def frame(name, w, h, sx, seed, rivets):
    """`sx` é a largura das pontas; o meio da moldura se repete de lado a lado."""
    lvl, rust, rnd = fill(w, h, seed)
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    # Borda torta só na chapa grande: um amassado em cima e outro embaixo, em lugares diferentes.
    def dent():
        a = rnd.randint(sx + 4, w - sx - 18)
        n = rnd.randint(6, 13)
        return [1 if rivets and a <= k < a + n else 0 for k in range(w)]
    top, bot = dent(), dent()
    # Ferrugem de cada canto: uns quase limpos, outros bem comidos.
    corner = [[rnd.choice([0.1, 0.3, 0.5, 0.75]) for _ in range(2)] for _ in range(2)]

    def inside(x, y):
        return 0 <= x < w and top[x] <= y < h - bot[x] and min(x, w - 1 - x) + min(y, h - 1 - y) >= 2
    for y in range(h):
        for x in range(w):
            if not inside(x, y):
                continue
            v, r = lvl[y][x], rust[y][x]
            right, low = x >= w / 2, y >= h / 2
            dist = math.hypot(min(x, w - 1 - x), min(y, h - 1 - y) * 0.8)
            r += max(0, 1 - dist / (sx * 1.1)) * corner[low][right] * 1.3 + rnd.uniform(-0.12, 0.12)
            c = paint(v, r)
            # Filete em volta, claro em cima e escuro embaixo: separa o botão da parede de chapas.
            if not inside(x - 2, y) or not inside(x + 2, y):
                c = RUST[3] if rnd.random() < 0.75 else RUST[2]
            if not inside(x, y - 2):
                c = RUST[4] if rnd.random() < 0.6 else STEEL[5]
            if not inside(x, y + 2):
                c = RUST[1] if rnd.random() < 0.7 else RUST[2]
            if not all(inside(x + a, y + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                c = INK
            img.putpixel((x, y), (*c, 255))
    if rivets:
        kinds = [rnd.choice(['novo', 'novo', 'novo', 'enferrujado', 'enferrujado', 'faltando']) for _ in range(4)]
        for (x, y), kind in zip(((3, 3), (3, h - 6), (w - 6, 3), (w - 6, h - 6)), kinds):
            screw(img, x, y, kind, rnd, inside)
    img.save(OUT + name)


for n in range(1, VERSIONS + 1):
    frame(f'chapa-grande-{n}.png', 84, 28, 14, 100 + n, True)
    frame(f'chapa-pequena-{n}.png', 34, 22, 5, 200 + n, False)
