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
SIDE = (". Museum catalog side view, perfectly horizontal, stock on the left, muzzle on the right, the whole item visible from end to end, "
        "filling the width")
# Curta, grossa e na diagonal: o PixelLab copia as proporções da referência, e arma comprida vaza para o quadro vizinho ao vestir.
DIAGONAL = (". Compact, short and thick proportions, drawn on the diagonal with the butt at the lower left and the front end at the upper right, "
            "the whole item visible with empty space around it")
GUNS["besta"] = ("old wooden hunting crossbow, thick short reddish-brown wooden stock with a bright highlight on the top edge and dark shade below, "
                 "short sturdy dark steel bow limbs curved back, pale taut string, iron foot stirrup at the front, steel trigger")
GUNS["taco"] = ("wooden baseball bat, short and thick, warm light brown wood with visible grain, a bright highlight along one side and dark shade "
                "along the other, a few dents and dark stains, grip wrapped in worn dark tape, round knob at the end")
# Estas três têm ícone que não serve na mão: a Uzi deitada, a P90 confusa em tamanho pequeno, o lança-chamas com os tanques.
GUNS["uzi"] = ("compact boxy black submachine prop inspired by the Uzi, short rectangular steel body, short barrel stub at the front, straight grip in the "
               "middle with a long straight magazine sticking out below it, small folded metal stock, light grey highlights on the top edge")
GUNS["fn-p90"] = ("compact futuristic bullpup prop inspired by the FN P90, smooth olive green rounded body, long translucent amber magazine lying flat along "
                  "the top, thumb hole grip, very short dark barrel at the front")
GUNS["lanca-chamas"] = ("flamethrower wand prop, only the long lance: thick rusty steel tube with brass valve and two dark handles, blackened flared nozzle with a "
                        "tiny orange pilot flame at the front, short piece of black hose at the back, no tanks")
SHAPE = {"uzi": (DIAGONAL, 96, 96), "fn-p90": (DIAGONAL, 96, 96), "lanca-chamas": (DIAGONAL, 96, 96), "besta": (DIAGONAL, 96, 96), "taco": (DIAGONAL, 96, 96)}
gun, seed = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1
before = armas.icons.balance()
r = call("POST", "/create-image-pro-flash", {
    "description": GUNS[gun] + SHAPE.get(gun, (SIDE, 160, 48))[0] + ". Game inventory prop, crisp detailed pixel art, strong contrast, dark outline, light from the upper "
    "left, nothing else in the picture, no text",
    "image_size": dict(zip(("width", "height"), SHAPE.get(gun, (SIDE, 160, 48))[1:])), "no_background": True, "seed": seed})
done = wait_job(r["background_job_id"], every=3, limit=400)
got = (done.get("last_response") or {}).get("images") or []
if not got:
    raise SystemExit(json.dumps(done)[:900])
raw = got[0].get("base64") or got[0]["image"]["base64"]
os.makedirs(OUT, exist_ok=True)
Image.open(io.BytesIO(base64.b64decode(raw.split(",")[-1]))).convert("RGBA").save(os.path.join(OUT, f"{gun}-{seed}.png"))
print("saldo", before, "->", armas.icons.balance())
