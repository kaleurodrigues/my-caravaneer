"""Gera as animações parado e andando dos corpos, em 5 direções (as outras 3 são espelhadas no jogo).

O plano só roda poucos jobs ao mesmo tempo, então cada direção é enviada sozinha e,
se não houver vaga, espera e tenta de novo. O progresso fica em personagens.json.
"""
import json
import os
import time

from pixellab import call, wait_job

PATH = os.path.join(os.path.dirname(__file__), "personagens.json")
state = json.load(open(PATH))
DIRS = ["south", "south-east", "east", "north-east", "north"]
ANIMS = {"andando": "walking", "parado": "idle breathing"}


def save():
    json.dump(state, open(PATH, "w"), indent=1)


pending = []
for key, s in state.items():
    s.setdefault("animations", {})
    s.setdefault("anim_dirs", {})
    for name, action in ANIMS.items():
        for d in DIRS:
            if d in s["anim_dirs"].get(name, []):
                continue
            body = {"character_id": s["character_id"], "template_action": action, "mode": "pixminimax",
                    "animation_name": name, "directions": [d]}
            if s["animations"].get(name):
                body["animation_group_id"] = s["animations"][name]
            while True:
                try:
                    r = call("POST", "/characters/animations", body)
                    break
                except RuntimeError as e:
                    if "429" not in str(e):
                        raise
                    time.sleep(20)
            s["animations"][name] = r["animation_group_id"]
            s["anim_dirs"].setdefault(name, []).append(d)
            save()
            pending += r["background_job_ids"]
            print(key, name, d, "enviado")

for j in pending:
    res = wait_job(j)
    print(j[:8], res["status"], res.get("usage"))
