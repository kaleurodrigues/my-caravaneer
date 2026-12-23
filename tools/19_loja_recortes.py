"""Recorta as folhas da loja (assets/loja) nas peças de public/sprites/loja.

Cada peça sai do lugar que o molde pediu (18_loja_pixellab.py), com folga, aparada no que não é transparente.
"""
import importlib.util
import os
from PIL import Image

HERE = os.path.dirname(__file__)
SRC = os.path.join(HERE, '..', 'assets', 'loja')
OUT = os.path.join(HERE, '..', 'public', 'sprites', 'loja')
os.makedirs(OUT, exist_ok=True)
spec = importlib.util.spec_from_file_location('loja', os.path.join(HERE, '18_loja_pixellab.py'))
loja = importlib.util.module_from_spec(spec)
spec.loader.exec_module(loja)


def cut(sheet, name, x, y, w, h, pad=7):
    im = Image.open(os.path.join(SRC, sheet)).convert('RGBA')
    part = im.crop((max(0, x - pad), max(0, y - pad), min(im.width, x + w + pad), min(im.height, y + h + pad)))
    part = part.crop(part.split()[3].point(lambda a: 255 if a > 40 else 0).getbbox())
    part.save(os.path.join(OUT, name + '.png'))
    print(name, part.size)


for p in loja.PIECES:
    if p['kind'] == 'circle':
        cut('pecas-1.png', p['id'], p['x'] - p['r'], p['y'] - p['r'], 2 * p['r'], 2 * p['r'], 4)
    else:
        cut('pecas-1.png', p['id'], p['x'], p['y'], p['w'], p['h'], 3)


def islands(im):
    """Caixas das manchas não transparentes, em ordem de leitura."""
    a = im.split()[3].load()
    seen, out = set(), []
    for y0 in range(im.height):
        for x0 in range(im.width):
            if a[x0, y0] <= 40 or (x0, y0) in seen:
                continue
            todo, box = [(x0, y0)], [x0, y0, x0, y0]
            seen.add((x0, y0))
            while todo:
                x, y = todo.pop()
                box = [min(box[0], x), min(box[1], y), max(box[2], x), max(box[3], y)]
                for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= q[0] < im.width and 0 <= q[1] < im.height and q not in seen and a[q] > 40:
                        seen.add(q)
                        todo.append(q)
            if (box[2] - box[0]) * (box[3] - box[1]) > 1500:
                out.append(box)
    return sorted(out, key=lambda b: (b[1] // 60, b[0]))


sheet = Image.open(os.path.join(SRC, 'filtros-1.png')).convert('RGBA')
found = islands(sheet)
assert len(found) == len(loja.FILTERS), found
for (id, _), b in zip(loja.FILTERS, found):
    sheet.crop((b[0], b[1], b[2] + 1, b[3] + 1)).save(os.path.join(OUT, 'filtro-' + id + '.png'))
    print('filtro-' + id, b[2] - b[0] + 1, b[3] - b[1] + 1)


def pictogram(button):
    """Só o símbolo claro de um botão: o fundo escuro some, os vãos escuros de dentro ficam, e ganha contorno."""
    w, h = button.size
    im = button.crop((8, 8, w - 8, h - 8))
    w, h = im.size
    px = im.load()
    light = [[sum(px[x, y][:3]) > 380 and px[x, y][3] > 40 for x in range(w)] for y in range(h)]
    outside = [[False] * w for _ in range(h)]
    todo = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    while todo:
        x, y = todo.pop()
        if 0 <= x < w and 0 <= y < h and not outside[y][x] and not light[y][x]:
            outside[y][x] = True
            todo += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    o = out.load()
    for y in range(h):
        for x in range(w):
            if light[y][x]:
                o[x, y] = px[x, y][:3] + (255,)
            elif not outside[y][x]:
                o[x, y] = (38, 32, 28, 255)
            elif any(0 <= x + dx < w and 0 <= y + dy < h and light[y + dy][x + dx] for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                o[x, y] = (20, 16, 14, 255)
    return out.crop(out.getbbox())


sheet = Image.open(os.path.join(SRC, 'hud-1.png')).convert('RGBA')
found = islands(sheet)
assert len(found) == len(loja.HUD), found
for (id, _), b in zip(loja.HUD, found):
    button = sheet.crop((b[0], b[1], b[2] + 1, b[3] + 1))
    if id == 'carroca':
        button.save(os.path.join(OUT, 'filtro-carrocas.png'))
    else:
        # Todos no mesmo quadro, para o largo (olho) e o estreito (cifrão) ficarem na mesma proporção na tela.
        cut_out = pictogram(button)
        icon = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
        icon.paste(cut_out, ((48 - cut_out.width) // 2, (48 - cut_out.height) // 2))
        icon.save(os.path.join(OUT, '..', 'hud', id + '.png'))
        print(id, icon.size)

sheet = Image.open(os.path.join(SRC, 'faixas-1.png')).convert('RGBA')
found = sorted(islands(sheet), key=lambda b: b[1])
assert len(found) == len(loja.BANDS), found
for (id, _), b in zip(loja.BANDS, found):
    sheet.crop((b[0], b[1], b[2] + 1, b[3] + 1)).save(os.path.join(OUT, '..', 'menu-cidade', id + '-faixa.png'))
    print('faixa', id, b[2] - b[0] + 1, b[3] - b[1] + 1)
