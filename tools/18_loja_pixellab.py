"""Peças do menu da loja (PixelLab, create-ui-asset), no estilo de assets/loja/referencia.png.

Uso:
  python3 tools/18_loja_pixellab.py pecas [seed]   gera a folha de peças e baixa em assets/loja/
  python3 tools/18_loja_pixellab.py ver <id>       mostra o estado de uma folha

Um pedido por vez. O saldo aparece antes e depois.
"""
import base64
import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from pixellab import call, download, wait_job  # noqa: E402
from PIL import Image  # noqa: E402

DIR = os.path.join(os.path.dirname(__file__), "..", "assets", "loja")

STYLE = (
    "post-apocalyptic game trading menu UI kit, dark gunmetal steel plates with rusty worn edges, "
    "rivets and bolts at the corners, scratched weathered metal, flat very dark plain interiors so "
    "light text stays readable, muted palette of charcoal, dark steel and rust orange, no text, no letters"
)


def rect(id, x, y, w, h, label=None, radius=3):
    p = {"id": id, "kind": "rounded_rect", "x": x, "y": y, "w": w, "h": h, "radius": radius}
    if label:
        p["label"] = label
    return p


def circle(id, x, y, r, label):
    return {"id": id, "kind": "circle", "x": x, "y": y, "r": r, "label": label}


# Canvas de 512x512: uma peça de cada tipo que a tela usa.
PIECES = [
    rect("painel", 8, 8, 160, 160),
    rect("cesta", 176, 8, 160, 110),
    rect("item", 344, 8, 160, 44),
    rect("quadro", 344, 60, 40, 40),
    rect("filtro", 392, 60, 36, 36),
    circle("luz-apagada", 450, 78, 10, "off lamp"),
    circle("luz-acesa", 482, 78, 10, "red lamp"),
    rect("botao", 176, 126, 110, 36),
    rect("negociar", 294, 126, 130, 36, "hazard stripes"),
    rect("saldo", 8, 176, 260, 40),
    rect("grade", 276, 176, 228, 40, "wire mesh"),
    rect("titulo", 8, 224, 240, 36),
]


# Filtros da carga: um botão quadrado com o símbolo de cada tipo de item.
FILTERS = [
    ('tudo', 'grid icon'), ('comercio', 'crate icon'), ('alimentos', 'canned food icon'), ('suprimentos', 'water drop icon'),
    ('recipientes', 'jerrycan icon'), ('aparelhos', 'lightning icon'), ('ferramentas', 'wrench icon'), ('diversos', 'sack icon'),
    ('armas', 'rifle icon'), ('municao', 'bullets icon'), ('brancas', 'knife icon'), ('armaduras', 'vest icon'),
    ('acessorios', 'scope icon'), ('socorros', 'medkit icon'), ('animais', 'camel icon'), ('carrocas', 'cart icon'),
    ('veiculos', 'truck icon'),
]
# Ícones do HUD (public/sprites/hud), mais a carroça dos filtros, que saiu errada na primeira folha.
HUD = [
    ('relogio', 'pocket watch icon'), ('dinheiro', 'dollar sign icon'), ('agua', 'water canteen icon'), ('comida', 'food sack icon'),
    ('feno', 'hay bale icon'), ('remedio', 'medkit icon'), ('combustivel', 'fuel can icon'), ('eletricidade', 'battery icon'),
    ('engrenagem', 'gear icon'), ('olho', 'eye icon'), ('ampulheta', 'hourglass icon'), ('tenda', 'tent icon'),
    ('bussola', 'compass icon'), ('bandeira', 'flag icon'), ('mira', 'crosshair icon'), ('pausa', 'pause icon'),
    ('parar', 'stop hand icon'), ('carroca', 'wooden wagon icon'),
]
# Faixa do alto do menu da localidade, uma por facção.
BANDS = [
    ('nomades', 'orange cloth'), ('aguadeiros', 'teal paint'), ('xerifes', 'yellow paint'),
    ('sucateiros', 'green paint'), ('legiao', 'red paint'),
]
BAND_STYLE = (
    'set of five long horizontal faction banner strips for a post-apocalyptic game menu header, each a dark gunmetal steel bar '
    'with rivets at both ends and a wide stripe of worn chipped colored paint along it, each strip a different single color: '
    'orange, teal, yellow, olive green, red, rusty edges, no text, no letters, no symbols'
)
ICON_STYLE = (
    'set of square icon buttons for a post-apocalyptic game inventory filter, each a dark gunmetal steel button with '
    'thin rusty riveted frame and very dark flat center, one simple bold pale cream pictogram silhouette centered in '
    'each, high contrast, readable at small size, no text, no letters'
)


def balance():
    return call("GET", "/balance")["subscription"]["generations"]


def style_image():
    im = Image.open(os.path.join(DIR, "referencia.png")).convert("RGB")
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return {"type": "base64", "base64": base64.b64encode(buf.getvalue()).decode()}


def pieces(seed, kind="pecas"):
    before = balance()
    icons = kind in ("filtros", "hud")
    names = HUD if kind == "hud" else FILTERS
    shapes = [rect(id, 8 + 84 * (i % 6), 8 + 84 * (i // 6), 64, 64, label) for i, (id, label) in enumerate(names)]
    if kind == "faixas":
        shapes = [rect(id, 16, 12 + 48 * i, 480, 32, label, 2) for i, (id, label) in enumerate(BANDS)]
    r = call("POST", "/create-ui-asset", {
        "description": ICON_STYLE if icons else BAND_STYLE if kind == "faixas" else STYLE,
        "image_size": {"width": 512, "height": 256 if icons or kind == "faixas" else 512},
        "pieces": shapes if icons or kind == "faixas" else PIECES,
        "style_image": style_image(),
        "no_background": True,
        "seed": seed,
        "name": f"loja-{kind}-{seed}",
    })
    print("pedido:", json.dumps(r)[:300])
    job = wait_job(r["background_job_id"])
    print("job:", job["status"])
    asset = call("GET", f"/ui-assets/{r['ui_asset_id']}")
    print(json.dumps({k: v for k, v in asset.items() if k != "elements"})[:900])
    if asset.get("image_url"):
        dest = os.path.join(DIR, f"{kind}-{seed}.png")
        download(asset["image_url"], dest)
        print("salvo:", dest)
    print("saldo:", before, "->", balance())


if __name__ == "__main__":
    if sys.argv[1] in ("pecas", "filtros", "hud", "faixas"):
        pieces(int(sys.argv[2]) if len(sys.argv) > 2 else 1, sys.argv[1])
    else:
        print(json.dumps(call("GET", f"/ui-assets/{sys.argv[2]}"), indent=1)[:4000])
