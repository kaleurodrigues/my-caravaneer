"""Ícones dos itens que não se vestem (PixelLab, create-ui-asset): até 36 por folha de 512x512, 25 gerações.

Uso: python3 tools/28_icones_itens.py gerar <folha> [semente]   custa gerações: só com o ok de kaleu, uma por vez
     python3 tools/28_icones_itens.py cortar                    separa os ícones das folhas prontas
     python3 tools/28_icones_itens.py avulso <id> [semente]     um ícone sozinho, 5 gerações
Folhas: alimentos, comercio, equipamento, ferramentas. Saída: assets/itens e public/sprites/itens.
"""
import base64
import io
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from pixellab import call, download, wait_job  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DIR = os.path.join(ROOT, "assets", "itens")

STYLE = (
    "Inventory icon sheet for a gritty post-apocalyptic desert trading game: a grid of separate square slots, every slot is a plain "
    "flat very dark charcoal square with no frame and no decoration, and in the middle of each slot one single item drawn large as "
    "detailed colorful pixel art, realistic worn materials, light from the upper left, dark outline, muted desert palette. Each "
    "item is clearly recognizable and different from the others. No text, no letters, no numbers."
)

SHEETS = {
    "alimentos": [
        ("water", "clear water in glass jar"), ("hay", "tied hay bale"), ("medicine", "orange pill bottle"), ("fuel", "red fuel can"),
        ("feijao", "sack of brown beans"), ("carne-bovina", "raw red beef steak"), ("carne-camelo", "big brown meat chunk"),
        ("leite-camela", "milk in leather flask"), ("cenoura", "bunch of carrots"), ("queijo-vaca", "yellow cheese wedge with holes"),
        ("leite-vaca", "milk glass bottle"), ("carne-burro", "dried dark meat strips"), ("leite-burra", "milk in clay jug"),
        ("queijo-cabra", "round white cheese"), ("carne-cabra", "raw rib rack"), ("leite-cabra", "milk in wooden bucket"),
        ("carne-cavalo", "dark red ham leg"), ("leite-egua", "milk in tin can"), ("carne-humana", "raw meat wrapped in bloody cloth"),
        ("insetos", "bowl of beetles"), ("carne-jerboa", "small roasted rodent on stick"), ("carne-cordeiro", "lamb chop with bone"),
        ("ovo-lagarto", "green speckled egg"), ("carne-lagarto", "lizard tail meat"), ("cogumelo", "brown mushrooms"),
        ("ervilha", "green pea pods"), ("batata", "potatoes"), ("queijo-ovelha", "aged cheese wheel cut open"),
        ("leite-ovelha", "milk in ceramic bowl"), ("ovo-cobra", "three white long eggs"), ("carne-cobra", "coiled snake meat"),
        ("conserva", "jar of pickled vegetables"),
    ],
    "comercio": [
        ("sal", "pile of white salt in sack"), ("la", "fluffy raw wool"), ("fio", "ball of wool yarn"), ("pele", "raw animal fur hide"),
        ("couro", "rolled brown leather"), ("sebo", "yellow tallow block"), ("algodao", "cotton bolls"), ("tecido", "folded blue cloth"),
        ("sabao", "soap bars"), ("vela", "wax candle"), ("papel", "stack of paper sheets"), ("calcario", "white limestone rocks"),
        ("cal", "open sack of white powder"), ("cimento", "grey cement bag"), ("soda", "white chemical jar"), ("petroleo", "black crude oil barrel"),
        ("lubrificante", "oil can with spout"), ("alcool", "clear spirit bottle with cork"), ("cannabis", "dried hemp leaves bundle"),
        ("ouro", "gold nuggets"), ("camisa", "folded shirt"), ("calca", "brown trousers"), ("sapatos", "pair of leather shoes"),
        ("chapeu", "wide brim hat"), ("jaqueta", "cloth jacket"), ("colete", "cloth vest"), ("turbante", "wrapped turban"),
        ("jaqueta-couro", "black leather jacket"), ("colete-couro", "brown leather vest"), ("anel-ouro", "gold ring"),
        ("discos-musica", "vinyl records"), ("almanaque-nautico", "old blue book with anchor"), ("sextante", "brass sextant"),
    ],
    "equipamento": [
        ("virote", "crossbow bolts"), ("9mm", "short pistol bullets"), ("357", "revolver cartridges"), ("500", "fat revolver cartridges"),
        ("5.7", "small thin pointed cartridges"), ("7.62x54r", "rifle cartridges on stripper clip"), ("30-06", "long rifle cartridges"),
        ("303", "three rifle cartridges"), ("5.56", "slim rifle cartridges"), ("7.62x39", "short curved rifle cartridges"),
        ("7.62x51", "two rifle cartridges"), ("7.92", "belt of machine gun cartridges"), ("50", "one huge cartridge"),
        ("12", "red shotgun shells"), ("m6", "bazooka rocket"), ("40mm", "round grenade shell"), ("chama", "flamethrower fuel tank"),
        ("mira-laser", "laser sight"), ("luneta-pistola", "tiny pistol scope"), ("luneta-2x20", "short rifle scope"),
        ("luneta-8x32", "rifle scope"), ("luneta-24x50", "long sniper scope"), ("mira-digital", "digital scope with screen"),
        ("garrafa-vidro", "empty glass bottle"), ("galao-metal-pequeno", "small metal canteen"), ("galao-metal-medio", "metal jerrycan"),
        ("galao-metal-grande", "large metal milk churn"), ("galao-plastico-medio", "white plastic jug"),
        ("galao-plastico-grande", "large blue plastic water jug"), ("barril-metal", "rusty metal drum"), ("barril-plastico", "blue plastic drum"),
        ("bolsa-primeiros-socorros", "canvas medic pouch"), ("kit-basico", "small white medkit"), ("kit-avancado", "red first aid case"),
        ("kit-superior", "big open medical case"),
    ],
    "ferramentas": [
        ("gerador-1kw", "portable generator"), ("painel-solar", "solar panel"), ("carregador-baterias", "battery charger"),
        ("maquina-solda", "welding machine"), ("monitor-cardiaco", "heart rate monitor"), ("bomba-infusao", "infusion pump"),
        ("ventilador-medico", "medical ventilator with hoses"), ("kit-intubacao", "laryngoscope with tube"),
        ("sensor-ultrassonico", "radar dish device"), ("bateria-carregada", "green battery"), ("bateria-descarregada", "old grey battery"),
        ("binoculo-basico", "small binoculars"), ("binoculo-avancado", "military binoculars"), ("aplicador-bolus", "long veterinary pill applicator"),
        ("pinca-cirurgica", "surgical forceps"), ("equipo-soro", "IV drip bag with tube"), ("seringa-metal", "metal syringe"),
        ("alicate", "pliers"), ("bisturi", "scalpel"), ("chave-fenda", "screwdriver"), ("estetoscopio", "stethoscope"),
        ("fio-sutura", "spool of thread with needle"), ("seringa", "plastic syringe"), ("termometro", "glass thermometer"),
        ("chave-inglesa", "adjustable wrench"), ("insetos", "two big black scarab beetles"),
    ],
}


# Os que saíram errados na folha e foram refeitos sozinhos.
SINGLE = {
    "m6": "one bazooka rocket projectile alone, olive green pointed warhead, thin steel tube body, ring tail fins, no launcher, no grip, no trigger",
    "40mm": "one short stubby metal canister, silver aluminium cylinder base with a big smooth rounded golden dome on top, single object",
    "bateria": "three small cylindrical AA batteries, dark green and brass, worn",
}
# Uma arte para cada calibre; as variantes mudam a cor da ponta (ou do cartucho, no calibre 12).
COPPER, TIN, LEAD, GREEN, RED = None, (158, 162, 170), (74, 74, 84), (112, 168, 70), (205, 62, 44)
AMMO = {
    "9mm": {"lrn": LEAD, "fmj": COPPER, "jhp": TIN},
    "357": {"jhp": TIN, "wfngc": LEAD},
    "500": {"jhp": COPPER, "dpx": TIN},
    "5.7": {"ap": LEAD, "jhp": TIN},
    "7.62x54r": {"hpbt": TIN, "fmj": COPPER, "ap": LEAD, "uranio": GREEN},
    "30-06": {"btsp": COPPER, "ap": LEAD, "uranio": GREEN},
    "303": {"fmj": COPPER, "hpbt": TIN, "uranio": GREEN},
    "5.56": {"fmjbt": COPPER, "hpbt": TIN},
    "7.62x39": {"fmj": COPPER, "m43": LEAD, "uranio": GREEN},
    "7.62x51": {"fmj": COPPER, "bthp": TIN, "uranio": GREEN},
    "7.92": {"rws": COPPER, "uranio": GREEN},
    "50": {"ball": COPPER, "heiap": RED, "slap": TIN, "ap": LEAD, "uranio": GREEN},
    "12": {"4-buck": COPPER, "1-buck": (70, 110, 170), "00-buck": (84, 128, 62), "0000-buck": (70, 68, 72), "balote": (214, 170, 62)},
    "40mm": {"m381": COPPER, "m576": (92, 122, 74)},
}
GREY_TIPS = ("357", "5.7")
RENAMED = {"m6": "m6-he", "chama": "combustivel-lanca-chamas"}
ICON = 72
PUBLIC = os.path.join(ROOT, "public", "sprites", "itens")


def fit(img):
    """Centraliza o desenho num quadro de ICON pontos."""
    img = img.crop(img.getbbox())
    k = min(1, ICON / max(img.size))
    if k < 1:
        img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    out = Image.new("RGBA", (ICON, ICON))
    out.paste(img, ((ICON - img.width) // 2, (ICON - img.height) // 2))
    return out


def is_tip(caliber, r, g, b):
    if max(r, g, b) < 58:
        return False
    if caliber in GREY_TIPS:
        return max(r, g, b) - min(r, g, b) < 26
    if caliber == "12":
        return r > 1.9 * g and r > 1.7 * b
    if caliber == "40mm":
        return r > 1.25 * b and r > b + 30
    return g < 0.71 * r and b < 0.66 * r


def tint(img, caliber, color):
    """Pinta a ponta mantendo a luz: o tom médio dela vira a cor pedida."""
    px = [(x, y) for y in range(img.height) for x in range(img.width)
          if img.getpixel((x, y))[3] > 100 and is_tip(caliber, *img.getpixel((x, y))[:3])]
    # Riscos finos de latão escuro têm quase a cor do cobre: só vale o que está no meio de uma mancha.
    found = set(px)
    core = {(x, y) for x, y in px if sum((x + a, y + b) in found for a in (-1, 0, 1) for b in (-1, 0, 1)) >= 7}
    px = [(x, y) for x, y in px if any((x + a, y + b) in core for a in (-1, 0, 1) for b in (-1, 0, 1))] or px
    light = [sum(img.getpixel(p)[:3]) / 3 for p in px]
    mean, out = sum(light) / len(light), img.copy()
    for p, v in zip(px, light):
        out.putpixel(p, tuple(min(255, round(c * (0.35 + 0.65 * v / mean))) for c in color) + (255,))
    return out


def install():
    os.makedirs(PUBLIC, exist_ok=True)
    arts = {}
    for sheet, items in SHEETS.items():
        img = Image.open(os.path.join(DIR, f"{sheet}-1.png")).convert("RGBA")
        for i, (id, _) in enumerate(items):
            x, y = cell(i)
            arts[id] = fit(img.crop((x - 4, y - 4, x + 80, y + 80)))
    for id in SINGLE:
        path = os.path.join(DIR, f"avulso-{id}.png")
        if os.path.exists(path):
            arts[id] = fit(Image.open(path).convert("RGBA"))
    if "bateria" in arts:
        battery = arts.pop("bateria")
        arts["bateria-carregada"] = battery
        grey = battery.convert("LA").convert("RGBA")
        grey.putalpha(battery.getchannel("A"))
        arts["bateria-descarregada"] = Image.blend(battery, grey, 0.8)
    for caliber, kinds in AMMO.items():
        base = arts.pop(caliber)
        for kind, color in kinds.items():
            arts[f"{caliber}-{kind}"] = tint(base, caliber, color) if color else base
    for old, new in RENAMED.items():
        arts[new] = arts.pop(old)
    for id, art in arts.items():
        art.save(os.path.join(PUBLIC, id + ".png"))
    print(len(arts), "ícones")


def single(id, seed):
    before = balance()
    r = call("POST", "/create-image-pro-flash", {
        "description": SINGLE[id] + ", gritty post-apocalyptic game inventory icon, detailed pixel art, worn, dark outline, light from the upper left, diagonal, no text",
        "image_size": {"width": 64, "height": 64}, "no_background": True, "seed": seed})
    done = wait_job(r["background_job_id"], every=4, limit=300)
    got = (done.get("last_response") or {}).get("images") or []
    if not got:
        raise SystemExit(json.dumps(done)[:900])
    raw = got[0].get("base64") or got[0]["image"]["base64"]
    Image.open(io.BytesIO(base64.b64decode(raw.split(",")[-1]))).convert("RGBA").save(os.path.join(DIR, f"avulso-{id}.png"))
    print(id, "saldo", before, "->", balance(), flush=True)


def cell(i):
    return 8 + 84 * (i % 6), 8 + 84 * (i // 6)


def balance():
    return call("GET", "/balance")["subscription"]["generations"]


def generate(sheet, seed):
    before = balance()
    pieces = [{"id": id, "kind": "rounded_rect", "x": cell(i)[0], "y": cell(i)[1], "w": 76, "h": 76, "radius": 2, "label": label}
              for i, (id, label) in enumerate(SHEETS[sheet])]
    r = call("POST", "/create-ui-asset", {"description": STYLE, "image_size": {"width": 512, "height": 512}, "pieces": pieces,
                                          "no_background": True, "seed": seed, "name": f"itens-{sheet}-{seed}"})
    print("job", r["background_job_id"], flush=True)
    done = wait_job(r["background_job_id"], every=5, limit=570)
    asset = call("GET", f"/ui-assets/{r['ui_asset_id']}")
    os.makedirs(DIR, exist_ok=True)
    if asset.get("image_url"):
        download(asset["image_url"], os.path.join(DIR, f"{sheet}-{seed}.png"))
    print(sheet, done["status"], "saldo", before, "->", balance())


if __name__ == "__main__":
    if sys.argv[1] == "gerar":
        generate(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 1)
    elif sys.argv[1] == "avulso":
        single(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 1)
    else:
        install()
