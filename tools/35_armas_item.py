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
# As outras longas seguem o texto da AKM, que saiu quase sem defeito. arma -> (o que é, como é, o que pende dela)
LONG = {
    "cano-serrado": ("sawed-off double barrel shotgun, very short", "Short brown wooden pistol grip, two dark steel barrels side by side cut short, brown wooden fore-end", ""),
    "izh-18": ("single barrel break-action shotgun", "Brown wooden stock and fore-end, dark steel receiver, one thick dark barrel", ""),
    "winchester-21": ("side by side double barrel shotgun", "Polished reddish-brown wooden stock and fore-end, silver engraved receiver, two dark steel barrels", ""),
    "remington-870": ("black pump-action shotgun", "Black stock, black ribbed pump under the barrel, dark grey steel receiver and thick barrel with light grey highlights", ""),
    "aa-12": ("AA-12 automatic shotgun", "Bulky black body, short thick barrel, light grey highlights", "A big round drum magazine hangs clearly below the middle. "),
    "smle": ("Lee-Enfield SMLE bolt-action rifle", "Reddish-brown wooden stock running all the way to the flat steel nose, polished steel bolt, brass details", ""),
    "steyr-hs50": ("heavy bolt-action sniper rifle", "Black and grey steel, big scope on top, thick barrel with a large muzzle brake, folded bipod under the front", ""),
    "m1-garand": ("M1 Garand semi-automatic rifle", "Warm brown wooden stock and handguard, dark steel receiver and barrel", ""),
    "m21": ("M21 sniper rifle", "Brown wooden stock, dark steel barrel, black scope mounted on top", "A short straight magazine hangs below the middle. "),
    "dragunov": ("Dragunov SVD sniper rifle", "Orange-brown wooden stock with a big hole in it, wooden handguard, black scope on top, thin dark barrel", "A short magazine hangs below the middle. "),
    "m16": ("M16 assault rifle", "Entirely black with grey highlights, tall carry handle on top, triangular front sight, ribbed handguard", "A straight black magazine hangs clearly below the middle. "),
    "fn-fal": ("FN FAL battle rifle", "Black stock and handguard, grey steel receiver, thin barrel", "A straight steel magazine hangs clearly below the middle. "),
    "fn-p90": ("FN P90 submachine gun, very short and boxy", "Black smooth rounded body with a thumbhole, translucent brown magazine lying flat along the top, stubby barrel", ""),
    "mg-42": ("MG 42 machine gun", "Dark grey steel, long barrel jacket full of round holes, brown wooden stock, folded bipod at the front", ""),
    "m-134": ("M134 minigun carried by its handles", "Dark grey steel, a thick bundle of six barrels with clamp rings, bulky motor body at the back", ""),
    "m1-bazooka": ("M1 bazooka rocket launcher", "One long thick olive green tube, wooden grip under it, small wire sight", ""),
    "m32-mgl": ("M32 grenade launcher", "Black body, short fat barrel, light grey highlights", "A big revolving drum in the middle, clearly thicker than the rest. "),
    "lanca-chamas": ("flamethrower lance, only the lance without tanks", "Thick rusty steel tube, brass valve, two dark handles, blackened flared nozzle with a tiny orange pilot flame", ""),
    "besta-de-precisao": ("black modern hunting crossbow with a scope", "Black stock, short dark limbs no wider than his shoulders, pale string, scope on top", ""),
}
for id, (what, look, below) in LONG.items():
    ITEMS[id] = ("rifle", f"a compact {what}: from butt to front end no longer than the distance between his elbows. Held nearly level in front of his belly with both "
                 "hands: right hand on the grip beside the right hip, left hand under the front part beside the left hip. Seen from the side, the front end is raised a "
                 f"little so it rests on the left hand. {below}Always in front of his body; seen from behind it is hidden by his body and only the ends show past his "
                 f"arms, never slung on his back. {look}, bright highlights on the top edges, dark shade below, strong contrast, dark outline. Only the weapon, no "
                 "gloves, no strap")
# Pistolas e arremesso: pendem da mão direita, como o taco.
SHORT = {
    "besta-de-mao": ("tiny one-hand pistol crossbow", "wooden grip", "pointing down and slightly forward", "Brown wooden body, short dark steel limbs, pale string"),
    "luger-p08": ("Luger P08 pistol", "slanted brown grip", "its thin barrel pointing down", "Dark blued steel with light grey highlights, brown wooden grip"),
    "glock-17": ("black Glock 17 pistol", "black grip", "its square slide pointing down", "Black with clear light grey highlights on the slide"),
    "colt-python": ("Colt Python revolver", "brown wooden grip", "its barrel pointing down", "Dark blue steel, round cylinder, ribbed barrel, brown wooden grip"),
    "sw-500": ("huge silver S&W Model 500 revolver", "black rubber grip", "its long thick barrel pointing down", "Bright silver steel, big round cylinder, black grip"),
    "uzi": ("Uzi submachine gun", "grip in the middle of the weapon", "its short barrel pointing down and slightly forward", "Black boxy steel body with light grey highlights, "
            "straight magazine sticking out of the grip"),
    "coquetel-molotov": ("glass bottle with a rag in its neck", "neck of the bottle", "the bottle hanging upright just below the fist", "Brown-green glass, amber liquid inside, dirty pale "
                         "rag"),
    "soco-ingles": ("brass knuckle-duster", "inside of the ring grips", "the four golden rings clearly visible over the knuckles", "Bright worn golden brass with dark gaps between the rings"),
    "m67": ("round green M67 hand grenade, the size of his fist", "grenade itself", "held in the closed fist", "Olive green ball with a steel lever and a small ring"),
}
for id, (what, grip, how, look) in SHORT.items():
    ITEMS[id] = (None, f"one {what} held in his right hand only, the closed right fist around the {grip}, right arm hanging relaxed beside his right leg, {how}, clearly above "
                 f"the ground. {look}, strong contrast, dark outline. The left hand is empty. Seen from behind it is still in his right hand, on the right side. Only one "
                 "weapon, no gloves, no holster, no strap")
REFERENCES = {"akm": os.path.join(armas.DIR, "referencias", "akm-1.png"), "taco": os.path.join(armas.DIR, "referencias", "taco-1.png"), "besta-2": os.path.join(armas.DIR, "referencias", "besta-1.png"), "besta": os.path.join(armas.DIR, "referencias", "besta-1.png"), "mosin-nagant-3": os.path.join(armas.DIR, "referencias", "mosin-nagant-1.png"), "mosin-nagant-2": os.path.join(armas.DIR, "referencias", "mosin-nagant-1.png")}


def base(body):
    return f"/characters/{bodies[body]['character_id']}/equipment"


def reference(gun):
    """A referência própria, se houver; senão, o ícone original da arma, antes de clarear, com folga em volta."""
    from PIL import Image
    if gun not in REFERENCES and (gun in LONG or gun in SHORT):
        path = os.path.join(armas.DIR, "referencias", gun + "-1.png")
        if not os.path.exists(path):
            pic, art = armas.icon(gun), Image.new("RGBA", (80, 80))
            art.paste(pic, ((80 - pic.width) // 2, (80 - pic.height) // 2))
            art.save(path)
        return path
    return REFERENCES.get(gun, os.path.join(armas.icons.PUBLIC, gun + ".png"))


def create(body, gun):
    s = armas.load()
    made = s.setdefault("itens", {}).setdefault(body, {})
    if gun in made:
        raise SystemExit("já existe: " + json.dumps(made[gun]))
    image = base64.b64encode(open(reference(gun), "rb").read()).decode()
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
