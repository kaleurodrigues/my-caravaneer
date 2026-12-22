"""Itens equipáveis a partir da arte já feita no PixelLab (não gasta gerações).

- Armadura e rifle vêm do teste de estilo (assets/style-test/equipamento), feitos parados e num corpo
  mais magro: aqui são ajustados ao primeiro quadro "parado" de cada corpo do jogo. Cada folha tem um quadro
  só; enquanto não houver a animação do PixelLab, o personagem fica parado com eles ("still" no manifesto).
- Os ícones de todos os itens são recortados dessa mesma arte.

Uso: python3 tools/10_itens.py (rodar de novo depois do 04_spritesheets.py, que refaz a pasta dos personagens).
Saída: public/sprites/personagens/<corpo>/<camada>-<item>-parado.png, as entradas no manifest.json
e public/sprites/itens/<item>.png (40 x 40).
"""
import glob
import json
import os

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
TEST = os.path.join(ROOT, "assets", "style-test", "equipamento")
CHARS = os.path.join(ROOT, "public", "sprites", "personagens")
ICONS = os.path.join(ROOT, "public", "sprites", "itens")
ICON = 40
# item -> (camada no jogo, pasta no teste de estilo)
WORN = {
    "armadura-sucata": ("camisa", "top-armadura-de-sucata-*"),
    "rifle-sucata": ("maos", "hands-rifle-de-sucata-*"),
}


def rgba(path):
    return Image.open(path).convert("RGBA")


def around(x, y):
    return [(x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]


def clean(im):
    """Apaga pixels soltos e troca os pontos brancos perdidos pela cor vizinha."""
    px = {(x, y): im.getpixel((x, y)) for x in range(im.width) for y in range(im.height) if im.getpixel((x, y))[3] >= 128}
    out = Image.new("RGBA", im.size)
    for p, c in px.items():
        near = [px[q] for q in around(*p) if q in px]
        if len(near) < 2:
            continue
        if min(c[:3]) > 200:
            dark = [q for q in near if min(q[:3]) <= 200]
            if not dark:
                continue
            c = dark[0]
        out.putpixel(p, c[:3] + (255,))
    return out


def fit(im, src, dst, size):
    """Leva o item do contorno de um corpo (src) para o de outro (dst), sem borrar."""
    out = Image.new("RGBA", size)
    sx = (src[2] - src[0]) / (dst[2] - dst[0])
    sy = (src[3] - src[1]) / (dst[3] - dst[1])
    for y in range(size[1]):
        for x in range(size[0]):
            u = int((src[0] + (x - dst[0] + 0.5) * sx) // 1)
            v = int((src[1] + (y - dst[1] + 0.5) * sy) // 1)
            if 0 <= u < im.width and 0 <= v < im.height:
                out.putpixel((x, y), im.getpixel((u, v)))
    return out


def cover(worn, body):
    """Pinta na armadura o que sobra do corpo de teste ser mais magro: camiseta na gola e braços fora da manga."""
    head = body.crop((0, 0, body.width, body.getbbox()[1] + 9)).getbbox()
    left, top, right, bottom = worn.getbbox()
    out = worn.copy()
    for y in range(top - 3, bottom - 2):
        for x in range(left - 4, right + 4):
            r, g, b, a = body.getpixel((x, y))
            if a < 128 or worn.getpixel((x, y))[3] or max(r, g, b) < 70:
                continue
            shirt = b >= r - 10 and y < top + 12
            # A mão, abaixo do fim da manga, continua à mostra.
            sleeve = any(worn.getpixel((x + i, y + j))[3] for i in range(-3, 4) for j in range(3))
            arm = sleeve and r > b + 20 and not head[0] <= x < head[2]
            if shirt or arm:
                light = max(r, g, b) / 255
                tone = (96, 60, 40) if y < top + 8 else (172, 164, 112)
                out.putpixel((x, y), tuple(round(t * (0.45 + 0.55 * light)) for t in tone) + (255,))
    return out


def icon(name, im):
    im = im.crop(im.getbbox())
    assert im.width <= ICON and im.height <= ICON, (name, im.size)
    frame = Image.new("RGBA", (ICON, ICON))
    frame.paste(im, ((ICON - im.width) // 2, (ICON - im.height) // 2))
    frame.save(os.path.join(ICONS, name + ".png"))


os.makedirs(ICONS, exist_ok=True)
path = os.path.join(CHARS, "manifest.json")
manifest = json.load(open(path))
for body, entry in manifest["bodies"].items():
    a = entry["animations"]["parado"]
    w, h = a["frameWidth"], a["frameHeight"]
    base = rgba(os.path.join(CHARS, entry["layers"]["corpo"]["base"]["parado"]))
    for name, (slot, folder) in WORN.items():
        item = glob.glob(os.path.join(TEST, "items", folder))[0]
        sheet = Image.new("RGBA", (w, h * len(manifest["directions"])))
        for row, d in enumerate(manifest["directions"]):
            first = base.crop((0, row * h, w, row * h + h))
            lean = rgba(os.path.join(TEST, "bare", "rotations", d + ".png")).getbbox()
            art = clean(rgba(os.path.join(item, "rotations", d + ".png")))
            worn = fit(art, lean, first.getbbox(), (w, h))
            if slot == "camisa":
                worn = cover(worn, first)
            sheet.paste(worn, (0, row * h))
        file = f"{body}/{slot}-{name}-parado.png"
        sheet.save(os.path.join(CHARS, file))
        entry["layers"].setdefault(slot, {})[name] = {"parado": file}
        print(file)
manifest["still"] = sorted(WORN)
json.dump(manifest, open(path, "w"), indent=1, ensure_ascii=False)

for name, (_, folder) in WORN.items():
    side = "east" if name == "rifle-sucata" else "south"
    icon(name, clean(rgba(glob.glob(os.path.join(TEST, "items", folder, "rotations", side + ".png"))[0])))
for name, slot in (("camisa-lona", "camisa"), ("calca-lona", "calca")):
    icon(name, rgba(os.path.join(CHARS, "masculino", slot + "-inicial-parado.png")).crop((0, 0, 84, 84)))
