"""Armas longas sem gastar gerações: cada uma, do ícone original, no lugar da Mosin já vestida e corrigida.

A Mosin (assets/armas/itens/<corpo>/mosin-nagant-3) dá a linha, o punho e o que as mãos e o corpo cobrem em cada quadro do parado,
do andar e da mira; cada arma entra com o próprio comprimento e o próprio punho.
Uso: python3 tools/46_armas_longas.py <arma,arma,...>
"""
import functools
import importlib
import math
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

one = importlib.import_module("45_golpe_arma")
fix = importlib.import_module("40_retoques_arma")
GUIDE = os.path.join(one.ITEMS, "mosin-nagant-3")
# arma -> comprimento no corpo (a Mosin tem 54) e onde fica o punho, da coronha à boca.
GUNS = {
    "cano-serrado": (28, 0.27), "smle": (51, 0.32), "izh-18": (49, 0.32), "winchester-21": (51, 0.32), "remington-870": (46, 0.3),
    "m1-garand": (50, 0.32), "uzi": (24, 0.55), "akm": (42, 0.36), "m16": (46, 0.34), "fn-p90": (31, 0.42), "mg-42": (55, 0.32), "m21": (52, 0.33),
    "m1-bazooka": (54, 0.4), "m32-mgl": (38, 0.36), "m-134": (46, 0.3), "besta-de-precisao": (40, 0.34), "steyr-hs50": (56, 0.33),
    "dragunov": (54, 0.34), "fn-fal": (50, 0.33), "aa-12": (44, 0.36), "lanca-chamas": (46, 0.3),
}
# De frente, na mira, estas são largas demais para virar só um cano.
WIDE = {"m1-bazooka", "m32-mgl", "m-134", "besta-de-precisao", "fn-p90", "lanca-chamas", "mg-42", "aa-12"}
# Referências próprias (tools/37), onde o ícone da loja não serve na mão, e quanto girar para ficarem na diagonal.
OWN = {"uzi": 23, "lanca-chamas": 6}
# O arco visto de cima, no ícone, fica alto demais de lado: quanto da largura fica.
THIN = {"besta-de-precisao": 0.62}
ANIMS = {"parado-arma-longa": range(8), "andando-arma-longa": range(8), "mirando-arma-longa": (0, 6, 7)}


@functools.lru_cache(maxsize=None)
def body(anim, d, i):
    """O corpo nu e o que a roupa e o cabelo cobrem neste quadro."""
    return one.layer("bare", anim, d, i), [one.layer(p, anim, d, i) for p in ("items/bottoms-*", "items/top-*", "items/hair-*")]


@functools.lru_cache(maxsize=None)
def mosin(anim, d, i):
    """A camada da Mosin e a linha dela: meio da coronha e ponta do cano, a partir do centro."""
    img = Image.open(os.path.join(GUIDE, anim, d, f"{i}.png")).convert("RGBA")
    full = Image.new("RGBA", (128, 128))
    full.paste(img, ((128 - img.width) // 2,) * 2)
    px = [(x - 64, y - 64) for x in range(128) for y in range(128) if full.getpixel((x, y))[3] > 127]
    p, q = max(((p, q) for p in px[::2] for q in px[::2]), key=lambda t: math.dist(*t))
    left = d == "north" or (d == "north-east" and not anim.startswith("mirando"))
    if d == "north-east" and anim.startswith("mirando"):
        butt, muzzle = sorted((p, q), key=lambda t: -t[1])
    else:
        butt, muzzle = sorted((p, q), reverse=left)
    mean = lambda c, r: tuple(sum(v[k] for v in px if math.dist(v, c) < r) / sum(math.dist(v, c) < r for v in px) for k in (0, 1))
    return full, mean(butt, 5), mean(muzzle, 3)


@functools.lru_cache(maxsize=None)
def shape(gun):
    """O ícone, os extremos dele ao longo da arma, a linha do cano e as cores."""
    icon = one.armas.icon(gun)
    if gun in OWN:
        icon = Image.open(os.path.join(one.ROOT, "assets", "armas", "referencias", gun + "-1.png")).convert("RGBA")
        icon = icon.resize((icon.width * 3, icon.height * 3), 0).rotate(OWN[gun], expand=True, resample=0)
        icon = icon.crop(icon.getbbox())
    px = icon.load()
    solid = [(x, y) for x in range(icon.width) for y in range(icon.height) if px[x, y][3] > 127]
    along = lambda p: (p[0] - p[1]) / math.sqrt(2)
    low, high = min(map(along, solid)), max(map(along, solid))
    barrel = [p for p in solid if low + (high - low) * 0.6 < along(p) < high]
    across = sorted((x + y) / math.sqrt(2) for x, y in barrel)[len(barrel) // 2]
    seen = Counter(px[p][:3] for p in solid)
    return icon, low, high, across, [c for c, _ in seen.most_common(24)]


def put(gun, grip, angle, shown, flip, thin=1.0):
    """Desenha a arma com o punho em `grip`; `flip` deixa o carregador para baixo quando ela aponta para a esquerda."""
    icon, low, high, across, colors = shape(gun)
    size, where = GUNS[gun]
    k, px, n = (high - low) / size, icon.load(), 5
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    out, reach = Image.new("RGBA", (128, 128)), size + 12
    for oy in range(max(0, int(64 + grip[1] - reach)), min(128, int(64 + grip[1] + reach))):
        for ox in range(max(0, int(64 + grip[0] - reach)), min(128, int(64 + grip[0] + reach))):
            votes = Counter()
            for i in range(n):
                for j in range(n):
                    dx, dy = ox - 64 + (i + 0.5) / n - 0.5 - grip[0], oy - 64 + (j + 0.5) / n - 0.5 - grip[1]
                    a, t = (dx * c + dy * s) / shown + size * where, (-dx * s + dy * c) / thin * (-1 if flip else 1)
                    u, v = low + a * k, across + t * k
                    x, y = round((u + v) / math.sqrt(2)), round((v - u) / math.sqrt(2))
                    if 0 <= x < icon.width and 0 <= y < icon.height and px[x, y][3] > 127:
                        votes[px[x, y][:3]] += 1
            if sum(votes.values()) >= n * n * 0.42:
                inner = {q: m for q, m in votes.items() if sum(q) > 110} or votes
                out.putpixel((ox, oy), max(inner, key=inner.get) + (255,))
    line, src = out.copy(), out.load()
    for y in range(1, 127):
        for x in range(1, 127):
            if not src[x, y][3] and any(src[x + a, y + b][3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                line.putpixel((x, y), (18, 14, 14, 255))
    return line


def frame(gun, anim, d, i):
    aiming = anim.startswith("mirando") and i >= 6
    if aiming and d in ("south", "north"):
        if d == "north" or gun not in WIDE:
            return fix.straight_barrel(one.BODY, d) if d == "south" else hide(fix.straight_barrel(one.BODY, d), None, anim, d, i)
        img = put(gun, (1, -12), 100, 0.45, False, 0.8)
        return hide(img, img, anim, d, i)
    guide, butt, muzzle = mosin(anim, d, i)
    shown = min(1.0, math.dist(butt, muzzle) / 52)
    aim_ne = aiming and d == "north-east"
    if d in ("north", "north-east") or shown > 0.9:
        shown = 0.9 if aim_ne else max(shown, 0.94)
    angle = math.degrees(math.atan2(muzzle[1] - butt[1], muzzle[0] - butt[0]))
    grip = tuple(b + (m - b) * 0.31 for b, m in zip(butt, muzzle))
    if aim_ne:  # a coronha está atrás do rosto: o que se vê da Mosin começa depois do punho
        grip = tuple(b - (m - b) * 0.18 for b, m in zip(butt, muzzle))
    img = put(gun, grip, angle, shown, math.cos(math.radians(angle)) < -0.05, THIN.get(gun, 1.0))
    if aim_ne:  # o começo da coronha fica entre o rosto e o ombro
        img.paste((0, 0, 0, 0), (0, 0, round(64 + butt[0] - 3), 128))
    return hide(img, guide, anim, d, i)


def hide(img, guide, anim, d, i):
    """Tira da arma o que fica atrás: das mãos, onde a Mosin também some, e do corpo todo quando ele está de costas."""
    bare, cover = body(anim, d, i)
    back = d == "north" or (d == "north-east" and not (anim.startswith("mirando") and i >= 6))
    for y in range(128):
        for x in range(128):
            if not img.getpixel((x, y))[3] or (guide and guide.getpixel((x, y))[3] > 127 and not (guide is img)):
                continue
            dressed = any(c.getpixel((x, y))[3] > 127 for c in cover)
            skin = bare.getpixel((x, y))[3] > 127 and not dressed
            if (back and (skin or dressed)) or (skin and guide is not None and not (guide is img and y > 56)):
                img.putpixel((x, y), (0, 0, 0, 0))
    return img


if __name__ == "__main__":
    for gun in sys.argv[1].split(","):
        for anim, frames in ANIMS.items():
            for d in one.DIRS:
                out = os.path.join(one.ITEMS, gun, anim, d)
                os.makedirs(out, exist_ok=True)
                for i in frames:
                    frame(gun, anim, d, i).save(os.path.join(out, f"{i}.png"))
