"""Desenha por código os moldes dos objetos do acampamento, em pixel art isométrica 2:1.

O PixelLab redesenha os moldes por cima, na mesma forma (tools/27_acampamento_pixellab.py); as sombras, a
chama e o manifesto daqui vão direto para o jogo.

Cada objeto é um modelo de voxels de 1 pixel: na tela, x anda para a direita e para baixo,
y para a esquerda e para baixo, z para cima. A luz vem de cima à esquerda e cada material
usa 4 tons e um contorno da paleta do docs/estilo-visual.md.

Uso: python3 tools/09_acampamento.py
Saída: assets/acampamento/base/<objeto>.png e, em public/sprites/acampamento, <objeto>-sombra.png e
manifest.json, que guarda
o ponto de cada imagem que encosta no centro do chão do objeto.
"""
import json
import math
import os

from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "sprites", "acampamento")

# Do mais claro ao mais escuro; o último é o contorno.
RAMPS = {
    "madeira": ["c98a55", "a5663a", "7d4a2a", "5e341f", "2a1a14"],
    "madeira2": ["b0754a", "8f5733", "6b3f25", "4d2b1a", "2a1a14"],
    "lona": ["ead3a4", "c9b48a", "a38c66", "7a6549", "3b2a1e"],
    "lona2": ["cdb98f", "ab966e", "86714f", "63513a", "3b2a1e"],
    "verde": ["99a582", "7d8a6a", "5f6b53", "4a554a", "262b24"],
    "ferrugem": ["dd8550", "c46a3a", "8c3f22", "66301e", "2a1a14"],
    "metal": ["c9c5ba", "a8a49a", "6e6a62", "4c4943", "221f1d"],
    "metal2": ["8b877e", "6e6a62", "4c4943", "3c3a36", "1d1a18"],
    "couro": ["b8703f", "8f5230", "6b3a22", "4a2818", "2a1a14"],
    "palha": ["f2d27f", "dbb05c", "b58240", "85592c", "4a2e18"],
    "pedra": ["cbb491", "a8916f", "7f6a52", "5b4a3b", "2f241d"],
    "agua": ["8fd0cf", "4fa3a5", "2f6b6e", "24504f", "173332"],
    "papel": ["fbeecb", "ead3a4", "c9b48a", "a38c66", "5e4a34"],
    "vermelho": ["d0694a", "a8482f", "7d3122", "5a2219", "2a1412"],
    "escuro": ["4d3020", "3a2318", "2c1a13", "22130e", "180d0a"],
    "cinza": ["5a5048", "453c36", "322b27", "241f1c", "14100e"],
    "planta": ["a9a567", "848650", "5f663f", "444b32", "272b1c"],
}
RAMPS = {k: [tuple(int(h[i : i + 2], 16) for i in (0, 2, 4)) for h in v] for k, v in RAMPS.items()}
SHADOW = (0x2A, 0x1A, 0x14, 80)

LIGHT = (-0.28, 0.5, 0.82)


def rnd(*k):
    """Número fixo em [0, 1) para cada chave: o desenho sai igual toda vez."""
    h = 2166136261
    for v in k:
        h = ((h ^ (int(v) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
        h ^= h >> 13
    return ((h * 1274126177) & 0xFFFFFFFF) / 4294967296


class Model:
    def __init__(self):
        self.v = {}

    def put(self, x, y, z, m):
        if z >= 0:
            self.v[(x, y, z)] = m

    def box(self, x0, y0, z0, w, d, h, m):
        for x in range(x0, x0 + w):
            for y in range(y0, y0 + d):
                for z in range(z0, z0 + h):
                    self.put(x, y, z, m)

    def cyl(self, cx, cy, z0, r, h, m, bulge=0.0):
        for z in range(z0, z0 + h):
            t = (z - z0) / max(1, h - 1)
            rr = r + bulge * math.sin(math.pi * t)
            n = int(rr) + 1
            for x in range(-n, n + 1):
                for y in range(-n, n + 1):
                    if x * x + y * y <= rr * rr:
                        self.put(cx + x, cy + y, z, m)

    def ell(self, cx, cy, cz, rx, ry, rz, m):
        for x in range(-int(rx) - 1, int(rx) + 2):
            for y in range(-int(ry) - 1, int(ry) + 2):
                for z in range(-int(rz) - 1, int(rz) + 2):
                    if (x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2 <= 1:
                        self.put(cx + x, cy + y, cz + z, m)

    def rod(self, a, b, r, m):
        """Haste roliça do ponto a ao ponto b."""
        n = int(max(abs(b[i] - a[i]) for i in range(3)) * 1.5) + 1
        k = int(r) + 1
        for i in range(n + 1):
            t = i / n
            c = [a[j] + (b[j] - a[j]) * t for j in range(3)]
            for x in range(-k, k + 1):
                for y in range(-k, k + 1):
                    for z in range(-k, k + 1):
                        if x * x + y * y + z * z <= r * r:
                            self.put(round(c[0]) + x, round(c[1]) + y, round(c[2]) + z, m)

    # --- Peças reaproveitadas ---

    def crate(self, x, y, z, w, d, h, m="madeira"):
        """Caixote: tábuas recuadas com moldura saliente."""
        self.box(x + 1, y + 1, z, w - 2, d - 2, h - 1, m)
        frame = "madeira2" if m == "madeira" else m
        for X in range(x, x + w):
            for Y in range(y, y + d):
                for Z in range(z, z + h):
                    ex = X - x < 2 or x + w - 1 - X < 2
                    ey = Y - y < 2 or y + d - 1 - Y < 2
                    ez = Z - z < 3 or z + h - 1 - Z < 3
                    if ex + ey + ez >= 2:
                        self.put(X, Y, Z, frame)

    def barrel(self, x, y, z=0, r=6, h=21, m="madeira", lid=None):
        self.cyl(x, y, z, r, h, m, 1.6)
        for ring in (3, h - 5):
            t = ring / (h - 1)
            self.cyl(x, y, z + ring, r + 1.6 * math.sin(math.pi * t) + 0.7, 2, "metal2")
        if lid:
            self.cyl(x, y, z + h - 1, r - 1.6, 1, lid)

    def sack(self, x, y, z, m="lona", s=1.0):
        self.ell(x, y, z + int(6 * s), 8 * s, 6.5 * s, 7 * s, m)
        self.ell(x, y, z + int(13 * s), 2.6 * s, 2.6 * s, 2.6 * s, m)


def pattern(m, x, y, z):
    """Quanto o material escurece (+) ou clareia (-) em cada ponto: veios, remendos, palha."""
    if m in ("madeira", "madeira2"):
        d = 0.5 if (z % 7 == 0) else 0.0
        return d + (0.35 if rnd(x // 9, y // 9, z, 3) > 0.86 else 0)
    if m in ("lona", "lona2", "verde", "vermelho"):
        patch = rnd(x // 13, y // 13, z // 12, 5)
        return (0.35 if patch > 0.86 else 0) + (0.12 if rnd(x // 3, y // 3, z // 3, 8) > 0.8 else 0)
    if m == "palha":
        return (rnd(x // 2, y // 2, z, 2) - 0.5) * 0.9
    if m in ("ferrugem", "metal", "metal2"):
        return 0.4 if rnd(x // 3, y // 3, z // 3, 6) > 0.86 else 0
    if m in ("pedra", "planta"):
        return (rnd(x // 2, y // 2, z // 2, 4) - 0.5) * 0.4
    return 0


BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "acampamento", "base")


def render(name, model):
    v = model.v
    surf = [p for p in v if (p[0] + 1, p[1], p[2]) not in v or (p[0], p[1] + 1, p[2]) not in v or (p[0], p[1], p[2] + 1) not in v]
    near = [(a, b, c) for a in range(-2, 3) for b in range(-2, 3) for c in range(-2, 3) if (a, b, c) != (0, 0, 0)]
    depth, src = {}, {}
    for p in surf:
        x, y, z = p
        d = x + y + z
        sx, sy = x - y, (x + y) // 2 - z
        for q in ((sx, sy), (sx + 1, sy), (sx, sy + 1), (sx + 1, sy + 1)):
            if d > depth.get(q, -9999):
                depth[q] = d
                src[q] = p
    tones = {}
    for p in set(src.values()):
        x, y, z = p
        nx = ny = nz = 0
        for a, b, c in near:
            if (x + a, y + b, z + c) in v:
                nx -= a
                ny -= b
                nz -= c
        n = math.sqrt(nx * nx + ny * ny + nz * nz) or 1
        lit = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / n
        lit -= pattern(v[p], x, y, z) * 0.5 + (rnd(x, y, z) - 0.5) * 0.1
        tones[p] = 0 if lit > 0.72 else 1 if lit > 0.36 else 2 if lit > -0.05 else 3

    # A sombra cai no chão para baixo e à direita.
    shadow = set()
    for x, y, z in v:
        gx, gy = x + z * 0.5, y - z * 0.18
        sx, sy = math.floor(gx - gy), math.floor((gx + gy) / 2)
        shadow.update(((sx, sy), (sx + 1, sy), (sx, sy + 1), (sx + 1, sy + 1)))

    xs = [q[0] for q in src] + [q[0] for q in shadow]
    ys = [q[1] for q in src] + [q[1] for q in shadow]
    x0, y0, w, h = min(xs) - 1, min(ys) - 1, max(xs) - min(xs) + 3, max(ys) - min(ys) + 3
    img = Image.new("RGBA", (w, h))
    shade = Image.new("RGBA", (w, h))
    for q in shadow:
        shade.putpixel((q[0] - x0, q[1] - y0), SHADOW)
    for q, p in src.items():
        t = tones[p]
        around = [(q[0] + a, q[1] + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]
        if any(a not in src for a in around):
            t = 4
        elif any(depth[a] - depth[q] > 9 for a in around):
            t = min(3, t + 1)  # encostado em algo que está na frente
        img.putpixel((q[0] - x0, q[1] - y0), RAMPS[v[p]][t] + (255,))
    os.makedirs(BASE, exist_ok=True)
    img.save(os.path.join(BASE, name + ".png"))
    save(name + "-sombra", shade)
    return {"w": w, "h": h, "x": -x0, "y": -y0}


def save(name, img):
    os.makedirs(OUT, exist_ok=True)
    img.save(os.path.join(OUT, name + ".png"))


# --- Objetos ---


def tenda():
    """Tenda de comando: lona remendada, mesa com mapa na frente e bandeira."""
    m = Model()
    W, D, H = 34, 30, 58

    def roof(x):
        return 14 + (H - 14) * (1 - abs(x) / W) ** 1.15

    for x in range(-W, W + 1):
        top = roof(x)
        low = roof(min(W, abs(x) + 1))
        for y in range(-D, D + 1):
            for z in range(int(min(low, top - 2)) - 1, int(top) + 1):
                m.put(x, y, z, "verde" if abs(x) > W - 9 and z > 13 else "lona")
        if abs(x) >= W - 1:
            m.box(x, -D, 0, 1, 2 * D + 1, 15, "lona2")
        for z in range(0, int(top)):  # frente e fundo
            door = abs(x) < 15 * (1 - z / 50)
            if not door:
                m.put(x, D - 2, z, "lona2")
                m.put(x, D - 1, z, "lona2")
            else:
                m.put(x, D - 9, z, "escuro")
    # Abas da porta, abertas para os lados.
    for z in range(0, 40):
        e = int(15 * (1 - z / 50))
        for s in (-1, 1):
            m.box(s * (e + 1) - 1, D, z, 3, 2, 1, "lona")
    m.rod((0, D + 1, 0), (0, D + 1, H + 2), 1.2, "madeira2")
    # Mastro com bandeira nos fundos.
    m.rod((-W + 4, -D + 4, 0), (-W + 4, -D + 4, 84), 1.2, "madeira2")
    for i in range(20):
        for z in range(68 + i // 4, 83 - i // 5):
            m.put(-W + 5 + i, -D + 4 + round(math.sin(i / 3)), z, "vermelho")
    # Mesa com mapa e papéis.
    bx, by = 8, D + 8
    m.box(bx, by, 15, 30, 15, 2, "madeira")
    for lx, ly in ((bx + 1, by + 1), (bx + 27, by + 1), (bx + 1, by + 12), (bx + 27, by + 12)):
        m.box(lx, ly, 0, 2, 2, 15, "madeira2")
    m.box(bx + 3, by + 3, 17, 17, 9, 1, "papel")
    for i in range(12):
        m.put(bx + 5 + i, by + 6 + round(math.sin(i / 2) * 1.5), 17, "vermelho")
    m.box(bx + 23, by + 4, 17, 5, 7, 3, "couro")
    return m


def oficina():
    """Oficina: toldo sobre estacas, bancada com morsa, bigorna no toco e sucata."""
    m = Model()
    for x in range(-34, 35):
        for y in range(-26, 9):
            z = 60 - round((y + 26) * 0.35) - round(4 * math.sin((x + 34) / 68 * math.pi))
            stripe = "ferrugem" if ((x + 34) // 9) % 2 else "lona"
            m.box(x, y, z, 1, 1, 2, stripe)
    for x in (-33, 32):
        m.rod((x, -25, 0), (x, -25, 60), 1.4, "madeira2")
        m.rod((x, 7, 0), (x, 7, 48), 1.4, "madeira2")
    # Painel de ferramentas no fundo.
    m.box(-28, -24, 16, 56, 2, 22, "madeira2")
    for i, x in enumerate(range(-23, 24, 9)):
        m.rod((x, -21, 20), (x, -21, 32), 1.1, "metal" if i % 2 else "madeira")
        m.box(x - 3, -22, 31, 7, 2, 3, "metal")
    # Bancada.
    m.box(-27, 0, 17, 46, 17, 3, "madeira")
    for x in (-26, 15):
        for y in (1, 13):
            m.box(x, y, 0, 3, 3, 17, "madeira2")
    m.box(-25, 2, 6, 42, 13, 2, "madeira2")
    m.box(-22, 4, 8, 11, 9, 6, "ferrugem")
    m.cyl(-2, 8, 8, 4, 7, "metal2")
    m.box(-22, 8, 20, 7, 7, 4, "metal2")  # morsa
    m.box(-22, 8, 24, 7, 3, 4, "metal")
    m.rod((-6, 10, 21), (6, 6, 21), 1.1, "madeira")
    m.box(5, 3, 20, 4, 6, 4, "metal")
    m.box(11, 4, 20, 6, 8, 5, "vermelho")
    # Bigorna.
    m.cyl(33, 24, 0, 7, 11, "madeira")
    m.box(30, 21, 11, 7, 7, 3, "metal2")
    m.box(31, 22, 14, 5, 5, 3, "metal2")
    m.box(25, 20, 17, 16, 8, 5, "metal")
    # Roda e chapas de sucata encostadas.
    for a in range(0, 360, 3):
        r = math.radians(a)
        m.rod((-39 + math.cos(r) * 11, 22, 12 + math.sin(r) * 11), (-39 + math.cos(r) * 11, 24, 12 + math.sin(r) * 11), 1.6, "metal2")
    for a in range(0, 180, 45):
        r = math.radians(a)
        m.rod((-39 - math.cos(r) * 11, 23, 12 - math.sin(r) * 11), (-39 + math.cos(r) * 11, 23, 12 + math.sin(r) * 11), 0.9, "madeira")
    return m


def equipamento():
    """Equipamento: armas no cavalete, armadura no manequim e baú aberto."""
    m = Model()
    # Cavalete de armas.
    for x in (-34, 6):
        m.rod((x, -14, 0), (x, -14, 36), 1.6, "madeira2")
        m.box(x - 2, -18, 0, 5, 14, 3, "madeira2")
    m.box(-34, -15, 28, 41, 3, 3, "madeira")
    m.box(-34, -14, 8, 41, 5, 3, "madeira")
    for i, x in enumerate((-28, -19, -10, -1)):
        if i % 2 == 0:  # fuzil de sucata
            m.box(x - 1, -10, 11, 4, 3, 12, "couro")
            m.box(x, -11, 22, 2, 2, 20, "metal2")
            m.box(x - 1, -11, 22, 4, 3, 6, "metal")
        else:  # lança e facão
            m.rod((x, -10, 11), (x, -10, 44), 1.0, "madeira")
            for z in range(44, 54):
                k = max(0, 2 - (z - 44) // 4)
                m.box(x - k, -11, z, 2 * k + 1, 2, 1, "metal")
    # Manequim com armadura de placas e capacete.
    cx, cy = 22, -10
    m.cyl(cx, cy, 0, 6, 2, "madeira2")
    m.rod((cx, cy, 0), (cx, cy, 34), 1.4, "madeira")
    m.ell(cx, cy, 25, 8, 5.5, 11, "couro")
    m.box(cx - 5, cy + 4, 20, 11, 3, 12, "ferrugem")
    m.box(cx - 3, cy + 6, 24, 7, 1, 6, "metal")
    for s in (-1, 1):
        m.ell(cx + s * 8, cy, 31, 4, 4, 3, "ferrugem")
    m.ell(cx, cy, 41, 4, 4, 5, "metal")
    m.cyl(cx, cy, 40, 5, 1, "metal2")
    # Baú aberto.
    bx, by = -14, 12
    m.box(bx, by, 0, 30, 17, 13, "madeira")
    m.box(bx + 2, by + 2, 10, 26, 13, 3, "escuro")
    for x in range(bx + 2, bx + 28):
        for y in range(by + 2, by + 15):
            m.v.pop((x, y, 12), None)
    for x in (bx + 4, bx + 23):
        m.box(x, by - 1, 0, 3, 19, 13, "metal2")
    m.box(bx + 13, by + 17, 7, 4, 1, 5, "metal")
    m.box(bx, by - 4, 12, 30, 4, 14, "madeira")
    for x in (bx + 4, bx + 23):
        m.box(x, by - 1, 12, 3, 2, 14, "metal2")
    m.ell(bx + 9, by + 8, 11, 5, 4, 4, "verde")
    m.ell(bx + 20, by + 8, 11, 5, 4, 4, "couro")
    m.box(bx + 13, by + 5, 10, 3, 8, 5, "metal")
    return m


def cargas():
    """Cargas: caixotes empilhados, barris de água, sacos e galões."""
    m = Model()
    m.crate(-32, -22, 0, 24, 22, 23)
    m.crate(-7, -24, 0, 22, 22, 21)
    m.crate(-24, -21, 23, 21, 19, 19)
    m.box(-30, 1, 0, 18, 12, 9, "couro")
    for x in (-27, -17):
        m.box(x, 0, 0, 2, 14, 10, "madeira2")
    m.barrel(24, -14, r=7, h=24, lid="agua")
    m.barrel(27, 3, r=7, h=24, lid="agua")
    m.sack(2, 7, 0)
    m.sack(-7, 19, 0, "lona2")
    m.sack(9, 19, 0, "lona")
    m.sack(1, 14, 10, "lona2", 0.95)
    # Galões.
    for x, y, c in ((25, 18, "ferrugem"), (32, 22, "verde")):
        m.box(x, y, 0, 5, 9, 13, c)
        m.box(x + 1, y + 1, 13, 3, 2, 3, c)
        m.box(x + 1, y + 6, 13, 3, 2, 2, "metal2")
        m.box(x + 1, y + 1, 15, 3, 7, 1, c)
    return m


def transportes():
    """Transportes: trave de amarrar os animais, cocho com feno, fardos e uma sela."""
    m = Model()
    for x in (-44, 0, 44):
        m.rod((x, 0, 0), (x, 0, 25), 2, "madeira2")
    m.rod((-48, 0, 21), (48, 0, 21), 1.6, "madeira")
    # Sela sobre a trave.
    m.ell(24, 0, 23, 9, 7, 4, "vermelho")
    m.ell(24, 0, 26, 6, 5, 3, "couro")
    # Cordas.
    for x in (-22, -20):
        for i in range(12):
            m.put(x, 2, 21 - i, "palha")
    return m


def cocho():
    m = Model()
    m.box(-20, -6, 4, 40, 12, 9, "madeira")
    for x in (-18, 14):
        m.box(x, -7, 0, 4, 14, 13, "madeira2")
    m.ell(0, 0, 12, 18, 5, 5, "palha")
    return m


def fardo():
    m = Model()
    m.box(-11, -7, 0, 22, 14, 14, "palha")
    m.box(-8, -6, 14, 20, 13, 12, "palha")
    for x in (-6, 5):
        m.box(x, -8, 0, 1, 16, 14, "couro")
    for x in (-3, 7):
        m.box(x, -7, 14, 1, 15, 13, "couro")
    return m


def fogueira():
    """Círculo de pedras com lenha; a chama é animada por cima."""
    m = Model()
    m.cyl(0, 0, 0, 10, 1, "cinza")
    for i in range(11):
        a = i / 11 * math.tau
        s = 3 + rnd(i, 7) * 1.4
        m.ell(round(math.cos(a) * 13), round(math.sin(a) * 13), 1, s + 0.6, s, s, "pedra")
    for i in range(4):
        a = i / 4 * math.tau + 0.4
        m.rod((math.cos(a) * 9, math.sin(a) * 9, 1), (-math.cos(a) * 2, -math.sin(a) * 2, 9), 1.8, "madeira2")
    return m


def tronco():
    m = Model()
    for x in range(-17, 18):
        for y in range(-6, 7):
            for z in range(0, 12):
                r2 = y * y + (z - 5) ** 2
                if r2 <= 30:
                    m.put(x, y, z, "madeira" if abs(x) == 17 and r2 < 18 else "madeira2")
    return m


def barraca():
    """Barraca de dormir, para até 5 membros: baixa, de lona verde, com estacas e cordas."""
    m = Model()
    W, D, H = 27, 27, 42
    for x in range(-W, W + 1):
        top = 2 + (H - 2) * (1 - abs(x) / W)
        low = 2 + (H - 2) * (1 - min(W, abs(x) + 1) / W)
        for y in range(-D, D + 1):
            for z in range(max(0, int(min(low, top - 2)) - 1), int(top) + 1):
                m.put(x, y, z, "lona2" if abs(y) > D - 4 else "verde")
        for z in range(0, int(top)):
            if abs(x) < 11 * (1 - z / 32):
                m.put(x, D - 7, z, "escuro")
            else:
                m.box(x, D - 2, z, 1, 2, 1, "lona2")
    for z in range(0, 28):  # abas da porta
        e = int(11 * (1 - z / 32))
        for s in (-1, 1):
            m.box(s * (e + 1) - 1, D, z, 3, 2, 1, "lona")
    m.rod((0, D + 1, 0), (0, D + 1, H + 3), 1, "madeira2")
    for y in (-D + 2, 0, D - 2):  # estacas e cordas
        for s in (-1, 1):
            m.rod((s * (W + 7), y, 0), (s * (W + 7), y, 4), 1, "madeira2")
            m.rod((s * (W + 7), y, 4), (s * (W - 6), y, 12), 0.5, "palha")
    return m


def pedra(seed, s):
    m = Model()
    m.ell(0, 0, 1, 9 * s, 7 * s, 7 * s, "pedra")
    m.ell(round(8 * s), round(5 * s), 0, 5 * s, 5 * s, 4 * s, "pedra")
    m.ell(-round(9 * s), round(4 * s * (1 if seed else -1)), 0, 4 * s, 4 * s, 3 * s, "pedra")
    return m


def arbusto():
    m = Model()
    for i in range(26):
        a = rnd(i, 1) * math.tau
        r = 5 + rnd(i, 2) * 8
        z = 5 + rnd(i, 3) * 11
        m.rod((0, 0, 0), (math.cos(a) * r, math.sin(a) * r, z), 0.6, "planta" if i % 3 else "madeira2")
    return m


def flames(frames=6):
    """Quadros da chama (24 x 34), numa tira só."""
    w, h = 24, 34
    cols = [(0xFF, 0xF1, 0xC0), (0xFF, 0xD2, 0x7A), (0xF2, 0x91, 0x4A), (0xC4, 0x5A, 0x2A)]
    img = Image.new("RGBA", (w * frames, h))
    for f in range(frames):
        ph = f / frames * math.tau
        for y in range(h):
            t = (h - 1 - y) / h  # 0 na base, 1 na ponta
            sway = math.sin(ph + t * 5) * 3.2 * t
            top = 0.86 + 0.12 * math.sin(ph * 2 + 1)
            if t > top:
                continue
            half = 9.5 * math.sin(min(1, (t + 0.16) / 0.45) * math.pi / 2) * (1 - t / top) ** 0.75
            half += math.sin(ph + y * 0.9) * 0.9
            for x in range(w):
                d = abs(x + 0.5 - w / 2 - sway)
                if d >= half or half <= 0:
                    continue
                k = d / half + t * 0.75
                c = 0 if k < 0.42 else 1 if k < 0.8 else 2 if k < 1.15 else 3
                img.putpixel((f * w + x, y), cols[c] + (255,))
    save("chama", img)


if __name__ == "__main__":
    objects = {
        "tenda": tenda(),
        "oficina": oficina(),
        "equipamento": equipamento(),
        "cargas": cargas(),
        "transportes": transportes(),
        "cocho": cocho(),
        "fardo": fardo(),
        "fogueira": fogueira(),
        "tronco": tronco(),
        "barraca": barraca(),
        "pedra-0": pedra(0, 1),
        "pedra-1": pedra(1, 0.6),
        "arbusto": arbusto(),
    }
    manifest = {}
    for name, model in objects.items():
        manifest[name] = render(name, model)
        print(name, manifest[name])
    flames()
    with open(os.path.join(OUT, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
        f.write("\n")
