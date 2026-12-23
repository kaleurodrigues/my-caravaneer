"""Desenha as miniaturas das localidades por código (sem PixelLab), no estilo do acampamento.

A localidade aparece inteira numa tela, vista de longe. Usa os voxels de 09_acampamento.py. Cada
facção tem quatro casas (dois modelos em dois tamanhos), a banca do mercado e a muralha da cidade,
feita em duas metades: a de trás e a da frente das casas. Os fortes têm peças próprias: muralha
quadrada mais alta e grossa, torre central e quartéis. Uma casa do chão mede 32 voxels de lado.

Uso: python3 tools/13_cidades.py
Saída: public/sprites/cidades/<objeto>.png, <objeto>-sombra.png, manifest.json e pino-<lugar>.png.
"""
import importlib.util
import json
import math
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("acampamento", os.path.join(HERE, "09_acampamento.py"))
iso = importlib.util.module_from_spec(spec)
spec.loader.exec_module(iso)
iso.OUT = os.path.join(HERE, "..", "public", "sprites", "cidades")
rnd = iso.rnd

# Escala das miniaturas; HOUSE muda para fazer as casas menores.
HOUSE, STALL, WELL, PALM = 0.46, 0.5, 0.42, 0.42


class Mini(iso.Model):
    """Modelo em outra escala: recebe as medidas grandes e desenha com voxels de 1 pixel."""

    def __init__(self, s):
        super().__init__()
        self.s = s

    def span(self, a, size):
        lo = math.floor(a * self.s + 1e-6)
        return lo, max(lo + 1, math.floor((a + size) * self.s + 1e-6))

    def mid(self, c):
        return round((c + 0.5) * self.s - 0.5)

    def put(self, x, y, z, m):
        self.box(x, y, z, 1, 1, 1, m)

    def box(self, x0, y0, z0, w, d, h, m):
        (ax, bx), (ay, by), (az, bz) = self.span(x0, w), self.span(y0, d), self.span(z0, h)
        # Blocos grandes são ocos: só a casca aparece.
        hollow = min(bx - ax, by - ay, bz - az) > 14
        for x in range(ax, bx):
            for y in range(ay, by):
                edge = not hollow or x - ax < 4 or bx - x <= 4 or y - ay < 4 or by - y <= 4
                for z in range(max(0, az), bz) if edge else (*range(max(0, az), az + 4), *range(bz - 4, bz)):
                    self.v[(x, y, z)] = m

    def fine(self, draw):
        """Usa os métodos da base, em voxels de verdade."""
        small = iso.Model()
        small.v = self.v
        draw(small)

    def cyl(self, cx, cy, z0, r, h, m, bulge=0.0):
        a, b = self.span(z0, h)
        self.fine(lambda k: k.cyl(self.mid(cx), self.mid(cy), a, r * self.s, b - a, m, bulge * self.s))

    def ell(self, cx, cy, cz, rx, ry, rz, m):
        self.fine(lambda k: k.ell(self.mid(cx), self.mid(cy), self.mid(cz), rx * self.s, ry * self.s, rz * self.s, m))

    def rod(self, a, b, r, m):
        p, q = ([(c + 0.5) * self.s - 0.5 for c in e] for e in (a, b))
        self.fine(lambda k: k.rod(p, q, max(0.6, r * self.s * 0.85), m))

    def layers(self, h):
        """Alturas de 0 a h, uma por fileira de voxels."""
        n = round(h * self.s)
        return [i / self.s for i in range(n)]

EXTRA = {
    "barro": ["dcae76", "c08a54", "95643a", "6b4428", "2f1c14"],
    "arenito": ["e6c893", "caa56c", "9f7c4c", "745735", "35261a"],
    "caiado": ["f6ead0", "dccbaa", "ac9676", "7c6950", "38291f"],
    "concreto": ["9b988f", "7b7871", "57554f", "3e3c38", "1c1a18"],
    "zinco": ["b9a99a", "93806f", "6a584b", "4b3d34", "231a16"],
    "azul": ["7ea6b4", "557f90", "3a5b6b", "29424f", "17252d"],
}
for k, v in EXTRA.items():
    iso.RAMPS[k] = [tuple(int(h[i : i + 2], 16) for i in (0, 2, 4)) for h in v]

base_pattern = iso.pattern


def pattern(m, x, y, z):
    if m in ("arenito", "concreto"):  # blocos assentados em fiadas
        row = z // 5
        joint = z % 5 == 0 or (x + y + row * 6) % 11 == 0
        return (0.55 if joint else 0) + (rnd((x + y + row * 6) // 11, row, x // 40, 3) - 0.5) * 0.4
    if m in ("barro", "caiado"):  # reboco com manchas
        return (0.3 if rnd(x // 5, y // 5, z // 4, 5) > 0.88 else 0) + (0.25 if z < 2 else 0)
    if m == "zinco":  # chapa ondulada
        return 0.45 if (x + y) % 4 == 0 else 0
    return base_pattern(m, x, y, z)


iso.pattern = pattern


# --- Peças ---


def walls(m, W, D, H, mat, parapet=5, x=0, y=0, z=0):
    """Casa de teto reto com mureta em volta, centrada em (x, y)."""
    m.box(x - W, y - D, z, 2 * W, 2 * D, H, mat)
    m.box(x - W, y - D, z + H, 2 * W, 3, parapet, mat)
    m.box(x - W, y - D, z + H, 3, 2 * D, parapet, mat)
    m.box(x - W, y + D - 3, z + H, 2 * W, 3, parapet, mat)
    m.box(x + W - 3, y - D, z + H, 3, 2 * D, parapet, mat)


def door(m, x, y, w=12, h=26, frame="madeira2", z=0, leaf="escuro"):
    """Porta na face da frente (y é a última fileira da parede)."""
    m.box(x - w // 2 - 2, y, z, w + 4, 2, h + 2, frame)
    m.box(x - w // 2, y + 1, z, w, 1, h, leaf)


def window(m, x, y, z, side="y", s=8, frame="madeira2"):
    if side == "y":
        m.box(x - s // 2 - 1, y, z - 1, s + 2, 2, s + 2, frame)
        m.box(x - s // 2, y + 1, z, s, 1, s, "escuro")
    else:
        m.box(x, y - s // 2 - 1, z - 1, 2, s + 2, s + 2, frame)
        m.box(x + 1, y - s // 2, z, 1, s, s, "escuro")


def awning(m, x0, x1, y0, depth, z, colors, posts=True):
    """Toldo listrado que desce para a frente."""
    for x in range(x0, x1):
        for y in range(y0, y0 + depth):
            m.box(x, y, z - (y - y0) / 3, 1, 1, 2, colors[((x - x0) // 7) % 2])
        m.box(x, y0 + depth - 1, z - depth / 3 - 3, 1, 1, 4, colors[((x - x0) // 7) % 2])
    if posts:
        for x in (x0 + 1, x1 - 2):
            m.rod((x, y0 + depth - 2, 0), (x, y0 + depth - 2, z - depth / 3), 1.2, "madeira2")


def dome(m, x, y, z, r, mat, tip="metal"):
    m.ell(x, y, z, r, r, r / 1.15, mat)
    m.rod((x, y, z + r - 4), (x, y, z + r + 5), 0.9, tip)


def flag(m, x, y, z0, h, mat):
    m.rod((x, y, z0), (x, y, z0 + h), 1.0, "madeira2")
    for i in range(16):
        for z in range(z0 + h - 13 + i // 5, z0 + h - 1 - i // 5):
            m.put(x + 1 + i, y + round(math.sin(i / 3)), z, mat)


# --- Casas ---


def nomades_0():
    """Casa de barro com telhado de lona em pirâmide e toldo listrado."""
    m = Mini(HOUSE)
    m.box(-26, -26, 0, 52, 46, 32, "barro")
    for z in m.layers(26):
        k = 31 * (1 - z / 26) ** 1.15
        m.box(-k, -k - 3, 32 + z, 2 * k, 2 * k, 1 / m.s, "lona" if z % 9 > 0.8 else "lona2")
    m.rod((0, -3, 54), (0, -3, 66), 1.1, "madeira2")
    door(m, -10, 19)
    window(m, 26, -4, 13, "x")
    awning(m, -24, 24, 20, 14, 33, ("vermelho", "lona"))
    return m


def nomades_1():
    """Tenda redonda de lona, com a porta aberta."""
    m = Mini(HOUSE)
    m.cyl(0, 0, 0, 27, 24, "lona")
    m.cyl(0, 0, 18, 27.6, 4, "vermelho")
    for z in m.layers(27):
        m.cyl(0, 0, 24 + z, 30 * (1 - z / 27) ** 1.1 + 1, 1 / m.s, "lona" if z % 9 > 0.8 else "lona2")
    m.rod((0, 0, 48), (0, 0, 60), 1.1, "madeira2")
    for x in range(-8, 9):
        h = 21 - abs(x) // 3
        y = math.sqrt(27 * 27 - x * x)
        m.box(x, y - 1, 0, 1, 3, h, "escuro" if abs(x) < 7 else "madeira2")
    for i, a in enumerate((20, 160, 200, 250, 320)):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        m.rod((c * 28, s * 28, 22), (c * 37, s * 37, 0), 0.6, "palha")
    m.sack(27, 22, 0, "lona2", 0.5)
    return m


def aguadeiros_0():
    """Casa de arenito com cúpula e porta azul."""
    m = Mini(HOUSE)
    walls(m, 27, 25, 36, "arenito")
    dome(m, 0, 0, 37, 20, "arenito", "agua")
    m.box(-28, -26, 30, 56, 52, 3, "azul")
    door(m, 0, 24, frame="arenito", leaf="azul")
    window(m, -17, 24, 14, frame="azul", s=6)
    window(m, 17, 24, 14, frame="azul", s=6)
    window(m, 26, 0, 14, "x", frame="azul")
    return m


def aguadeiros_1():
    """Casa baixa com a cisterna no alto."""
    m = Mini(HOUSE)
    walls(m, 28, 25, 28, "arenito")
    m.cyl(9, -5, 28, 14, 24, "arenito")
    m.cyl(9, -5, 34, 14.8, 3, "azul")
    m.cyl(9, -5, 46, 14.8, 3, "azul")
    m.cyl(9, -5, 52, 12, 1, "agua")
    m.rod((-6, 26, 0), (-6, 26, 32), 1.6, "azul")  # cano que desce da cisterna
    door(m, -16, 24, h=22, frame="arenito", leaf="azul")
    window(m, 10, 24, 11, frame="azul")
    window(m, 27, 2, 11, "x", frame="azul")
    return m


def xerifes_0():
    """Casa caiada de frente alta com varanda de madeira."""
    m = Mini(HOUSE)
    walls(m, 27, 24, 34, "caiado")
    m.box(-29, 20, 0, 58, 5, 48, "caiado")
    m.box(-30, 19, 46, 60, 7, 3, "madeira2")
    m.box(-18, 25, 36, 36, 1, 8, "madeira")
    door(m, 0, 24)
    window(m, -18, 24, 12)
    window(m, 18, 24, 12)
    window(m, 26, -4, 12, "x")
    m.box(-29, 25, 28, 58, 14, 2, "madeira")
    m.box(-29, 25, 0, 58, 14, 2, "madeira")
    for x in (-28, -10, 9, 27):
        m.rod((x, 37, 2), (x, 37, 28), 1.3, "madeira2")
    return m


def xerifes_1():
    """Casa caiada de dois andares."""
    m = Mini(HOUSE)
    walls(m, 28, 24, 30, "caiado")
    walls(m, 17, 20, 28, "caiado", x=-10, y=-3, z=30)
    m.box(-29, -25, 27, 58, 50, 2, "madeira2")
    door(m, -8, 23)
    window(m, 14, 23, 12, frame="azul")
    window(m, 27, 0, 12, "x", frame="azul")
    window(m, -10, 16, 42, frame="azul")
    window(m, 6, -4, 42, "x", frame="azul")
    awning(m, -26, 26, 24, 11, 28, ("azul", "caiado"), posts=False)
    return m


def sucateiros_0():
    """Galpão de chapa com telhado de ferrugem e chaminé."""
    m = Mini(HOUSE)
    m.box(-28, -24, 0, 56, 46, 30, "zinco")
    for y in range(-28, 27):
        z = 30 + 20 * (1 - abs(y + 1) / 27)
        m.box(-31, y, max(26, z - 4), 62, 1, 4, "ferrugem")
        if abs(y + 1) < 23:
            m.box(-28, y, 28, 56, 1, max(0, z - 30), "zinco")
    m.cyl(-16, -12, 30, 5, 46, "metal2")
    m.cyl(-16, -12, 74, 6, 3, "ferrugem")
    m.box(-12, 22, 0, 26, 1, 25, "escuro")
    m.box(-14, 22, 24, 30, 2, 3, "metal2")
    m.box(14, 22, 0, 12, 2, 24, "ferrugem")
    window(m, 27, 0, 12, "x", frame="metal2")
    m.barrel(36, 14, m="ferrugem")
    m.barrel(37, -2, m="metal")
    return m


def sucateiros_1():
    """Barracão de meia-cana, feito de um tanque cortado."""
    m = Mini(HOUSE)
    for x in range(-30, 31):
        rib = x % 12 == 0
        r = 26 if rib else 25
        n = round(r * m.s)
        for i in range(-n, n + 1):
            y = i / m.s
            m.box(x, y, 0, 1, 1 / m.s, math.sqrt(max(0, r * r - y * y)) * 1.45 + 0.5, "metal2" if rib else "ferrugem")
    m.box(28, -11, 0, 4, 22, 24, "zinco")
    m.box(31, -8, 0, 2, 16, 21, "escuro")
    m.cyl(-14, 0, 32, 4, 22, "metal2")
    m.box(-22, 26, 0, 14, 10, 12, "zinco")
    m.box(-4, 27, 0, 10, 10, 9, "metal2")
    for a in range(0, 360, 4):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        m.rod((16 + c * 9, 29, 10 + s * 9), (16 + c * 9, 31, 10 + s * 9), 1.5, "cinza")
    return m


def legiao_0():
    """Bloco de concreto com ameias e estandarte vermelho."""
    m = Mini(HOUSE)
    m.box(-27, -25, 0, 54, 50, 40, "concreto")
    for i in range(-27, 27):
        if (i + 27) % 12 < 7:
            for y in (-25, 22):
                m.box(i, y, 40, 1, 3, 6, "concreto")
    for i in range(-25, 25):
        if (i + 25) % 12 < 7:
            for x in (-27, 24):
                m.box(x, i, 40, 3, 1, 6, "concreto")
    door(m, -8, 24, w=14, frame="metal2")
    m.box(9, 25, 12, 11, 1, 24, "vermelho")
    m.box(12, 26, 22, 5, 1, 5, "caiado")
    for y in (-14, 0, 13):
        window(m, 26, y, 22, "x", s=5, frame="metal2")
    return m


def legiao_1():
    """Casamata baixa com vigia em cima."""
    m = Mini(HOUSE)
    walls(m, 28, 26, 26, "concreto", 4)
    walls(m, 14, 13, 30, "concreto", 5, x=-8, y=-8, z=26)
    m.box(-22, 5, 44, 28, 1, 4, "escuro")
    m.box(6, -20, 44, 1, 24, 4, "escuro")
    door(m, 8, 25, w=14, h=20, frame="metal2")
    m.box(-22, 26, 10, 16, 1, 4, "escuro")
    window(m, 27, 2, 12, "x", s=5, frame="metal2")
    flag(m, -16, -16, 56, 30, "vermelho")
    for i, (x, z) in enumerate(((-24, 0), (-14, 0), (-19, 5))):
        m.ell(x, 34, z + 3, 6, 4, 3.4, "lona2")
    return m


# --- Mercado, muros e torres ---

STRIPES = {
    "nomades": ("vermelho", "lona"),
    "aguadeiros": ("azul", "lona"),
    "xerifes": ("verde", "caiado"),
    "sucateiros": ("ferrugem", "zinco"),
    "legiao": ("vermelho", "concreto"),
}
STONE = {"nomades": "barro", "aguadeiros": "arenito", "xerifes": "caiado", "sucateiros": "zinco", "legiao": "concreto"}


def market(f):
    """Duas bancas cobertas por um toldo largo, com caixas, sacos e barris em volta."""
    m = Mini(STALL)
    a, b = STRIPES[f]
    for x in range(-46, 47):
        for y in range(-26, 14):
            z = 58 - abs(y + 6) / 2 - 3 * math.sin((x + 46) / 92 * math.pi)
            m.box(x, y, z, 1, 1, 2, a if ((x + 46) // 9) % 2 else b)
        m.box(x, 13, 43 + ((x + 46) // 4) % 2, 1, 1, 5, a if ((x + 46) // 9) % 2 else b)
    for x in (-44, 0, 43):
        m.rod((x, -24, 0), (x, -24, 48), 1.5, "madeira2")
        m.rod((x, 12, 0), (x, 12, 47), 1.5, "madeira2")
    # Balcões, com o que está à venda em cima.
    for x0 in (-40, 6):
        m.box(x0, -2, 14, 35, 13, 3, "madeira")
        m.box(x0 + 1, -1, 0, 33, 11, 14, "madeira2")
    goods = ("vermelho", "palha", "planta", "ferrugem", "agua", "lona")
    for i in range(6):
        x = -37 + i * 6 if i < 3 else 10 + (i - 3) * 11
        m.box(x, 1, 17, 5 if i < 3 else 9, 8, 3, "madeira")
        m.ell(x + (2 if i < 3 else 4), 5, 20, 2.6 if i < 3 else 4, 3.4, 2.6, goods[i])
    for i, c in enumerate(("couro", "papel", "azul")):
        m.box(-17, 1, 17 + i * 3, 10, 8, 3, c)
    # Prateleira do fundo.
    m.box(-42, -22, 0, 84, 7, 4, "madeira2")
    m.crate(-38, -23, 0, 18, 14, 16)
    m.crate(-18, -23, 0, 16, 14, 14)
    m.crate(14, -23, 0, 20, 14, 17)
    # Mercadorias na frente.
    m.sack(-36, 24, 0, "lona2", 0.9)
    m.sack(-24, 27, 0, "lona", 0.8)
    m.barrel(37, 23, lid="agua")
    m.crate(16, 18, 0, 14, 12, 12)
    return m


def rampart(f, half, cut, front):
    """Metade da muralha de oito lados, com torres nos cantos e o portão no meio do lado da frente."""
    m = iso.Model()
    mat = STONE[f]
    k = cut - half
    corners = [(half, -k), (half, k), (k, half), (-k, half), (-half, k), (-half, -k), (-k, -half), (k, -half)]

    def tower(x, y):
        m.box(x - 7, y - 7, 0, 14, 14, 31, mat)
        m.box(x - 8, y - 8, 28, 16, 16, 4, "ferrugem" if f == "sucateiros" else mat)
        for a in range(-8, 8):
            if (a + 8) % 6 < 4:
                for b in (-8, 6):
                    m.box(x + a, y + b, 32, 1, 2, 3, mat)
                    m.box(x + b, y + a, 32, 2, 1, 3, mat)
        m.box(x - 1, y + 7, 18, 3, 1, 5, "escuro")
        m.box(x + 7, y - 1, 18, 1, 3, 5, "escuro")

    for i, (ax, ay) in enumerate(corners):
        bx, by = corners[(i + 1) % 8]
        if (ax + ay + bx + by > 0) != front:
            continue
        n = max(abs(bx - ax), abs(by - ay))
        for j in range(n + 1):
            x, y = round(ax + (bx - ax) * j / n), round(ay + (by - ay) * j / n)
            if y == half and abs(x) < 15:
                continue  # portão
            h = 21 + (3 if j % 8 < 5 else 0)
            c = mat
            if f == "sucateiros":
                h = 20 + round(rnd(i, j // 9, 9) * 6)
                c = "ferrugem" if rnd(i, j // 9, 4) > 0.5 else mat
            m.box(x - 2, y - 2, 0, 5, 5, h, c)
            if f == "aguadeiros":
                m.box(x - 2, y - 2, 16, 5, 5, 2, "azul")
    for x, y in corners:
        if (x + y > 0) == front:
            tower(x, y)
    if front:
        for x in (-18, 18):
            tower(x, half)
            flag(m, x, half, 32, 20, STRIPES[f][0])
    return m


# --- Fortes ---

ROOF = {"nomades": "couro", "aguadeiros": "azul", "xerifes": "madeira2", "sucateiros": "ferrugem", "legiao": "metal2"}


# Metade do lado da muralha, em voxels; a do jogo está em src/game/town/layout.ts.
FORT_HALF = {"pequeno": 86, "medio": 100}


def battlements(m, x, y, z, r, mat):
    """Ameias em volta de um quadrado de lado 2r."""
    for a in range(-r, r):
        if (a + r) % 7 < 4:
            for b in (-r, r - 3):
                m.box(x + a, y + b, z, 1, 3, 5, mat)
                m.box(x + b, y + a, z, 3, 1, 5, mat)


def turned(m):
    """O mesmo modelo virado para o outro lado (troca x por y)."""
    t = iso.Model()
    t.v = {(y, x, z): c for (x, y, z), c in m.v.items()}
    return t


def torre(f, big):
    """Torre central do forte, em dois andares recuados, com o estandarte da facção no alto."""
    m = iso.Model()
    mat = STONE[f]
    a, h = (25, 48) if big else (20, 40)
    b, h2 = a - 8, h + (26 if big else 22)
    for z in range(8):  # base mais larga
        k = a + 4 - z // 2
        m.box(-k, -k, z, 2 * k, 2 * k, 1, mat)
    m.box(-a, -a, 8, 2 * a, 2 * a, h - 8, mat)
    m.box(-a - 1, -a - 1, h - 4, 2 * a + 2, 2 * a + 2, 4, ROOF[f])
    battlements(m, 0, 0, h, a + 1, mat)
    m.box(-b, -b, h, 2 * b, 2 * b, h2 - h, mat)
    m.box(-b - 1, -b - 1, h2 - 3, 2 * b + 2, 2 * b + 2, 3, ROOF[f])
    battlements(m, 0, 0, h2, b + 1, mat)
    door(m, 0, a, w=10, h=17, frame=ROOF[f])
    for z in (26, h - 14, h + 10):
        w = a if z < h else b
        for c in ((-a // 2, a // 2) if z < h else (0,)):
            m.box(c - 1, w, z, 3, 1, 8, "escuro")
            m.box(w, c - 1, z, 1, 3, 8, "escuro")
    for x in (-a + 6, a - 12):  # estandartes ao lado da porta
        m.box(x, a, 10, 7, 1, 13, STRIPES[f][0])
    flag(m, 0, 0, h2, 26, STRIPES[f][0])
    return m


def quartel(f):
    """Quartel comprido e baixo, de portas iguais, com telhado de duas águas."""
    m = iso.Model()
    mat = STONE[f]
    m.box(-24, -10, 0, 48, 20, 15, mat)
    for y in range(-12, 13):
        z = 15 + round(9 * (1 - abs(y) / 12.5))
        m.box(-26, y, z - 2, 52, 1, 3, ROOF[f])
        if abs(y) < 10:
            m.box(-24, y, 15, 48, 1, max(0, z - 16), mat)
    for x in (-16, 0, 16):
        m.box(x - 3, 10, 0, 6, 1, 11, "escuro")
        m.box(x - 4, 10, 11, 8, 1, 1, ROOF[f])
    for y in (-4, 4):
        m.box(24, y - 1, 6, 1, 3, 4, "escuro")
    return m


def treino():
    """Canto de treino do pátio: alvos de palha e um cavalete com armas."""
    m = iso.Model()
    for x in (-18, 0):
        m.rod((x - 4, -2, 0), (x, 0, 16), 0.7, "madeira2")
        m.rod((x + 4, -2, 0), (x, 0, 16), 0.7, "madeira2")
        for a in range(-6, 7):
            for b in range(-6, 7):
                d = math.hypot(a, b)
                if d <= 6:
                    m.box(x + a, 1, 11 + b, 1, 2, 1, "vermelho" if d < 2 or 3.5 < d < 5 else "palha")
    m.box(11, 0, 9, 18, 2, 2, "madeira")
    for x in (12, 27):
        m.box(x, 0, 0, 2, 2, 10, "madeira2")
    for x in (15, 19, 23):
        m.rod((x, 4, 0), (x, 1, 16), 0.6, "metal2")
    return m


def fortress(f, half, front):
    """Metade da muralha quadrada do forte: alta, grossa, com torreões, portão e estacas na frente."""
    m = iso.Model()
    mat = STONE[f]

    def tower(x, y, r=13, h=50):
        for z in range(8):
            k = r + 3 - z // 3
            m.box(x - k, y - k, z, 2 * k, 2 * k, 1, mat)
        m.box(x - r, y - r, 8, 2 * r, 2 * r, h - 8, mat)
        m.box(x - r - 1, y - r - 1, h - 3, 2 * r + 2, 2 * r + 2, 3, ROOF[f])
        battlements(m, x, y, h, r + 1, mat)
        for z in (18, 32):
            m.box(x - 1, y + r, z, 3, 1, 7, "escuro")
            m.box(x + r, y - 1, z, 1, 3, 7, "escuro")

    def stretch(place):
        for i in range(-half, half):
            for w in range(-6, 6):
                # Mais grossa embaixo, com o caminho dos guardas atrás das ameias.
                edge = w in (-6, 5)
                top = 6 if edge else 33
                if w in (3, 4) and (i + half) % 9 < 6:
                    top = 38
                for z in range(top):
                    place(i, w, z, ROOF[f] if z == 32 and -5 < w < 3 else mat)

    if front:
        def south(i, w, z, c):
            if abs(i) >= 13:
                m.put(i, half + w, z, c)
        stretch(south)
        stretch(lambda i, w, z, c: m.put(half + w, i, z, c))
        # Portaria: arco sobre a passagem, com a grade erguida.
        m.box(-14, half - 6, 26, 28, 12, 16, mat)
        m.box(-13, half - 4, 0, 26, 2, 26, "escuro")
        for x in range(-12, 13, 4):
            m.box(x, half + 3, 17, 1, 1, 9, "metal2")
        for a in range(-14, 14):
            if (a + 14) % 7 < 4:
                m.box(a, half + 3, 42, 1, 3, 5, mat)
        for x in (-21, 21):
            tower(x, half, 9, 50)
        for x in (-24, 18):
            m.box(x, half + 9, 20, 7, 1, 20, STRIPES[f][0])
        tower(half, half)
        tower(half, -half)
        tower(-half, half)
        flag(m, half, half, 50, 26, STRIPES[f][0])
        # Estacas cruzadas do lado de fora.
        for i in range(-half + 24, half - 14, 7):
            for k, (a, b) in enumerate(((-5, 5), (5, -5))):
                if abs(i) > 32:
                    m.rod((i + k, half + 24 + a, 0), (i + k, half + 24 + b, 13), 0.9, "madeira" if k else "madeira2")
                m.rod((half + 24 + a, i + k, 0), (half + 24 + b, i + k, 13), 0.9, "madeira" if k else "madeira2")
    else:
        stretch(lambda i, w, z, c: m.put(i, -half - 1 - w, z, c))
        stretch(lambda i, w, z, c: m.put(-half - 1 - w, i, z, c))
        tower(-half, -half)
    return m


# --- Enfeites ---


def poco():
    """Poço de pedra com telhadinho, roldana e balde."""
    m = Mini(WELL)
    m.cyl(0, 0, 0, 16, 15, "pedra")
    for x in range(-12, 13):
        for y in range(-12, 13):
            if x * x + y * y <= 130:
                (ax, bx), (ay, by), (az, bz) = m.span(x, 1), m.span(y, 1), m.span(12, 4)
                for p in ((X, Y, Z) for X in range(ax, bx) for Y in range(ay, by) for Z in range(az, bz)):
                    m.v.pop(p, None)
                m.put(x, y, 11, "agua")
    for x in (-15, 15):
        m.rod((x, 0, 12), (x, 0, 44), 1.5, "madeira2")
    m.rod((-15, 0, 33), (15, 0, 33), 1.6, "madeira")
    for y in range(-13, 14):
        m.box(-20, y, 52 - abs(y) * 2 / 3, 40, 1, 2, "madeira" if y % 5 else "madeira2")
    m.rod((0, 0, 33), (0, 0, 22), 0.5, "palha")
    m.cyl(0, 0, 17, 4, 6, "metal2")
    return m


def palmeira(seed):
    m = Mini(PALM)
    h = 62 + seed * 12
    lean = 7 if seed else -5
    top = (lean, 2, h)
    for z in range(h):
        t = z / h
        m.cyl(round(lean * t * t), round(2 * t), z, 2.6 - t * 0.7, 1, "madeira2" if z % 5 == 0 else "madeira")
    for i in range(9):
        a = i / 9 * math.tau + seed
        for s in range(53):
            t = s / 52
            x = top[0] + math.cos(a) * 27 * t
            y = top[1] + math.sin(a) * 27 * t
            z = top[2] + 9 * math.sin(t * 2.6) - 15 * t * t
            w = 3.2 * math.sin(min(1, t * 1.2 + 0.15) * math.pi) + 0.6
            for k in range(-round(w * 2), round(w * 2) + 1):
                k /= 2
                m.box(x - math.sin(a) * k, y + math.cos(a) * k, z - abs(k) * 0.7, 0.7, 0.7, 0.7, "planta")
    for i in range(4):
        a = i / 4 * math.tau
        m.ell(round(top[0] + math.cos(a) * 3), round(top[1] + math.sin(a) * 3), h - 4, 2, 2, 2.4, "couro")
    return m


HOUSES = {
    "nomades": (nomades_0, nomades_1),
    "aguadeiros": (aguadeiros_0, aguadeiros_1),
    "xerifes": (xerifes_0, xerifes_1),
    "sucateiros": (sucateiros_0, sucateiros_1),
    "legiao": (legiao_0, legiao_1),
}

# --- Marcadores dos serviços ---

PINS = {
    "mercado": """
....#######....
...#.......#...
..#.........#..
..#.........#..
###############
###############
.#############.
.##.##.#.##.##.
.##.##.#.##.##.
..#.##.#.##.#..
..###########..
..###########..
""",
    "clinica": """
.....#####.....
.....#####.....
.....#####.....
.....#####.....
###############
###############
###############
###############
.....#####.....
.....#####.....
.....#####.....
.....#####.....
""",
    "escola": """
.#####...#####.
#######.#######
##...##.##...##
###############
##...##.##...##
###############
##...##.##...##
###############
###############
#######.#######
.######.######.
.......#.......
""",
}


def pin(name, art):
    """Balão redondo com a ponta para baixo, no tom de papel, com o desenho do serviço."""
    w, h, r = 33, 44, 16
    dark, edge, paper, light = (0x2A, 0x1A, 0x14), (0x7D, 0x4A, 0x2A), (0xEA, 0xD3, 0xA4), (0xFB, 0xEE, 0xCB)
    img = Image.new("RGBA", (w, h))

    def inside(x, y, g):
        dx, dy = x - r, y - r
        tail = y >= r + 8 and abs(dx) <= (h - 1 - y) * 0.55 - g * 0.6
        return dx * dx + dy * dy <= (r - g + 0.3) ** 2 or tail

    for y in range(h):
        for x in range(w):
            if inside(x, y, 0):
                c = dark if not inside(x, y, 1.6) else edge if not inside(x, y, 3) else light if x + y < 24 else paper
                img.putpixel((x, y), c + (255,))
    rows = art.strip().split("\n")
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch == "#":
                img.putpixel((r - 7 + i, r - 6 + j), (0x5E, 0x2A, 0x1C, 255))
    iso.save("pino-" + name, img)


if __name__ == "__main__":
    objects = {}
    for f, houses in HOUSES.items():
        for size, scale in enumerate((0.46, 0.36)):
            HOUSE = scale
            for i, house in enumerate(houses):
                objects[f"{f}-casa-{size * 2 + i}"] = house()
        objects[f"{f}-mercado"] = market(f)
        for i, front in (("fundo", False), ("frente", True)):
            objects[f"{f}-muralha-{i}"] = rampart(f, 154, 224, front)
            for size, half in FORT_HALF.items():
                objects[f"{f}-forte-{size}-{i}"] = fortress(f, half, front)
        for size in FORT_HALF:
            objects[f"{f}-torre-{size}"] = torre(f, size == "medio")
        objects[f"{f}-quartel-0"] = quartel(f)
        objects[f"{f}-quartel-1"] = turned(quartel(f))
    objects.update({"treino": treino(), "poco": poco(), "palmeira-0": palmeira(0), "palmeira-1": palmeira(1), "pedrinha": iso.pedra(0, 0.35)})
    manifest = {name: iso.render(name, model) for name, model in objects.items()}
    with open(os.path.join(iso.OUT, "manifest.json"), "w") as out:
        json.dump(manifest, out, indent=1)
        out.write("\n")
    for name, art in PINS.items():
        pin(name, art)
    print(len(manifest), "objetos")
