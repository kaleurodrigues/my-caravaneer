"""Referência grande e de lado de uma arma, para o item do PixelLab copiar melhor. Custa gerações: só com o ok de kaleu.

Uso: python3 tools/37_referencia_arma.py <arma> [semente]    -> assets/armas/referencias/<arma>-<semente>.png
"""
import base64
import importlib
import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

from pixellab import call, wait_job  # noqa: E402

armas = importlib.import_module("30_armas")
OUT = os.path.join(armas.DIR, "referencias")
GUNS = {
    "mosin-nagant": ("antique Mosin-Nagant bolt-action hunting rifle, long one-piece walnut stock in rich reddish-brown wood with bright "
                     "highlights along the top edge and dark shade along the bottom, two steel barrel bands, polished steel bolt and round "
                     "bolt handle, dark blued steel receiver, thin steel muzzle with a small front sight"),
}
gun, seed = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1
before = armas.icons.balance()
r = call("POST", "/create-image-pro-flash", {
    "description": GUNS[gun] + ". Museum catalog side view, perfectly horizontal, stock on the left, muzzle on the right, the whole item visible "
    "from end to end, filling the width. Game inventory prop, crisp detailed pixel art, strong contrast, dark outline, light from the upper "
    "left, nothing else in the picture, no text",
    "image_size": {"width": 160, "height": 48}, "no_background": True, "seed": seed})
done = wait_job(r["background_job_id"], every=3, limit=400)
got = (done.get("last_response") or {}).get("images") or []
if not got:
    raise SystemExit(json.dumps(done)[:900])
raw = got[0].get("base64") or got[0]["image"]["base64"]
os.makedirs(OUT, exist_ok=True)
Image.open(io.BytesIO(base64.b64decode(raw.split(",")[-1]))).convert("RGBA").save(os.path.join(OUT, f"{gun}-{seed}.png"))
print("saldo", before, "->", armas.icons.balance())
