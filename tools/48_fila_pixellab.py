"""Fila de trabalhos do PixelLab, um por vez, que para antes de o saldo ficar abaixo do piso. Gasta gerações: só com o ok de kaleu.

Uso: python3 tools/48_fila_pixellab.py <tarefa> <tarefa> ...     em segundo plano; o andamento sai na tela
  golpe:<arma>              as duas poses do golpe com a arma na mão (tools/31), 15 cada
  mira:<arma>               a pose de mira de duas mãos com a arma, até 15
  tiro:<arma>               a pose de tiro de uma mão com a arma, até 15
  arremesso:<arma>          a pose erguida com a arma, até 15
  item:<arma>               o item equipável (tools/35), 6
  vestir:<animação>:<arma>  a arma na animação (tools/39), 15 a 24
O que já existe é pulado. Uma recusa ou falha não para a fila: fica anotada, e a arma espera kaleu.
"""
import importlib
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
armas = importlib.import_module("30_armas")
HERE = os.path.dirname(os.path.abspath(__file__))
BODY = "masculino"
# kaleu liberou em 2026-12-28 as quatro raras (até 235), abaixo do piso antigo de 1200.
FLOOR = 985


def run(cost, script, *args):
    left = armas.icons.balance()
    if left - cost < FLOOR:
        raise SystemExit(f"PISO: saldo {left}, o próximo custa até {cost}")
    r = subprocess.run([sys.executable, "-B", os.path.join(HERE, script), *args], capture_output=True, text=True)
    text = " | ".join((r.stdout + r.stderr[-500:]).strip().split("\n"))
    print("OK   " if r.returncode == 0 else "FALHA", *args, "|", text[-260:] if r.returncode == 0 else text[-700:], flush=True)
    return r.returncode == 0


for task in sys.argv[1:]:
    kind, *rest = task.split(":")
    if kind == "mira":
        if not os.path.exists(os.path.join(armas.DIR, "poses", BODY, f"mira-com-{rest[0]}", "north.png")):
            run(16, "31_poses.py", "pose", BODY, f"mira-com-{rest[0]}")
    elif kind == "tiro":
        if not os.path.exists(os.path.join(armas.DIR, "poses", BODY, f"pistola-com-{rest[0]}", "north.png")):
            run(16, "31_poses.py", "pose", BODY, f"pistola-com-{rest[0]}")
    elif kind == "arremesso":
        if not os.path.exists(os.path.join(armas.DIR, "poses", BODY, f"golpe-erguido-com-{rest[0]}", "north.png")):
            run(16, "31_poses.py", "pose", BODY, f"golpe-erguido-com-{rest[0]}")
    elif kind == "golpe":
        for moment in ("golpe-acerto", "golpe-erguido"):
            if not os.path.exists(os.path.join(armas.DIR, "poses", BODY, f"{moment}-com-{rest[0]}", "north.png")):
                run(16, "31_poses.py", "pose", BODY, f"{moment}-com-{rest[0]}")
    elif kind == "item":
        if rest[0] not in armas.load().get("itens", {}).get(BODY, {}):
            run(8, "35_armas_item.py", "criar", BODY, rest[0])
    elif kind == "vestir":
        run(24, "39_vestir_animacao.py", BODY, rest[0], rest[1], "24")
print("FIM, saldo", armas.icons.balance(), flush=True)
