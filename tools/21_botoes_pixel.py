"""Botões do menu inicial em pixel art: quatro chapas de aço remendadas, cada uma de um jeito.

Cada chapa tem borda amassada, emendas soldadas, rebites, riscos e ferrugem que escorre.
O meio fica mais escuro e calmo, para o texto ser lido. A tela amplia 3x sem borrar.
Uso: python3 tools/21_botoes_pixel.py
"""
import random
from PIL import Image

OUT = 'public/sprites/menu/botao-%d.png'
W, H = 112, 20
INK = (18, 11, 8)
# Aço do mais escuro ao mais claro, e ferrugem da funda à viva. A ferrugem usa os tons medidos
# na moldura dos painéis (sprites/loja/painel.png), para não ficar laranja perto do resto do jogo.
STEEL = [(33, 29, 28), (44, 39, 37), (56, 50, 47), (70, 63, 58), (92, 84, 76), (128, 118, 104)]
RUST = [(52, 35, 28), (76, 51, 40), (98, 64, 48), (120, 78, 54), (142, 97, 64)]


def noise(rnd, cw, ch):
    """Ruído em blocos com passagem suave entre eles, de 0 a 1."""
    gw, gh = W // cw + 2, H // ch + 2
    g = [[rnd.random() for _ in range(gw)] for _ in range(gh)]

    def at(x, y):
        fx, fy = x / cw, y / ch
        i, j = int(fx), int(fy)
        u, v = fx - i, fy - j
        a = g[j][i] * (1 - u) + g[j][i + 1] * u
        b = g[j + 1][i] * (1 - u) + g[j + 1][i + 1] * u
        return a * (1 - v) + b * v
    return at


def plate(seed, seams, patch):
    rnd = random.Random(seed)
    # Contorno torto: cada trecho da borda entra 0 ou 1 ponto, e os cantos são quebrados.
    def edge(n):
        out, v = [], 0
        while len(out) < n:
            v = rnd.choice([0, 0, 0, 1])
            out += [v] * rnd.randint(4, 13)
        return out[:n]
    top, bot, lef, rig = edge(W), edge(W), edge(H), edge(H)
    cut = [rnd.randint(1, 3) for _ in range(4)]

    def inside(x, y):
        if not (lef[y % H] <= x < W - rig[y % H] and 0 <= y < H and top[x % W] <= y < H - bot[x % W]):
            return False
        dx, dy = min(x, W - 1 - x), min(y, H - 1 - y)
        return dx + dy >= cut[(x > W // 2) + 2 * (y > H // 2)]

    big, mid = noise(rnd, 17, 7), noise(rnd, 6, 4)
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px = img.load()
    lvl = {}
    rust = {}
    for y in range(H):
        for x in range(W):
            if not inside(x, y):
                continue
            # Tom do aço: manchas largas, com o alto um pouco mais claro.
            v = 1.0 + (mid(x, y) - 0.5) * 1.5 + (0.5 - y / H) * 1.1
            v += rnd.choice([-0.35, 0, 0, 0.35])
            lvl[x, y] = v
            side = max(0, abs(x - W / 2) / (W / 2) - 0.45) * 0.75
            rim = max(0, 1 - min(x, W - 1 - x, y, H - 1 - y) / 4) * 0.24
            rust[x, y] = big(x, y) * 0.62 + side + rim + rnd.uniform(-0.09, 0.09)

    def add(x, y, dv=0, dr=0):
        if (x, y) in lvl:
            lvl[x, y] += dv
            rust[x, y] += dr

    # Remendo: uma chapa menor aparafusada por cima.
    if patch:
        x0, x1, y0, y1 = patch
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                add(x, y, 0.55, -0.12)
        for x in range(x0, x1 + 1):
            add(x, y0, 1.2); add(x, y1 + 1, -2.5, 0.1)
        for y in range(y0, y1 + 1):
            add(x0, y, 0.8); add(x1 + 1, y, -2.5, 0.1)
    # Emendas: fenda escura, com pontos de solda claros ao lado.
    for s in seams:
        for y in range(1, H - 1):
            add(s, y, -3, 0.12)
            add(s + 1, y, 1.3 if y % 3 else 2.2)
    # Riscos curtos e claros, tortos.
    for _ in range(9):
        x, y = rnd.randrange(6, W - 14), rnd.randrange(3, H - 3)
        for k in range(rnd.randint(3, 9)):
            add(x + k, y + (k // 3) * rnd.choice([0, 1]), 1.3, -0.15)
    # Amassados: meia-lua escura com o brilho embaixo.
    for _ in range(4):
        x, y = rnd.randrange(8, W - 10), rnd.randrange(4, H - 5)
        for k in range(4):
            add(x + k, y, -1.3)
            add(x + k, y + 1, 1.0)

    rivets = [(4, 4), (4, H - 6), (W - 6, 4), (W - 6, H - 6)]
    if patch:
        rivets += [(patch[0] + 2, patch[2] + 2), (patch[1] - 3, patch[2] + 2)]
    # Ferrugem que escorre dos rebites e das emendas.
    for x, y in rivets + [(s, rnd.randrange(3, 9)) for s in seams]:
        for k in range(rnd.randint(4, 9)):
            add(x + (k % 5 == 4), y + 2 + k, 0, 0.34 - k * 0.03)

    for (x, y), v in lvl.items():
        r = rust[x, y]
        # O miolo do botão fica limpo: é onde passa o texto.
        if abs(x - W / 2) < 32 and 4 <= y < H - 4:
            r -= 0.16
        c = STEEL[max(0, min(5, round(v)))]
        if r > 0.52:
            k = 1 + (r > 0.62) + (r > 0.74) + (r > 0.9)
            k += 1 if v > 2 else -1 if v < 0.3 else 0
            c = RUST[max(0, min(4, k))]
        # Luz na quina de cima e sombra na de baixo.
        if not inside(x, y - 2) and inside(x, y - 1):
            c = RUST[4] if r > 0.6 else STEEL[5] if rnd.random() < 0.75 else STEEL[4]
        if not inside(x, y + 2) and inside(x, y + 1):
            c = RUST[0] if r > 0.55 else STEEL[0]
        if not all(inside(x + a, y + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            c = INK
        px[x, y] = (*c, 255)
    for x, y in rivets:
        for a, b, c in ((0, 0, STEEL[5]), (1, 0, STEEL[4]), (0, 1, STEEL[4]), (1, 1, STEEL[2]), (2, 1, INK), (1, 2, INK), (2, 2, INK), (0, 2, INK), (2, 0, INK)):
            if (x + a, y + b) in lvl:
                px[x + a, y + b] = (*c, 255)
    return img


for n, args in enumerate([
    (11, (23,), (86, 104, 2, 12)),
    (25, (84,), (7, 22, 5, 16)),
    (37, (17, 95), None),
    (52, (91,), (9, 27, 2, 11)),
], 1):
    plate(*args).save(OUT % n)
    print(OUT % n)
