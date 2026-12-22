"""Exporta o equipamento dos corpos e monta as folhas de sprite usadas pelo jogo.

Saída: public/sprites/personagens/<corpo>/<camada>-<animacao>.png
  linhas = direções (sul, sudeste, leste, nordeste, norte); colunas = quadros.
  As direções oeste, sudoeste e noroeste são espelhadas no jogo.
e public/sprites/personagens/manifest.json.
Os ícones dos itens saem do 10_itens.py.
Os ZIPs originais ficam em assets/personagens/<corpo>/equipamento/.
"""
import glob
import json
import os
import re
import shutil
import zipfile

from PIL import Image

from pixellab import download_auth

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
OUT = os.path.join(ROOT, "public", "sprites", "personagens")
DIRS = ["south", "south-east", "east", "north-east", "north"]
state = json.load(open(os.path.join(HERE, "personagens.json")))

# nome da peça no PixelLab -> (camada no jogo, id da opção)
ITEM_MAP = {
    "calca-inicial": ("calca", "inicial"),
    "camisa-inicial": ("camisa", "inicial"),
    "cabelo-curto": ("cabelo", "curto"),
    "cabelo-rabo": ("cabelo", "rabo"),
    # No corpo masculino, a primeira armadura ficou boa parada e a segunda, andando: a segunda vem
    # depois, na ordem dos nomes, e só troca a caminhada.
    "armadura-parada": ("camisa", "armadura-sucata"),
    "armadura-sucata": ("camisa", "armadura-sucata"),
    "rifle-sucata": ("maos", "rifle-sucata"),
}
# Peças cuja animação do PixelLab veio com falhas: ficam paradas, com o desenho das rotações.
STILL = {"masculino/rifle-sucata"}


def anim_name(folder):
    return re.sub(r"-[0-9a-f]{8}$", "", os.path.basename(folder))


# As armas aumentam o quadro de algumas direções (em volta do mesmo centro): todas vão para este tamanho.
FRAME = 88


def frame(path):
    im = Image.open(path).convert("RGBA")
    assert im.width <= FRAME and im.height <= FRAME, (path, im.size)
    out = Image.new("RGBA", (FRAME, FRAME))
    out.paste(im, ((FRAME - im.width) // 2, (FRAME - im.height) // 2))
    return out


def sheet(anim_dir):
    rows = []
    for d in DIRS:
        frames = sorted(glob.glob(os.path.join(anim_dir, d, "*.png")))
        if not frames:
            raise SystemExit(f"faltam quadros em {anim_dir}/{d}")
        rows.append([frame(f) for f in frames])
    w, h = rows[0][0].size
    cols = len(rows[0])
    img = Image.new("RGBA", (w * cols, h * len(rows)), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, im in enumerate(r):
            img.alpha_composite(im, (x * w, y * h))
    return img, w, h, cols


def foot_y(anim_dir):
    """Linha mais baixa com pixel visível no primeiro quadro virado para o sul (os pés)."""
    im = frame(sorted(glob.glob(os.path.join(anim_dir, "south", "*.png")))[0])
    bbox = im.getchannel("A").point(lambda a: 255 if a > 128 else 0).getbbox()
    return bbox[3]


manifest = {"directions": DIRS, "mirrored": {"west": "east", "south-west": "south-east", "north-west": "north-east"},
            "bodies": {}}
for body, s in state.items():
    zdir = os.path.join(ROOT, "assets", "personagens", body, "equipamento")
    zpath = os.path.join(zdir, "equipamento.zip")
    os.makedirs(zdir, exist_ok=True)
    download_auth(f"/characters/{s['character_id']}/equipment/export", zpath)
    ext = os.path.join(zdir, "extraido")
    shutil.rmtree(ext, ignore_errors=True)
    zipfile.ZipFile(zpath).extractall(ext)

    bdir = os.path.join(OUT, body)
    shutil.rmtree(bdir, ignore_errors=True)
    os.makedirs(bdir)
    entry = {"animations": {}, "layers": {}}

    layers = [("corpo", "base", os.path.join(ext, "bare"))]
    for item in sorted(glob.glob(os.path.join(ext, "items", "*"))):
        key = re.sub(r"^[a-z]+-", "", re.sub(r"-[0-9a-f]{8}$", "", os.path.basename(item)))
        if key not in ITEM_MAP:
            print("peça ignorada:", item)
            continue
        layers.append((*ITEM_MAP[key], item))

    for slot, option, folder in layers:
        if f"{body}/{option}" in STILL:
            img = Image.new("RGBA", (FRAME, FRAME * len(DIRS)))
            for row, d in enumerate(DIRS):
                # As rotações têm mais margem em volta do mesmo centro.
                r = Image.open(os.path.join(folder, "rotations", d + ".png")).convert("RGBA")
                m = (r.width - FRAME) // 2
                img.paste(r.crop((m, m, m + FRAME, m + FRAME)), (0, row * FRAME))
            fname = f"{slot}-{option}-parado.png"
            img.save(os.path.join(bdir, fname))
            entry["layers"].setdefault(slot, {})[option] = {"parado": f"{body}/{fname}"}
            continue
        for adir in sorted(glob.glob(os.path.join(folder, "animations", "*"))):
            anim = anim_name(adir)
            img, w, h, cols = sheet(adir)
            fname = f"{slot}-{option}-{anim}.png"
            img.save(os.path.join(bdir, fname))
            a = entry["animations"].setdefault(anim, {"frameWidth": w, "frameHeight": h, "frames": cols})
            if slot == "corpo":
                a["footY"] = foot_y(adir)
            entry["layers"].setdefault(slot, {}).setdefault(option, {})[anim] = f"{body}/{fname}"
            print(body, fname, w, h, cols)
    manifest["bodies"][body] = entry

manifest["still"] = sorted(STILL)
json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w"), indent=1, ensure_ascii=False)
print("manifest ok")
