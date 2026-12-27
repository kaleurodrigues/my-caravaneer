"""Monta as folhas do jogo com as animações de arma longa e as armas, a partir do que já foi baixado. Não gasta nada.

Corpo e roupa vêm de assets/personagens/<corpo>/equipamento/extraido (tools/39); as armas, já retocadas, de
assets/armas/itens (tools/40). Entram em public/sprites/personagens e no manifest.json, ao lado das do tools/04 (que, se rodar
de novo, apaga estas: rodar este depois).
Uso: python3 tools/43_folhas_arma_longa.py

Os quadros soltos das armas não ficam guardados, para não encher o disco: só as folhas prontas. Para refazer as de uma arma, de graça,
a partir do equipamento.zip e das poses com a arma, antes deste:
     de uma mão:   tools/45_golpe_arma.py parado <arma>; tools/40_retoques_arma.py masculino <arma> andando; e o mesmo com
                   golpe-uma-mao-2 (ou atirando-pistola, nas pistolas)
     de duas mãos: tools/40_retoques_arma.py masculino <arma> parado-arma-longa, depois andando-arma-longa e mirando-arma-longa
Quatro ainda são provisórias, feitas por código (tools/46): fn-fal, aa-12, steyr-hs50 e dragunov. No soco-inglês, o verde do andar e do
parado foi trocado por dourado à parte: refazer a folha dele traz o verde de volta.
Rodando sem alguma arma, a folha dela que já existe continua valendo.
"""
import glob
import json
import os

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public", "sprites", "personagens")
DIRS = ["south", "south-east", "east", "north-east", "north"]
COLS = 8
# Lado do quadro: o golpe precisa de mais espaço para as espadas, e a mira, para os rifles compridos.
SIDE = {"golpe-uma-mao": 112, "mirando-arma-longa": 112}
BODY = "masculino"
ANIMS = ["parado-arma-longa", "andando-arma-longa", "mirando-arma-longa", "golpe-uma-mao", "atirando-pistola"]
# Armas de uma mão usam o parado e o andar normais: só a camada delas é nova.
PLAIN = ["parado", "andando"]
# Nome no PixelLab, quando é outro.
SOURCE = {"golpe-uma-mao": "golpe-uma-mao-2"}
# Quadros usados: na mira, só o começo do gesto e a pose pronta (no meio, a mão direita passa pela orelha no sudeste).
PICK = {"mirando-arma-longa": [0, 6, 7], "golpe-uma-mao": [0, 8], "atirando-pistola": [1, 8]}
CLOTHES = {"bare": ("corpo", "base"), "items/bottoms-calca-inicial": ("calca", "inicial"), "items/top-camisa-inicial": ("camisa", "inicial"),
           "items/hair-cabelo-curto": ("cabelo", "curto")}
# Pasta da arma, quando não é o id do item no jogo.
FOLDER = {"mosin-nagant": "mosin-nagant-3", "besta": "besta-2"}
WEAPONS = os.path.join(ROOT, "assets", "armas", "itens", BODY)
GUNS = {g: next((i for i, f in FOLDER.items() if f == g), g) for g in sorted(os.listdir(WEAPONS)) if g not in FOLDER}


def sheet(folders, anim):
    FRAME = SIDE.get(anim, 88)
    pick = PICK.get(anim, list(range(COLS)))
    img = Image.new("RGBA", (FRAME * len(pick), FRAME * len(DIRS)))
    for y, d in enumerate(DIRS):
        for x, i in enumerate(pick):
            # As camadas do PixelLab chamam frame_000.png; as das armas, 0.png.
            f = os.path.join(folders, d, f"frame_{i:03}.png")
            im = Image.open(f if os.path.exists(f) else os.path.join(folders, d, f"{i}.png")).convert("RGBA")
            m = (im.width - FRAME) // 2
            cut = im.crop((m, m, m + FRAME, m + FRAME))
            assert sum(im.getchannel("A").histogram()[1:]) == sum(cut.getchannel("A").histogram()[1:]), ("não cabe no quadro", f)
            img.paste(cut, (x * FRAME, y * FRAME))
    return img


def widen(name, anim):
    """Folha de arma que ficou de antes, com quadros menores: põe cada um no meio do quadro de agora."""
    img, new, cols = Image.open(name).convert("RGBA"), SIDE.get(anim, 88), len(PICK.get(anim, range(COLS)))
    old = img.width // cols
    if old == new:
        return
    out, m = Image.new("RGBA", (new * cols, new * len(DIRS))), (new - old) // 2
    for y in range(len(DIRS)):
        for x in range(cols):
            out.paste(img.crop((x * old, y * old, (x + 1) * old, (y + 1) * old)), (x * new + m, y * new + m))
    out.save(name)


def fill_holes(img):
    """Tapa os furos de um ou dois pontos que o PixelLab deixou na camisa, onde ele imaginava uma arma."""
    src = img.copy()
    for y in range(1, img.height - 1):
        for x in range(1, img.width - 1):
            if src.getpixel((x, y))[3] < 128:
                near = [src.getpixel((x + a, y + b)) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]
                near = [p for p in near if p[3] > 127 and sum(p[:3]) > 200]
                if len(near) >= 6:
                    img.putpixel((x, y), max(near, key=near.count))


path = os.path.join(OUT, "manifest.json")
manifest = json.load(open(path))
entry = manifest["bodies"][BODY]
base = os.path.join(ROOT, "assets", "personagens", BODY, "equipamento", "extraido")
for anim in ANIMS + PLAIN:
    for sheets in entry["layers"].get("maos", {}).values():
        if anim in sheets:
            widen(os.path.join(OUT, sheets[anim]), anim)
    FRAME = SIDE.get(anim, 88)
    source = SOURCE.get(anim, anim)
    sources = [] if anim in PLAIN else [(glob.glob(os.path.join(base, piece + "*", "animations", source + "-????????"))[0], *where) for piece, where in CLOTHES.items()]
    for gun, item in GUNS.items():
        folder = os.path.join(ROOT, "assets", "armas", "itens", BODY, gun, source)
        if os.path.isdir(folder):
            sources.append((folder, "maos", item))
    for folder, layer, option in sources:
        if layer == "maos" and option == "mosin-nagant" and anim in PLAIN:
            continue
        img, name = sheet(folder, anim), f"{layer}-{option}-{anim}.png"
        img.save(os.path.join(OUT, BODY, name))
        entry["layers"].setdefault(layer, {}).setdefault(option, {})[anim] = f"{BODY}/{name}"
        if layer == "corpo":
            # O andar usa o chão do parado: os dois têm o mesmo centro, e assim o boneco não pula ao começar a andar.
            foot = entry["animations"].get(ANIMS[0], {}).get("footY") + (FRAME - 88) // 2 if anim != ANIMS[0] else img.crop((0, 0, FRAME, FRAME)).getchannel("A").point(lambda a: 255 if a > 128 else 0).getbbox()[3]
            entry["animations"][anim] = {"frameWidth": FRAME, "frameHeight": FRAME, "frames": len(PICK.get(anim, range(COLS))), "footY": foot}
        if layer == "camisa" and anim == "golpe-uma-mao":
            fill_holes(img)
            img.save(os.path.join(OUT, BODY, name))
        if layer == "maos" and anim in ("mirando-arma-longa", "atirando-pistola"):
            # De onde sai o tiro: a ponta da arma na pose pronta, em pontos a partir do pé do boneco.
            foot, last = entry["animations"][anim]["footY"], len(PICK[anim]) - 1
            tips = {}
            for y, d in enumerate(DIRS):
                cell = img.crop((last * FRAME, y * FRAME, (last + 1) * FRAME, (y + 1) * FRAME)).getchannel("A")
                px = [(i % FRAME, i // FRAME) for i, a in enumerate(cell.tobytes()) if a > 127] or [(FRAME // 2, foot - 40)]
                far = {"south": lambda p: p[1], "north": lambda p: -p[1]}.get(d, lambda p: p[0])
                edge = [p for p in px if far(p) >= far(max(px, key=far)) - 1]
                tips[d] = [round(sum(p[0] for p in edge) / len(edge)) - FRAME // 2, round(sum(p[1] for p in edge) / len(edge)) - foot]
            if anim == "mirando-arma-longa":
                tips["north"][0] = tips["south"][0] = 0 if option == "besta" else tips["north"][0]
            entry.setdefault("muzzles", {})[option] = tips
        if layer == "maos" and anim == "golpe-uma-mao":
            # O rastro do golpe vai da ponta da arma erguida à ponta dela no acerto: o ponto mais longe do ombro em cada quadro.
            foot = entry["animations"][anim]["footY"]
            ends = [{}, {}]
            for i in (0, 1):
                for y, d in enumerate(DIRS):
                    cell = img.crop((i * FRAME, y * FRAME, (i + 1) * FRAME, (y + 1) * FRAME)).getchannel("A")
                    px = [(k % FRAME - FRAME // 2, k // FRAME - foot) for k, a in enumerate(cell.tobytes()) if a > 127]
                    hold = (0, -36)
                    if not px:  # arma de arremesso: no segundo quadro ela já saiu da mão
                        ends[i][d] = ends[0][d]
                        continue
                    ends[i][d] = list(max(px, key=lambda p: (p[0] - hold[0]) ** 2 + (p[1] - hold[1]) ** 2))
            entry.setdefault("windups", {})[option], entry.setdefault("muzzles", {})[option] = ends
        print(name)
json.dump(manifest, open(path, "w"), indent=1, ensure_ascii=False)
