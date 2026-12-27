"""Armas de uma mão sem gastar gerações: o golpe e o parado, a partir do que o PixelLab já desenhou.

- golpe: o ícone original da arma (tools/30), reduzido ao tamanho dela no corpo e girado para onde estava o taco das poses de referência;
- parado: o item parado, seguindo a mão direita na respiração;
- andar: a arma na mão direita, com a posição e o ângulo do andar do taco, que foi vestido no PixelLab e corrigido.
Grava em assets/armas/itens/<corpo>/<arma>/{golpe-uma-mao-2,parado,andando}, como o tools/40.
Provisório: as armas estão sendo refeitas no PixelLab (tools/31, 35 e 39), e daqui só o parado continua valendo.
Uso: python3 tools/45_golpe_arma.py [parado] <arma,arma,...>
"""
import functools
import glob
import importlib
import math
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

armas = importlib.import_module("30_armas")
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
BODY = "masculino"
ITEMS = os.path.join(ROOT, "assets", "armas", "itens", BODY)
BASE = os.path.join(ROOT, "assets", "personagens", BODY, "equipamento", "extraido")
DIRS = ["south", "south-east", "east", "north-east", "north"]
# Punho, para onde a arma aponta (graus na tela) e quanto do comprimento aparece, medidos no taco das poses.
RAISED = {"south": ((-23, -17), -36, 1.0), "south-east": ((-6, -8), -128, 1.0), "east": ((2, -9), -142, 1.0), "north-east": ((17, -15), -158, 1.0),
          "north": ((20, -18), -153, 0.92)}
STRUCK = {"south": ((-11, -1), 101, 0.62), "south-east": ((5, 0), 35, 0.8), "east": ((15, -5), 11, 0.9), "north-east": ((18, -16), -29, 0.9),
          "north": ((10, -22), -86, 0.62)}
# Armas em que o ícone é mais grosso que o item no corpo: quanto da largura fica.
THIN = {"cano": 0.6, "faca-pequena": 0.75}
# Comprimento no corpo, onde o item parado engana (pende na vertical ou tem pedaço solto).
SIZE = {"espada-longa": 36, "maca-espinhos": 28, "faca-pequena": 16}
# O ícone do canivete é ele fechado: na mão, vale a forma da faca grande, com as cores dele.
SHAPE = {"faca-pequena": "faca-grande"}
# Quanto da arma fica atrás do punho, em pontos do corpo.
BUTT = 5


@functools.lru_cache(maxsize=None)
def length(gun):
    """Comprimento da arma no corpo: a maior distância entre dois pontos dela, de lado ou de três quartos."""
    if gun in SIZE:
        return SIZE[gun]
    best = 0
    for d in ("south-east", "east", "north-east"):
        a = Image.open(os.path.join(ITEMS, gun, "rotacoes", d + ".png")).convert("RGBA")
        px = [(x, y) for x in range(a.width) for y in range(a.height) if a.getpixel((x, y))[3] > 127]
        edge = [p for p in px if sum((p[0] + i, p[1] + j) in set(px) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))) < 4]
        best = max(best, max(math.dist(p, q) for p in edge for q in edge))
    return best


def palette(gun):
    seen = Counter()
    for d in DIRS:
        a = Image.open(os.path.join(ITEMS, gun, "rotacoes", d + ".png")).convert("RGBA")
        seen.update(p[:3] for p in a.getdata() if p[3] > 127)
    return [c for c, n in seen.items() if n > 1]


def place(icon, size, colors, hand, angle, shown, thin=1.0):
    """O ícone (cabo embaixo à esquerda, ponta em cima à direita) com o punho em `hand`, apontando para `angle`."""
    px = icon.load()
    solid = [(x, y) for x in range(icon.width) for y in range(icon.height) if px[x, y][3] > 127]
    along = lambda x, y: (x - y) / math.sqrt(2)
    low, high = min(along(*p) for p in solid), max(along(*p) for p in solid)
    # Eixo da arma: a média de través, perto do cabo, para a mão pegar o cabo e não a cabeça.
    grip = [p for p in solid if along(*p) < low + (high - low) * 0.35]
    across = sum((x + y) / math.sqrt(2) for x, y in grip) / len(grip)
    k = (high - low) / size
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    out, n = Image.new("RGBA", (128, 128)), 5
    reach = size + 14
    for oy in range(max(0, int(64 + hand[1] - reach)), min(128, int(64 + hand[1] + reach))):
        for ox in range(max(0, int(64 + hand[0] - reach)), min(128, int(64 + hand[0] + reach))):
            votes = Counter()
            for i in range(n):
                for j in range(n):
                    dx, dy = ox - 64 + (i + 0.5) / n - 0.5 - hand[0], oy - 64 + (j + 0.5) / n - 0.5 - hand[1]
                    a, t = (dx * c + dy * s) / shown, -dx * s + dy * c
                    u, v = low + (a + BUTT) * k, across + t * k / thin
                    x, y = round((u + v) / math.sqrt(2)), round((v - u) / math.sqrt(2))
                    if 0 <= x < icon.width and 0 <= y < icon.height and px[x, y][3] > 127:
                        votes[px[x, y][:3]] += 1
            if sum(votes.values()) >= n * n * 0.5:
                # Contorno à parte: aqui conta a cor de dentro, senão a arma reduzida fica quase toda preta.
                inner = {q: m for q, m in votes.items() if sum(q) > 130} or votes
                q = max(inner, key=inner.get)
                out.putpixel((ox, oy), min(colors, key=lambda z: sum((z[e] - q[e]) ** 2 for e in range(3))) + (255,))
    line, src = out.copy(), out.load()
    dark = min(colors, key=sum)
    for y in range(1, 127):
        for x in range(1, 127):
            if not src[x, y][3] and any(src[x + a, y + b][3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                line.putpixel((x, y), dark + (255,))
    return line


def layer(piece, anim, d, i):
    img = Image.open(sorted(glob.glob(os.path.join(glob.glob(os.path.join(BASE, piece))[0], "animations", anim + "-????????", d, "*.png")))[i]).convert("RGBA")
    full = Image.new("RGBA", (128, 128))
    m = (128 - img.width) // 2
    full.paste(img, (m, m))
    return full


def blow(gun):
    icon, size, colors = armas.icon(SHAPE.get(gun, gun)), length(gun) * 1.08, palette(gun)
    for d in DIRS:
        out = os.path.join(ITEMS, gun, "golpe-uma-mao-2", d)
        os.makedirs(out, exist_ok=True)
        for i, poses in ((0, RAISED), (8, STRUCK)):
            hand, angle, shown = poses[d]
            img = place(icon, size, colors, hand, angle, shown, THIN.get(gun, 1.0))
            bare = layer("bare", "golpe-uma-mao-2", d, i)
            hair = layer("items/hair-*", "golpe-uma-mao-2", d, i)
            for y in range(128):
                for x in range(128):
                    if not img.getpixel((x, y))[3]:
                        continue
                    fist = math.dist((x - 64, y - 64), hand) < 4.6 and bare.getpixel((x, y))[3] > 127
                    behind = d == "south" and i == 0 and (bare.getpixel((x, y))[3] > 127 or hair.getpixel((x, y))[3] > 127)
                    if fist or behind:
                        img.putpixel((x, y), (0, 0, 0, 0))
            img.save(os.path.join(out, f"{i}.png"))
        blank = Image.new("RGBA", (128, 128))
        for i in range(1, 8):
            blank.save(os.path.join(out, f"{i}.png"))


# Mão direita no item parado, a partir do centro.
REST = {"south": (-17, 9), "south-east": (-10, 10), "east": (-1, 11), "north-east": (12, 9), "north": (16, 9)}


# Item parado que saiu na mão errada ou solto numa direção: vale o desenho de outra, levado para a mão desta.
OTHER = {("glock-17", "north-east"): "east", ("m67", "east"): "south-east"}


def resting(gun, d):
    o = OTHER.get((gun, d), d)
    lay = Image.open(os.path.join(ITEMS, gun, "rotacoes", o + ".png")).convert("RGBA")
    out = Image.new("RGBA", lay.size)
    near = -4 if (gun, d) == ("glock-17", "north-east") else 0
    out.paste(lay, (REST[d][0] - REST[o][0] + near, REST[d][1] - REST[o][1]))
    return out


def idle(gun):
    for d in DIRS:
        rest = Image.open(os.path.join(BASE, "bare", "rotations", d + ".png")).convert("RGBA")
        gunlay = resting(gun, d)
        full = Image.new("RGBA", (128, 128))
        full.paste(rest, ((128 - rest.width) // 2,) * 2)
        x, y = REST[d][0] + 64, REST[d][1] + 64
        box = (x - 9, y - 16, x + 9, y + 5)
        want = full.crop(box).tobytes()
        out = os.path.join(ITEMS, gun, "parado", d)
        os.makedirs(out, exist_ok=True)
        for i in range(8):
            body, best = layer("bare", "parado", d, i), None
            for dx in range(-3, 4):
                for dy in range(-3, 4):
                    have = body.crop((box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy)).tobytes()
                    miss = sum(abs(a - b) for a, b in zip(want, have)) + 60 * (abs(dx) + abs(dy))
                    if best is None or miss < best[0]:
                        best = (miss, dx, dy)
            img = Image.new("RGBA", (128, 128))
            m = (128 - gunlay.width) // 2
            img.paste(gunlay, (m + best[1], m + best[2]))
            if (gun, d) in REPLACE:
                img = in_hand(gun, armas.icon(SHAPE.get(gun, gun)), length(gun) * 1.05, palette(gun), "parado", d, i)
            img.save(os.path.join(out, f"{i}.png"))


# Itens parados que saíram errados numa direção: ali a arma é posta como o taco parado.
REPLACE = {("espada-longa", "north-east"), ("faca-pequena", "north")}


@functools.lru_cache(maxsize=None)
def guide(d, i, anim="andando"):
    """Onde o taco está nesta animação (já corrigida): punho, ângulo e quanto do comprimento aparece."""
    bat = Image.open(os.path.join(ITEMS, "taco", anim, d, f"{i}.png")).convert("RGBA")
    m = 64 - bat.width // 2
    px = [(x + m - 64, y + m - 64) for x in range(bat.width) for y in range(bat.height) if bat.getpixel((x, y))[3] > 127]
    body = [layer("bare", anim, d, i), layer("items/bottoms-*", anim, d, i), layer("items/top-*", anim, d, i)]
    skin = lambda x, y: body[0].getpixel((x + 64, y + 64))[3] > 127 and not any(b.getpixel((x + 64, y + 64))[3] > 127 for b in body[1:])
    # A cabeça do taco é a ponta mais baixa ou mais à frente; o punho, a pele que encosta no começo da parte visível.
    head = max(px, key=lambda p: p[1] * 1.0 + (p[0] * 0.8 if d not in ("south", "north") else 0))
    main = [p for p in px if math.dist(p, head) < 21]
    start = max(main, key=lambda p: math.dist(p, head) if any(skin(p[0] + a, p[1] + b) for a in (-1, 0, 1) for b in (-1, 0, 1)) else 0)
    near = [p for p in main if math.dist(p, head) < 6]
    tip = (sum(p[0] for p in near) / len(near), sum(p[1] for p in near) / len(near))
    base = [p for p in main if math.dist(p, start) < 3.5]
    base = (sum(p[0] for p in base) / len(base), sum(p[1] for p in base) / len(base))
    angle = math.degrees(math.atan2(tip[1] - base[1], tip[0] - base[0]))
    hand = (base[0] - 3 * math.cos(math.radians(angle)), base[1] - 3 * math.sin(math.radians(angle)))
    return hand, angle, min(1.0, math.dist(hand, head) / 25)


def in_hand(gun, icon, size, colors, anim, d, i):
    """A arma posta como o taco neste quadro, com a mão e o antebraço por cima."""
    hand, angle, shown = guide(d, i, anim)
    img = place(icon, size, colors, hand, angle, shown, THIN.get(gun, 1.0))
    body = [layer("bare", anim, d, i), layer("items/bottoms-*", anim, d, i), layer("items/top-*", anim, d, i)]
    for y in range(128):
        for x in range(128):
            if img.getpixel((x, y))[3] and math.dist((x - 64, y - 64), hand) < 7:
                if body[0].getpixel((x, y))[3] > 127 and not any(b.getpixel((x, y))[3] > 127 for b in body[1:]):
                    img.putpixel((x, y), (0, 0, 0, 0))
    return img


def walk(gun):
    icon, size, colors = armas.icon(SHAPE.get(gun, gun)), length(gun) * 1.05, palette(gun)
    for d in DIRS:
        out = os.path.join(ITEMS, gun, "andando", d)
        os.makedirs(out, exist_ok=True)
        for i in range(8):
            if d in ("south", "north"):
                # De frente e de costas o braço quase não gira: a arma parada só acompanha a mão, e não muda de cara ao parar.
                rest = Image.open(os.path.join(ITEMS, gun, "parado", d, "0.png")).convert("RGBA")
                (ax, ay), (bx, by) = REST[d] if d == "south" else guide(d, 0, "parado")[0], guide(d, i)[0]
                img = Image.new("RGBA", (128, 128))
                img.paste(rest, (round(bx - ax), round(by - ay)))
            else:
                img = in_hand(gun, icon, size, colors, "andando", d, i)
            img.save(os.path.join(out, f"{i}.png"))


if __name__ == "__main__":
    if sys.argv[1] == "parado":  # só o parado, que é o próprio item do PixelLab: o andar e o golpe vêm de lá também (tools/40)
        for gun in sys.argv[2].split(","):
            idle(gun)
        raise SystemExit
    for gun in sys.argv[1].split(","):
        blow(gun)
        idle(gun)
        walk(gun)
        print(gun, "comprimento", round(length(gun)), flush=True)
