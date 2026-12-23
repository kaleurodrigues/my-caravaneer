"""Símbolos das lojas e serviços, dentro dos marcadores das localidades.

O código desenha um objeto colorido simples para cada um, e o PixelLab redesenha todos juntos numa
folha só, para saírem no mesmo estilo (edit-images-v2). São duas passadas: a primeira faz os objetos e
a segunda os refaz menores, cada um cabendo num círculo com folga até a borda do balão.
tools/13_cidades.py põe os símbolos nos balões.

Uso: python3 tools/17_simbolos_pixellab.py base               desenha folha-1-base.png, sem gastar
     python3 tools/17_simbolos_pixellab.py gerar 1 [semente]  10 créditos: só com o ok de kaleu
     python3 tools/17_simbolos_pixellab.py reduzir            faz folha-2-base.png a partir da folha 1
     python3 tools/17_simbolos_pixellab.py gerar 2 [semente]
     python3 tools/17_simbolos_pixellab.py cortar             separa os símbolos da folha 2
Saída: assets/localidades/simbolos/<lugar>.png, 28x28, sem fundo.
"""
import base64
import io
import json
import math
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixellab import call, wait_job  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "localidades", "simbolos")
SIDE, CELL, ICON = 128, 42, 28
FIT = 13.2  # raio do círculo em que cada símbolo cabe
INK = "#2a1a14"
TEXT = (
    "Sheet of eight small separate pixel art game icons on a grid: wicker market basket full of vegetables and bread; brass cash "
    "register; wooden rifle; wooden hand cart with a big spoked wheel; white first aid box with a red cross; brown animal paw print; "
    "steel wrench; open book with blue cover. Keep the same silhouette, position, size and main colors of every icon; only redraw "
    "them as polished hand-made pixel art, very readable at small size, clean shapes, few saturated colors, strong light from the "
    "upper left, dark brown outline. Do not add, remove or join icons. No ground, no shadow, no text."
)


def mercado(d):
    d.arc([5, 1, 22, 24], 180, 360, fill=INK, width=4)
    d.arc([6, 2, 21, 23], 180, 360, fill="#b9813f", width=2)
    d.ellipse([4, 8, 12, 16], fill="#c8412c", outline=INK)
    d.ellipse([15, 8, 23, 16], fill="#6d9a3a", outline=INK)
    d.ellipse([9, 6, 18, 15], fill="#e3b04b", outline=INK)
    d.polygon([(2, 13), (25, 13), (22, 25), (5, 25)], fill="#b9813f", outline=INK)
    d.rectangle([2, 12, 25, 15], fill="#d9a55c", outline=INK)
    for x in (8, 12, 16, 20):
        d.line([(x, 16), (x, 24)], fill="#7f5227")
    d.line([(5, 20), (22, 20)], fill="#7f5227")


def armazem(d):
    d.rectangle([11, 1, 24, 7], fill="#f3e6c0", outline=INK)
    d.line([(14, 4), (21, 4)], fill="#4f8a3c", width=2)
    d.rectangle([16, 8, 19, 10], fill="#8a5a24", outline=INK)
    d.polygon([(6, 10), (22, 10), (25, 19), (2, 19)], fill="#d49a35", outline=INK)
    for y, x0 in ((12, 7), (15, 6)):
        for i in range(5):
            d.rectangle([x0 + i * 3, y, x0 + i * 3 + 1, y + 1], fill="#fbf0cf")
    d.rectangle([1, 19, 26, 25], fill="#8f5a2a", outline=INK)
    d.rectangle([11, 21, 16, 22], fill="#ecc25e")


def armas(d):
    d.line([(2, 24), (9, 17)], fill=INK, width=8)
    d.line([(8, 18), (26, 2)], fill=INK, width=5)
    d.line([(3, 23), (9, 17)], fill="#9a5c2c", width=5)
    d.line([(9, 17), (17, 10)], fill="#b87438", width=3)
    d.line([(16, 10), (25, 2)], fill="#7f8a92", width=2)
    d.polygon([(12, 16), (16, 13), (18, 19), (15, 21)], fill="#5f686e", outline=INK)
    d.arc([7, 16, 13, 22], 0, 150, fill=INK)


def transportes(d):
    d.line([(0, 9), (8, 12)], fill=INK, width=4)
    d.line([(1, 9), (8, 12)], fill="#b9813f", width=2)
    d.polygon([(4, 6), (27, 6), (23, 16), (8, 16)], fill="#b06f35", outline=INK)
    d.line([(6, 9), (25, 9)], fill="#d6984f")
    d.line([(7, 12), (24, 12)], fill="#7f4c22")
    c, r = (15, 18), 8
    d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=INK)
    d.ellipse([c[0] - 6, c[1] - 6, c[0] + 6, c[1] + 6], fill="#e2b35f", outline="#c98f3e")
    d.ellipse([c[0] - 4, c[1] - 4, c[0] + 4, c[1] + 4], fill="#5a3418")
    for i in range(3):
        a = i * math.pi / 3
        d.line([(c[0] - 4 * math.cos(a), c[1] - 4 * math.sin(a)), (c[0] + 4 * math.cos(a), c[1] + 4 * math.sin(a))], fill="#e2b35f")
    d.rectangle([c[0] - 1, c[1] - 1, c[0] + 1, c[1] + 1], fill="#8d979d")


def clinica(d):
    d.rectangle([9, 2, 18, 8], outline=INK, width=3)
    d.rectangle([10, 3, 17, 8], outline="#8d979d")
    d.rectangle([1, 6, 26, 25], fill="#f6efe0", outline=INK)
    d.line([(2, 24), (25, 24)], fill="#cdbfa4", width=2)
    d.line([(25, 7), (25, 24)], fill="#cdbfa4")
    d.rectangle([11, 8, 16, 22], fill="#cf2f2a")
    d.rectangle([6, 13, 21, 18], fill="#cf2f2a")


def veterinaria(d):
    for x, y in ((1, 9), (7, 2), (15, 2), (21, 9)):
        d.ellipse([x, y, x + 6, y + 8], fill="#a5622c", outline=INK)
    d.polygon([(13, 12), (15, 12), (22, 19), (22, 23), (19, 25), (14, 23), (9, 25), (6, 23), (6, 19)], fill="#a5622c", outline=INK)
    d.line([(12, 15), (9, 19)], fill="#d08c4a", width=2)


def oficina(d):
    d.line([(6, 21), (18, 9)], fill=INK, width=8)
    d.ellipse([13, 1, 26, 14], fill=INK)
    d.ellipse([0, 14, 13, 27], fill=INK)
    d.ellipse([14, 2, 25, 13], fill="#9aa9b3")
    d.ellipse([1, 15, 12, 26], fill="#9aa9b3")
    d.line([(7, 20), (18, 9)], fill="#c3ced5", width=4)
    d.polygon([(19, 8), (22, 0), (27, 0), (27, 5)], fill=INK)
    d.polygon([(20, 7), (23, 0), (27, 0), (27, 4)], fill=(0, 0, 0, 0))
    d.ellipse([4, 18, 9, 23], fill=INK)
    d.ellipse([5, 19, 8, 22], fill=(0, 0, 0, 0))


def escola(d):
    d.polygon([(1, 6), (13, 9), (14, 9), (26, 6), (26, 23), (14, 26), (13, 26), (1, 23)], fill="#2f63ad", outline=INK)
    d.polygon([(3, 4), (13, 7), (13, 23), (3, 20)], fill="#f8edd0", outline=INK)
    d.polygon([(24, 4), (14, 7), (14, 23), (24, 20)], fill="#e6d5ab", outline=INK)
    for y in (9, 12, 15):
        d.line([(5, y - 1), (11, y + 1)], fill="#a08a63")
        d.line([(16, y + 1), (22, y - 1)], fill="#a08a63")


ICONS = [mercado, armazem, armas, transportes, clinica, veterinaria, oficina, escola]


def spots():
    """Canto de cada símbolo na folha: três por linha."""
    pad = (CELL - ICON) // 2
    return {f.__name__: (1 + i % 3 * CELL + pad, 1 + i // 3 * CELL + pad) for i, f in enumerate(ICONS)}


def base():
    sheet = Image.new("RGBA", (SIDE, SIDE))
    for draw in ICONS:
        img = Image.new("RGBA", (ICON, ICON))
        draw(ImageDraw.Draw(img))
        sheet.paste(img, spots()[draw.__name__])
    sheet.save(os.path.join(OUT, "folha-1-base.png"))


def circle(img):
    """Centro e raio do menor círculo em volta do desenho."""
    dots = [(x, y) for x in range(img.width) for y in range(img.height) if img.getpixel((x, y))[3] > 100]
    reach = lambda cx, cy: max(math.hypot(x - cx, y - cy) for x, y in dots)  # noqa: E731
    r, cx, cy = min((reach(i / 2, j / 2), i / 2, j / 2) for i in range(12, 2 * img.width - 12) for j in range(12, 2 * img.height - 12))
    return cx, cy, r


def shrink():
    old = Image.open(os.path.join(OUT, "folha-1.png")).convert("RGBA")
    sheet = Image.new("RGBA", (SIDE, SIDE))
    for x, y in spots().values():
        img = old.crop((x, y, x + ICON, y + ICON))
        img = img.crop(img.getbbox())
        k = min(1, FIT / circle(img)[2])
        img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
        img.putalpha(img.getchannel("A").point(lambda a: 255 if a > 110 else 0))
        sheet.paste(img, (x + (ICON - img.width) // 2, y + (ICON - img.height) // 2))
    sheet.save(os.path.join(OUT, "folha-2-base.png"))


def generate(step, seed):
    buf = io.BytesIO()
    Image.open(os.path.join(OUT, f"folha-{step}-base.png")).save(buf, "PNG")
    image = {"type": "base64", "base64": base64.b64encode(buf.getvalue()).decode()}
    before = call("GET", "/balance")["subscription"]["generations"]
    job = call("POST", "/edit-images-v2", {
        "method": "edit_with_text",
        "edit_images": [{"image": image, "width": SIDE, "height": SIDE}],
        "image_size": {"width": SIDE, "height": SIDE},
        "description": TEXT,
        "no_background": True,
        "seed": seed,
    })
    print("job", job.get("background_job_id"), flush=True)
    done = wait_job(job["background_job_id"], every=8, limit=900)
    got = (done.get("last_response") or {}).get("images") or []
    after = call("GET", "/balance")["subscription"]["generations"]
    print("gasto", before - after, "saldo", after, "imagens", len(got), flush=True)
    if not got:
        raise SystemExit(json.dumps(done)[:1500])
    for i, g in enumerate(got):
        raw = base64.b64decode((g.get("base64") or g["image"]["base64"]).split(",")[-1])
        if g.get("type") == "rgba_bytes":
            w = g.get("width", SIDE)
            img = Image.frombytes("RGBA", (w, len(raw) // 4 // w), raw)
        else:
            img = Image.open(io.BytesIO(raw)).convert("RGBA")
        img.save(os.path.join(OUT, f"folha-{step}{'-' + str(i) if i else ''}.png"))


def cut():
    sheet = Image.open(os.path.join(OUT, "folha-2.png")).convert("RGBA")
    for name, (x, y) in spots().items():
        sheet.crop((x, y, x + ICON, y + ICON)).save(os.path.join(OUT, name + ".png"))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    if sys.argv[1] == "base":
        base()
    elif sys.argv[1] == "gerar":
        generate(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 7)
    elif sys.argv[1] == "reduzir":
        shrink()
    else:
        cut()
