"""Separa o desenho dos filtros da loja (claro) da plaquinha escura em que ele veio pintado,
para o botão usar a chapa de tools/23_chapa_botoes.py. Gera icone-<id>.png a partir de filtro-<id>.png.
Uso: python3 tools/24_icones_filtro.py
"""
import glob
from PIL import Image

MARGIN = 9
for path in sorted(glob.glob('public/sprites/loja/filtro-*.png')):
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    im = im.crop((MARGIN, MARGIN, w - MARGIN, h - MARGIN))
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            v = (r + g + b) / 3
            # Transição curta entre o fundo (escuro) e o traço (claro), para a beirada não serrilhar.
            px[x, y] = (r, g, b, int(a * max(0, min(1, (v - 62) / 40))))
    im.save(path.replace('filtro-', 'icone-'))
