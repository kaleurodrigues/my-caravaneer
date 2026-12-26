"""Retoques por código na camada de uma arma já vestida, com o ok de kaleu. Não gasta gerações nem muda o PixelLab.

- tira os pedacinhos soltos anotados em LOOSE;
- completa a ponta do cano cortada (o PixelLab corta a uns 32 pontos do centro) com a ponta de um quadro inteiro.
Lê assets/personagens/<corpo>/equipamento/extraido (tools/39 baixa) e grava em assets/armas/itens/<corpo>/<arma>/<animação>.
Uso: python3 tools/40_retoques_arma.py <corpo> <arma> <animação>
"""
import glob
import os
import sys

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DIRS = ["south", "south-east", "east", "north-east", "north"]
# (arma, animação, direção) -> quadros cortados, quadro com a ponta inteira e quantas colunas ela tem a mais. Quadros a partir de 0.
TIPS = {("mosin-nagant-3", "andando-arma-longa", "south-east"): ([0, 1, 2, 3, 4, 5], 6, 3),
        ("mosin-nagant-3", "parado-arma-longa", "south-east"): ([0, 1, 2, 3, 4, 5], 6, 6),
        ("mosin-nagant-3", "parado-arma-longa", "south"): ([0, 1, 2, 3, 4, 5, 6], 7, 2)}
# (arma, animação, direção, quadro) -> apagar o que está à esquerda desta coluna. Limpeza automática não serve: tira pedaços bons do cano.
LOOSE = {("mosin-nagant-3", "andando-arma-longa", "south-east", 3): 46, ("mosin-nagant-3", "andando-arma-longa", "south", 7): 42}

# (arma, animação, direção) -> apagar, em todos os quadros, os pedaços separados que terminam antes desta coluna.
PIECES = {("mosin-nagant-3", "parado-arma-longa", "south-east"): 44, ("mosin-nagant-3", "parado-arma-longa", "south"): 47}


def drop_pieces(img, limit):
    """Apaga só os pedaços sem ligação com o resto que ficam inteiros à esquerda da coluna `limit`."""
    img, px = img.copy(), img.load()
    left = {(x, y) for x in range(img.width) for y in range(img.height) if px[x, y][3] > 0}
    while left:
        todo, part = [left.pop()], []
        while todo:
            x, y = todo.pop()
            part.append((x, y))
            for q in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                if q in left:
                    left.remove(q)
                    todo.append(q)
        if max(x for x, _ in part) < limit:
            for p in part:
                img.putpixel(p, (0, 0, 0, 0))
    return img


def erase(img, limit):
    """Apaga o que está à esquerda da coluna `limit`: só para pedaços soltos conferidos a olho."""
    img = img.copy()
    img.paste((0, 0, 0, 0), (0, 0, limit, img.height))
    return img


def column(img, x):
    return [y for y in range(img.height) if img.getpixel((x, y))[3] > 127]


def complete(img, source, extra):
    """Põe depois da última coluna as últimas `extra` colunas do quadro inteiro, na altura do cano."""
    img, end, src = img.copy(), img.getbbox()[2] - 1, source.getbbox()[2] - 1
    here, there = column(img, end), column(source, src - extra)
    dy = round(sum(here) / len(here) - sum(there) / len(there))
    for i in range(1, extra + 1):
        for y in column(source, src - extra + i):
            img.putpixel((end + i, y + dy), source.getpixel((src - extra + i, y)))
    return img


if __name__ == "__main__":
    body, gun, anim = sys.argv[1:4]
    src = glob.glob(os.path.join(ROOT, "assets", "personagens", body, "equipamento", "extraido", "items", f"*-{gun}-*", "animations", anim + "-*"))[0]
    for d in DIRS:
        frames = [Image.open(f).convert("RGBA") for f in sorted(glob.glob(os.path.join(src, d, "*.png")))]
        frames = [erase(f, LOOSE.get((gun, anim, d, i), 0)) for i, f in enumerate(frames)]
        frames = [drop_pieces(f, PIECES.get((gun, anim, d), 0)) for f in frames]
        cut, whole, extra = TIPS.get((gun, anim, d), ([], 0, 0))
        for i in cut:
            frames[i] = complete(frames[i], frames[whole], extra)
        out = os.path.join(ROOT, "assets", "armas", "itens", body, gun, anim, d)
        os.makedirs(out, exist_ok=True)
        for i, f in enumerate(frames):
            f.save(os.path.join(out, f"{i}.png"))
        print(d, "pontas completadas", len(cut))
