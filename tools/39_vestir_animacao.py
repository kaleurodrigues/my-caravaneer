"""Veste de uma vez todas as peças que uma animação do Idle usa, pelo nome delas no PixelLab, e baixa as camadas.

Custa gerações: só com o ok de kaleu. Para se houver algo rodando ou se o preço passar do teto.
Uso: python3 tools/39_vestir_animacao.py <corpo> <animação> <peças separadas por vírgula> [teto]    sem o teto, só mostra o preço
"""
import importlib
import json
import os
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixellab import call, download_auth, wait_job  # noqa: E402

armas = importlib.import_module("30_armas")
body, name, pieces = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
ceiling = int(sys.argv[4]) if len(sys.argv) > 4 else 0
character = json.load(open(os.path.join(armas.HERE, "personagens.json")))[body]["character_id"]
base = f"/characters/{character}/equipment"
now = call("GET", base)
ids = {i["name"]: i["item_id"] for i in now["items"]}
missing = [p for p in pieces if p not in ids]
if missing:
    raise SystemExit(f"não existem no PixelLab: {missing}")
if now.get("running") or any(v["working"] for a in now["animations"] for v in a["items"].values()):
    raise SystemExit("há peças sendo feitas agora")
# A lista do equipamento ainda mostra animações apagadas: vale a do personagem.
group = next(a["animation_group_id"] for a in call("GET", f"/characters/{character}")["animations"] if a["display_name"] == name)
on = next((a["items"] for a in now["animations"] if a["animation_group_id"] == group), {})
todo = [p for p in pieces if not (ids[p] in on and not on[ids[p]]["missing"])]
print("faltam", todo, flush=True)
if todo:
    req = {"item_ids": [ids[p] for p in todo]}
    cost = call("POST", f"{base}/animations/{group}", {**req, "estimate": True})
    print("preço", cost, flush=True)
    if not ceiling:
        raise SystemExit
    if cost["generations"] > ceiling:
        raise SystemExit("passa do teto")
    before = armas.icons.balance()
    r = call("POST", f"{base}/animations/{group}", req)
    done = wait_job(r.get("background_job_id") or r["job_id"], every=5, limit=3000)
    if done["status"] != "completed":
        raise SystemExit(json.dumps(done)[:900])
    print("vestido, saldo", before, "->", armas.icons.balance(), flush=True)
out = os.path.join(armas.HERE, "..", "assets", "personagens", body, "equipamento")
download_auth(base + "/export", os.path.join(out, "equipamento.zip"))
zipfile.ZipFile(os.path.join(out, "equipamento.zip")).extractall(os.path.join(out, "extraido"))
print("baixado")
