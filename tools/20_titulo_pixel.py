"""Letreiro do menu inicial em pixel art: o nome do jogo em chapa clara comida de ferrugem.

Desenha o texto pequeno, sem suavizar, e pinta ponto a ponto. A tela amplia sem borrar.
Uso: python3 tools/20_titulo_pixel.py
"""
import random
from PIL import Image, ImageDraw, ImageFont

TEXT = 'CARAVANEER 3'
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'
OUT = 'public/sprites/menu/titulo.png'
INK = (20, 12, 8, 255)
TOP, MID, LOW = (244, 232, 204), (226, 196, 140), (188, 140, 84)
RUST = [(168, 84, 40), (136, 60, 28), (98, 44, 22)]

font = ImageFont.truetype(FONT, 22)
x = 3
mask = Image.new('1', (400, 40), 0)
draw = ImageDraw.Draw(mask)
draw.fontmode = '1'
for ch in TEXT:
    draw.text((x, 2), ch, font=font, fill=1)
    x += int(draw.textlength(ch, font=font)) + 2
box = mask.getbbox()
mask = mask.crop((box[0] - 2, box[1] - 2, box[2] + 3, box[3] + 4))
w, h = mask.size
m = mask.load()
on = lambda i, j: 0 <= i < w and 0 <= j < h and m[i, j]
top = min(j for j in range(h) for i in range(w) if m[i, j])
bottom = max(j for j in range(h) for i in range(w) if m[i, j])

rnd = random.Random(80)
img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
px = img.load()
# Manchas de ferrugem: sobem de baixo e nascem em alguns pontos soltos.
seeds = [(rnd.randrange(w), rnd.randrange(top, bottom + 1), rnd.uniform(1.5, 4)) for _ in range(26)]
for j in range(h):
    for i in range(w):
        if not m[i, j]:
            continue
        t = (j - top) / max(1, bottom - top)
        c = TOP if t < 0.3 else MID if t < 0.72 else LOW
        if not on(i, j - 1):
            c = (255, 246, 224)
        rust = max(0.0, t - 0.55) * 1.3 + max((1 - ((i - sx) ** 2 + (j - sy) ** 2) ** 0.5 / r for sx, sy, r in seeds), default=0) * 0.9
        rust += rnd.uniform(-0.25, 0.25)
        if rust > 0.95:
            c = RUST[2]
        elif rust > 0.7:
            c = RUST[1]
        elif rust > 0.5:
            c = RUST[0]
        px[i, j] = (*c, 255)
# Contorno escuro e sombra dura para baixo.
for j in range(h):
    for i in range(w):
        if m[i, j]:
            continue
        if any(on(i + a, j + b) for a in (-1, 0, 1) for b in (-1, 0, 1)) or on(i, j - 2) or on(i - 1, j - 2):
            px[i, j] = INK
img.save(OUT)
print(OUT, img.size)
