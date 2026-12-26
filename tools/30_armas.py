"""Armas: ícones da loja e da carga, e o desenho de cada uma em 8 direções para prender à mão do boneco (PixelLab).

Uso (custa gerações: só com o ok de kaleu, um job por vez):
  python3 tools/30_armas.py icones <folha> [semente]   folha de ícones (brancas ou fogo), 25 gerações
  python3 tools/30_armas.py avulso <id> [semente]      refaz um ícone sozinho, 5 gerações
  python3 tools/30_armas.py arma <id> [semente]        a arma em 8 direções, de 7 a 10 gerações
  python3 tools/30_armas.py cortar                     separa os ícones prontos, sem gastar
Os ids e o gasto ficam em tools/armas.json; as imagens, em assets/armas.
"""
import base64
import importlib
import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

from pixellab import call, download, wait_job  # noqa: E402

icons = importlib.import_module("28_icones_itens")
HERE = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(HERE, "armas.json")
DIR = os.path.join(HERE, "..", "assets", "armas")

STYLE = (
    "Inventory icon sheet for a gritty post-apocalyptic desert trading game: a grid of separate square slots, every slot is a plain "
    "flat very dark charcoal square with no frame and no decoration, and in each slot one single weapon alone, drawn large on the "
    "diagonal from the lower left to the upper right corner, filling the slot, as detailed colorful pixel art, realistic worn "
    "materials, light from the upper left, dark outline. Every weapon keeps its own real silhouette, proportions and colors and is "
    "clearly different from the others. No hands, no ammunition around, no text, no letters, no numbers."
)
SHEETS = {
    "brancas": [
        ("cano", "rusty steel water pipe"), ("pe-de-cabra", "red crowbar with hooked end"), ("martelo", "claw hammer"),
        ("taco", "wooden baseball bat"), ("maca-osso", "club made of a big bone"), ("maca-medieval", "flanged steel mace"),
        ("maca-espinhos", "spiked ball mace"), ("porrete-grande", "huge thick wooden club"), ("marreta", "sledgehammer"),
        ("cutelo", "butcher cleaver"), ("facao", "long machete"), ("machadinha", "small hatchet"),
        ("machado-bombeiro", "red fire axe with pick"), ("machadinha-ritual", "tomahawk with feathers"),
        ("faca-pequena", "small pocket knife"), ("faca-grande", "big combat knife"), ("soco-ingles", "brass knuckles"),
        ("cimitarra", "curved scimitar with gold guard"), ("dao", "broad chinese dao sword with red tassel"),
        ("espada-longa", "straight medieval longsword"), ("katana", "katana with black wrapped handle"),
        ("besta-de-mao", "tiny one-hand pistol crossbow"), ("besta", "wooden crossbow"), ("besta-de-precisao", "black modern crossbow with scope"),
        ("coquetel-molotov", "molotov bottle with burning rag"), ("m67", "round green hand grenade"),
    ],
    "fogo": [
        ("luger-p08", "Luger P08 pistol"), ("glock-17", "black Glock 17 pistol"), ("colt-python", "blued Colt Python revolver"),
        ("sw-500", "huge silver S&W 500 revolver"), ("izh-18", "single barrel shotgun"), ("cano-serrado", "sawed-off double barrel shotgun"),
        ("winchester-21", "long side by side double shotgun"), ("remington-870", "black pump action shotgun"),
        ("aa-12", "AA-12 shotgun with big drum"), ("mosin-nagant", "Mosin-Nagant long wooden rifle"),
        ("smle", "Lee-Enfield rifle with full wooden nose"), ("steyr-hs50", "Steyr HS .50 huge sniper rifle with bipod"),
        ("m1-garand", "M1 Garand wooden rifle"), ("m21", "M21 wooden sniper rifle with scope"),
        ("dragunov", "Dragunov SVD with skeleton wooden stock and scope"), ("akm", "AKM with wooden stock and curved magazine"),
        ("m16", "black M16 with carry handle"), ("fn-fal", "FN FAL long black rifle"), ("uzi", "Uzi submachine gun"),
        ("fn-p90", "FN P90 bullpup"), ("mg-42", "MG 42 with perforated barrel and bipod"), ("m-134", "M134 minigun with six barrels"),
        ("m1-bazooka", "olive M1 bazooka tube"), ("m32-mgl", "M32 grenade launcher with big revolving drum"),
        ("lanca-chamas", "flamethrower with fuel tank"),
    ],
}
# As armas no boneco: tamanho do quadro (o desenho ocupa quase todo) e o que as distingue de longe.
HELD = {
    "akm": (48, "AKM assault rifle, bright orange-brown wooden stock and handguard, dark steel receiver, big strongly curved steel magazine"),
    "m16": (56, "M16A2 assault rifle, entirely black, tall carry handle on top, triangular front sight, black solid stock, ribbed round handguard, short straight magazine"),
}
HELD_END = (", video game inventory prop, one single item alone lying level, complete from end to end, its long axis running from the top "
            "of the image (stock) to the bottom (barrel), no strap, no shadow, detailed pixel art, dark outline, light from the upper left")
# Casa de cada ícone nas folhas: o gerador repetiu alguns e mudou a ordem.
CELLS = {
    "brancas": dict(zip([i for i, _ in SHEETS["brancas"]],
                        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31])),
    "fogo": dict(zip([i for i, _ in SHEETS["fogo"]],
                     [0, 1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 20, 21, 22, 23, 24, 25, 26, 28, 30])),
}


def icon(id):
    """O ícone recortado da folha, sem a moldura da casa."""
    name = next(n for n, cells in CELLS.items() if id in cells)
    x, y = icons.cell(CELLS[name][id])
    img = Image.open(os.path.join(DIR, f"icones-{name}-1.png")).convert("RGBA").crop((x + 2, y + 2, x + 74, y + 74))
    return img.crop(img.getbbox())


def load():
    return json.load(open(STATE)) if os.path.exists(STATE) else {}


def save(state):
    with open(STATE, "w") as f:
        json.dump(state, f, indent=1)
        f.write("\n")


def sheet(name, seed):
    before = icons.balance()
    pieces = [{"id": id, "kind": "rounded_rect", "x": icons.cell(i)[0], "y": icons.cell(i)[1], "w": 76, "h": 76, "radius": 2, "label": label}
              for i, (id, label) in enumerate(SHEETS[name])]
    r = call("POST", "/create-ui-asset", {"description": STYLE, "image_size": {"width": 512, "height": 512}, "pieces": pieces,
                                          "no_background": True, "seed": seed, "name": f"armas-{name}-{seed}"})
    print("job", r["background_job_id"], r["ui_asset_id"], flush=True)
    done = wait_job(r["background_job_id"], every=5, limit=1200)
    asset = call("GET", f"/ui-assets/{r['ui_asset_id']}")
    if asset.get("image_url"):
        download(asset["image_url"], os.path.join(DIR, f"icones-{name}-{seed}.png"))
    print(name, done["status"], "saldo", before, "->", icons.balance(), flush=True)


# Ícones refeitos sozinhos, porque na folha ficaram parecidos demais com outros.
SINGLE = {
    "winchester-21": "one antique double-barrel hunting shotgun, two wide parallel steel barrels side by side clearly visible, engraved silver "
                     "receiver, dark walnut stock and short forearm, drawn on the diagonal from lower left to upper right",
}


def single(id, seed):
    icons.DIR = DIR
    icons.SINGLE = SINGLE
    icons.single(id, seed)


def lighten(img):
    """Clareia as armas de aço escuro, que sumiam no fundo preto da loja; o contorno continua escuro."""
    px = [p for p in img.getdata() if p[3] > 127]
    mean = sum(max(p[:3]) for p in px) / len(px)
    if mean >= 105:
        return img
    curve = [round(255 * (v / 255) ** 0.68) if v > 34 else v for v in range(256)]
    return Image.merge("RGBA", [c.point(curve) for c in img.split()[:3]] + [img.getchannel("A")])


def install():
    """Põe os ícones na pasta do jogo, no quadro de 72 pontos dos outros itens."""
    clean = importlib.import_module("29_transportes").clean
    for id in [i for s in SHEETS.values() for i, _ in s]:
        alone = os.path.join(DIR, f"avulso-{id}.png")
        img = Image.open(alone).convert("RGBA") if os.path.exists(alone) else icon(id)
        icons.fit(lighten(clean(img))).save(os.path.join(icons.PUBLIC, id + ".png"))


def held(id, seed):
    size, text = HELD[id]
    ref = io.BytesIO()
    art = Image.new("RGBA", (size, size))  # a referência não pode passar do quadro: vai só o miolo do ícone
    pic = icon(id)
    art.paste(pic, ((size - pic.width) // 2, (size - pic.height) // 2))
    art.save(ref, "PNG")
    style = {"image": {"type": "base64", "base64": base64.b64encode(ref.getvalue()).decode(), "format": "png"},
             "size": {"width": size, "height": size}, "usage_description": "close-up of the same item: copy its materials, colors and shading"}
    before = icons.balance()
    r = call("POST", "/create-object-pro-flash", {
        "description": text + HELD_END, "name": "arma-" + id, "image_size": {"width": size, "height": size},
        "view": "high top-down", "n_directions": 8, "seed": seed, "style_image": style})
    print("job", r["background_job_id"], flush=True)
    done = wait_job(r["background_job_id"], every=5, limit=1200)
    object_id = r.get("object_id") or (done.get("last_response") or {}).get("object_id")
    state = load()
    state[id] = {"object_id": object_id, "seed": seed}
    save(state)
    if done["status"] != "completed":
        raise SystemExit(json.dumps(done)[:900])
    for d, url in (call("GET", f"/objects/{object_id}").get("rotation_urls") or {}).items():
        if url:
            download(url, os.path.join(DIR, id, d + ".png"))
    print(id, "saldo", before, "->", icons.balance(), flush=True)


if __name__ == "__main__":
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    if sys.argv[1] == "icones":
        sheet(sys.argv[2], seed)
    elif sys.argv[1] == "arma":
        held(sys.argv[2], seed)
    elif sys.argv[1] == "avulso":
        single(sys.argv[2], seed)
    elif sys.argv[1] == "cortar":
        install()
