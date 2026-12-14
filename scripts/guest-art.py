# 招待客の生成画像(白い仮面・白い手袋)から、仮面4色×手袋2色の組み合わせを作る。
# 使い方: 下の M にアップロード画像の場所を書き、out/ に出力したものを client/public/assets/img へ置く。
import numpy as np, sys, json
from PIL import Image
from collections import deque
U='/mnt/user-data/uploads/hearth/'
M={'countess':'2d0946d1-11ce-4c39-9bbd-e67b80ff19d2','lady':'9151bad4-9d64-4756-8966-7b320a228b7c','bandmaster':'5a172d83-315b-4416-a372-74198947a27c','fortune':'643967fa-fa45-49f8-b107-700751676ead','baron':'fe522155-a955-4898-885a-1a1387fc0168','gardener':'55bd25e1-3f64-4b87-982c-82d105406328','collector':'90d4737d-149d-4123-a560-68362a2576ce','twin-brother':'3e1ab42e-5ff2-4537-b712-79871f98bb70','poet':'e070a21f-b310-4600-a3e6-e01367c42f6e','twin-sister':'b606a1f6-ba76-42a1-bf4c-304bfd170812','dealer':'58317b0e-4c26-41c7-9546-fa3d6cc7841f','admiral':'60593dee-d944-4c6d-8f38-1491e465150a'}
MASKS={'red':(214,48,74),'blue':(58,123,213),'gold':(224,178,60),'green':(63,174,106)}
W,H=320,480
def comps(b):
    h,w=b.shape; lab=-np.ones((h,w),int); out=[]
    for y in range(h):
        for x in range(w):
            if b[y,x] and lab[y,x]<0:
                q=deque([(y,x)]); lab[y,x]=len(out); pts=[]
                while q:
                    cy,cx=q.popleft(); pts.append((cy,cx))
                    for dy in(-1,0,1):
                        for dx in(-1,0,1):
                            ny,nx=cy+dy,cx+dx
                            if 0<=ny<h and 0<=nx<w and b[ny,nx] and lab[ny,nx]<0: lab[ny,nx]=len(out); q.append((ny,nx))
                out.append(np.array(pts))
    return lab,out
info={}
for key,i in M.items():
    im=Image.open(f'{U}{i}/{i}.png').convert('RGBA')
    bb=im.getchannel('A').point(lambda a:255 if a>60 else 0).getbbox()
    im=im.crop(bb)
    # 縦横比を保って W x H に収め、下揃え
    s=min(W/im.width,H/im.height); im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
    can=Image.new('RGBA',(W,H),(0,0,0,0)); can.paste(im,((W-im.width)//2,H-im.height)); im=can
    a=np.asarray(im).astype(float); rgb=a[...,:3]; al=a[...,3]
    mx=rgb.max(-1); mn=rgb.min(-1)
    white=(al>60)&(mn>170)&(mx-mn<45)
    loose=(al>30)&(mn>80)&(mx-mn<70)
    lab,cs=comps(white)
    op=np.argwhere(al>60); top,bot=op[:,0].min(),op[:,0].max()
    headEnd=top+(bot-top)*0.3
    best=None;bs=-1
    for k,p in enumerate(cs):
        if len(p)<15: continue
        cy,cx=p.mean(0); hh=np.ptp(p[:,0])+1; ww=np.ptp(p[:,1])+1
        if cy>headEnd: continue
        sc=len(p)*(2 if ww>hh*1.4 else 0.3)/(1+(abs(cx-W/2)/25)**2)
        if sc>bs: bs=sc;best=k
    mask=np.zeros_like(white)
    if best is not None: mask=lab==best
    # 縁のにじみを含める(2px広げてゆるい条件)
    def grow(m):
        g=m.copy()
        for _ in range(2):
            n=g.copy(); n[1:]|=g[:-1]; n[:-1]|=g[1:]; n[:,1:]|=g[:,:-1]; n[:,:-1]|=g[:,1:]; g=n
        return g&loose
    maskR=grow(mask); gloveR=grow(white&~mask)&~maskR
    ys,xs=np.nonzero(mask); info[key]={'mask':[int(xs.mean()),int(ys.mean())] if len(xs) else None}
    lum=(rgb.mean(-1)/255.0)[...,None]
    for mname,col in MASKS.items():
        for gname in ('white','black'):
            o=a.copy()
            o[maskR,:3]=(np.array(col)*np.clip(lum[maskR]*1.05,0,1))
            if gname=='black': o[gloveR,:3]=np.array([62,56,84])*lum[gloveR]+8
            Image.fromarray(o.clip(0,255).astype('uint8'),'RGBA').save(f'out/guest-{key}-{mname}-{gname}.webp','WEBP',quality=82,method=4)
print(json.dumps(info))
