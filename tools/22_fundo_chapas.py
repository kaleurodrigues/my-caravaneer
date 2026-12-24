"""Fundo dos menus em pixel art: parede de chapas de aço remendadas, que se repete sem emenda.

Mesmo estilo dos botões do menu inicial (21_botoes_pixel.py), em tons baixos: passa texto por
cima, então o contraste entre os pontos é pequeno. A tela amplia 2x sem borrar.
Uso: python3 tools/22_fundo_chapas.py
"""
import random
from PIL import Image

OUT = 'public/sprites/loja/fundo.png'
W, H = 288, 224
STEEL = [(23, 19, 18), (30, 26, 24), (36, 31, 29), (42, 36, 33), (49, 43, 39), (59, 52, 46), (76, 67, 59)]
RUST = [(38, 26, 22), (49, 33, 27), (61, 41, 32), (75, 50, 38), (91, 61, 45)]
rnd = random.Random(1980)


def noise(cw, ch):
    """Ruído suave que dá a volta nas bordas, de 0 a 1."""
    gw, gh = W // cw, H // ch
    g = [[rnd.random() for _ in range(gw)] for _ in range(gh)]

    def at(x, y):
        fx, fy = x % W / cw, y % H / ch
        i, j = int(fx), int(fy)
        u, v = fx - i, fy - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        p = lambda a, b: g[b % gh][a % gw]
        return (p(i, j) * (1 - u) + p(i + 1, j) * u) * (1 - v) + (p(i, j + 1) * (1 - u) + p(i + 1, j + 1) * u) * v
    return at


big, mid, fine = noise(36, 28), noise(12, 8), noise(4, 4)
lvl = [[0.0] * W for _ in range(H)]
rust = [[0.0] * W for _ in range(H)]


def add(x, y, dv=0.0, dr=0.0):
    lvl[y % H][x % W] += dv
    rust[y % H][x % W] += dr


for y in range(H):
    for x in range(W):
        lvl[y][x] = 2.6 + (mid(x, y) - 0.5) * 1.5 + (fine(x, y) - 0.5) * 0.8 + rnd.choice([-0.3, 0, 0, 0, 0.3])
        rust[y][x] = big(x, y) * 0.55 + (mid(x, y) - 0.5) * 0.2 + rnd.uniform(-0.07, 0.07)

# Fileiras de chapas de larguras diferentes, desencontradas de uma fileira para a outra.
ROWS = [(0, 62, (74, 118, 96)), (62, 40, (132, 60, 96)), (102, 70, (88, 66, 134)), (172, 52, (110, 104, 74))]
rivets = []
for n, (y0, h, widths) in enumerate(ROWS):
    x0 = (0, 40, 14, 66)[n]
    for k, w in enumerate(widths):
        tone, stain = rnd.uniform(-0.55, 0.45), rnd.uniform(-0.1, 0.12)
        ribbed = (n, k) in ((0, 1), (2, 0), (3, 2))
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                edge = min(x - x0, x0 + w - 1 - x, y - y0, y0 + h - 1 - y)
                # Ferrugem nasce nas beiradas e mais embaixo da chapa.
                add(x, y, tone, stain + max(0, 1 - edge / 6) * 0.17 + max(0, (y - y0) / h - 0.6) * 0.22)
                if ribbed and 5 < edge:
                    add(x, y, (0.75, 0.3, 0, -0.5, -0.85, -0.3)[(x - x0) % 6])
        # Fenda entre as chapas: funda, com a quina de baixo e da direita clareada.
        for x in range(x0, x0 + w):
            add(x, y0, -3, 0.1)
            add(x, y0 + 1, 1.5 if rnd.random() < 0.8 else 0.4, -0.05)
            add(x, y0 + h - 1, -0.9)
        for y in range(y0, y0 + h):
            add(x0, y, -3, 0.1)
            add(x0 + 1, y, 1.2 if rnd.random() < 0.8 else 0.2, -0.05)
            add(x0 + w - 1, y, -0.9)
        step = rnd.choice([17, 21, 26])
        for x in range(x0 + 5, x0 + w - 5, step):
            rivets += [(x, y0 + 4), (x, y0 + h - 7)]
        x0 += w

# Remendos aparafusados por cima, tortos em relação às fileiras.
for x0, y0, w, h in ((52, 40, 38, 30), (196, 88, 46, 27), (118, 150, 32, 36), (250, 186, 44, 24)):
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            add(x, y, 0.45, -0.06)
    for x in range(x0, x0 + w):
        add(x, y0, 1.3); add(x + 1, y0 + h, -2.6, 0.12); add(x + 1, y0 + h + 1, -1)
    for y in range(y0, y0 + h):
        add(x0, y, 1.0); add(x0 + w, y + 1, -2.6, 0.12)
    rivets += [(x0 + 3, y0 + 3), (x0 + w - 5, y0 + 3), (x0 + 3, y0 + h - 5), (x0 + w - 5, y0 + h - 5)]

# Riscos e amassados.
for _ in range(80):
    x, y, d = rnd.randrange(W), rnd.randrange(H), rnd.choice([-1, 1])
    for k in range(rnd.randint(4, 15)):
        add(x + k, y + d * (k // rnd.choice([3, 4])), 1.0, -0.12)
for _ in range(26):
    x, y = rnd.randrange(W), rnd.randrange(H)
    for k in range(rnd.randint(3, 6)):
        add(x + k, y, -1.3); add(x + k, y + 1, 1.0)
# Ferrugem escorrendo de parte dos rebites.
for x, y in rivets:
    if rnd.random() < 0.45:
        n = rnd.randint(6, 17)
        for k in range(n):
            add(x + (k > n * 0.6), y + 2 + k, 0, 0.32 * (1 - k / n) + 0.06)
            add(x + 1, y + 2 + k, 0, 0.2 * (1 - k / n))

img = Image.new('RGB', (W, H))
px = img.load()
for y in range(H):
    for x in range(W):
        v, r = lvl[y][x], rust[y][x]
        c = STEEL[max(0, min(6, round(v)))]
        if r > 0.5 and v > 0.4:
            k = (r > 0.5) + (r > 0.6) + (r > 0.74) + (1 if v > 3.6 else -1 if v < 1.8 else 0)
            c = RUST[max(0, min(4, k))]
        px[x, y] = c
for x, y in rivets:
    for a, b, c in ((0, 0, STEEL[6]), (1, 0, STEEL[5]), (0, 1, STEEL[5]), (1, 1, STEEL[3]), (2, 0, STEEL[0]), (2, 1, STEEL[0]), (0, 2, STEEL[0]), (1, 2, STEEL[0]), (2, 2, STEEL[1])):
        px[(x + a) % W, (y + b) % H] = c
img.save(OUT)
print(OUT, img.size, len(img.getcolors()))
