"""Retoques por código na camada de uma arma já vestida, com o ok de kaleu. Não gasta gerações nem muda o PixelLab.

- apaga os pedacinhos soltos anotados em LOOSE;
- devolve a ponta que vazou: o PixelLab desenha os quadros lado a lado numa folha, com casas justas, e a ponta que não cabe
  numa casa cai no lado oposto do quadro seguinte (SPILL);
- onde a ponta se perdeu, completa com a de um quadro inteiro (TIPS).
Lê assets/personagens/<corpo>/equipamento/extraido (tools/39 baixa) e grava em assets/armas/itens/<corpo>/<arma>/<animação>.
Uso: python3 tools/40_retoques_arma.py <corpo> <arma> <animação>
"""
import glob
import importlib
import os
import sys

from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DIRS = ["south", "south-east", "east", "north-east", "north"]
# (arma, animação, direção) -> quadros cortados, quadro com a ponta inteira e quantas colunas ela tem a mais. Quadros a partir de 0.
# A Mosin não precisa mais: kaleu refez as direções cortadas na web, uma por vez, e elas saíram inteiras.
TIPS: dict = {("cano", "andando", "east"): ([3, 5], 2, 2)}
# (arma, animação, direção, quadro) -> apagar o que está à esquerda desta coluna. Limpeza automática não serve: tira pedaços bons do cano.
LOOSE = {("mosin-nagant-3", "andando-arma-longa", "south", 7): 42,
         ("akm", "andando-arma-longa", "south-east", 2): 50, ("akm", "andando-arma-longa", "south-east", 3): 50,
         **{("facao", "andando", "east", i): 30 for i in (3, 4, 5, 6)},
         **{("smle", "andando-arma-longa", "south", i): 42 for i in (4, 5, 6, 7)}, **{("smle", "andando-arma-longa", "south-east", i): 44 for i in (3, 4, 6)},
         **{("m1-garand", "parado-arma-longa", "south-east", i): 44 for i in range(8)}}
# arma -> pedaços soltos até este tamanho somem. Só depois de conferir, quadro a quadro, que os pedaços bons são maiores.
SPECKS = {"akm": 5, "katana": 4, "smle": 3, "m21": 4, "m1-bazooka": 3, "winchester-21": 3, "m32-mgl": 6, "m-134": 6, "besta-de-precisao": 6, "fn-fal": 5, "aa-12": 5, "steyr-hs50": 5, "dragunov": 5}
# (arma, animação, direção) -> (coluna da mão direita, quanto cada coluna à frente sobe): a frente da AA-12 caía longe da mão esquerda.
RAISE = {("aa-12", "parado-arma-longa", "south-east"): (69, 0.4)}
# (arma, animação, direção) -> quanto subir: a M-134 saiu um pouco abaixo das duas mãos.
LIFT = {("m-134", a, d): n for a, d, n in (("parado-arma-longa", "south", 5), ("parado-arma-longa", "south-east", 6), ("parado-arma-longa", "east", 5),
                                          ("andando-arma-longa", "south", 8), ("andando-arma-longa", "south-east", 6), ("andando-arma-longa", "east", 4))}

# (arma, animação, direção) -> os pedaços separados que terminam antes desta coluna são a ponta do quadro anterior.
SPILL: dict = {}
# Arma que vai à frente do corpo mas saiu desenhada por cima dele de costas: some onde o corpo e a roupa cobrem.
BEHIND = {("besta", "andando-arma-longa", d) for d in ("north-east", "north")}

# (arma, animação, direção) -> usar a camada de outra arma com o mesmo desenho: (qual, {quadro ruim: quadro bom}).
# No leste, a besta-2 passava uns 5 pontos abaixo da mão esquerda; a primeira besta, inclinada, passa pelas duas mãos.
BORROW = {("besta-2", "andando-arma-longa", "east"): ("besta", {0: 1, 6: 5, 7: 1})}


def borrow(body, gun, anim, d, items):
    """Traz a camada de outra arma e refaz os quadros ruins com um bom, alinhado pelo braço direito e pela mão esquerda."""
    other, bad = BORROW[gun, anim, d]
    kept = os.path.join(ROOT, "assets", "armas", "itens", body, other, anim, d)
    frames = [Image.open(os.path.join(kept, f"{i}.png")).convert("RGBA") for i in range(8)]
    bare = [Image.open(f).convert("RGBA") for f in sorted(glob.glob(os.path.join(os.path.dirname(items), "bare", "animations", anim + "-*", d, "*.png")))]
    out = list(frames)
    for i, good in bad.items():
        box, best = (62, 52, 84, 74), None  # antebraço direito e mão esquerda
        want = bare[good].crop(box).tobytes()
        for dx in range(-7, 8):
            for dy in range(-5, 6):
                have = bare[i].crop((box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy)).tobytes()
                miss = sum(abs(a - b) for a, b in zip(want, have))
                if best is None or miss < best[0]:
                    best = (miss, dx, dy)
        moved = Image.new("RGBA", frames[good].size)
        moved.paste(frames[good], best[1:])
        out[i] = moved
        print("  quadro", i, "vem do", good, "deslocado", best[1:])
    return out

# (arma, animação, direção) -> animação de onde vem a arma já certa: as mãos são as mesmas, e ela é alinhada pelos braços.
FROM_ANIM = {("besta-2", "parado-arma-longa", d): "andando-arma-longa" for d in ("south-east", "east", "north-east", "north")}
# No parado da Mosin faltava a metade de baixo da arma, entre a mão e o ferrolho (kaleu viu): no andar ela está inteira.
FROM_ANIM["mosin-nagant-3", "parado-arma-longa", "south-east"] = "andando-arma-longa"
# O SMLE tinha a mesma falha, mais leve (retocar o andar antes do parado).
FROM_ANIM["smle", "parado-arma-longa", "south-east"] = "andando-arma-longa"
# No andar, estas saíram longe da mão esquerda ou mudando de posição: vale a do parado (retocar o parado antes).
FROM_ANIM.update({(g, "andando-arma-longa", d): "parado-arma-longa" for g, d in (("lanca-chamas", "south-east"), ("lanca-chamas", "north-east"),
                  ("m1-bazooka", "south-east"), ("mg-42", "north-east"), ("fn-p90", "south-east"), ("fn-fal", "north-east"), ("aa-12", "north-east"), ("aa-12", "east"),
                  ("aa-12", "south-east"), ("steyr-hs50", "north-east"), ("steyr-hs50", "east"), ("steyr-hs50", "south-east"), ("dragunov", "north-east"))})
# Ajuste fino, a olho, do deslocamento de FROM_ANIM.
NUDGE = {("besta-2", "parado-arma-longa", "north-east"): (2, 0)}


def join(frames, items, anim, d):
    """Emenda a coronha ao resto da arma por baixo da mão: a fresta entre os dois maiores pedaços, menos onde a pele cobre."""
    bare = sorted(glob.glob(os.path.join(os.path.dirname(items), "bare", "animations", anim + "-????????", d, "*.png")))
    clothes = [sorted(glob.glob(os.path.join(c, "animations", anim + "-????????", d, "*.png"))) for n in ("bottoms-", "top-") for c in glob.glob(os.path.join(items, n + "*"))]
    out = []
    for i, img in enumerate(frames):
        img, stock = img.copy(), sorted(pieces(img)[:2], key=lambda p: min(x for x, _ in p))[0]
        rest = max((p for p in pieces(img)[:2] if p is not stock and sorted(p) != sorted(stock)), key=len)
        skin = centered(Image.open(bare[i]).convert("RGBA"))
        over = [centered(Image.open(c[i]).convert("RGBA")) for c in clothes]
        tip, start = max(stock), min(rest, key=lambda q: (q[0] - max(stock)[0]) ** 2 + (q[1] - max(stock)[1]) ** 2)
        steps = max(abs(start[0] - tip[0]), abs(start[1] - tip[1]), 1)
        for k in range(steps + 1):
            x, y = tip[0] + round((start[0] - tip[0]) * k / steps), tip[1] + round((start[1] - tip[1]) * k / steps)
            for dy, color in ((-2, (86, 34, 24)), (-1, (86, 34, 24)), (0, (58, 24, 18)), (1, (18, 14, 14))):
                q = (x, y + dy)
                hand = skin.getpixel(q)[3] > 127 and not any(c.getpixel(q)[3] > 127 for c in over)
                if not img.getpixel(q)[3] and not hand:
                    img.putpixel(q, color + (255,))
        out.append(img)
    return out


def from_anim(body, gun, anim, d, items):
    """Usa num parado a arma do quadro do andar em que o tronco e os braços mais se parecem, deslocada em cada quadro."""
    other, base = FROM_ANIM[gun, anim, d], os.path.dirname(items)
    ready = [Image.open(os.path.join(ROOT, "assets", "armas", "itens", body, gun, other, d, f"{i}.png")).convert("RGBA") for i in range(8)]
    load = lambda a: [Image.open(f).convert("RGBA") for f in sorted(glob.glob(os.path.join(base, "bare", "animations", a + "-*", d, "*.png")))]
    still, walk = load(anim), load(other)
    x0, y0, x1, y1 = 42, 46, 92, 74  # do ombro à cintura, com as duas mãos

    def fit(img, ref):
        want, best = ref.crop((x0, y0, x1, y1)).tobytes(), None
        for dx in range(-4, 5):
            for dy in range(-4, 5):
                have = img.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy)).tobytes()
                miss = sum(abs(a - b) for a, b in zip(want, have))
                if best is None or miss < best[0]:
                    best = (miss, dx, dy)
        return best

    good = min(range(8), key=lambda k: fit(still[0], walk[k])[0])
    out, moves = [], []
    for img in still:
        _, dx, dy = fit(img, walk[good])
        nx, ny = NUDGE.get((gun, anim, d), (0, 0))
        dx, dy = dx + nx, dy + ny
        moved = Image.new("RGBA", ready[good].size)
        moved.paste(ready[good], (dx, dy))
        out.append(moved)
        moves.append((dx, dy))
    print("  arma do quadro", good, "do andar; deslocamentos", moves)
    return behind(out, items, anim, d) if d.startswith("north") else out
# (arma, animação, direção) -> (quadro com a arma boa, quadros que a recebem na mão direita). O taco saía fino no sul e trocava de mão no norte.
REHAND = {("taco", "andando", "south"): (5, [0, 1, 2, 3, 4, 7]), ("taco", "andando", "east"): (3, [4]), ("taco", "andando", "north"): (6, [0, 1, 2, 3, 4, 5]),
          ("cano", "andando", "north"): (6, [2, 3, 4, 5]), ("cano", "andando", "east"): (3, [4]),
          ("martelo", "andando", "south-east"): (1, [0, 2, 7]), ("faca-pequena", "andando", "south-east"): (4, [3, 6, 7]),
          ("maca-espinhos", "andando", "south-east"): (1, [0, 2, 7]), ("maca-espinhos", "andando", "east"): (4, [0, 1]),
          ("maca-espinhos", "andando", "north-east"): (6, [0, 1, 2, 4, 7]), ("machado-bombeiro", "andando", "south"): (3, [5, 6, 7]),
          ("machadinha-ritual", "andando", "south"): (2, [0, 3, 4, 6, 7]),
          ("luger-p08", "andando", "south"): (2, [1, 3, 4, 5, 6, 7]), ("luger-p08", "andando", "north"): (0, [1, 2, 3, 4, 5, 6, 7]),
          ("luger-p08", "andando", "north-east"): (6, [4])}

# De costas, no andar, toda arma de uma mão troca de mão nestes quadros.
SWAPPED = (6, [2, 3, 4, 5])
# Ajuste fino, a olho, do REHAND, onde a arma ficava solta da mão.
CLOSER = {("cano", "andando", "east"): (-4, 0)}

# Mão direita marcada a olho, onde a pele do pé confunde a busca: (animação, direção) -> quadro -> posição.
HANDS = {("andando", "north"): {0: (15, 13), 1: (15, 13), 2: (14, 7), 3: (14, 6), 4: (14, 6), 5: (13, 7), 6: (14, 12)}}


def right_hand(items, anim, d, i):
    """O fim da mão direita: a pele descoberta mais baixa daquele lado, acima dos pés. Coordenadas a partir do centro do quadro."""
    if i in HANDS.get((anim, d), {}):
        return HANDS[anim, d][i]
    bare = Image.open(sorted(glob.glob(os.path.join(os.path.dirname(items), "bare", "animations", anim + "-????????", d, "*.png")))[i]).convert("RGBA")
    clothes = [Image.open(sorted(glob.glob(os.path.join(p, "animations", anim + "-????????", d, "*.png")))[i]).convert("RGBA")
               for n in ("bottoms-", "top-") for p in glob.glob(os.path.join(items, n + "*"))]
    k = bare.width // 2
    side = {"south": lambda x: x < -8, "south-east": lambda x: x < 4, "north": lambda x: x > 6, "north-east": lambda x: x > -2}.get(d, lambda x: True)
    skin = [(x - k, y - k) for x in range(bare.width) for y in range(k - 6, k + 20)
            if bare.getpixel((x, y))[3] > 127 and side(x - k) and not any(c.getpixel((x, y))[3] > 127 for c in clothes)]
    low = max(y for _, y in skin)
    near = [x for x, y in skin if y > low - 4]
    return round(sum(near) / len(near)), low


# No andar, o PixelLab esconde estas atrás da mão ou corta a lâmina comprida: vale a arma do parado, também dele, seguindo a mão.
FOLLOW = {("martelo", "north"), ("faca-pequena", "north"), ("cimitarra", "east"), ("cimitarra", "north-east"),
          ("katana", "east"), ("katana", "north-east"),
          ("colt-python", "east"), ("colt-python", "south-east"), ("sw-500", "east"), ("sw-500", "south-east"),
          ("glock-17", "north-east"), ("m67", "east"), ("m67", "north-east"), ("m67", "south-east")}


def grip(items, gun, anim, d, i):
    """Onde está o punho: de lado, o medido no taco (tools/45), porque a busca pela pele às vezes acha a perna."""
    if d in ("south", "north") or gun in ("taco", "cano", "martelo", "faca-pequena"):
        return right_hand(items, anim, d, i)
    guide = importlib.import_module("45_golpe_arma").guide
    if (anim, d, i) == ("andando", "east", 2):  # aqui o taco engana: a mão está no meio do caminho entre os vizinhos
        return tuple(round((p + q) / 2) for p, q in zip(guide(d, 1, anim)[0], guide(d, 3, anim)[0]))
    x, y = guide(d, i, anim)[0]
    return round(x), round(y)


def follow(body, items, gun, anim, d):
    rest = Image.open(os.path.join(ROOT, "assets", "armas", "itens", body, gun, "parado", d, "0.png")).convert("RGBA")
    (ax, ay), out = grip(items, gun, "parado", d, 0), []
    for i in range(8):
        x, y = grip(items, gun, anim, d, i)
        img = Image.new("RGBA", rest.size)
        img.paste(rest, (x - ax, y - ay))
        out.append(img)
    return out


def rehand(frames, items, gun, anim, d):
    good, bad = REHAND.get((gun, anim, d), SWAPPED)
    out, (gx, gy) = list(frames), grip(items, gun, anim, d, good)
    for i in bad:
        x, y = grip(items, gun, anim, d, i)
        out[i] = Image.new("RGBA", frames[good].size)
        nx, ny = CLOSER.get((gun, anim, d), (0, 0))
        out[i].paste(frames[good], (x - gx + nx, y - gy + ny))
    print("  taco do quadro", good, "nos quadros", bad)
    return out


STRIKE = "golpe-uma-mao-2"
SHOT = "atirando-pistola"
THROWN = ("coquetel-molotov", "m67")
# Tons do taco de referência -> os do item, do mais escuro ao mais claro.
BAT = [(0, 0, 0), (88, 44, 28), (133, 72, 44), (178, 104, 62), (205, 136, 88)]


def centered(img, side=128):
    out = Image.new("RGBA", (side, side))
    out.paste(img, ((side - img.width) // 2, (side - img.height) // 2))
    return out


def item_colors(body, gun):
    """As cores do item parado, para a arma não mudar de cor ao bater."""
    seen = {}
    for d in DIRS:
        img = Image.open(os.path.join(ROOT, "assets", "armas", "itens", body, gun, "rotacoes", d + ".png")).convert("RGBA")
        for p in img.get_flattened_data():
            if p[3] > 127:
                seen[p[:3]] = seen.get(p[:3], 0) + 1
    # A Dragunov tem pontos azulados soltos no item, que na mira viravam manchas.
    if gun == "dragunov":
        seen = {c: n for c, n in seen.items() if c[2] <= c[0] + 12}
    # O latão do soco-inglês veio com sobras esverdeadas do fundo.
    return [c for c, n in seen.items() if n > 1 and (gun != "soco-ingles" or c[0] >= c[1] >= c[2])]


def struck(body, d, pose, gun, empty=None):
    """A arma das poses do golpe (com ela menos sem ela), nas cores do item."""
    armed, bare = (Image.open(os.path.join(ROOT, "assets", "armas", "poses", body, n, d + ".png")).convert("RGBA") for n in (pose + "-com-" + gun, empty or pose))
    # O PixelLab às vezes devolve a pose numa tela um pouco maior: as duas vão para o mesmo centro.
    armed, bare = (centered(i) for i in (armed, bare))
    left = set()
    for y in range(armed.height):
        for x in range(armed.width):
            a, b = armed.getpixel((x, y)), bare.getpixel((x, y))
            if a[3] > 127 and 0 < x < 127 and 0 < y < 127 and (b[3] < 128 or sum(abs(a[i] - b[i]) for i in range(3)) > 40):
                left.add((x, y))
    out, off = Image.new("RGBA", (128, 128)), (128 - armed.width) // 2
    colors = None if gun == "taco" else item_colors(body, gun)
    while left:
        todo, part = [left.pop()], []
        while todo:
            x, y = todo.pop()
            part.append((x, y))
            for q in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                if q in left:
                    left.remove(q)
                    todo.append(q)
        if len(part) >= 7:
            for x, y in part:
                light = sum(armed.getpixel((x, y))[:3]) / 3
                if colors:
                    p = armed.getpixel((x, y))
                    rim = any(armed.getpixel(q)[3] < 128 for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
                    if rim and light < 125:  # o contorno das poses é claro demais perto do resto do jogo
                        out.putpixel((x + off, y + off), (18, 14, 14, 255))
                    else:
                        near = colors
                        if p[0] > 2.5 * p[1]:  # vermelho vivo não pode virar marrom
                            near = [c for c in colors if c[0] > 2.5 * c[1]] + [p[:3]] if light < 60 else [c for c in colors if c[0] > 2.5 * c[1]] or colors
                        out.putpixel((x + off, y + off), min(near, key=lambda c: sum((c[i] - p[i]) ** 2 for i in range(3)) + (sum(c) - sum(p[:3])) ** 2 / 3) + (255,))
                    continue
                out.putpixel((x + off, y + off), BAT[0 if light < 60 else 1 if light < 100 else 2 if light < 140 else 3 if light < 175 else 4] + (255,))
    return out


def shot(body, d, gun):
    """A mira de uma mão: a arma da pose de tiro no quadro 8; no 1, com o braço subindo, ainda sem ela."""
    out = [Image.new("RGBA", (128, 128)) for _ in range(9)]
    out[8] = struck(body, d, "pistola", gun)
    return out


def strike(frames, items, body, anim, d, gun):
    """No golpe, só os quadros 0 (erguido) e 8 (acerto) vão para o jogo, com a arma das poses."""
    out = list(frames)
    for i, pose in ((0, "golpe-erguido"), (len(frames) - 1, "golpe-acerto")):
        if gun in THROWN and i:  # já saiu da mão
            out[i] = Image.new("RGBA", (128, 128))
            continue
        out[i] = struck(body, d, pose, gun)
        if gun in THROWN + ("soco-ingles",):
            one = importlib.import_module("45_golpe_arma")
            hand, reach = (one.STRUCK if i else one.RAISED)[d][0], 8 if gun == "soco-ingles" else 22
            for y in range(128):  # o que sobrou longe da mão é diferença da cabeça, não a arma
                for x in range(128):
                    if (x - 64 - hand[0]) ** 2 + (y - 64 - hand[1]) ** 2 > reach ** 2:
                        out[i].putpixel((x, y), (0, 0, 0, 0))
            if gun == "m67":  # na mão erguida ela quase sumia: vale a do item, que aparece inteira de frente
                lay = Image.open(os.path.join(ROOT, "assets", "armas", "itens", body, gun, "rotacoes", "south.png")).convert("RGBA")
                x0, y0, x1, y1 = lay.getbbox()
                out[i] = Image.new("RGBA", (128, 128))
                out[i].paste(lay.crop((x0, y0, x1, y1)), (64 + hand[0] - (x1 - x0) // 2, 64 + hand[1] - (y1 - y0) // 2 - 3))
        if d == "south" and i == 0:  # de frente, o taco erguido passa por trás do cabelo
            hair = Image.open(sorted(glob.glob(os.path.join(glob.glob(os.path.join(items, "hair-*"))[0], "animations", anim + "-????????", d, "*.png")))[0]).convert("RGBA")
            for y in range(128):
                for x in range(128):
                    if hair.getpixel((x, y))[3] > 127:
                        out[i].putpixel((x, y), (0, 0, 0, 0))
    return out


AIM = "mirando-arma-longa"


def straight_barrel(body, d):
    """O cano visto de frente ou de costas: o que muda entre a pose de mira com o rifle de referência e a mesma pose sem ele."""
    armed, bare = (Image.open(os.path.join(ROOT, "assets", "armas", "poses", body, p, d + ".png")).convert("RGBA") for p in ("mira-com-rifle", "mira-vazia"))
    out, off = Image.new("RGBA", (128, 128)), (128 - armed.width) // 2
    # De costas, só o que passa acima da cabeça; de frente, a coluna do cano, do queixo ao cinto.
    box = (40, 0, 60, 21) if d == "north" else (44, 34, 53, 58)
    for y in range(box[1], box[3]):
        for x in range(box[0], box[2]):
            a, b = armed.getpixel((x, y)), bare.getpixel((x, y))
            grey = max(a[:3]) - min(a[:3]) < 34 and max(a[:3]) < 150
            if a[3] > 127 and a != b and (d == "north" or grey):
                out.putpixel((x + off, y + off), a)
    return out


def aim(frames, body, gun, d):
    """Acertos da mira. Só os quadros 6 e 7 são a mira pronta; o jogo usa 0, 6 e 7 (tools/43)."""
    frames = list(frames)
    if os.path.isdir(os.path.join(ROOT, "assets", "armas", "poses", body, "mira-com-" + gun)):
        # A mira pronta vem da pose desenhada com a arma; o começo do gesto, do parado, que é de onde ele parte.
        start = glob.glob(os.path.join(ROOT, "assets", "personagens", body, "equipamento", "extraido", "items", f"*-{gun}-????????", "animations", "parado-arma-longa-*", d, "*.png"))
        frames[0] = centered(Image.open(sorted(start)[0]).convert("RGBA"))
        frames[6] = frames[7] = struck(body, d, "mira", gun, "mira-vazia")
        return frames
    if gun.startswith("mosin") and d in ("south", "north"):
        frames[6] = frames[7] = straight_barrel(body, d)
    if gun == "akm" and d == "north":  # o cano saiu apontado para a esquerda
        frames[6] = frames[7] = straight_barrel(body, d)
    if gun.startswith("mosin") and d == "south-east":
        # A ponta do 6 saiu cortada, e o que vazou caiu à esquerda.
        frames[7] = split_loose(frames[7], 48)[0]
        frames[6] = frames[7]
    if gun.startswith("besta") and d == "north":
        # O arco aparece só de um lado da cabeça: espelha no eixo dela.
        for i in (6, 7):
            img, src = frames[i].copy(), frames[i]
            for y in range(src.height):
                for x in range(64):
                    p = src.getpixel((x, y))
                    if p[3] > 127:
                        img.putpixel((127 - x - 1, y), p)
            frames[i] = img
    return frames


def behind(frames, items, anim, d):
    """Esconde a arma atrás do corpo e da roupa, quadro a quadro."""
    base = os.path.dirname(items)
    covers = [os.path.join(base, "bare")] + [p for n in ("bottoms-", "top-", "hair-") for p in glob.glob(os.path.join(items, n + "*"))]
    out = []
    for i, img in enumerate(frames):
        img = img.copy()
        for cover in covers:
            over = Image.open(sorted(glob.glob(os.path.join(cover, "animations", anim + "-*", d, "*.png")))[i]).convert("RGBA")
            dx, dy = (img.width - over.width) // 2, (img.height - over.height) // 2
            for y in range(over.height):
                for x in range(over.width):
                    if over.getpixel((x, y))[3] > 127 and 0 <= x + dx < img.width and 0 <= y + dy < img.height:
                        img.putpixel((x + dx, y + dy), (0, 0, 0, 0))
        out.append(img)
    return out


def split_loose(img, limit):
    """Separa os pedaços sem ligação com o resto que ficam inteiros à esquerda da coluna `limit`."""
    img, px, loose = img.copy(), img.load(), {}
    left = {(x, y) for x in range(img.width) for y in range(img.height) if px[x, y][3] > 0}
    while left:
        todo, part = [left.pop()], []
        while todo:
            x, y = todo.pop()
            part.append((x, y))
            for q in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                if q in left:
                    left.remove(q)
                    todo.append(q)
        if max(x for x, _ in part) < limit:
            for p in part:
                loose[p] = img.getpixel(p)
                img.putpixel(p, (0, 0, 0, 0))
    return img, loose


def give_back(frames, limit):
    """Devolve a cada quadro a ponta que caiu no seguinte. O deslocamento é um só para a direção: o tamanho da casa."""
    clean, loose = zip(*(split_loose(f, limit) for f in frames))
    clean, best = list(clean), None
    pairs = [(clean[i - 1], loose[i]) for i in range(1, len(frames)) if loose[i]]
    for dy in range(-4, 5):
        for step in range(40, 80):
            miss = 0
            for img, tip in pairs:
                end, start = img.getbbox()[2] - 1, min(x for x, _ in tip)
                here, there = column(img, end), [y + dy for x, y in tip if x == start]
                miss += 2 * abs(start + step - end - 1) + abs(sum(here) / len(here) - sum(there) / len(there))
            if best is None or miss < best[0]:
                best = (miss, step, dy)
    if best:
        for img, tip in pairs:
            for (x, y), color in tip.items():
                if img.getpixel((x + best[1], y + best[2]))[3] == 0:
                    img.putpixel((x + best[1], y + best[2]), color)
        print("  casa de", best[1], "pontos; erro médio do encaixe", round(best[0] / len(pairs), 2))
    return clean


def pieces(img):
    left, out = {(x, y) for x in range(img.width) for y in range(img.height) if img.getpixel((x, y))[3] > 0}, []
    while left:
        todo, part = [left.pop()], []
        while todo:
            x, y = todo.pop()
            part.append((x, y))
            for q in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                if q in left:
                    left.remove(q)
                    todo.append(q)
        out.append(part)
    return sorted(out, key=len, reverse=True)


def strays(frames, items, anim, d):
    """Apaga a ponta que vazou do quadro vizinho: pedaço a mais de 2 pontos do corpo e do maior pedaço da arma."""
    out, base = [], os.path.dirname(items)
    bare = sorted(glob.glob(os.path.join(base, "bare", "animations", anim + "-????????", d, "*.png")))
    for i, img in enumerate(frames):
        img, parts = img.copy(), pieces(img)
        body = centered(Image.open(bare[i]).convert("RGBA")).getchannel("A").point(lambda a: 255 if a > 127 else 0).filter(ImageFilter.MaxFilter(5))
        for n, part in enumerate(parts):
            near = any(abs(x - u) < 3 and abs(y - v) < 3 for x, y in part for u, v in (parts[0] if n else part[:1]))
            if n and not near and not any(body.getpixel(p) for p in part):
                for p in part:
                    img.putpixel(p, (0, 0, 0, 0))
        out.append(img)
    return out


def dust(img, size):
    """Apaga os pedaços soltos de até `size` pontos."""
    img = img.copy()
    left = {(x, y) for x in range(img.width) for y in range(img.height) if img.getpixel((x, y))[3] > 0}
    while left:
        todo, part = [left.pop()], []
        while todo:
            x, y = todo.pop()
            part.append((x, y))
            for q in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                if q in left:
                    left.remove(q)
                    todo.append(q)
        if len(part) <= size:
            for p in part:
                img.putpixel(p, (0, 0, 0, 0))
    return img


# (arma, animação, direção) -> (quadro bom, quadros em que a arma longa virou de lado): o bom vai para os outros, alinhado pelos braços.
STEADY = {**{(g, "andando-arma-longa", "north"): (0, [1, 2, 3, 4, 5, 6, 7]) for g in ("fn-fal", "aa-12", "steyr-hs50", "dragunov")},
          ("remington-870", "andando-arma-longa", "north"): (5, [0, 1, 2, 3, 4, 6, 7]), ("remington-870", "andando-arma-longa", "north-east"): (6, [1, 2, 3]),
          ("smle", "parado-arma-longa", "north"): (0, [4]), ("izh-18", "andando-arma-longa", "north"): (1, [3, 4, 5, 6])}


def steady(frames, items, gun, anim, d):
    good, bad = STEADY[gun, anim, d]
    bare = [Image.open(f).convert("RGBA") for f in sorted(glob.glob(os.path.join(os.path.dirname(items), "bare", "animations", anim + "-????????", d, "*.png")))]
    out, box = list(frames), (42, 46, 92, 74)
    want = bare[good].crop(box).tobytes()
    for i in bad:
        moves = [(dx, dy) for dx in range(-6, 7) for dy in range(-6, 7)]
        dx, dy = min(moves, key=lambda m: sum(abs(a - b) for a, b in zip(want, bare[i].crop((box[0] + m[0], box[1] + m[1], box[2] + m[0], box[3] + m[1])).tobytes())))
        out[i] = Image.new("RGBA", frames[good].size)
        out[i].paste(frames[good], (dx, dy))
    return behind(out, items, anim, d) if d.startswith("north") else out


def erase(img, limit):
    """Apaga o que está à esquerda da coluna `limit`: só para pedaços soltos conferidos a olho."""
    img = img.copy()
    img.paste((0, 0, 0, 0), (0, 0, limit, img.height))
    return img


def column(img, x):
    return [y for y in range(img.height) if img.getpixel((x, y))[3] > 127]


def complete(img, source, extra):
    """Põe depois da última coluna as últimas `extra` colunas do quadro inteiro, na altura do cano."""
    img, end, src = img.copy(), img.getbbox()[2] - 1, source.getbbox()[2] - 1
    here, there = column(img, end), column(source, src - extra)
    dy = round(sum(here) / len(here) - sum(there) / len(there))
    for i in range(1, extra + 1):
        for y in column(source, src - extra + i):
            img.putpixel((end + i, y + dy), source.getpixel((src - extra + i, y)))
    return img


if __name__ == "__main__":
    body, gun, anim = sys.argv[1:4]
    # O golpe vem das poses: não precisa ter sido vestido, e a pasta do taco só dá a contagem dos quadros.
    dressed, folder = ("taco", STRIKE) if anim in (STRIKE, SHOT) else ("mosin-nagant-3", anim) if anim == AIM and gun != "besta-2" else (gun, anim)
    if anim == AIM and gun == "akm":
        dressed = gun
    src = glob.glob(os.path.join(ROOT, "assets", "personagens", body, "equipamento", "extraido", "items", f"*-{dressed}-????????", "animations", folder + "-????????"))[0]
    for d in DIRS:
        frames = [Image.open(f).convert("RGBA") for f in sorted(glob.glob(os.path.join(src, d, "*.png")))]
        frames = [erase(f, LOOSE.get((gun, anim, d, i), 0)) for i, f in enumerate(frames)]
        if gun in SPECKS:
            frames = [dust(f, SPECKS[gun]) for f in frames]
        if anim.endswith("-arma-longa") and gun not in ("mosin-nagant-3", "besta", "besta-2"):
            frames = strays(frames, os.path.dirname(os.path.dirname(os.path.dirname(src))), anim, d)
        if (gun, anim, d) in RAISE:
            pivot, slope = RAISE[gun, anim, d]
            for n, f in enumerate(frames):
                up = Image.new("RGBA", f.size)
                for x in range(f.width):
                    up.paste(f.crop((x, 0, x + 1, f.height)), (x, -round((x - pivot) * slope)))
                frames[n] = up
        if (gun, anim, d) in LIFT:
            frames = [f.transform(f.size, Image.AFFINE, (1, 0, 0, 0, 1, LIFT[gun, anim, d])) for f in frames]
        if (gun, anim, d) in BORROW:
            frames = borrow(body, gun, anim, d, os.path.dirname(os.path.dirname(os.path.dirname(src))))
        if (gun, anim, d) in FROM_ANIM:
            frames = from_anim(body, gun, anim, d, os.path.dirname(os.path.dirname(os.path.dirname(src))))
            if gun == "mosin-nagant-3":
                frames = join(frames, os.path.dirname(os.path.dirname(os.path.dirname(src))), anim, d)
        if (gun, anim, d) in SPILL:
            if len(TIPS.get((gun, anim, d), ([],))[0]) > 1:  # pontas copiadas: o que vazou só sai
                frames = [split_loose(f, SPILL[gun, anim, d])[0] for f in frames]
            else:
                frames = give_back(frames, SPILL[gun, anim, d])
        cut, whole, extra = TIPS.get((gun, anim, d), ([], 0, 0))
        for i in cut:
            frames[i] = complete(frames[i], frames[whole], extra)
        if (gun, anim, d) in BEHIND:
            frames = behind(frames, os.path.dirname(os.path.dirname(os.path.dirname(src))), anim, d)
        items = os.path.dirname(os.path.dirname(os.path.dirname(src)))
        if (gun, anim, d) in STEADY:
            frames = steady(frames, items, gun, anim, d)
        if (gun, anim, d) in REHAND or (anim == "andando" and (d == "north" or (gun, d) in FOLLOW)):
            frames = follow(body, items, gun, anim, d) if (gun, d) in FOLLOW else rehand(frames, items, gun, anim, d)
        if anim == SHOT:
            frames = shot(body, d, gun)
        if anim == STRIKE:
            frames = strike(frames, items, body, anim, d, gun)
        if anim == AIM:
            frames = aim(frames, body, gun, d)
            if d == "north":
                frames = behind(frames, os.path.dirname(os.path.dirname(os.path.dirname(src))), anim, d)
        out = os.path.join(ROOT, "assets", "armas", "itens", body, gun, anim, d)
        os.makedirs(out, exist_ok=True)
        for i, f in enumerate(frames):
            f.save(os.path.join(out, f"{i}.png"))
        print(d, "pontas completadas", len(cut))
