"""Monta as folhas do jogo com as animações de arma longa e as armas, a partir do que já foi baixado. Não gasta nada.

Corpo e roupa vêm de assets/personagens/<corpo>/equipamento/extraido (tools/39); as armas, já retocadas, de
assets/armas/itens (tools/40). Entram em public/sprites/personagens e no manifest.json, ao lado das do tools/04 (que, se rodar
de novo, apaga estas: rodar este depois).
Uso: python3 tools/43_folhas_arma_longa.py
"""
import glob
import json
import os

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public", "sprites", "personagens")
DIRS = ["south", "south-east", "east", "north-east", "north"]
FRAME, COLS = 88, 8
BODY = "masculino"
ANIMS = ["parado-arma-longa", "andando-arma-longa"]
CLOTHES = {"bare": ("corpo", "base"), "items/bottoms-calca-inicial": ("calca", "inicial"), "items/top-camisa-inicial": ("camisa", "inicial"),
           "items/hair-cabelo-curto": ("cabelo", "curto")}
# arma no PixelLab -> id do item no jogo
GUNS = {"mosin-nagant-3": "mosin-nagant", "besta-2": "besta"}


def sheet(folders):
    img = Image.new("RGBA", (FRAME * COLS, FRAME * len(DIRS)))
    for y, d in enumerate(DIRS):
        frames = sorted(glob.glob(os.path.join(folders, d, "*.png")))
        assert len(frames) == COLS, (folders, d, len(frames))
        for x, f in enumerate(frames):
            im = Image.open(f).convert("RGBA")
            m = (im.width - FRAME) // 2
            cut = im.crop((m, m, m + FRAME, m + FRAME))
            assert sum(im.getchannel("A").histogram()[1:]) == sum(cut.getchannel("A").histogram()[1:]), ("não cabe no quadro", f)
            img.paste(cut, (x * FRAME, y * FRAME))
    return img


path = os.path.join(OUT, "manifest.json")
manifest = json.load(open(path))
entry = manifest["bodies"][BODY]
base = os.path.join(ROOT, "assets", "personagens", BODY, "equipamento", "extraido")
for anim in ANIMS:
    sources = [(glob.glob(os.path.join(base, piece + "*", "animations", anim + "-*"))[0], *where) for piece, where in CLOTHES.items()]
    for gun, item in GUNS.items():
        folder = os.path.join(ROOT, "assets", "armas", "itens", BODY, gun, anim)
        if os.path.isdir(folder):
            sources.append((folder, "maos", item))
    for folder, layer, option in sources:
        img, name = sheet(folder), f"{layer}-{option}-{anim}.png"
        img.save(os.path.join(OUT, BODY, name))
        entry["layers"].setdefault(layer, {}).setdefault(option, {})[anim] = f"{BODY}/{name}"
        if layer == "corpo":
            # O andar usa o chão do parado: os dois têm o mesmo centro, e assim o boneco não pula ao começar a andar.
            foot = entry["animations"].get(ANIMS[0], {}).get("footY") if anim != ANIMS[0] else img.crop((0, 0, FRAME, FRAME)).getchannel("A").point(lambda a: 255 if a > 128 else 0).getbbox()[3]
            entry["animations"][anim] = {"frameWidth": FRAME, "frameHeight": FRAME, "frames": COLS, "footY": foot}
        print(name)
json.dump(manifest, open(path, "w"), indent=1, ensure_ascii=False)
