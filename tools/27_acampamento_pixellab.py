"""Redesenha no PixelLab as construções do acampamento desenhadas por tools/09_acampamento.py.

Usa a mesma edição das localidades (tools/16_construcoes_pixellab.py): a forma e o lugar de cada peça
ficam, então as sombras, as posições e os cliques do acampamento continuam valendo. Tudo cabe numa folha
de 512x512 (25 créditos). A barraca vai três vezes, para o acampamento cheio não repetir a mesma.

Uso: python3 tools/27_acampamento_pixellab.py folha            monta a folha, sem gastar
     python3 tools/27_acampamento_pixellab.py gerar [semente]   custa créditos: só com o ok de kaleu
     python3 tools/27_acampamento_pixellab.py cortar            separa as peças e põe no jogo
"""
import importlib.util
import json
import os
import random
import shutil
import sys

from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("construcoes", os.path.join(HERE, "16_construcoes_pixellab.py"))
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)

SPRITES = os.path.join(HERE, "..", "public", "sprites", "acampamento")
c.OUT = os.path.join(HERE, "..", "assets", "acampamento")
c.BASE = os.path.join(c.OUT, "base")
c.SHEETS = os.path.join(c.OUT, "folhas")

PIECES = ["tenda", "oficina", "equipamento", "cargas", "transportes", "cocho", "fardo", "fogueira", "tronco",
          "pedra-0", "pedra-1", "arbusto"]
TENTS = ["barraca", "barraca-1", "barraca-2"]
TEXT = (
    "Sheet of separate objects of a desert caravan camp: big patched canvas command tent, open workshop awning with a "
    "workbench and tools, weapon rack with a chest, pile of wooden crates, barrels and sacks, hitching rail with saddles, "
    "water trough, hay bale, stone campfire ring with logs, log seat, small sleeping tents of worn canvas with patches and "
    "ropes, rocks, dry bush. Materials: faded beige canvas, old wood, rope, rusty scrap metal."
)


def sheet():
    for name in TENTS[1:]:
        shutil.copy(os.path.join(c.BASE, "barraca.png"), os.path.join(c.BASE, name + ".png"))
    c.groups = lambda: {"acampamento": (PIECES + TENTS, TEXT)}
    c.build()


def specks(img):
    """Tira os pontos brancos que o recorte do fundo deixou na beirada."""
    src, out = img.load(), img.copy()
    for y in range(1, img.height - 1):
        for x in range(1, img.width - 1):
            around = [src[x + a, y + b] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]
            if src[x, y][3] and min(src[x, y][:3]) > 225 and any(not p[3] for p in around):
                solid = [p for p in around if p[3] and min(p[:3]) <= 225]
                out.putpixel((x, y), min(solid, key=sum) if solid else (0, 0, 0, 0))
    return out


def connected(img, base):
    """Só o que está ligado à forma do molde: o resto é pedaço da peça vizinha."""
    px, mold = img.load(), base.load()
    todo = [(x, y) for y in range(img.height) for x in range(img.width) if px[x, y][3] and mold[x, y][3]]
    seen = set(todo)
    while todo:
        x, y = todo.pop()
        for q in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
            if q not in seen and 0 <= q[0] < img.width and 0 <= q[1] < img.height and px[q][3]:
                seen.add(q)
                todo.append(q)
    out = Image.new("RGBA", img.size)
    for q in seen:
        out.putpixel(q, px[q])
    return out


def trough(img):
    """O PixelLab fez do cocho um tronco inteiro: abre a cava e põe a ração, no lugar em que estava no molde."""
    base = c.load("cocho")
    feed = Image.new("L", base.size)
    feed.putdata([255 if a and r > 200 and g > 160 else 0 for r, g, _, a in base.getdata()])
    feed = feed.filter(ImageFilter.MedianFilter(3))
    m, out, rnd = feed.load(), img.copy(), random.Random(3)
    palha = [(242, 210, 127), (219, 176, 92), (219, 176, 92), (181, 130, 64)]
    for y in range(2, img.height - 2):
        for x in range(2, img.width - 2):
            if not m[x, y]:
                continue
            if not m[x, y - 1] or not m[x, y - 2] or not m[x - 1, y]:
                color = (61, 36, 24)  # parede de dentro, na sombra
            elif not m[x, y + 1]:
                color = (133, 89, 44)
            else:
                color = rnd.choice(palha)
            out.putpixel((x, y), color + (255,))
    return out


def cloth(img, tint):
    """Outra cor de lona para a barraca verde, com as mesmas dobras e remendos."""
    out = img.copy()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = img.getpixel((x, y))
            if a and g >= r - 2 and g > b + 6:
                out.putpixel((x, y), tuple(min(255, round(g * k)) for k in tint) + (a,))
    return out


def install():
    c.cut("acampamento-0")
    # A sela passa bastante da forma do molde: a trave leva um recorte mais folgado.
    x, y = json.load(open(os.path.join(c.SHEETS, "acampamento-0.json")))["at"]["transportes"]
    base = c.load("transportes")
    wide = base.getchannel("A").point(lambda a: 255 if a else 0).filter(ImageFilter.MaxFilter(37))
    rail = Image.new("RGBA", base.size)
    whole = Image.open(os.path.join(c.SHEETS, "acampamento-0.png")).convert("RGBA")
    rail.paste(whole.crop((x, y, x + base.width, y + base.height)), (0, 0), wide)
    connected(rail, base).save(os.path.join(c.OUT, "transportes.png"))

    def art(name):
        return Image.open(os.path.join(c.OUT, name + ".png")).convert("RGBA")

    for name in PIECES + ["barraca"]:
        img = specks(specks(art(name)))
        (trough(img) if name == "cocho" else img).save(os.path.join(SPRITES, name + ".png"))
    # As três barracas saíram iguais: as outras duas mudam a cor da lona.
    tent = specks(specks(art("barraca")))
    path = os.path.join(SPRITES, "manifest.json")
    manifest = json.load(open(path))
    for name, tint in zip(TENTS[1:], ((1.2, 1.03, 0.74), (1.12, 0.74, 0.55))):
        cloth(tent, tint).save(os.path.join(SPRITES, name + ".png"))
        shutil.copy(os.path.join(SPRITES, "barraca-sombra.png"), os.path.join(SPRITES, name + "-sombra.png"))
        manifest[name] = manifest["barraca"]
    with open(path, "w") as f:
        json.dump(manifest, f, indent=1)
        f.write("\n")


if __name__ == "__main__":
    if sys.argv[1] == "folha":
        sheet()
    elif sys.argv[1] == "gerar":
        c.generate("acampamento-0", int(sys.argv[2]) if len(sys.argv) > 2 else 7)
    else:
        install()
