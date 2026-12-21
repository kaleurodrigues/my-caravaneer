"""Cria os corpos base (paperdoll) do protótipo de personagens."""
import json
import os

from pixellab import call, wait_job

OUT = os.path.join(os.path.dirname(__file__), "personagens.json")

BODIES = {
    "masculino": "post-apocalyptic desert wanderer, strong muscular adult man, broad shoulders, thick arms, "
                 "medium tan sun-weathered skin, plain underwear, barefoot",
    "feminino": "post-apocalyptic desert wanderer, strong athletic muscular adult woman, toned arms, "
                "medium tan sun-weathered skin, plain underwear, barefoot",
}

state = json.load(open(OUT)) if os.path.exists(OUT) else {}
for key, desc in BODIES.items():
    if key in state:
        continue
    r = call("POST", "/create-character-v3", {
        "description": desc,
        "name": f"corpo-{key}",
        "image_size": {"width": 64, "height": 64},
        "view": "high top-down",
        "template_id": "mannequin",
        "outline": "selective outline",
        "detail": "high detail",
        "no_background": True,
        "paperdoll_base": True,
    })
    print(key, r.get("character_id"), r.get("usage"))
    state[key] = {"character_id": r["character_id"], "job": r["background_job_id"]}
    json.dump(state, open(OUT, "w"), indent=1)

for key, s in state.items():
    j = wait_job(s["job"])
    print(key, j["status"], j.get("usage"))
