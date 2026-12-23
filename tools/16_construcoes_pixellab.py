"""Redesenha no PixelLab as peças das localidades desenhadas por código (edit-images-v2).

A edição mantém a forma e o lugar de cada peça, então a posição, a sombra e o encaixe continuam os
de tools/13_cidades.py, que usa os resultados daqui no lugar da arte por código. O preço é por
imagem (25 créditos em 512x512), por isso várias peças vão encaixadas na mesma folha.

Uso: python3 tools/16_construcoes_pixellab.py folhas              monta as folhas, sem gastar
     python3 tools/16_construcoes_pixellab.py gerar <folha> [semente]
     python3 tools/16_construcoes_pixellab.py cortar <folha>      separa as peças da folha pronta
Entrada: assets/localidades/construcoes/base (arte por código). Saída: assets/localidades/construcoes.
Custa créditos: só gerar com o ok de kaleu, um job por vez.
"""
import base64
import glob
import io
import json
import os
import sys

from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(__file__))
from pixellab import call, wait_job  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "localidades", "construcoes")
BASE = os.path.join(OUT, "base")
SHEETS = os.path.join(OUT, "folhas")
SIZE = 512
GRID = 4  # passo do encaixe das peças na folha
F = ["nomades", "aguadeiros", "xerifes", "sucateiros", "legiao"]

STYLE = (
    " Keep exactly the same silhouette, position, size, isometric 2:1 angle and main colors of every object; only redraw the "
    "surfaces as detailed hand-made pixel art with rich texture, strong light from the upper left, deep shadows on the right "
    "faces and dark brown outline. Weathered post-apocalyptic desert look. Do not add, remove or join objects. No ground, no "
    "cast shadow, no text."
)
# Só as facções que estão na folha entram na descrição: citar as outras mistura os materiais.
MATERIALS = {
    "nomades": "brown adobe: cracked mud brick with exposed bricks, wooden beam ends, patched plaster",
    "aguadeiros": "yellow sandstone: carved blocks, chipped edges, blue glazed tiles, water stains",
    "xerifes": "white plaster: peeling whitewash showing bricks, brown wooden beams and planks, green cloth, no blue",
    "sucateiros": "scrap metal: grey vertical corrugated steel sheets, riveted plates, rust orange patches, no plaster and no bricks",
    "legiao": "dark grey stone: big blocks and concrete, cracks, riveted steel plates, blood red cloth",
}


def materials(at):
    """Material de cada facção da folha, de cima para baixo."""
    seen = []
    for piece in sorted(at, key=lambda p: at[p][1] + load(p).getbbox()[1]):
        faction = piece.split("-")[0]
        if faction in MATERIALS and faction not in seen:
            seen.append(faction)
    return "".join(f" The {MATERIALS[f]}." for f in seen)


def names(pattern):
    return sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(BASE, pattern + ".png")))


# As muralhas que existem no mapa: a forma de cada cidade e o lado do portão de cada forte (plans.ts).
CITY = {"xerifes": 1, "aguadeiros": 2, "sucateiros": 1, "legiao": 2}
TURNED = ["aguadeiros-forte-medio", "xerifes-forte-pequeno", "sucateiros-forte-medio", "legiao-forte-pequeno"]


def groups():
    walls = [f"{f}-muralha-{s}-{h}" for f, s in CITY.items() for h in ("fundo", "frente")]
    for f in F:
        for size in ("medio", "pequeno"):
            fort = f"{f}-forte-{size}"
            walls.append(fort + "-frente" + ("-1" if fort in TURNED else ""))
            if size == "medio":  # o fundo do forte pequeno é o mesmo, com os lados mais curtos
                walls.append(fort + "-fundo")
    return {
        "marcos": (names("marco-*") + ["poco", "treino", "palmeira-0", "palmeira-1"],
                   "Sheet of separate desert game landmarks: pond, crops, corral, ruins, rocks, water tower, windpump, lighthouse, silos, "
                   "scrap pile, truck, bus, campfire, giant skeleton, clay oven, cistern, cacti, dam, leaning tower, cargo containers, "
                   "stranded boat, wooden gate, gas station, well, training dummies, palm trees."),
        "predios": ([f"{f}-{p}" for f in F for p in ("mercado", "torre-medio", "torre-pequeno", "quartel-0", "quartel-1")],
                    "Sheet of separate buildings: market stalls full of goods under striped awnings, fortress keeps with flags, long barracks "
                    "with detailed roofs."),
        "muros": (walls, "Sheet of separate fortress wall sections with towers, battlements, gates and flags."),
    }


def load(name):
    return Image.open(os.path.join(BASE, name + ".png")).convert("RGBA")


def rows(img, grow):
    """Ocupação da peça em blocos de GRID pixels: um inteiro por linha, com folga em volta."""
    n = GRID
    alpha = img.getchannel("A").point(lambda a: 255 if a else 0)
    big = Image.new("L", ((img.width // n + 3) * n, (img.height // n + 3) * n))
    big.paste(alpha, (n, n))
    small = big.filter(ImageFilter.MaxFilter(2 * grow + 1)).reduce(n).point(lambda a: 255 if a else 0)
    px = small.load()
    return [sum(1 << x for x in range(small.width) if px[x, y]) for y in range(small.height)], small.width


def pack(pieces):
    """Encaixa as peças no menor número de folhas; as ocas se encaixam umas dentro das outras."""
    side = SIZE // GRID
    sheets = []
    for name in sorted(pieces, key=lambda p: -load(p).getbbox()[2] * load(p).getbbox()[3]):
        img = load(name)
        box = img.getbbox()
        mask, w = rows(img.crop(box), 3)
        spot = None
        for index in range(len(sheets) + 1):
            if index == len(sheets):
                sheets.append({"busy": [0] * side, "at": {}})
            busy = sheets[index]["busy"]
            for y in range(side - len(mask) + 1):
                for x in range(side - w + 1):
                    if all(not (busy[y + j] & (m << x)) for j, m in enumerate(mask)):
                        spot = (x, y)
                        break
                if spot:
                    break
            if spot:
                for j, m in enumerate(mask):
                    busy[spot[1] + j] |= m << spot[0]
                sheets[index]["at"][name] = [(spot[0] + 1) * GRID - box[0], (spot[1] + 1) * GRID - box[1]]
                break
    return [s["at"] for s in sheets]


def build():
    os.makedirs(SHEETS, exist_ok=True)
    for group, (pieces, text) in groups().items():
        for i, at in enumerate(pack(pieces)):
            sheet = Image.new("RGBA", (SIZE, SIZE))
            for name, (x, y) in at.items():
                img = load(name)
                layer = Image.new("RGBA", sheet.size)
                layer.paste(img, (x, y))
                sheet.alpha_composite(layer)
            name = f"{group}-{i}"
            sheet.save(os.path.join(SHEETS, name + "-base.png"))
            with open(os.path.join(SHEETS, name + ".json"), "w") as out:
                json.dump({"text": text + materials(at), "at": at}, out, indent=1)
            print(name, len(at), "peças")


def generate(name, seed):
    sheet = Image.open(os.path.join(SHEETS, name + "-base.png"))
    buf = io.BytesIO()
    sheet.save(buf, "PNG")
    image = {"type": "base64", "base64": base64.b64encode(buf.getvalue()).decode()}
    before = call("GET", "/balance")["subscription"]["generations"]
    job = call("POST", "/edit-images-v2", {
        "method": "edit_with_text",
        "edit_images": [{"image": image, "width": SIZE, "height": SIZE}],
        "image_size": {"width": SIZE, "height": SIZE},
        "description": json.load(open(os.path.join(SHEETS, name + ".json")))["text"] + STYLE,
        "no_background": True,
        "seed": seed,
    })
    print("job", job.get("background_job_id"), flush=True)
    done = wait_job(job["background_job_id"], every=8, limit=900)
    got = (done.get("last_response") or {}).get("images") or []
    after = call("GET", "/balance")["subscription"]["generations"]
    print(name, "gasto", before - after, "saldo", after, "imagens", len(got), flush=True)
    if not got:
        raise SystemExit(json.dumps(done)[:1500])
    raw = base64.b64decode((got[0].get("base64") or got[0]["image"]["base64"]).split(",")[-1])
    if got[0].get("type") == "rgba_bytes":
        w = got[0].get("width", SIZE)
        img = Image.frombytes("RGBA", (w, len(raw) // 4 // w), raw)
    else:
        img = Image.open(io.BytesIO(raw)).convert("RGBA")
    img.save(os.path.join(SHEETS, name + ".png"))


def cut(name):
    """Cada peça volta para a própria tela; o que o PixelLab pôs longe dela fica de fora."""
    sheet = Image.open(os.path.join(SHEETS, name + ".png")).convert("RGBA")
    for piece, (x, y) in json.load(open(os.path.join(SHEETS, name + ".json")))["at"].items():
        base = load(piece)
        near = base.getchannel("A").point(lambda a: 255 if a else 0).filter(ImageFilter.MaxFilter(5))
        got = Image.new("RGBA", base.size)
        got.paste(sheet.crop((x, y, x + base.width, y + base.height)), (0, 0), near)
        got.save(os.path.join(OUT, piece + ".png"))
        old, new = base.getchannel("A").tobytes(), got.getchannel("A").tobytes()
        same = sum(1 for a, b in zip(old, new) if a and b) / max(1, sum(1 for a, b in zip(old, new) if a or b))
        print(f"{piece} {same:.2f}")
        if piece.endswith("-forte-medio-fundo"):
            small = piece.replace("medio", "pequeno")
            shape = load(small)
            (ax, ay, bx, _), (cx, cy, dx, _) = base.getbbox(), shape.getbbox()
            out = Image.new("RGBA", shape.size)
            moved = Image.new("RGBA", shape.size)
            moved.paste(got, ((cx + dx - ax - bx) // 2, cy - ay))
            out.paste(moved, (0, 0), shape.getchannel("A").point(lambda a: 255 if a else 0))
            out.save(os.path.join(OUT, small + ".png"))


if __name__ == "__main__":
    if sys.argv[1] == "folhas":
        build()
    elif sys.argv[1] == "gerar":
        generate(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 7)
    else:
        cut(sys.argv[2])
