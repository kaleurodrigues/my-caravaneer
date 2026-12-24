"""Ícones da barra de informações e do menu da cidade: objetos velhos de lona, latão e aço, em 16 x 16 pontos, mostrados 2x
(o mesmo tamanho de ponto das chapas). Cada letra é uma cor da paleta.
Uso: python3 tools/26_icones_barra.py
"""
from PIL import Image

PAL = {
    'k': (18, 11, 8),
    '1': (50, 44, 41), '2': (82, 74, 67), '3': (126, 115, 101), '4': (178, 164, 140),      # aço
    'a': (78, 46, 31), 'b': (120, 74, 45), 'c': (166, 110, 60), 'd': (208, 156, 84), 'e': (240, 206, 130),  # latão
    'm': (92, 73, 52), 'n': (138, 113, 80), 'o': (180, 153, 110), 'p': (216, 192, 148),    # lona
    'r': (98, 36, 27), 'R': (146, 54, 38), 'S': (184, 82, 56),                             # vermelho gasto
    'g': (56, 57, 37), 'G': (86, 88, 54), 'H': (124, 125, 78),                             # verde militar
    'W': (228, 214, 180),
    'q': (138, 92, 62), 'Q': (188, 134, 92),                                               # pele
}
ICONS = {
    'relogio': """
......kkkk......
.....kdddck.....
......kdck......
....kkkkkkkk....
...kedddddcck...
..kedWWkWWpcbk..
.kedWWWkWWWpcbk.
.kdWWWWkWWWWpbk.
.kdWkWWkWWWkpbk.
.kdWWWWkkkWWpbk.
.kdpWWWWWWWppbk.
.kcdpWWWWWppcbk.
..kcdpWkWppcbk..
...kccccccbbk...
....kkkkkkkk....""",
    'dinheiro': """
.......kk.......
......kedk......
...kkkkedkkkk...
..keeeeeddddck..
.keedkkedkkddck.
.kedk.kedk.kkk..
.keedkkedkkkk...
..kedddeddddck..
...kkkkedkkddck.
..kkk.kedk.kdck.
.keddkkedkkddck.
..kddddddcccck..
...kkkkdckkkk...
......kdck......
.......kk.......""",
    'agua': """
....kkkk....
....k43k....
....k32kkk..
...kkkkkkbk.
..kppooonkbk
.kppooooonkk
kppoooooonnk
kpooooooonnk
kbbbbkkbbbak
kpooookooonk
kpoooooonnnk
knooooonnnmk
knnooonnnmmk
.knnnnnmmmk.
..kkkkkkkk..""",
    'comida': """
...kkk..kkk..
..kpoonkoonk.
...kpoooonk..
....kcbbak...
...kppoonnk..
..kppooonnnk.
.kppoooooonnk
.kpooooooonnk
kppooooooonnmk
kpoooonoooonmk
kpooooonooonmk
knooooooonnmmk
knnooooonnmmmk
.knnnnnnnmmmk.
..kkkkkkkkkk..""",
    'feno': """
...kkkkkkkkkkkk.
..keedbeeedbeckk
.keedbeedebedcbk
keeebeeeebeedcbk
kkkkkkkkkkkkkcbk
kdeddaeddeadcbbk
kddcdadcddacdkbk
kedddaddedadckbk
kdcddacddcacdkak
kddedadddeadckk.
kcdccadccdaccbk.
kccdcaccdcacckk.
kkkkkkkkkkkkkk..""",
    'remedio': """
.....kkkkkk.....
....k433332k....
....k3kkkk2k....
.kkkkkkkkkkkkkk.
kSSSSSSSSSSSSRRk
kSRRRRRWWRRRRRrk
kSRRRRRWWRRRRRrk
kSRRRWWWWWWRRRrk
kSRRRWWWWWWRRRrk
kSRRRRRWWRRRRRrk
kSRRRRRWWRRRRRrk
kRRRRRRRRRRRRrrk
kRrrrrrrrrrrrrrk
.kkkkkkkkkkkkkk.""",
    'combustivel': """
.kkk..kkkkkk..
k43k.kHHGGGgk.
k32kkHkkkkGGk.
.kkkHHkkkkGGgk
.kHHHGGGGGGGgk
.kHGGGGGGGGGgk
.kHGkGGGGGkGgk
.kHGGkGGGkGGgk
.kHGGGkkkGGGgk
.kHGGGkGkGGGgk
.kHGGGkkkGGGgk
.kHGGkGGGkGGgk
.kHGkGGGGGkGbk
.kGGGGGGGGgbak
.kGggggggggaak
..kkkkkkkkkkk.""",
    'eletricidade': """
..kkkk....kkkk..
..k43k....kdck..
.kkkkkkkkkkkkkk.
k43333333333322k
k32222222222211k
kkkkkkkkkkkkkkkk
k32222222e22211k
k3222222ed22211k
k322222eed22211k
k32222eeeedd211k
k3222222ed22211k
k322222ed222211k
k322222d2222b11k
k2111111111baa1k
.kkkkkkkkkkkkkk.""",
    # Menu da cidade.
    'estatisticas': """
...........kkkk.
..........kedcck
..........kdccbk
......kkkkkdccbk
.....k433kkdccbk
.....k322kkdcabk
.....k322kkdccbk
.kkkkk322kkdccbk
kSRRrk32akkdccbk
kRRRrk322kkdcbbk
kRRarka22kkdccbk
kRRRrk321kkaccbk
kRrrrk211kkbbbak
kkkkkkkkkkkkkkkk
k44333332222211k
kkkkkkkkkkkkkkkk""",
    'contratar': """
....kkkkk.......
...kpooonk......
..kkbbbbakk.....
.kpooooonnmk....
..kkQQQQqkk.....
...kQkQkqk..kk..
...kQQQQqk.kdbk.
...kRSRRrk.kdbk.
..kkRRRrkkkkdbkk
.knokRrkonkeeddk
kpoookkoonkdccbk
kpoooooonnkkdbkk
knooooonnmkkdbk.
knobbbbbamk.kk..
knnnnnnnmmk.....
kkkkkkkkkkk.....""",
    'industrias': """
.kkkk...........
.k43k..kkkk.....
.kSRk..k43k.....
.k32k..kSRk.....
.k32k..k32k.....
.k32k..k32k.....
.k32k.kk32k.kkk.
.k32kkdk32kkdck.
.k32kddk32kddckk
kddddddddddddcck
kckkcckkcckkccbk
kceecceecceeccbk
kccccccccccccbbk
kbbabbbbbbbkkbak
kbbbbbbbabbkkbak
kkkkkkkkkkkkkkkk""",
    'caravana': """
......k..k......
......kbbk......
.......kk.......
......kpnk......
.....kpoonk.....
.....kpoonk.....
....kpokknnk....
....kpokknnk....
...kpok11knnk...
...kpok11knnk...
..kpook11knnmk..
..kpok1111knmk..
.kpook1111knnmk.
kkoonk1111knnmkk
kakkkkkkkkkkkkak
.k............k.""",
    'partir': """
.kkkkkkkkkkkk...
kedddddddddddk..
kdcccbccccccbcck
kdckkkkkkkkcccbk
kcccccccbcccbak.
kcbbbbbbbbbbak..
.kkkkkkkkkkkk...
......k43k......
......k32k......
......k32k......
......k32k......
......k3ak......
......k32k......
....kkk32kkk....
...kcbbbbbbak...
...kkkkkkkkkk...
""",
}
for name, art in ICONS.items():
    rows = art.strip('\n').split('\n')
    w, h = max(map(len, rows)), len(rows)
    assert w <= 16 and h <= 16, (name, w, h)
    img = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                img.putpixel((x + (16 - w) // 2, y + (16 - h) // 2), (*PAL[ch], 255))
    folder = 'hud/barra' if list(ICONS).index(name) < 8 else 'menu-cidade/opcao'
    img.save(f'public/sprites/{folder}-{name}.png')
