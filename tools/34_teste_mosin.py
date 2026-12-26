"""Comparação pedida por kaleu: rifle estilo Mosin desenhado e animado só pelo PixelLab, junto com o corpo e a roupa.

Custa gerações: só com o ok de kaleu, um job por vez. Nada daqui entra no jogo.
Uso: python3 tools/34_teste_mosin.py estado [semente]                 o homem segurando o rifle, em 8 direções
     python3 tools/34_teste_mosin.py animar <gesto> <direções> <teto>  para antes de o gasto total passar do teto
"""
import importlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixellab import call, download, wait_job  # noqa: E402

armas = importlib.import_module("30_armas")
bodies = json.load(open(os.path.join(armas.HERE, "personagens.json")))
OUT = os.path.join(armas.DIR, "teste-mosin")
KEY = "teste-mosin"
EDIT = ("Same man, same size and same place. He now has short messy dark brown hair and a short beard, and wears a faded light khaki canvas "
        "work shirt with rolled sleeves and worn light khaki canvas trousers with patched knees, barefoot. He carries a long old bolt-action "
        "wooden hunting rifle, Mosin-Nagant style, held with both hands across the front of his body at waist height, right hand at the "
        "grip, left hand under the wooden forearm, barrel forward.")
ACTIONS = {
    "parado": "standing still and breathing slowly, holding the rifle steady with both hands, feet planted",
    "andando": "walking forward at a steady pace in place, legs stepping one after the other, holding the rifle steady with both hands",
    "atirando": "feet planted, firing the rifle once: one short sharp recoil pushes the rifle and shoulders back, then return to the start",
}


def state(seed):
    before = armas.icons.balance()
    r = call("POST", "/create-character-state", {
        "character_id": bodies["masculino"]["character_id"], "edit_description": EDIT, "state_name": f"mosin-{seed}", "seed": seed,
        "override_frame_size": {"width": 112, "height": 112}})
    done = wait_job(r.get("background_job_id") or r["job_id"], every=5, limit=1200)
    if done["status"] != "completed":
        raise SystemExit(json.dumps(done)[:900])
    s = armas.load()
    s[KEY] = {"character_id": r["character_id"], "seed": seed, "start": before, "animations": {}}
    armas.save(s)
    for d, url in call("GET", f"/characters/{r['character_id']}")["rotation_urls"].items():
        if url:
            download(url, os.path.join(OUT, d + ".png"))
    print("saldo", before, "->", armas.icons.balance(), flush=True)


def animate(action, directions, ceiling):
    s = armas.load()
    me = s[KEY]
    entry = me["animations"].setdefault(action, {"done": []})
    for d in directions:
        if d in entry["done"]:
            continue
        before = armas.icons.balance()
        if me["start"] - before + 2 > ceiling:
            raise SystemExit(f"parei: gasto {me['start'] - before} perto do teto {ceiling}")
        req = {"character_id": me["character_id"], "mode": "pixminimax", "action_description": ACTIONS[action], "animation_name": action,
               "frame_count": 8, "directions": [d], "keep_first_frame": False}
        if entry.get("id"):
            req["animation_group_id"] = entry["id"]
        r = call("POST", "/characters/animations", req)
        entry["id"] = r["animation_group_id"]
        armas.save(s)
        done = [wait_job(j, every=5, limit=1200) for j in r["background_job_ids"]][-1]
        if done["status"] != "completed":
            raise SystemExit(f"{action} {d}: " + json.dumps(done)[:900])
        entry["done"].append(d)
        armas.save(s)
        print(action, d, "gasto total", me["start"] - armas.icons.balance(), flush=True)
    for a in call("GET", f"/characters/{me['character_id']}").get("animations") or []:
        if a["display_name"] == action:
            for group in a["directions"]:
                for i, url in enumerate(group["frames"]):
                    download(url, os.path.join(OUT, action, group["direction"], f"{i}.png"))


if __name__ == "__main__":
    if sys.argv[1] == "estado":
        state(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
    elif sys.argv[1] == "animar":
        animate(sys.argv[2], sys.argv[3].split(","), int(sys.argv[4]))
