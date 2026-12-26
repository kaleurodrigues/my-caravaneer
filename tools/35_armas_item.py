"""Armas como itens de equipamento do PixelLab (campo das mãos), para o jogo equipar e tirar.

Custa gerações: só com o ok de kaleu, um job por vez. Correção de animação quem faz é ele, na web.
Uso: python3 tools/35_armas_item.py criar <corpo> <arma>                    cria o item (6)
     python3 tools/35_armas_item.py vestir <corpo> <arma> <gesto> [limite]  veste num gesto da pose; sem o limite, só mostra o custo
"""
import base64
import importlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixellab import call, download, wait_job  # noqa: E402

armas = importlib.import_module("30_armas")
bodies = json.load(open(os.path.join(armas.HERE, "personagens.json")))
OUT = os.path.join(armas.DIR, "itens")
# arma -> (pose dos gestos, descrição)
ITEMS = {
    "mosin-nagant": ("rifle", "one long old bolt-action wooden rifle, Mosin-Nagant style, reddish-brown wooden stock running almost to the muzzle, "
                              "dark steel bolt and thin barrel, a single solid piece from stock to muzzle, carried level across the front of the "
                              "waist: right hand at the grip, left hand under the wooden forearm. Only the rifle, no gloves, no strap"),
    # Refeita com a referência de tools/37: a primeira usou o ícone clareado, pequeno e na diagonal, e saiu lavada.
    "mosin-nagant-2": ("rifle", "one long antique Mosin-Nagant bolt-action rifle: rich reddish-brown walnut stock with a bright highlight along the "
                                "top edge and dark shade along the bottom, two shiny steel bands around the wood, polished light steel bolt, dark "
                                "receiver, thin steel muzzle with front sight. One solid piece, whole from stock to muzzle tip in every view, strong "
                                "contrast, dark outline. Held level across the waist with both hands. Only the rifle, no gloves, no strap"),
}
# Mesma arma, com a tela do personagem em 128: em 100, a ponta era cortada e aparecia solta na direção vizinha.
ITEMS["mosin-nagant-3"] = ("rifle", "a complete antique Mosin-Nagant bolt-action rifle, whole from the wooden butt to the tip of the steel muzzle in every "
                           "view: rich reddish-brown walnut stock, bright highlight along its top edge, dark shade along the bottom, two shiny "
                           "steel bands, polished light steel bolt, dark receiver, thin muzzle with front sight, strong contrast, dark outline. Held "
                           "level across the waist with both hands. Only the rifle, no gloves, no strap")
# Curta e na diagonal, para não vazar ao vestir. Recusada: a 45 graus ela passava longe da mão esquerda, que fica baixa no nosso andar.
ITEMS["besta"] = ("rifle", "a compact old wooden hunting crossbow, no longer than the distance from his hip to the top of his head, its bow limbs no wider "
                  "than his shoulders. Carried diagonally and close to the body with both hands: the wooden butt at his right hip, the front end "
                  "pointing up at about 45 degrees in front of his left shoulder. Nothing sticks out sideways beyond his elbows. Short thick "
                  "reddish-brown wooden stock with a bright highlight on the top edge and dark shade below, dark steel bow limbs, pale string, iron "
                  "stirrup at the front, strong contrast, dark outline. Only the crossbow, no bolts, no gloves, no strap")
# Curta para não vazar, e quase deitada, na linha entre as duas mãos.
ITEMS["besta-2"] = ("rifle", "a compact old wooden hunting crossbow, short: from butt to front end no longer than the distance between his elbows. Held "
                    "nearly level in front of his belly, the stock passes through both hands: right hand on the grip beside the right hip, left hand "
                    "under the front of the stock beside the left hip, the front end only slightly raised. Bow limbs no wider than his shoulders. "
                    "Always in front of his body; seen from behind it is hidden by his body and only the ends show past his arms. Short thick "
                    "reddish-brown wooden stock with a bright highlight on the top edge and dark shade below, dark steel bow limbs, pale string, iron "
                    "stirrup at the front, strong contrast, dark outline. Only the crossbow, no bolts, no gloves, no strap")
# Na linha das mãos do nosso andar: quase deitada de frente e de costas, e com a frente erguida de lado.
ITEMS["akm"] = ("rifle", "a compact AKM assault rifle, short: from butt to muzzle no longer than the distance between his elbows. Held nearly level in front of his "
                "belly with both hands: right hand on the wooden pistol grip beside the right hip, left hand under the wooden handguard beside the left hip. Seen "
                "from the side, the muzzle is raised a little so the handguard rests on the left hand. The curved steel magazine hangs clearly below the middle, "
                "between the two hands. Always in front of his body; seen from behind it is hidden by his body and only the ends show past his arms, never slung "
                "on his back. Thick orange-brown wooden stock and handguard with bright highlights on the top edges, dark steel receiver with a light grey top "
                "edge, short barrel with a tall front sight, strong contrast, dark outline. Only the rifle, no gloves, no strap")
# Arma de uma mão: pende da direita ao lado da perna, no parado e no andar normais. A pose (None) é a do próprio Idle.
ITEMS["taco"] = (None, "a short wooden baseball bat held in his right hand only, the closed right fist wrapped around the taped grip, the bat hanging "
                 "relaxed from that hand, pointing down and slightly forward beside his right leg, its thick end near his knee, clearly above the "
                 "ground, no longer than his arm. Warm light brown wood with a bright highlight along one side and dark shade along the other, dark "
                 "taped grip, round knob, strong contrast, dark outline. The left hand is empty. Seen from behind it still hangs from his right "
                 "hand, on the right side. Only one bat, no gloves, no strap")
REFERENCES = {"akm": os.path.join(armas.DIR, "referencias", "akm-1.png"), "taco": os.path.join(armas.DIR, "referencias", "taco-1.png"), "besta-2": os.path.join(armas.DIR, "referencias", "besta-1.png"), "besta": os.path.join(armas.DIR, "referencias", "besta-1.png"), "mosin-nagant-3": os.path.join(armas.DIR, "referencias", "mosin-nagant-1.png"), "mosin-nagant-2": os.path.join(armas.DIR, "referencias", "mosin-nagant-1.png")}


def base(body):
    return f"/characters/{bodies[body]['character_id']}/equipment"


def create(body, gun):
    s = armas.load()
    made = s.setdefault("itens", {}).setdefault(body, {})
    if gun in made:
        raise SystemExit("já existe: " + json.dumps(made[gun]))
    image = base64.b64encode(open(REFERENCES.get(gun, os.path.join(armas.icons.PUBLIC, gun + ".png")), "rb").read()).decode()
    before = armas.icons.balance()
    r = call("POST", base(body) + "/items", {"slot": "hands", "name": gun, "description": ITEMS[gun][1],
                                             "reference_image": {"type": "base64", "base64": image, "format": "png"}})
    done = wait_job(r.get("background_job_id") or r["job_id"], every=4, limit=1200)
    if done["status"] != "completed":
        raise SystemExit(json.dumps(done)[:900])
    item = [i for i in call("GET", base(body))["items"] if i["name"] == gun][-1]
    made[gun] = {"item_id": item["item_id"], "gestos": []}
    armas.save(s)
    for d, url in item["layers"].items():
        download(url, os.path.join(OUT, body, gun, "rotacoes", d + ".png"))
    print("criado, saldo", before, "->", armas.icons.balance(), flush=True)


def dress(body, gun, action, limit):
    s = armas.load()
    me = s["itens"][body][gun]
    group = s["poses"][f"{body}/{ITEMS[gun][0]}"]["animations"][action]["id"]
    path = f"{base(body)}/animations/{group}"
    req = {"item_ids": [me["item_id"]]}
    cost = call("POST", path, {**req, "estimate": True})
    print("custo", cost, flush=True)
    if limit <= 0:
        return
    if cost["generations"] > limit:
        raise SystemExit("passa do limite")
    before = armas.icons.balance()
    r = call("POST", path, req)
    done = wait_job(r.get("background_job_id") or r["job_id"], every=5, limit=3000)
    if done["status"] != "completed":
        raise SystemExit(json.dumps(done)[:900])
    me["gestos"].append(action)
    armas.save(s)
    print("vestido, saldo", before, "->", armas.icons.balance(), flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "criar":
        create(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == "vestir":
        dress(sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]) if len(sys.argv) > 5 else 0)
