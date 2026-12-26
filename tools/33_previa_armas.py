"""Prévia do teste de armas presas à mão: junta corpo, roupa e arma, sem gastar nada. Rodar na raiz do projeto.

O corpo e a roupa são animados pelo PixelLab; aqui só se acha a mão em cada quadro e se põe a arma nela.
Precisa do equipamento exportado (04_spritesheets.py baixa em assets/personagens/masculino/equipamento/extraido).
Uso: python3 tools/33_previa_armas.py    -> assets/armas/previews
"""
import glob
import importlib
import os
import sys

sys.path.insert(0, 'tools')
OUT = 'assets/armas/previews'
from PIL import Image
m=importlib.import_module('32_moldes_armas')
B='assets/armas/poses/masculino/longa/'
HAND={'south':(34,54),'south-east':(48,56),'east':(60,55),'north-east':(68,48),'north':(63,45)}
D=list(m.CARRY)
def track(ref,f,h,r=4,w=5):
    a,b=ref.load(),f.load();best=None
    for dx in range(-w,w+1):
        for dy in range(-2,3):
            e=abs(dx)+abs(dy)
            for y in range(-r,r+1):
                for x in range(-r,r+1):
                    p,q=a[h[0]+x,h[1]+y],b[h[0]+x+dx,h[1]+y+dy]
                    e+=abs(p[3]-q[3])+(sum(abs(p[i]-q[i]) for i in range(3)) if p[3] and q[3] else 0)
            if best is None or e<best[0]: best=(e,dx,dy)
    return h[0]+best[1],h[1]+best[2]
def hands(anim,d):
    ref=Image.open(B+d+'.png').convert('RGBA')
    fs=[Image.open(f'{B}{anim}/{d}/{i}.png').convert('RGBA') for i in range(8)]
    return fs,[track(ref,f,HAND[d]) for f in fs]
from PIL import ImageDraw,ImageFont
X='assets/personagens/masculino/equipamento/extraido/'
sh=Image.open('assets/armas/moldes/folha-1.png').convert('RGBA');p=sh.load()
for y in range(1,511):
    for x in range(1,511):
        if p[x,y][3] and min(p[x,y][:3])>200: p[x,y]=(44,44,48,255)
        elif 0<p[x,y][3]<255: p[x,y]=p[x,y][:3]+((255,) if p[x,y][3]>127 else (0,))
ids=list(m.GUNS)
def frames(a,d):
    ls=[glob.glob(X+q+f'/animations/{a}-longa-*/{d}')[0] for q in('bare','items/bottoms-calca*'.replace('*','-inicial-a91b54a1'),'items/top-camisa-inicial-df2fa2f2','items/hair-cabelo-curto-ee1509c1')]
    out=[]
    for i in range(8):
        f=Image.new('RGBA',(120,120))
        for l in ls:
            im=Image.open(f'{l}/frame_{i:03}.png').convert('RGBA');f.alpha_composite(im,((120-im.width)//2,(120-im.height)//2))
        out.append(f)
    return out
memo={}
def shot(a,d,i,id):
    if (a,d) not in memo: memo[a,d]=(frames(a,d),hands(a,d)[1])
    fs,hs=memo[a,d];ang=(m.AIM if a=='atirando' else m.CARRY)[d];f=fs[i]
    x,y=m.cell(ids.index(id),m.ANGLES.index(ang));g=sh.crop((x,y,x+56,y+56))
    gx,gy=m.project(id,ang)(m.GUNS[id][1]+1,8);hx,hy=hs[i][0]+10,hs[i][1]+10
    lay=Image.new('RGBA',f.size);lay.paste(g,(round(hx-28-gx),round(hy-28-gy)));o=Image.new('RGBA',f.size)
    if d=='north': o.alpha_composite(lay);o.alpha_composite(f)
    else:
        o.alpha_composite(f);o.alpha_composite(lay);o.alpha_composite(f.crop((hx-3,hy-3,hx+3,hy+3)),(hx-3,hy-3))
    return o
if __name__=='__main__':
    font=ImageFont.truetype('src/ui/fonts/Jersey10.ttf',26)
    NAMES=['AKM','M16','FN FAL','Mosin','Uzi','P90','MG 42','Cano serrado']
    print(frames('parado','south')[0].getbbox())
    def page(a,i):
        o=Image.new('RGBA',(8*104,5*78),(200,165,115,255))
        for r,d in enumerate(D):
            for c,id in enumerate(ids): o.alpha_composite(shot(a,d,i,id).crop((8,22,112,100)),(c*104,r*78))
        o=o.resize((o.width*2,o.height*2),0);b=Image.new('RGBA',(o.width,o.height+34),(38,33,29,255));b.paste(o,(0,34));w=ImageDraw.Draw(b)
        for c,n in enumerate(NAMES): w.text((c*208+104,4),n,font=font,fill=(233,196,120),anchor='ma')
        w.text((8,b.height-30),{'parado':'Parado','andando':'Andando','atirando':'Atirando'}[a],font=font,fill=(60,30,15))
        return b
    os.makedirs(OUT,exist_ok=True);page('parado',0).save(OUT+'/parado.png');page('atirando',0).save(OUT+'/atirando.png')
    seq=[('parado',i) for i in range(8)]+[('andando',i%8) for i in range(16)]+[('atirando',i%8) for i in range(16)]
    ps=[page(*q).convert('RGB').quantize(128) for q in seq]
    ps[0].save(OUT+'/armas-no-boneco.gif',save_all=True,append_images=ps[1:],duration=[140]*8+[100]*16+[70]*16,loop=0)
