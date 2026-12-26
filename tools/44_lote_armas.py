"""Faz armas em lote no homem: cria os itens e veste nas animações, um job por vez, sem passar do piso de saldo.

A referência de cada arma é o ícone original dela (antes de clarear), que está de graça nas folhas de tools/30.
O que já foi feito é pulado, então dá para rodar de novo depois de uma queda.
Uso: python3 tools/44_lote_armas.py itens <arma,arma,...>
     python3 tools/44_lote_armas.py vestir <animação> <arma,arma,...>
"""
import importlib
import json
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

from pixellab import call  # noqa: E402

armas = importlib.import_module("30_armas")
item = importlib.import_module("35_armas_item")
BODY = "masculino"
# Pedido de kaleu na noite de 2026-12-26: nunca deixar menos que isto.
FLOOR = 1550

ONE = ("{look}, held in his right hand only, the closed right fist wrapped around the {grip}, hanging relaxed from that hand, pointing down and "
       "slightly forward beside his right leg, the {end} at the far end near his knee, clearly above the ground, no longer than his arm. {color}, "
       "strong contrast, dark outline. The left hand is empty. Seen from behind it still hangs from his right hand, on the right side. Only one "
       "{name}, no gloves, no strap, no sheath")
ONE_HAND = {
    "machadinha": ("a small hatchet", "wooden handle", "steel axe head", "Brown wooden handle, worn grey steel head with a bright sharp edge", "hatchet"),
    "faca-grande": ("a big survival knife", "dark green grip", "pointed blade", "Dark green ribbed grip, long wide shiny steel blade with a bright edge", "knife"),
    "cano": ("a short thick rusty metal pipe", "lower end of the pipe", "other end", "Grey metal with orange rust stains and a bright highlight", "pipe"),
    "cutelo": ("a wide meat cleaver", "wooden handle", "wide square blade", "Brown wooden handle, big rectangular steel blade with rust stains and a bright edge", "cleaver"),
    "facao": ("a long machete", "wrapped handle", "wide blade", "Handle wrapped in light cloth, long worn steel blade with a bright edge", "machete"),
    "faca-pequena": ("a small pocket knife with its short blade open", "black handle", "short blade", "Black handle with steel ends, short shiny blade", "knife"),
    "maca-osso": ("a primitive club made of one big bone", "leather wrapped middle", "big knobby bone end", "Pale yellow bone with dark leather straps", "bone club"),
    "pe-de-cabra": ("a red crowbar", "straight shaft", "curved steel claw", "Bright red painted shaft, bare grey steel claw", "crowbar"),
    "martelo": ("a claw hammer", "wooden handle", "steel hammer head", "Brown wooden handle, dark steel head with a bright highlight", "hammer"),
    "marreta": ("a heavy sledgehammer", "long wooden handle", "big square steel head", "Brown wooden handle, big grey steel block head with chipped edges", "sledgehammer"),
    "maca-espinhos": ("a spiked mace", "dark wooden handle", "round iron ball covered in spikes", "Dark handle, rusty iron ball with long spikes", "mace"),
    "maca-medieval": ("a medieval flanged mace", "dark metal handle", "flanged iron head", "Dark steel with bright edges on the flanges", "mace"),
    "porrete-grande": ("a big heavy wooden club studded with nails", "thin end of the club", "thick studded end", "Dark brown wood with grey iron studs", "club"),
    "cimitarra": ("a scimitar", "golden hilt", "curved blade", "Golden hilt, wide curved pale steel blade with a bright edge", "scimitar"),
    "dao": ("a Chinese dao saber with a small red tassel", "wooden hilt", "wide curved blade", "Brown hilt with a red tassel, wide bright steel blade", "saber"),
    "espada-longa": ("a medieval longsword", "dark hilt with a straight crossguard", "straight blade", "Dark hilt, straight double-edged bright steel blade", "sword"),
    "katana": ("a katana", "dark blue wrapped hilt", "slim slightly curved blade", "Dark blue and gold wrapped hilt, small round guard, slim bright steel blade", "katana"),
    "machado-bombeiro": ("a red fire axe", "long wooden handle", "red axe head with a steel edge", "Brown wooden handle, bright red head with a shiny edge", "axe"),
    "machadinha-ritual": ("a tribal tomahawk with feathers", "wrapped wooden handle", "stone and steel axe head", "Wood wrapped in leather, white feathers with dark tips, grey head", "tomahawk"),
}


def describe(id):
    look, grip, end, color, name = ONE_HAND[id]
    return ONE.format(look=look, grip=grip, end=end, color=color, name=name)


def room(cost):
    left = armas.icons.balance()
    if left - cost < FLOOR:
        raise SystemExit(f"parei no piso: saldo {left}, próximo gasto {cost}")


def make(ids):
    for id in ids:
        if id in armas.load().get("itens", {}).get(BODY, {}):
            continue
        room(8)
        with tempfile.TemporaryDirectory() as tmp:
            pic, art = armas.icon(id), Image.new("RGBA", (80, 80))
            art.paste(pic, ((80 - pic.width) // 2, (80 - pic.height) // 2))
            ref = os.path.join(tmp, "ref.png")
            art.save(ref)
            item.ITEMS[id], item.REFERENCES[id] = (None, describe(id)), ref
            print(id, end=" ", flush=True)
            try:
                item.create(BODY, id)
            except (SystemExit, RuntimeError) as e:
                print("FALHOU", str(e)[:300], flush=True)


def dress(anim, ids):
    here = os.path.dirname(os.path.abspath(__file__))
    for id in ids:
        room(26)
        r = subprocess.run([sys.executable, "-B", os.path.join(here, "39_vestir_animacao.py"), BODY, anim, id, "26"], capture_output=True, text=True)
        print(id, " | ".join((r.stdout + r.stderr[-300:]).split("\n"))[:400], flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "itens":
        make(sys.argv[2].split(","))
    elif sys.argv[1] == "vestir":
        dress(sys.argv[2], sys.argv[3].split(","))
    print("saldo", armas.icons.balance())
