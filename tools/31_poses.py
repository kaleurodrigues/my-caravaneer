"""Poses do corpo com as mãos prontas para segurar armas (PixelLab, custa gerações: só com o ok de kaleu, um job por vez).

Uso: python3 tools/31_poses.py pose <corpo> <pose> [semente]           10 gerações
     python3 tools/31_poses.py animar <corpo> <pose> <gesto> <direções>  1 por direção, por exemplo east,south
     python3 tools/31_poses.py vestir <corpo> <pose> <gesto> [limite]    sem o limite, só mostra o custo
As poses são estados do personagem; servem de primeiro quadro das animações. Ids em tools/armas.json.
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
EMPTY_BAT = ("Remove only the baseball bat. Everything else stays exactly the same: same man, same underwear, same feet, same head, same torso, both "
             "arms and both hands stay exactly where they are; the right hand stays a closed fist around nothing. Draw the skin, the hair and the "
             "shirt where the bat was covering them. There is no object at all.")
POSES = {
    # Tiro de pistola com uma mão: com a pistola desenhada e depois sem ela.
    "pistola-com-arma": ("Same man, same body, same size, same feet, same place, same plain white underwear. He now aims a small dark pistol straight "
                         "ahead in the direction he faces, ready to shoot, one-handed: right arm fully stretched forward at shoulder height, right "
                         "fist holding the grip, the short barrel pointing straight ahead away from him, head turned toward the target looking along "
                         "the barrel, right shoulder forward. The left arm is relaxed and slightly bent beside his body, left hand empty. Only one "
                         "pistol, in the right hand. Only the arms, the head and the pistol change."),
    "pistola": ("Remove only the pistol. Everything else stays exactly the same: same man, same underwear, same feet, same head, both arms and both "
                "hands stay exactly where they are, the right arm still stretched forward, the right hand a closed fist around nothing. Draw the skin "
                "and the shirt where the pistol was covering them. There is no object at all."),
    "golpe-erguido": EMPTY_BAT,
    "golpe-acerto": EMPTY_BAT,
    # Golpe de arma branca com uma mão, a direita: erguido e acertando. O taco é só referência, como o rifle da mira.
    "golpe-erguido-com-taco": ("Same man, same body, same size, same place, same plain white underwear. He is about to strike straight ahead in "
                               "the direction he faces with a wooden baseball bat held in his right hand only: right arm raised, elbow bent "
                               "beside his head, right fist above his right shoulder gripping the handle, the bat pointing up and back behind "
                               "his head. His left arm is bent in front of his chest for balance, left hand empty. Torso twisted back a little, "
                               "knees slightly bent, one foot forward, eyes on the target ahead. Only one bat, held by the right hand."),
    "golpe-acerto-com-taco": ("Same man, same body, same size, same place, same bat, the next moment of the same strike. He has just swung the "
                              "bat down and forward with his right hand only: right arm stretched forward in the direction he faces at chest "
                              "height, right fist gripping the handle, the bat pointing straight ahead away from his body at the point of impact. "
                              "Torso turned and leaning forward into the blow, weight on the front foot, left arm pulled back beside his ribs, "
                              "left hand empty. Only one bat, held by the right hand."),
    # Mira em dois passos: com o rifle desenhado, para as mãos saírem certas, e depois sem ele. O rifle não vai para o jogo.
    "mira-com-rifle": ("Same man, same body, same size, same feet, same place, same plain white underwear. He now aims a long wooden hunting "
                       "rifle straight ahead in the direction he faces, ready to shoot: the wooden butt pressed against his right shoulder, cheek "
                       "resting on the stock, right hand at the trigger under his chin, left arm reaching forward with the left hand under the "
                       "front of the wooden stock, the rifle level at eye height, both hands clearly holding it. Only the arms, the head and the "
                       "rifle change."),
    "mira-vazia": ("Remove only the rifle. Everything else stays exactly the same: same man, same underwear, same feet, same head, both arms and "
                   "both hands stay exactly where they are, in the same aiming position, now empty, closed around nothing. Draw the skin and "
                   "the shirt where the rifle was covering them. There is no object at all."),
    # De "rifle" para a mira: a arma encostada no ombro. Parte do estado pose-rifle, de tela 100 (a do Idle, de 128, custa mais).
    "mira": ("Same man, same body, same size, same feet, same place, same plain white underwear, only the arms and head change. He takes a "
             "shoulder-level aiming stance, looking straight ahead in the direction he faces: his right fist is raised next to his right cheek "
             "with the right elbow lifted out to the side, his left arm reaches forward at chin height, slightly bent, palm up as a support, both "
             "hands on the same straight line in front of his eyes, head leaning a little toward the right fist, shoulders firm. The hands are "
             "empty, there is no object at all."),
    # A primeira ("longa") foi recusada por kaleu: de frente os braços ficavam caídos. Esta copia a pose do rifle do tools/34.
    "rifle": ("Same man, same body, same size, same feet, same place, same plain white underwear, only the arms change. He mimes carrying a "
              "long rifle across the front of his body at waist height: both elbows bent, both forearms in front of the belly, no arm hangs "
              "at his side. Right closed fist in front of his right hip, left fist in front of his body further forward and at the same "
              "height, palm up as if supporting the barrel from below. The hands are empty, there is no object at all."),
    "longa": ("Same person, same size and same place, only the arms change: both arms bent in front of the belly with closed empty fists, "
              "the right fist close to the right hip, the left fist further forward at the same height, like someone gripping a "
              "horizontal bar. The hands are empty."),
}

# As poses do golpe com cada arma saem das do taco, trocando só ele: o corpo não muda, e tools/40 separa a arma por diferença.
SWAP = ("Replace only the wooden baseball bat with {}. The new item is held exactly like the bat was: same right fist, same grip point, same direction, same "
        "angle, about the same length. Everything else stays exactly the same: same man, same underwear, same feet, same head, same arms and hands. The left "
        "hand stays empty. Only one item, dark outline, strong contrast, crisp detail.")
ARMS = {
    "cano": "a straight thick rusty metal pipe, grey steel with orange rust stains, a bright highlight along it and a wider threaded collar at the far end",
    "machadinha": "a small hatchet: brown wooden handle, worn grey steel axe head at the far end with a bright sharp edge facing the way of the blow",
    "faca-grande": "a big survival knife, about two thirds of the length of the bat: dark green ribbed grip hidden in the fist, long wide pointed shiny steel blade",
    "faca-pequena": "a small pocket knife, only one third of the length of the bat: black handle with steel ends in the fist, short shiny pointed blade",
    "pe-de-cabra": "a bright red crowbar: straight thin red shaft, curved bare steel claw at the far end",
    "martelo": "a claw hammer, a little shorter than the bat: brown wooden handle, dark steel hammer head across the far end with a bright highlight",
    "marreta": "a heavy sledgehammer: thick brown wooden handle, big square grey steel block head across the far end with chipped edges",
    "soco-ingles": "a bright golden brass knuckle-duster worn on the same right fist, four thick rings over the knuckles, no bat and nothing long at all",
    "maca-osso": "a primitive club made of one big pale yellow bone: dark leather straps around the grip, big knobby double bone end at the far end",
    "cutelo": "a wide meat cleaver, about two thirds of the length of the bat: brown wooden handle in the fist, big rectangular steel blade with rust stains, sharp "
              "edge facing the way of the blow",
    "facao": "a long machete: handle wrapped in light cloth in the fist, long wide worn steel blade with a bright edge",
    "porrete-grande": "a big heavy dark brown wooden club, much thicker toward the far end, studded with grey iron nails",
    "maca-medieval": "a medieval flanged mace: dark metal handle, flanged iron head at the far end with bright edges",
    "maca-espinhos": "a spiked mace: dark wooden handle, round rusty iron ball covered in long spikes at the far end",
    "machado-bombeiro": "a fire axe: long brown wooden handle, bright red axe head at the far end with a shiny steel edge facing the way of the blow",
    "machadinha-ritual": "a tribal tomahawk: wooden handle wrapped in leather, white feathers with dark tips hanging below the grey axe head at the far end",
    "cimitarra": "a scimitar: golden hilt in the fist, wide curved pale steel blade with a bright edge",
    "dao": "a Chinese dao saber: wooden hilt with a small red tassel in the fist, wide bright curved steel blade",
    "espada-longa": "a medieval longsword, a little longer than the bat: dark hilt with a straight crossguard at the fist, straight double-edged bright steel blade",
    "katana": "a katana, a little longer than the bat: dark blue and gold wrapped hilt in the fist, small round guard, slim slightly curved bright steel blade",
}
for gun, look in list(ARMS.items()):
    for moment in ("golpe-erguido", "golpe-acerto"):
        POSES[f"{moment}-com-{gun}"] = SWAP.format(look)

# A pistola da pose de tiro trocada por cada arma curta; e as de arremesso, no lugar do taco erguido.
AIMED = {
    "besta-de-mao": "a tiny one-hand pistol crossbow: brown wooden body and grip, short dark steel limbs across the front, pale string",
    "luger-p08": "a Luger P08 pistol: thin barrel, dark blued steel with light grey highlights, slanted brown wooden grip",
    "glock-17": "a black Glock 17 pistol: square black slide with clear light grey highlights, black grip",
    "colt-python": "a Colt Python revolver: dark blue steel, round cylinder, ribbed barrel, brown wooden grip",
    "sw-500": "a huge silver S&W Model 500 revolver: long thick bright silver barrel, big round cylinder, black grip",
    "uzi": "an Uzi submachine gun: short boxy black steel body with light grey highlights, stubby barrel, the fist around the grip in the middle and a straight magazine "
           "sticking out below the fist",
}
for gun, look in AIMED.items():
    POSES[f"pistola-com-{gun}"] = (f"Replace only the pistol with {look}. It is held exactly like the pistol was: same right fist, same grip point, same direction, pointing straight "
                                   "ahead. Everything else stays exactly the same: same man, same underwear, same feet, same head, same arms and hands. The left hand stays "
                                   "empty. Only one weapon, dark outline, strong contrast, crisp detail.")
THROWN = {"coquetel-molotov": "a brown-green glass bottle with amber liquid and a burning rag in its neck, held upright by the bottle, small orange flame on top",
          "m67": "a round olive green hand grenade the size of his fist, with a steel lever on top, held in the fist"}
for gun, look in THROWN.items():
    POSES[f"golpe-erguido-com-{gun}"] = (f"Replace only the wooden baseball bat with {look}. It is in the same raised right fist. Everything else stays exactly the same: same man, same "
                                         "underwear, same feet, same head, same arms and hands. The left hand stays empty. Only one item, dark outline, strong contrast.")
    ARMS[gun] = look

# A mira das armas longas: a pose com o rifle de referência, trocando só ele. Vestir a mira deixava a arma caída na cintura (SMLE).
LONG = importlib.import_module("35_armas_item").LONG
for gun, (what, look, below) in LONG.items():
    POSES[f"mira-com-{gun}"] = (f"Replace only the wooden hunting rifle with a {what}. {look}. {below.replace('hangs', 'sticks out')}It is held and aimed exactly like the rifle was: same shoulder, "
                                "same hands, same direction, same angle, about the same length or shorter. Everything else stays exactly the same: same man, same underwear, same "
                                "feet, same head, same arms and hands. Only one weapon, dark outline, strong contrast, crisp detail.")


def pose(body, name, seed):
    before = armas.icons.balance()
    source = armas.load()["poses"][f"{body}/rifle"]["character_id"] if name in ("mira", "mira-com-rifle", "golpe-erguido-com-taco", "pistola-com-arma") else bodies[body]["character_id"]
    if name == "golpe-acerto-com-taco":
        source = armas.load()["poses"][f"{body}/golpe-erguido-com-taco"]["character_id"]
    if name.startswith("golpe-") and name.split("-com-")[-1] in ARMS:
        source = armas.load()["poses"][f"{body}/{name.split('-com-')[0]}-com-taco"]["character_id"]
    if name.startswith("mira-com-") and name[9:] in LONG:
        source = armas.load()["poses"][f"{body}/mira-com-rifle"]["character_id"]
    if name.startswith("pistola-com-") and name[12:] in AIMED:
        source = armas.load()["poses"][f"{body}/pistola-com-arma"]["character_id"]
    if name in ("golpe-erguido", "golpe-acerto"):
        source = armas.load()["poses"][f"{body}/{name}-com-taco"]["character_id"]
    if name == "pistola":
        source = armas.load()["poses"][f"{body}/pistola-com-arma"]["character_id"]
    if name == "mira-vazia":
        source = armas.load()["poses"][f"{body}/mira-com-rifle"]["character_id"]
    r = call("POST", "/create-character-state", {"character_id": source, "edit_description": POSES[name],
                                                 "state_name": f"pose-{name}-{seed}", "seed": seed, "use_color_palette_from_reference": True})
    print(json.dumps(r)[:400], flush=True)
    done = wait_job(r.get("background_job_id") or r["job_id"], every=5, limit=1200)
    id = r.get("character_id") or r.get("new_character_id") or (done.get("last_response") or {}).get("character_id")
    state = armas.load()
    state.setdefault("poses", {})[f"{body}/{name}"] = {"character_id": id, "seed": seed}
    armas.save(state)
    if done["status"] != "completed":
        raise SystemExit(json.dumps(done)[:900])
    for d, url in (call("GET", f"/characters/{id}").get("rotation_urls") or {}).items():
        if url:
            download(url, os.path.join(armas.DIR, "poses", body, name, d + ".png"))
    print(body, name, "saldo", before, "->", armas.icons.balance(), flush=True)


# Cada gesto começa na pose; o corpo anima no personagem de sempre, para a roupa dele poder ser vestida.
HOLD = "both elbows stay bent with both empty hands in front of the waist, moving together with the torso, no object"
ACTIONS = {
    "parado": f"standing still and breathing slowly, only the chest and shoulders move a little, feet planted, {HOLD}",
    # Sem mandar as mãos ficarem paradas: isso travava o tronco, e kaleu teve de corrigir na web.
    "andando": ("walking forward at a natural steady pace in place, legs stepping one after the other, the whole upper body bobs up and "
                "down with every step, chest and shoulders sway a little, both arms stay bent in front of the waist and move together with "
                "the torso, empty hands, no object, nothing on his back"),
    "atirando": f"feet planted, bracing, then one short sharp recoil: fists and shoulders jolt backwards and return to the start, {HOLD}",
}


def animate(body, name, action, directions):
    state = armas.load()
    entry = state["poses"][f"{body}/{name}"].setdefault("animations", {}).setdefault(action, {"done": []})
    character = bodies[body]["character_id"]
    for d in directions:
        if d in entry["done"]:
            continue
        image = base64.b64encode(open(os.path.join(armas.DIR, "poses", body, name, d + ".png"), "rb").read()).decode()
        frame = {"type": "base64", "base64": image, "format": "png"}
        req = {"character_id": character, "mode": "pixminimax", "action_description": ACTIONS[action], "animation_name": f"{action}-{name}",
               "frame_count": 8, "directions": [d], "custom_start_frame": frame, "keep_first_frame": False}
        if action != "andando":
            req["end_frame"] = frame
        if entry.get("id"):
            req["animation_group_id"] = entry["id"]
        before = armas.icons.balance()
        r = call("POST", "/characters/animations", req)
        entry["id"] = r["animation_group_id"]
        armas.save(state)
        done = [wait_job(j, every=5, limit=1200) for j in r["background_job_ids"]][-1]
        if done["status"] != "completed":
            raise SystemExit(f"{action} {d}: " + json.dumps(done)[:900])
        entry["done"].append(d)
        armas.save(state)
        print(action, d, "saldo", before, "->", armas.icons.balance(), flush=True)
    for a in call("GET", f"/characters/{character}").get("animations") or []:
        if a["display_name"] == f"{action}-{name}":
            for group in a["directions"]:
                for i, url in enumerate(group["frames"]):
                    download(url, os.path.join(armas.DIR, "poses", body, name, action, group["direction"], f"{i}.png"))


def dress(body, name, action, limit):
    """Veste a roupa toda de uma vez na animação, se couber no limite de gerações dado."""
    state = armas.load()
    entry = state["poses"][f"{body}/{name}"]["animations"][action]
    b = bodies[body]
    clothes = [i for i in b["items"] if i.split("-")[0] in ("calca", "camisa", "cabelo")]
    path = f"/characters/{b['character_id']}/equipment/animations/{entry['id']}"
    req = {"item_ids": [b["items"][i]["item_id"] for i in clothes]}
    cost = call("POST", path, {**req, "estimate": True})
    print(action, clothes, "custo", cost, flush=True)
    if limit <= 0:
        return
    if cost["generations"] > limit:
        raise SystemExit("passa do limite")
    before = armas.icons.balance()
    r = call("POST", path, req)
    done = wait_job(r.get("background_job_id") or r["job_id"], every=5, limit=3000)
    if done["status"] != "completed":
        raise SystemExit(json.dumps(done)[:900])
    entry["dressed"] = clothes
    armas.save(state)
    print(action, "vestido, saldo", before, "->", armas.icons.balance(), flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "pose":
        pose(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 1)
    elif sys.argv[1] == "animar":
        animate(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5].split(","))
    elif sys.argv[1] == "vestir":
        dress(sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]) if len(sys.argv) > 5 else 0)
