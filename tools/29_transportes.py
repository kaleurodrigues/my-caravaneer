"""Transportes em 8 direções, na visão isométrica do jogo (PixelLab), e as animações dos animais.

Uso (custa gerações: só com o ok de kaleu, um job por vez):
  python3 tools/29_transportes.py criar <id> [semente]    animal (create-character-v3) ou carroça e veículo (objeto)
  python3 tools/29_transportes.py animar <id>             parado e andando nas 5 direções que ainda faltam
  python3 tools/29_transportes.py instalar            monta as folhas do jogo e os ícones da loja, sem gastar nada
  python3 tools/29_transportes.py baixar                  baixa de novo tudo que está em transportes.json, grátis
Os ids do PixelLab e o andamento ficam em tools/transportes.json; as imagens, em assets/transportes.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image  # noqa: E402

from pixellab import call, download, wait_job  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
STATE = os.path.join(HERE, "transportes.json")
OUT = os.path.join(HERE, "..", "assets", "transportes")
DIRS = ["south", "south-east", "east", "north-east", "north"]

PACK = ", carrying patched canvas cargo bags and bedrolls strapped with leather, post-apocalyptic desert caravan pack animal"
ANIMALS = {
    "burro": (80, "small grey-brown donkey with long ears" + PACK),
    "boi": (96, "sturdy brown and white zebu ox with short horns and a shoulder hump" + PACK),
    "cavalo": (96, "lean chestnut brown horse with dark mane, worn leather saddle and a small saddlebag, post-apocalyptic desert"),
    "ovelha": (64, "wild sheep with bare thick dusty cream wool all over its back, dark face and dark legs, standing straight, front view facing the viewer"),
    "cabra": (64, "wild goat with bare short brown and white fur on its back, curved horns, beard, standing straight, front view facing the viewer"),
}
END = (", empty, no animals and no people, post-apocalyptic desert, detailed pixel art, dark outline, light from the upper left, "
       "whole object visible, facing south")
THINGS = {
    "carroca-pequena": (96, "small two-wheeled wooden hand cart with two front shafts, patched planks, rope"),
    "carroca-media": (112, "four-wheeled open wooden farm wagon with front shafts, worn planks and iron-rimmed wheels"),
    "carroca-grande": (128, "large four-wheeled covered wagon with patched beige canvas top on hoops, wooden body, front shafts"),
    "carroca-fibra": (112, "light modern cargo cart with smooth white fiberglass body, rubber tires and thin metal front shafts, scratched"),
    "vagao-metal": (128, "heavy long metal cargo wagon, riveted rusty steel plates, four thick truck tires, front tow bar"),
    "carro-leve": (128, "light desert buggy car, stripped old hatchback with roll cage, roof rack, rusty tan paint, off-road tires"),
    "carro-grande": (144, "big armored pickup truck, welded scrap metal plates, cargo bed with tarp, dull olive paint, large off-road tires"),
    "caminhao": (176, "heavy six-wheeled military cargo truck with canvas covered bed, rusty sand paint, metal bull bar"),
}


def load():
    return json.load(open(STATE)) if os.path.exists(STATE) else {"camelo": {"character_id": "43ccc11d-9ed2-48ba-a457-cccaf382dea8"}}


def save(state):
    with open(STATE, "w") as f:
        json.dump(state, f, indent=1)
        f.write("\n")


def balance():
    return call("GET", "/balance")["subscription"]["generations"]


def info(entry):
    return call("GET", f"/characters/{entry['character_id']}" if "character_id" in entry else f"/objects/{entry['object_id']}")


def fetch(name, entry):
    data = info(entry)
    for d, url in (data.get("rotation_urls") or {}).items():
        if url:
            download(url, os.path.join(OUT, name, d + ".png"))
    for a in data.get("animations") or []:
        if a["display_name"] not in ACTIONS:
            continue
        for group in a["directions"]:
            for i, url in enumerate(group["frames"]):
                download(url, os.path.join(OUT, name, a["display_name"], group["direction"], f"{i}.png"))


ROUND = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"]
PUBLIC = os.path.join(HERE, "..", "public", "sprites")
DATA = os.path.join(HERE, "..", "src", "game", "items", "transportSprites.json")


def clean(img):
    """Tira os riscos soltos que o gerador deixa em volta: só ficam as manchas grandes."""
    img = img.convert("RGBA")
    w, h = img.size
    alpha = img.getchannel("A").load()
    left = {(x, y) for y in range(h) for x in range(w) if alpha[x, y] > 40}
    parts = []
    while left:
        todo = [left.pop()]
        part = []
        while todo:
            x, y = todo.pop()
            part.append((x, y))
            for q in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                if q in left:
                    left.remove(q)
                    todo.append(q)
        parts.append(part)
    biggest = max(map(len, parts))
    out = Image.new("RGBA", (w, h))
    for part in parts:
        if len(part) >= biggest * 0.05:
            for p in part:
                r, g, b, a = img.getpixel(p)
                out.putpixel(p, (r, g, b, 255 if a > 127 else a))
    return out


def install():
    """Uma folha por transporte: a primeira linha com as 8 direções parado, e depois 5 linhas por animação completa."""
    table = {}
    for name in load():
        here = os.path.join(OUT, name)
        still = [clean(Image.open(os.path.join(here, d + ".png"))) for d in ROUND]
        rows, anims = [still], {}
        for anim in ACTIONS:
            sets = []
            for d in DIRS:
                folder = os.path.join(here, anim, d)
                files = sorted(os.listdir(folder), key=lambda f: int(f[:-4])) if os.path.isdir(folder) else []
                # O primeiro de 9 é a pose parada, que não faz parte do ciclo.
                sets.append([clean(Image.open(os.path.join(folder, f))) for f in files][len(files) % 4:])
            if all(sets) and len({len(s) for s in sets}) == 1:
                anims[anim] = {"row": len(rows), "frames": len(sets[0])}
                rows += sets
        if name == "carroca-grande":
            # A lona saiu rosada: puxa para o bege do resto do jogo.
            for i in still:
                r, g, b, alpha = i.split()
                g, b = g.point(lambda v: min(255, round(v * 1.06))), b.point(lambda v: round(v * 0.8))
                i.paste(Image.merge("RGBA", (r, g, b, alpha)))
        # O quadro da animação é maior que o parado, com o mesmo centro.
        size = max(i.width for r in rows for i in r)
        def grow(i):
            out = Image.new("RGBA", (size, size))
            out.paste(i, ((size - i.width) // 2, (size - i.height) // 2))
            return out
        rows = [[grow(i) for i in r] for r in rows]
        boxes = [i.getbbox() for r in rows for i in r]
        half = max(max(size / 2 - b[0], b[2] - size / 2) for b in boxes)
        x0, x1 = int(size / 2 - half), int(size / 2 + half)
        y0, y1 = min(b[1] for b in boxes), max(b[3] for b in boxes)
        w, h, cols = x1 - x0, y1 - y0, max(map(len, rows))
        sheet = Image.new("RGBA", (w * cols, h * len(rows)))
        for r, row in enumerate(rows):
            for c, i in enumerate(row):
                sheet.paste(i.crop((x0, y0, x1, y1)), (c * w, r * h))
        os.makedirs(os.path.join(PUBLIC, "transportes"), exist_ok=True)
        sheet.save(os.path.join(PUBLIC, "transportes", name + ".png"))
        side = rows[0][0].getbbox()
        table[name] = {"width": w, "height": h, "columns": cols, "foot": side[3] - y0 - 3, "length": side[2] - side[0], "anims": anims}
        # Ícone da loja: virado para o sudeste.
        i = rows[0][1]
        i = i.crop(i.getbbox())
        k = min(1, 72 / max(i.size))
        i = i.resize((round(i.width * k), round(i.height * k)), Image.LANCZOS)
        icon = Image.new("RGBA", (72, 72))
        icon.paste(i, ((72 - i.width) // 2, (72 - i.height) // 2))
        icon.save(os.path.join(PUBLIC, "itens", name + ".png"))
        print(name, table[name])
    with open(DATA, "w") as f:
        json.dump(table, f, indent=1)
        f.write("\n")


def create(name, seed):
    state, before = load(), balance()
    if name in ANIMALS:
        size, text = ANIMALS[name]
        r = call("POST", "/create-character-v3", {
            "description": text, "name": name, "image_size": {"width": size, "height": size}, "view": "high top-down",
            "template_id": "horse", "outline": "selective outline", "detail": "high detail", "no_background": True, "seed": seed})
        entry = {"character_id": r["character_id"]}
    else:
        size, text = THINGS[name]
        r = call("POST", "/create-object-pro-flash", {
            "description": text + END, "name": name, "image_size": {"width": size, "height": size}, "view": "high top-down",
            "n_directions": 8, "seed": seed})
        entry = {"object_id": r.get("object_id")}
    print(name, json.dumps(r)[:400], flush=True)
    job = wait_job(r["background_job_id"], every=5, limit=570)
    if not entry.get("character_id") and not entry.get("object_id"):
        entry["object_id"] = (job.get("last_response") or {}).get("object_id")
    state[name] = entry
    save(state)
    if job["status"] == "completed":
        fetch(name, entry)
    else:
        print(json.dumps(job)[:900])
    print(name, job["status"], "saldo", before, "->", balance(), flush=True)


ACTIONS = {"andando": "walking", "parado": "idle breathing"}


def animate(name, only=None):
    """Uma direção por vez, esperando cada uma. Pode ser chamado de novo: só faz o que falta."""
    for anim, action in ACTIONS.items():
        for d in DIRS:
            state = load()
            entry = state[name]
            group = entry.setdefault("animations", {}).setdefault(anim, {"done": []})
            if d in group["done"] or (only and only != f"{anim}:{d}"):
                continue
            body = {"character_id": entry["character_id"], "template_action": action, "mode": "pixminimax",
                    "animation_name": anim, "directions": [d]}
            if group.get("id"):
                body["animation_group_id"] = group["id"]
            before = balance()
            r = call("POST", "/characters/animations", body)
            group["id"] = r["animation_group_id"]
            save(state)
            for job in r["background_job_ids"]:
                done = wait_job(job, every=5, limit=1200)
            if done["status"] != "completed":
                raise SystemExit(f"{name} {anim} {d}: " + json.dumps(done)[:900])
            group["done"].append(d)
            save(state)
            print(name, anim, d, "saldo", before, "->", balance(), flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "criar":
        create(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 1)
    elif sys.argv[1] == "instalar":
        install()
    elif sys.argv[1] == "animar":
        animate(*sys.argv[2:4])
    elif sys.argv[1] == "baixar":
        for name, entry in load().items():
            fetch(name, entry)
