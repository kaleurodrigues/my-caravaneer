"""Baixa rotações e animações dos corpos para assets/personagens/<corpo>/ e monta uma prévia."""
import json
import os
import sys

from PIL import Image

from pixellab import call, download

ROOT = os.path.join(os.path.dirname(__file__), "..")
state = json.load(open(os.path.join(os.path.dirname(__file__), "personagens.json")))
ORDER = ["south", "south-east", "east", "north-east", "north", "north-west", "west", "south-west"]

for key, s in state.items():
    c = call("GET", f"/characters/{s['character_id']}")
    base = os.path.join(ROOT, "assets", "personagens", key)
    for d, url in c["rotation_urls"].items():
        download(url, os.path.join(base, "rotations", f"{d}.png"))
    for a in c.get("animations", []):
        for dd in a["directions"]:
            for i, url in enumerate(dd["frames"]):
                download(url, os.path.join(base, "animations", a["display_name"], dd["direction"], f"frame_{i:03d}.png"))
    imgs = [Image.open(os.path.join(base, "rotations", f"{d}.png")) for d in ORDER if os.path.exists(os.path.join(base, "rotations", f"{d}.png"))]
    w, h = imgs[0].size
    sheet = Image.new("RGBA", (w * len(imgs), h), (60, 50, 45, 255))
    for i, im in enumerate(imgs):
        sheet.alpha_composite(im.convert("RGBA"), (i * w, 0))
    os.makedirs(os.path.join(ROOT, "assets", "personagens", "previews"), exist_ok=True)
    sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(
        os.path.join(ROOT, "assets", "personagens", "previews", f"{key}-rotacoes.png"))
    print(key, "ok", [a["display_name"] for a in c.get("animations", [])])
