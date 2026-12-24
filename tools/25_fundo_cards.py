"""Fundo dos cards (campos de equipamento, itens da carga e da loja): chapa velha, manchada e riscada.
Emenda nos quatro lados e aparece ampliada 2x. Fica escura e com pouco contraste, para o texto ler bem.
Uso: python3 tools/25_fundo_cards.py
"""
import math
import random
from PIL import Image

W, H = 192, 128
STEEL = [(25, 21, 20), (36, 31, 29), (47, 41, 38), (59, 52, 47), (72, 64, 58), (92, 82, 74)]
RUST = [(46, 31, 25), (60, 40, 31), (76, 50, 38), (96, 63, 46)]
rnd = random.Random(25)


def noise(cell):
    """Manchas suaves que emendam nas bordas."""
    gw, gh = W // cell, H // cell
    g = [[rnd.random() for _ in range(gw)] for _ in range(gh)]
    s = lambda t: t * t * (3 - 2 * t)

    def at(x, y):
        i, j = x / cell, y / cell
        a, b, u, v = int(i), int(j), s(i % 1), s(j % 1)
        p = lambda c, d: g[d % gh][c % gw]
        return (p(a, b) * (1 - u) + p(a + 1, b) * u) * (1 - v) + (p(a, b + 1) * (1 - u) + p(a + 1, b + 1) * u) * v
    return at


big, mid, fine, rusty, grain = noise(32), noise(16), noise(8), noise(16), noise(8)
lvl = [[1.5 + (big(x, y) - 0.5) * 2.4 + (mid(x, y) - 0.5) * 1.3 + (fine(x, y) - 0.5) * 0.7 + rnd.choice([-0.35, 0, 0, 0, 0.35])
        for x in range(W)] for y in range(H)]
rust = [[rusty(x, y) * 0.75 + grain(x, y) * 0.35 + rnd.uniform(-0.1, 0.1) for x in range(W)] for y in range(H)]
# Riscos compridos, quase todos na mesma direção, com a sombra embaixo.
for _ in range(60):
    x, y, n = rnd.randrange(W), rnd.randrange(H), rnd.randint(6, 34)
    slope, d = rnd.choice([-0.5, -0.35, -0.25, 0, 0.3]), rnd.choice([1.3, 0.9, -0.9])
    for k in range(n):
        yy = int(y + k * slope)
        lvl[yy % H][(x + k) % W] += d
        lvl[(yy + 1) % H][(x + k) % W] -= abs(d) * 0.4
# Marcas de batida.
for _ in range(16):
    x, y, r = rnd.randrange(W), rnd.randrange(H), rnd.randint(2, 4)
    for b in range(-r, r + 1):
        for a in range(-r, r + 1):
            q = math.hypot(a, b)
            if q <= r:
                lvl[(y + b) % H][(x + a) % W] += -0.8 if a + b < 0 else 0.7
img = Image.new('RGB', (W, H))
for y in range(H):
    for x in range(W):
        v, r = lvl[y][x], rust[y][x]
        if r > 0.72:
            c = RUST[max(0, min(3, int((r - 0.72) * 11 + (v - 1) * 0.7)))]
        else:
            c = STEEL[max(0, min(5, round(v)))]
        img.putpixel((x, y), c)
img.save('public/sprites/loja/card.png')
