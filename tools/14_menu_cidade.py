"""Desenha as peças do menu das localidades por código (sem PixelLab), no material de cada facção.

Uso: python3 tools/14_menu_cidade.py
Saída em public/sprites/menu-cidade:
  <facção>-moldura.png  48x48, moldura em nove partes (12 px de borda, miolo vazio)
  <facção>-fundo.png    32x32, textura que se repete dentro da moldura
  <facção>-faixa.png    32x12, faixa do topo, que se repete na horizontal
  <facção>-emblema.png  28x28, medalhão da facção
  carga.png             32x32, caixote com sacos, para a placa de baixo
  icone-<opção>.png     16x16, em branco: a cor vem do CSS (máscara)
"""
import importlib.util
import math
import os

from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "sprites", "menu-cidade")
INK = "#1d120e"

# base e sombra do fundo; claro, médio e escuro da moldura; detalhe; cor da facção (clara e escura)
THEMES = {
    "nomades": ("#4b2b1d", "#412418", "#e6c994", "#b98a55", "#7a4f2e", "#f0dcae", "#e8963c", "#a84a24"),
    "aguadeiros": ("#184048", "#13363d", "#e0c48c", "#b8935c", "#7c5c38", "#7fe0dc", "#3fb5b8", "#1c6a75"),
    "xerifes": ("#2a2f45", "#232739", "#e8c468", "#b0803a", "#6b4a22", "#fff0c0", "#5b86e8", "#2a4596"),
    "sucateiros": ("#36382c", "#2d2f25", "#c9743f", "#8f4a28", "#572c1a", "#d8d2c0", "#a9c23f", "#5d7326"),
    "legiao": ("#312f31", "#292729", "#aaa69e", "#75716b", "#474441", "#d8d4ca", "#d0503f", "#7e2622"),
}


def rnd(x, y, s=0):
    v = math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453
    return v - math.floor(v)


def frame(f):
    light, mid, dark, detail, color, deep = THEMES[f][2:]
    img = Image.new("RGBA", (48, 48))
    d = ImageDraw.Draw(img)
    # contorno, borda clara em cima e à esquerda, escura embaixo e à direita
    for i, c in enumerate((INK, light, mid, mid, mid, dark, INK)):
        d.rectangle([i, i, 47 - i, 47 - i], outline=c)
    d.line([(1, 46), (46, 46), (46, 1)], fill=dark)
    d.line([(6, 7), (41, 7)], fill="#00000060")
    corners = [(0, 0), (37, 0), (0, 37), (37, 37)]
    if f == "nomades":  # couro costurado
        for i in range(12, 36, 4):
            for a, b in (((i, 3), (i + 1, 3)), ((i, 44), (i + 1, 44)), ((3, i), (3, i + 1)), ((44, i), (44, i + 1))):
                d.line([a, b], fill=INK)
        for x, y in corners:
            d.rectangle([x, y, x + 10, y + 10], fill=deep, outline=INK)
            d.line([(x + 2, y + 2), (x + 8, y + 8)], fill=detail)
            d.line([(x + 8, y + 2), (x + 2, y + 8)], fill=detail)
    elif f == "aguadeiros":  # arenito com azulejos nos cantos
        for i in range(12, 36, 8):
            for a, b in (((i, 1), (i, 5)), ((i, 42), (i, 46)), ((1, i), (5, i)), ((42, i), (46, i))):
                d.line([a, b], fill=dark)
        for x, y in corners:
            d.rectangle([x, y, x + 10, y + 10], fill=deep, outline=INK)
            d.polygon([(x + 5, y + 2), (x + 8, y + 5), (x + 5, y + 8), (x + 2, y + 5)], fill=color)
            d.point((x + 5, y + 5), fill=detail)
    elif f == "xerifes":  # latão polido com cantoneiras
        d.rectangle([3, 3, 44, 44], outline=dark)
        for x, y in corners:
            d.ellipse([x, y, x + 10, y + 10], fill=mid, outline=INK)
            d.arc([x + 1, y + 1, x + 9, y + 9], 150, 300, fill=light)
            d.line([(x + 5, y + 3), (x + 5, y + 7)], fill=detail)
            d.line([(x + 3, y + 5), (x + 7, y + 5)], fill=detail)
    elif f == "sucateiros":  # chapas enferrujadas e parafusos
        for i in range(1, 47):
            for x, y in ((i, 2 + int(rnd(i, 1) * 3)), (i, 43 + int(rnd(i, 2) * 3)), (2 + int(rnd(i, 3) * 3), i), (43 + int(rnd(i, 4) * 3), i)):
                if rnd(i, x + y, 5) > 0.45:
                    img.putpixel((x, y), Image.new("RGB", (1, 1), dark).getpixel((0, 0)) + (255,))
        for x, y in corners:
            d.rectangle([x, y, x + 10, y + 10], fill="#7d7a70", outline=INK)
            d.line([(x + 1, y + 1), (x + 9, y + 1)], fill=detail)
            d.ellipse([x + 3, y + 3, x + 7, y + 7], fill=mid, outline=INK)
            d.line([(x + 4, y + 6), (x + 6, y + 4)], fill=light)
    else:  # concreto com placas de aço
        for x, y in corners:
            cx, cy = (x, y)
            d.rectangle([cx, cy, cx + 10, cy + 10], fill=dark, outline=INK)
            d.rectangle([cx + 2, cy + 2, cx + 8, cy + 8], fill=mid)
            d.rectangle([cx + 4, cy + 4, cx + 6, cy + 6], fill=color)
    return img


def ground(f):
    base, shade = THEMES[f][:2]
    img = Image.new("RGB", (32, 32), base)
    d = ImageDraw.Draw(img)
    if f == "xerifes":  # tábuas
        for y in range(0, 32, 8):
            d.line([(0, y), (31, y)], fill=shade)
        for y, x in ((0, 9), (8, 25), (16, 14), (24, 3)):
            d.line([(x, y), (x, y + 7)], fill=shade)
    elif f == "sucateiros":  # chapa ondulada
        for x in range(0, 32, 4):
            d.line([(x, 0), (x, 31)], fill=shade)
    elif f == "aguadeiros":  # blocos
        for y in range(0, 32, 16):
            d.line([(0, y), (31, y)], fill=shade)
            d.line([(8 if y else 24, y), (8 if y else 24, y + 15)], fill=shade)
    elif f == "legiao":  # placas de concreto
        d.rectangle([0, 0, 31, 31], outline=shade)
    if f in ("nomades", "legiao"):
        for y in range(32):
            for x in range(32):
                if rnd(x, y, 8) > 0.88:
                    img.putpixel((x, y), Image.new("RGB", (1, 1), shade).getpixel((0, 0)))
    return img


def strip(f):
    light, mid, dark, detail, color, deep = THEMES[f][2:]
    img = Image.new("RGBA", (32, 12))
    d = ImageDraw.Draw(img)
    if f == "nomades":  # toldo listrado
        for i, x in enumerate(range(0, 32, 8)):
            c, s = (("#b5402c", "#7e2a1f") if i % 2 else (detail, "#c9a870"))
            d.rectangle([x, 0, x + 7, 8], fill=c)
            d.rectangle([x + 1, 9, x + 6, 10], fill=c)
            d.line([(x, 0), (x + 7, 0)], fill=s)
            d.line([(x, 8), (x + 1, 10), (x + 6, 10), (x + 7, 8)], fill=s)
    elif f == "aguadeiros":  # azulejos em onda
        d.rectangle([0, 0, 31, 11], fill=deep)
        for x in range(32):
            y = round(5.5 + 2.5 * math.sin(x / 16 * 2 * math.pi))
            d.line([(x, y), (x, y + 1)], fill=detail)
            d.line([(x, y + 2), (x, 11)], fill=color)
        d.line([(0, 0), (31, 0)], fill=light)
        d.line([(0, 11), (31, 11)], fill=light)
    elif f == "xerifes":  # faixa azul com estrelas
        d.rectangle([0, 0, 31, 11], fill=deep)
        d.line([(0, 1), (31, 1)], fill=light)
        d.line([(0, 10), (31, 10)], fill=light)
        for x in (7, 23):
            d.line([(x, 3), (x, 8)], fill=detail)
            d.line([(x - 3, 5), (x + 3, 5)], fill=detail)
            d.point([(x - 1, 4), (x + 1, 4), (x - 1, 6), (x + 1, 6), (x - 2, 8), (x + 2, 8), (x - 1, 7), (x + 1, 7)], fill=detail)
    elif f == "sucateiros":  # faixa de perigo
        for y in range(12):
            for x in range(32):
                worn = rnd(x, y, 6) > 0.9
                c = "#8f4a28" if worn else "#e0b43a" if (x + y) % 16 < 8 else "#26241e"
                d.point((x, y), fill=c)
    else:  # estandarte vermelho
        d.rectangle([0, 0, 31, 8], fill=deep)
        d.rectangle([0, 2, 31, 5], fill=color)
        for x in range(0, 32, 8):
            d.polygon([(x, 8), (x + 7, 8), (x + 4, 11), (x + 3, 11)], fill=deep)
    return img


def emblem(f):
    light, mid, dark, detail, color, deep = THEMES[f][2:]
    img = Image.new("RGBA", (28, 28))
    d = ImageDraw.Draw(img)
    d.ellipse([0, 0, 27, 27], fill=INK)
    d.ellipse([1, 1, 26, 26], fill=mid)
    d.arc([1, 1, 26, 26], 160, 300, fill=light)
    d.arc([1, 1, 26, 26], -20, 120, fill=dark)
    d.ellipse([4, 4, 23, 23], fill=deep, outline=INK)
    c = 13.5
    if f == "nomades":  # vento
        for y, x0, x1 in ((10, 7, 17), (14, 7, 20), (18, 9, 16)):
            d.line([(x0, y), (x1, y)], fill=detail, width=2)
        d.arc([14, 6, 19, 11], 200, 90, fill=detail)
        d.arc([13, 17, 18, 22], 270, 120, fill=detail)
    elif f == "aguadeiros":  # gota
        d.polygon([(13, 6), (14, 6), (19, 15), (8, 15)], fill=color)
        d.ellipse([8, 11, 19, 21], fill=color)
        d.arc([10, 12, 17, 19], 100, 190, fill=detail)
    elif f == "xerifes":  # estrela
        pts = []
        for i in range(10):
            r = 9 if i % 2 == 0 else 3.8
            a = -math.pi / 2 + i * math.pi / 5
            pts.append((c + r * math.cos(a), c + r * math.sin(a) + 0.6))
        d.polygon(pts, fill=light, outline=INK)
    elif f == "sucateiros":  # engrenagem
        for i in range(8):
            a = i * math.pi / 4
            x, y = c + 7 * math.cos(a), c + 7 * math.sin(a)
            d.rectangle([round(x - 1.4), round(y - 1.4), round(x + 1.4), round(y + 1.4)], fill=detail)
        d.ellipse([7, 7, 20, 20], fill=detail)
        d.ellipse([11, 11, 16, 16], fill=deep, outline=INK)
    else:  # escudo com divisas
        d.polygon([(8, 7), (19, 7), (19, 15), (14, 21), (13, 21), (8, 15)], fill=detail)
        for y in (9, 13):
            d.line([(9, y + 3), (13, y), (14, y), (18, y + 3)], fill=color, width=2)
    return img


ICONS = {
    "mercado": """
.....######.....
....#......#....
...#........#...
...#........#...
.##############.
.##############.
..############..
..##.##..##.##..
..##.##..##.##..
..##.##..##.##..
..##.##..##.##..
..############..
...##########...
""",
    "estatisticas": """
............###.
............###.
............###.
.......###..###.
.......###..###.
.......###..###.
..###..###..###.
..###..###..###.
..###..###..###.
..###..###..###.
................
.##############.
.##############.
""",
    "contratar": """
.....####.......
....######......
....######......
....######...#..
.....####....#..
...........#####
...######....#..
..########...#..
.##########.....
.##########.....
.##########.....
.##########.....
.##########.....
""",
    "industrias": """
.###............
.###............
.###............
.###...#....#...
.###..##...##...
.###.###..###...
.##############.
.##############.
.##.##.##.##.##.
.##.##.##.##.##.
.##############.
.##############.
.##############.
""",
    "caravana": """
.......##.......
......####......
.....######.....
.....##..##.....
....##....##....
...###....###...
...##..##..##...
..###..##..###..
..##..####..##..
.###..####..###.
.##...####...##.
################
################
""",
    "partir": """
.........#......
.........##.....
.#########.##...
.############...
.#############..
.############...
.#########.##...
.........##.....
.........#......
................
.##.##.##.##.##.
................
................
""",
}


def cargo_icon():
    """Caixote com sacos, nos voxels do acampamento."""
    spec = importlib.util.spec_from_file_location("acampamento", os.path.join(os.path.dirname(os.path.abspath(__file__)), "09_acampamento.py"))
    iso = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(iso)
    made = {}
    iso.save = made.__setitem__
    m = iso.Model()
    m.crate(-7, -7, 0, 14, 14, 13)
    m.ell(-2, -2, 15, 5, 5, 4, "lona")
    m.ell(-2, -2, 19, 2, 2, 2, "lona")
    iso.render("carga", m)
    img = made["carga"].crop(made["carga"].getbbox())
    out = Image.new("RGBA", (32, 32))
    out.paste(img, ((32 - img.width) // 2, 32 - img.height))
    return out


def icon(art):
    img = Image.new("RGBA", (16, 16))
    rows = art.strip().split("\n")
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch == "#":
                img.putpixel((x, y + 1), (255, 255, 255, 255))
    return img


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for f in THEMES:
        for name, draw in (("moldura", frame), ("fundo", ground), ("faixa", strip), ("emblema", emblem)):
            draw(f).save(os.path.join(OUT, f"{f}-{name}.png"))
    for name, art in ICONS.items():
        icon(art).save(os.path.join(OUT, f"icone-{name}.png"))
    cargo_icon().save(os.path.join(OUT, "carga.png"))
    print("ok")
