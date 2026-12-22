"""Veste os corpos do jogo com peças novas e as anima no PixelLab (gasta gerações).

Uso: python3 tools/12_vestir_itens.py estimar   -> só mostra custos
     python3 tools/12_vestir_itens.py criar     -> desenha as peças que faltam em cada corpo
     python3 tools/12_vestir_itens.py animar [andando|parado]    -> põe as peças nas animações
O progresso fica em personagens.json. Depois, rodar o 04_spritesheets.py e o 10_itens.py.
"""
import base64
import glob
import json
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

from pixellab import call, wait_job

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, "personagens.json")
TEST = os.path.join(HERE, "..", "assets", "style-test", "equipamento", "items")
state = json.load(open(PATH))
lock = threading.Lock()
MODE = sys.argv[1] if len(sys.argv) > 1 else "estimar"

# nome -> (parte do corpo, descrição, peça do teste de estilo que serve de referência)
ITEMS = {
    "armadura-sucata": ("top", "post-apocalyptic chest armor: patched brown leather vest with rusty scrap-metal plates riveted on, over a faded khaki canvas shirt with long sleeves that cover both arms down to the wrists",
                        "top-armadura-de-sucata-*/rotations/south.png"),
    "rifle-sucata": ("hands", "a short rusty improvised rifle made of scrap pipe and wood, one solid piece from wooden stock to grey metal muzzle, held in the right hand, plus worn leather gloves",
                     "hands-rifle-de-sucata-*/rotations/east.png"),
}


def save():
    with lock:
        json.dump(state, open(PATH, "w"), indent=1)


def post(path, body):
    while True:
        try:
            return call("POST", path, body)
        except RuntimeError as e:
            if "429" not in str(e):
                raise
            time.sleep(20)


def finish(r):
    res = wait_job(r.get("background_job_id") or r["job_id"], limit=3600)
    if res["status"] != "completed":
        raise RuntimeError(json.dumps(res)[:600])
    return res.get("usage")


def create(body, name):
    s = state[body]
    if name in s["items"]:
        return
    slot, desc, ref = ITEMS[name]
    base = f"/characters/{s['character_id']}/equipment"
    image = base64.b64encode(open(glob.glob(os.path.join(TEST, ref))[0], "rb").read()).decode()
    req = {"slot": slot, "name": name, "description": desc, "reference_image": {"type": "base64", "base64": image, "format": "png"}}
    if MODE == "estimar":
        print(body, name, call("POST", base + "/items", {**req, "estimate": True}), flush=True)
        return
    finish(post(base + "/items", req))
    made = [i for i in call("GET", base)["items"] if i.get("name") == name]
    s["items"][name] = {"item_id": made[-1]["item_id"], "slot": slot}
    save()
    print(body, name, "criado", flush=True)


def animate(body, anim, name):
    s = state[body]
    done = s.setdefault("dressed_items", {}).setdefault(anim, [])
    if name in done or name not in s["items"]:
        return
    path = f"/characters/{s['character_id']}/equipment/animations/{s['animations'][anim]}"
    req = {"item_ids": [s["items"][name]["item_id"]]}
    try:
        print(body, anim, name, call("POST", path, {**req, "estimate": True}), flush=True)
    except RuntimeError as e:
        if "already on" not in str(e):
            raise
        return
    if MODE == "animar":
        finish(post(path, req))
        done.append(name)
        save()
        print(body, anim, name, "pronto", flush=True)


# Um job por vez, a pedido do kaleu: com vários ao mesmo tempo, as animações vieram com falhas.
with ThreadPoolExecutor(1) as pool:
    jobs = []
    if MODE != "animar":
        jobs += [pool.submit(create, b, n) for n in ITEMS for b in state]
    if MODE != "criar":
        anims = [sys.argv[2]] if len(sys.argv) > 2 else ["andando", "parado"]
        jobs += [pool.submit(animate, b, a, n) for a in anims for n in ITEMS for b in state]
    for j in jobs:
        j.result()
print(call("GET", "/balance").get("subscription"))
