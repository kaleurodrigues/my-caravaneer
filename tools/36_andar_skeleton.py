"""Teste pedido por kaleu: o andar de arma longa no modo skeleton-v3, com o mesmo movimento em todas as direções.

Custa de 2 a 4 gerações por direção: só com o ok dele, um job por vez.
Uso: python3 tools/36_andar_skeleton.py <direções> [nome]    por exemplo south,east
"""
import importlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixellab import call, download, wait_job  # noqa: E402

armas = importlib.import_module("30_armas")
TEXTS = {
    # Recusado por kaleu: braços duros, de robô; caídos no sul e no norte, altos no leste.
    "andando-rifle-skeleton": (
        "A man walks forward at a steady, natural pace, walking in place, seamless loop. Full walk cycle: left and right legs step alternately "
        "with equal strides, knees bend and feet lift clearly. The torso bobs slightly up and down with each step, and the shoulders and hips "
        "sway gently. Both arms stay bent and do not swing: the right hand is a closed fist close to the right side of the belly, the left hand "
        "is further forward at the same height, palm up. Both arms move together with the torso. Empty hands."
    ),
    "andando-rifle-2": (
        "A tired traveler walks forward at a relaxed, natural pace, walking in place, seamless loop. Full walk cycle: left and right legs step "
        "alternately with equal strides, knees bend and feet lift clearly, the torso bobs a little and the shoulders and hips sway. His "
        "shoulders are loose and low, his elbows hang down close to his ribs and are softly bent. Both hands stay low in front of his belt: the "
        "right hand beside the right hip, the left hand in front of the belly, forearms sloping down and inward across the body. The arms are "
        "loose and sway gently with every step, never raised to the chest, never stretched out, never stiff. Hands relaxed, half closed and empty."
    ),
    # Parte da pose com as mãos na empunhadura (estado pose-rifle-1), e não do homem parado de braços caídos.
    "andando-empunhadura": (
        "A man walks forward at a natural, steady pace, walking in place, seamless loop. Full walk cycle: left and right legs step alternately "
        "with equal strides, knees bend and feet lift clearly, the torso bobs a little and the hips sway. His upper body keeps the two-handed "
        "carrying grip he starts in: elbows softly bent, right hand at the right side of the belly, left hand supporting further forward. The "
        "arms do not drop to the sides and do not swing like in a normal walk; they give a little with each step together with the shoulders. "
        "Hands empty."
    ),
}
NAME = sys.argv[2] if len(sys.argv) > 2 else "andando-rifle-2"
TEXT = TEXTS[NAME]
character = json.load(open(os.path.join(armas.HERE, "personagens.json")))["masculino"]["character_id"]
state = armas.load()
if NAME == "andando-empunhadura":
    character = state["poses"]["masculino/rifle"]["character_id"]
entry = state.setdefault(NAME, {"done": []})
for d in sys.argv[1].split(","):
    if d in entry["done"]:
        continue
    before = armas.icons.balance()
    req = {"character_id": character, "mode": "skeleton-v3", "action_description": TEXT, "animation_name": NAME, "frame_count": 8, "directions": [d]}
    if entry.get("id"):
        req["animation_group_id"] = entry["id"]
    r = call("POST", "/characters/animations", req)
    entry["id"] = r["animation_group_id"]
    armas.save(state)
    done = [wait_job(j, every=4, limit=1200) for j in r["background_job_ids"]][-1]
    if done["status"] != "completed":
        raise SystemExit(json.dumps(done)[:900])
    entry["done"].append(d)
    armas.save(state)
    print(d, "saldo", before, "->", armas.icons.balance(), flush=True)
for a in call("GET", f"/characters/{character}")["animations"]:
    if a["animation_group_id"] == entry["id"]:
        for g in a["directions"]:
            for i, url in enumerate(g["frames"]):
                download(url, os.path.join(armas.DIR, "poses", "masculino", NAME, g["direction"], f"{i}.png"))
