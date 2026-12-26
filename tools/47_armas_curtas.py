"""Pistolas, Uzi, besta de mão, arremesso e soco-inglês sem gastar gerações: o ícone original posto na mão direita.

O corpo e a roupa são do PixelLab (parado, andando, atirando-pistola e golpe-uma-mao-2); a mão vem do andar do taco (tools/45).
Uso: python3 tools/47_armas_curtas.py <arma,arma,...>
"""
import importlib
import math
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

one = importlib.import_module("45_golpe_arma")
# arma -> onde a mão pega no ícone, para que lado ele aponta (graus), e o tamanho dele no corpo.
PISTOLS = {"besta-de-mao": ((10, 46), -42, 25), "luger-p08": ((21, 40), -32, 19), "glock-17": ((18, 40), -30, 17), "colt-python": ((14, 45), -31, 21),
           "sw-500": ((13, 46), -31, 22), "uzi": ((31, 27), 0, 21)}
THROWN = {"coquetel-molotov": ((22, 44), -45, 19), "m67": ((24, 34), -90, 10)}
FIST = {"soco-ingles": 9}
# Mão direita na pose de tiro, para onde a arma aponta e quanto do comprimento aparece.
SHOT = {"south": ((-9, -1), 98, 0.6), "south-east": ((11, 2), 27, 0.9), "east": ((22, -9), 0, 1.0), "north-east": ((24, -21), -27, 0.95), "north": ((8, -26), -90, 0.7)}
# Com o braço caído, o cano aponta para o chão, um pouco à frente.
DOWN = {"south": 95, "south-east": 62, "east": 58, "north-east": 58, "north": 85}


def put(icon, anchor, facing, size, hand, angle, shown=1.0, flip=False):
    px, n = icon.load(), 5
    solid = [(x, y) for x in range(icon.width) for y in range(icon.height) if px[x, y][3] > 127]
    fc, fs = math.cos(math.radians(facing)), math.sin(math.radians(facing))
    along = [x * fc + y * fs for x, y in solid]
    k = (max(along) - min(along)) / size
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    out, reach = Image.new("RGBA", (128, 128)), size + 8
    for oy in range(max(0, int(64 + hand[1] - reach)), min(128, int(64 + hand[1] + reach))):
        for ox in range(max(0, int(64 + hand[0] - reach)), min(128, int(64 + hand[0] + reach))):
            votes = Counter()
            for i in range(n):
                for j in range(n):
                    dx, dy = ox - 64 + (i + 0.5) / n - 0.5 - hand[0], oy - 64 + (j + 0.5) / n - 0.5 - hand[1]
                    a, t = (dx * c + dy * s) / shown * k, (-dx * s + dy * c) * k * (-1 if flip else 1)
                    x, y = round(anchor[0] + a * fc - t * fs), round(anchor[1] + a * fs + t * fc)
                    if 0 <= x < icon.width and 0 <= y < icon.height and px[x, y][3] > 127:
                        votes[px[x, y][:3]] += 1
            if sum(votes.values()) >= n * n * 0.45:
                inner = {q: m for q, m in votes.items() if sum(q) > 110} or votes
                out.putpixel((ox, oy), max(inner, key=inner.get) + (255,))
    line, src = out.copy(), out.load()
    for y in range(1, 127):
        for x in range(1, 127):
            if not src[x, y][3] and any(src[x + a, y + b][3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                line.putpixel((x, y), (18, 14, 14, 255))
    return line


def drawing(gun, d):
    """O ícone da arma; o da Uzi sem a coronha dobrada, que vira borrão, e, de frente e de costas, sem o carregador, que sairia de lado."""
    icon = one.armas.icon(gun).copy()
    if gun == "uzi":
        icon.paste((0, 0, 0, 0), (0, 19, 14, icon.height))
        if d in ("south", "north"):
            icon.paste((0, 0, 0, 0), (0, 32, icon.width, icon.height))
    return icon


def under_hand(img, anim, d, i, hand, r):
    """A mão fica por cima do cabo."""
    bare = one.layer("bare", anim, d, i)
    cover = [one.layer(p, anim, d, i) for p in ("items/bottoms-*", "items/top-*")]
    for y in range(128):
        for x in range(128):
            if img.getpixel((x, y))[3] and math.dist((x - 64, y - 64), hand) < r:
                if bare.getpixel((x, y))[3] > 127 and not any(c.getpixel((x, y))[3] > 127 for c in cover):
                    img.putpixel((x, y), (0, 0, 0, 0))
    return img


def save(img, gun, anim, d, i):
    out = os.path.join(one.ITEMS, gun, anim, d)
    os.makedirs(out, exist_ok=True)
    img.save(os.path.join(out, f"{i}.png"))


def carried(gun, anchor, facing, size, r):
    """Parado e andando, com o braço caído."""
    for anim in ("parado", "andando"):
        for d in one.DIRS:
            icon = drawing(gun, d)
            for i in range(8):
                hand = one.guide(d, i, anim)[0]
                img = put(icon, anchor, facing, size, hand, -80 if gun == "coquetel-molotov" else DOWN[d], 1.0, d == "north" and gun not in THROWN)
                save(under_hand(img, anim, d, i, hand, r), gun, anim, d, i)


def make(gun):
    icon = one.armas.icon(gun)
    if gun in PISTOLS:
        anchor, facing, size = PISTOLS[gun]
        carried(gun, anchor, facing, size, 3.6)
        for d, (hand, angle, shown) in SHOT.items():
            img = put(drawing(gun, d), anchor, facing, size, hand, angle, shown)
            save(under_hand(img, "atirando-pistola", d, 8, hand, 3.0), gun, "atirando-pistola", d, 8)
            low = one.layer("bare", "atirando-pistola", d, 1)
            save(Image.new("RGBA", low.size), gun, "atirando-pistola", d, 1)
    elif gun in THROWN:
        anchor, facing, size = THROWN[gun]
        carried(gun, anchor, facing, size, 2.6)
        for d, (hand, angle, _) in one.RAISED.items():
            img = put(icon, anchor, facing, size, hand, -90 if gun == "m67" else angle)
            save(under_hand(img, "golpe-uma-mao-2", d, 0, hand, 2.6), gun, "golpe-uma-mao-2", d, 0)
            save(Image.new("RGBA", (128, 128)), gun, "golpe-uma-mao-2", d, 8)  # já saiu da mão
    elif gun in FIST:
        size = FIST[gun]
        middle = (icon.width // 2, icon.height // 2)
        for anim, frames in (("parado", range(8)), ("andando", range(8))):
            for d in one.DIRS:
                for i in frames:
                    save(put(icon, middle, -30, size, one.guide(d, i, anim)[0], 20, 0.75), gun, anim, d, i)
        for i, poses in ((0, one.RAISED), (8, one.STRUCK)):
            for d, (hand, angle, _) in poses.items():
                save(put(icon, middle, -30, size, hand, angle + 90, 0.75), gun, "golpe-uma-mao-2", d, i)


if __name__ == "__main__":
    for gun in sys.argv[1].split(","):
        make(gun)
