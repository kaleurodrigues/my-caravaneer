"""O andar e o parado de arma longa em PixMiniMax (1 geração por direção; só com o ok de kaleu, um job por vez).

O andar parte, em cada direção, do primeiro quadro do andar que kaleu corrigiu e aprovou (assets/armas/poses/masculino/rifle/andando);
o parado parte e volta para a pose com a mesma empunhadura (assets/armas/poses/masculino/rifle);
a mira vai dessa pose até a de tiro (assets/armas/poses/masculino/mira-vazia).
Uso: python3 tools/38_andar_arma_longa.py <direções> [animação]
"""
import base64
import importlib
import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

from pixellab import call, download, wait_job  # noqa: E402

armas = importlib.import_module("30_armas")
NAME = sys.argv[2] if len(sys.argv) > 2 else "andando-arma-longa"
TEXTS = {
    "andando-arma-longa": (
    "walking forward at a natural steady pace in place, full walk cycle, legs stepping one after the other with equal strides, the whole upper "
    "body bobs up and down with every step and the shoulders sway a little, both arms keep the bent position they start in and give softly "
    "together with the torso, relaxed, the arms do not drop and do not swing, empty hands, no object, nothing on his back"
),
    "parado-arma-longa": (
        "standing still and breathing calmly, the chest and shoulders rise and fall slowly, the head moves a little with the breath, both arms "
        "keep the bent position they start in and give softly with the torso, relaxed, the arms do not drop, feet planted on the ground, empty "
        "hands, no object, nothing on his back"
    ),
    # Vai da empunhadura até a mira; o último quadro é a pose de tiro, e a volta é a mesma animação de trás para a frente.
    "mirando-arma-longa": (
        "feet planted on the ground, in one smooth natural motion he raises both arms from the waist up to a shoulder-level aiming position and "
        "holds it: the right hand comes up beside his cheek, the left hand reaches forward at the same height, the head leans in to aim, the "
        "shoulders firm up, both hands move together keeping the same distance, empty hands, no object, nothing on his back"
    ),
    # Do braço erguido até o acerto; o jogo começa no erguido e volta ao parado depois. Guarda também o primeiro quadro (9 ao todo).
    "golpe-uma-mao-2": (
        "slow motion, calm and controlled: he lowers his raised right arm forward until it is stretched out in front of him, the right fist moves "
        "slowly from beside his head to the front, the torso leans forward a little, the left arm draws back beside the ribs. He keeps facing the "
        "same direction the whole time, his body never turns around, the feet never move. Every frame is a clean sharp drawing of the whole body, "
        "no motion blur, no smear, no trail, no speed lines, no effects, empty hands, no object"
    ),
    # Recusada: "fast", "powerful" e "swings in an arc" fizeram o PixelLab pintar rastros por cima do corpo e virar o homem.
    "golpe-uma-mao": (
        "one fast powerful overhand strike with the right arm in the direction he faces: the raised right fist swings forward and down in an arc, "
        "the arm straightens at the moment of impact, the torso twists and leans into the blow, the weight moves to the front foot, the left arm "
        "pulls back for balance, then he holds the final position, feet stay on the ground, empty hands, no object"
    ),
    # Do braço caído até a mira de uma mão. Guarda também o primeiro quadro (9 ao todo).
    "atirando-pistola": (
        "slow motion, calm and controlled: he raises his right arm forward until it is fully stretched out in front of him at shoulder height, as if "
        "pointing at something straight ahead, the right hand stays a closed fist, the head turns to look along the arm, the left arm stays relaxed "
        "beside his body. He keeps facing the same direction the whole time, his body never turns around, the feet never move. Every frame is a "
        "clean sharp drawing of the whole body, no motion blur, no smear, no trail, no speed lines, no effects, empty hands, no object"
    ),
}
TEXT = TEXTS[NAME]
STILL = NAME.startswith("parado")
AIM = NAME.startswith("mirando")
STRIKE = NAME.startswith("golpe")
character = json.load(open(os.path.join(armas.HERE, "personagens.json")))["masculino"]["character_id"]
BASE = os.path.join(armas.DIR, "poses", "masculino")
ROOT_ROT = os.path.join(armas.HERE, "..", "assets", "personagens", "masculino", "equipamento", "extraido", "bare", "rotations")
state = armas.load()
entry = state.setdefault(NAME, {"done": []})
info = call("GET", f"/characters/{character}")
side = info["size"]["width"]


def padded(path):
    """A imagem no meio de um quadro do tamanho da tela do personagem, no formato da API."""
    img = Image.open(path).convert("RGBA")
    canvas = Image.new("RGBA", (side, side))
    canvas.paste(img, ((side - img.width) // 2, (side - img.height) // 2))
    raw = io.BytesIO()
    canvas.save(raw, "PNG")
    return {"type": "base64", "base64": base64.b64encode(raw.getvalue()).decode(), "format": "png"}


for d in sys.argv[1].split(","):
    if d in entry["done"]:
        continue
    walk = os.path.join(BASE, "rifle", "andando", d, "0.png")
    start = padded(os.path.join(BASE, "rifle", d + ".png") if STILL or AIM else walk)
    before = armas.icons.balance()
    req = {"character_id": character, "mode": "pixminimax", "action_description": TEXT, "animation_name": NAME, "frame_count": 8, "directions": [d],
           "custom_start_frame": start, "keep_first_frame": False}
    if NAME == "atirando-pistola":
        req["keep_first_frame"] = True
        req["custom_start_frame"] = padded(os.path.join(ROOT_ROT, d + ".png"))
        req["end_frame"] = padded(os.path.join(BASE, "pistola", d + ".png"))
    if STRIKE:
        req["keep_first_frame"] = True
        req["custom_start_frame"] = padded(os.path.join(BASE, "golpe-erguido", d + ".png"))
        req["end_frame"] = padded(os.path.join(BASE, "golpe-acerto", d + ".png"))
    if STILL:
        req["end_frame"] = req["custom_start_frame"]  # volta ao começo, para repetir sem pulo
    if AIM:
        req["end_frame"] = padded(os.path.join(BASE, "mira-vazia", d + ".png"))
    if entry.get("id"):
        req["animation_group_id"] = entry["id"]
    r = call("POST", "/characters/animations", req)
    entry["id"] = r["animation_group_id"]
    armas.save(state)
    done = [wait_job(j, every=4, limit=1200) for j in r["background_job_ids"]][-1]
    if done["status"] != "completed":
        raise SystemExit(f"{d}: " + json.dumps(done)[:900])
    entry["done"].append(d)
    armas.save(state)
    print(d, "saldo", before, "->", armas.icons.balance(), flush=True)
for a in call("GET", f"/characters/{character}")["animations"]:
    if a["animation_group_id"] == entry["id"]:
        for g in a["directions"]:
            for i, url in enumerate(g["frames"]):
                download(url, os.path.join(BASE, NAME, g["direction"], f"{i}.png"))
