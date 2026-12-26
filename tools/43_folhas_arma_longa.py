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
ANIMS = ["parado-arma-longa", "andando-arma-longa", "mirando-arma-longa", "golpe-uma-mao"]
# Armas de uma mão usam o parado e o andar normais: só a camada delas é nova.
PLAIN = ["parado", "andando"]
# Nome no PixelLab, quando é outro.
SOURCE = {"golpe-uma-mao": "golpe-uma-mao-2"}
# Quadros usados: na mira, só o começo do gesto e a pose pronta (no meio, a mão direita passa pela orelha no sudeste).
PICK = {"mirando-arma-longa": [0, 6, 7], "golpe-uma-mao": [0, 8]}
CLOTHES = {"bare": ("corpo", "base"), "items/bottoms-calca-inicial": ("calca", "inicial"), "items/top-camisa-inicial": ("camisa", "inicial"),
           "items/hair-cabelo-curto": ("cabelo", "curto")}
# arma no PixelLab -> id do item no jogo
GUNS = {"mosin-nagant-3": "mosin-nagant", "besta-2": "besta", "taco": "taco"}


def sheet(folders, anim):
    pick = PICK.get(anim, list(range(COLS)))
    img = Image.new("RGBA", (FRAME * len(pick), FRAME * len(DIRS)))
    for y, d in enumerate(DIRS):
        frames = sorted(glob.glob(os.path.join(folders, d, "*.png")))
        assert len(frames) == (9 if anim == "golpe-uma-mao" else COLS), (folders, d, len(frames))
        for x, f in enumerate(frames[i] for i in pick):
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
for anim in ANIMS + PLAIN:
    source = SOURCE.get(anim, anim)
    sources = [] if anim in PLAIN else [(glob.glob(os.path.join(base, piece + "*", "animations", source + "-????????"))[0], *where) for piece, where in CLOTHES.items()]
    for gun, item in GUNS.items():
        folder = os.path.join(ROOT, "assets", "armas", "itens", BODY, gun, source)
        if os.path.isdir(folder):
            sources.append((folder, "maos", item))
    for folder, layer, option in sources:
        img, name = sheet(folder, anim), f"{layer}-{option}-{anim}.png"
        img.save(os.path.join(OUT, BODY, name))
        entry["layers"].setdefault(layer, {}).setdefault(option, {})[anim] = f"{BODY}/{name}"
        if layer == "corpo":
            # O andar usa o chão do parado: os dois têm o mesmo centro, e assim o boneco não pula ao começar a andar.
            foot = entry["animations"].get(ANIMS[0], {}).get("footY") if anim != ANIMS[0] else img.crop((0, 0, FRAME, FRAME)).getchannel("A").point(lambda a: 255 if a > 128 else 0).getbbox()[3]
            entry["animations"][anim] = {"frameWidth": FRAME, "frameHeight": FRAME, "frames": len(PICK.get(anim, range(COLS))), "footY": foot}
        if layer == "maos" and anim == "mirando-arma-longa":
            # De onde sai o tiro: a ponta da arma na pose pronta, em pontos a partir do pé do boneco.
            foot, last = entry["animations"][ANIMS[0]]["footY"], len(PICK[anim]) - 1
            tips = {}
            for y, d in enumerate(DIRS):
                cell = img.crop((last * FRAME, y * FRAME, (last + 1) * FRAME, (y + 1) * FRAME)).getchannel("A")
                px = [(i % FRAME, i // FRAME) for i, a in enumerate(cell.tobytes()) if a > 127]
                far = {"south": lambda p: p[1], "north": lambda p: -p[1]}.get(d, lambda p: p[0])
                edge = [p for p in px if far(p) >= far(max(px, key=far)) - 1]
                tips[d] = [round(sum(p[0] for p in edge) / len(edge)) - FRAME // 2, round(sum(p[1] for p in edge) / len(edge)) - foot]
            tips["north"][0] = tips["south"][0] = 0 if option == "besta" else tips["north"][0]
            entry.setdefault("muzzles", {})[option] = tips
        if layer == "maos" and anim == "golpe-uma-mao":
            # O rastro do golpe vai da ponta da arma erguida à ponta dela no acerto: o ponto mais longe do ombro em cada quadro.
            foot = entry["animations"][ANIMS[0]]["footY"]
            ends = [{}, {}]
            for i in (0, 1):
                for y, d in enumerate(DIRS):
                    cell = img.crop((i * FRAME, y * FRAME, (i + 1) * FRAME, (y + 1) * FRAME)).getchannel("A")
                    px = [(k % FRAME - FRAME // 2, k // FRAME - foot) for k, a in enumerate(cell.tobytes()) if a > 127]
                    hold = (0, -36)
                    ends[i][d] = list(max(px, key=lambda p: (p[0] - hold[0]) ** 2 + (p[1] - hold[1]) ** 2))
            entry.setdefault("windups", {})[option], entry.setdefault("muzzles", {})[option] = ends
        print(name)
json.dump(manifest, open(path, "w"), indent=1, ensure_ascii=False)
