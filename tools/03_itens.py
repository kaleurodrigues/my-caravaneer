"""Gera as peças do protótipo em cada corpo e veste as animações.

Uso: python3 03_itens.py estimar   -> só mostra custos
     python3 03_itens.py           -> gera
"""
import json
import os
import sys
import time

from pixellab import call, wait_job

PATH = os.path.join(os.path.dirname(__file__), "personagens.json")
state = json.load(open(PATH))
ESTIMATE = len(sys.argv) > 1 and sys.argv[1] == "estimar"

ITEMS = {
    "masculino": [
        ("bottoms", "calca-inicial", "worn light khaki canvas work trousers with patched knees, tucked into nothing, plain belt"),
        ("top", "camisa-inicial", "faded light khaki canvas work shirt with short rolled sleeves, a few stitched patches"),
        ("hair", "cabelo-curto", "short messy dark brown hair"),
    ],
    "feminino": [
        ("bottoms", "calca-inicial", "worn light khaki canvas work trousers with patched knees, plain belt"),
        ("top", "camisa-inicial", "faded light khaki canvas work shirt with short rolled sleeves, a few stitched patches"),
        ("hair", "cabelo-rabo", "long dark brown hair tied back in a ponytail"),
    ],
}


def save():
    json.dump(state, open(PATH, "w"), indent=1)


def post_retry(path, body):
    while True:
        try:
            return call("POST", path, body)
        except RuntimeError as e:
            if "429" not in str(e):
                raise
            time.sleep(20)


total = 0
for body_key, items in ITEMS.items():
    s = state[body_key]
    s.setdefault("items", {})
    for slot, name, desc in items:
        if name in s["items"]:
            continue
        req = {"slot": slot, "description": desc, "name": name}
        if ESTIMATE:
            r = call("POST", f"/characters/{s['character_id']}/equipment/items", {**req, "estimate": True})
            print(body_key, name, r)
            total += r.get("generations", 0)
            continue
        r = post_retry(f"/characters/{s['character_id']}/equipment/items", req)
        print(body_key, name, json.dumps(r)[:300])
        job = r.get("background_job_id") or r.get("job_id")
        if job:
            res = wait_job(job)
            print("  ", res["status"], res.get("usage"))
        eq = call("GET", f"/characters/{s['character_id']}/equipment")
        it = [i for i in eq["items"] if i.get("name") == name]
        s["items"][name] = {"item_id": it[-1]["item_id"] if it else None, "slot": slot}
        save()

if ESTIMATE:
    print("itens:", total)
    for body_key, s in state.items():
        for anim, group in s["animations"].items():
            if s.get("items"):
                print(body_key, anim, "vestir:",
                      call("POST", f"/characters/{s['character_id']}/equipment/animations/{group}", {"estimate": True}))
    sys.exit()
if not (len(sys.argv) > 1 and sys.argv[1] == "vestir"):
    sys.exit()

# Vestir as animações com todos os itens usados
for body_key, s in state.items():
    for anim, group in s["animations"].items():
        if s.get("dressed", {}).get(anim):
            continue
        est = call("POST", f"/characters/{s['character_id']}/equipment/animations/{group}", {"estimate": True})
        print(body_key, anim, "custo", est)
        r = post_retry(f"/characters/{s['character_id']}/equipment/animations/{group}", {})
        job = r.get("background_job_id") or r.get("job_id")
        print("  ", json.dumps(r)[:300])
        if job:
            res = wait_job(job, limit=3600)
            print("  ", res["status"], res.get("usage"))
        s.setdefault("dressed", {})[anim] = True
        save()
