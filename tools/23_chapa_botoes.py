"""Chapa em pixel art para botões de qualquer tamanho, no estilo do menu inicial (21_botoes_pixel.py).

São duas partes, ampliadas 2x: a moldura, usada em nove pedaços que se repetem sem esticar, e o
miolo, que se repete atrás do texto. A moldura grande tem ferrugem e rebites nas pontas; a pequena
é só a quina da chapa, para sobrar lugar ao texto.
Uso: python3 tools/23_chapa_botoes.py
"""
import random
from PIL import Image

OUT = 'public/sprites/loja/'
INK = (18, 11, 8)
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


# Miolo.
W, H = 144, 48
lvl, rust, _ = fill(W, H, 7)
img = Image.new('RGB', (W, H))
for y in range(H):
    for x in range(W):
        img.putpixel((x, y), paint(lvl[y][x], rust[y][x]))
img.save(OUT + 'botao-miolo.png')


def frame(name, w, h, sx, seed, rivets):
    """`sx` é a largura das pontas; o meio da moldura se repete de lado a lado."""
    lvl, rust, rnd = fill(w, h, seed)
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    # Borda torta só na chapa grande: um amassado em cima e outro embaixo, em lugares diferentes.
    dent = lambda a, b: [1 if rivets and a <= k < b else 0 for k in range(w)]
    top, bot = dent(sx + 9, sx + 20), dent(sx + 27, sx + 41)

    def inside(x, y):
        return 0 <= x < w and top[x] <= y < h - bot[x] and min(x, w - 1 - x) + min(y, h - 1 - y) >= 2
    for y in range(h):
        for x in range(w):
            if not inside(x, y):
                continue
            v, r = lvl[y][x], rust[y][x]
            end = min(x, w - 1 - x)
            r += max(0, 1 - end / (sx * 0.95)) * 0.62 + rnd.uniform(-0.12, 0.12)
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
        for x, y in ((3, 3), (3, h - 5), (w - 5, 3), (w - 5, h - 5)):
            for a, b, c in ((0, 0, STEEL[5]), (1, 0, STEEL[4]), (0, 1, STEEL[4]), (1, 1, STEEL[2]), (2, 1, INK), (1, 2, INK), (2, 0, INK), (0, 2, INK)):
                if inside(x + a, y + b):
                    img.putpixel((x + a, y + b), (*c, 255))
    img.save(OUT + name)
    print(name, img.size)


frame('botao-grande.png', 84, 26, 14, 3, True)
frame('botao-pequeno.png', 34, 22, 5, 5, False)
