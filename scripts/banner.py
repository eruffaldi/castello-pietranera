# Banner cupo: scena in scala di grigi disegnata a bassa risoluzione, retino ordinato (Bayer 8x8), palette ridotta.
# Uso: npm i --no-save @fontsource/pirata-one @fontsource/ibm-plex-mono; pip install pillow numpy fonttools brotli; python3 scripts/banner.py
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
W,H,S=640,210,2
B="node_modules/@fontsource/"
def font(p,o,size):
    f=TTFont(B+p);f.flavor=None;f.save(o);return ImageFont.truetype(o,size)
pal=np.array([[11,10,16],[34,27,46],[70,52,78],[120,88,104],[186,150,134],[232,214,184]],float)
yy,xx=np.mgrid[0:H,0:W].astype(float)
mx,my=486,72
d=np.hypot(xx-mx,yy-my)
L=0.06+0.30*np.exp(-(d/130)**2)+0.10*(yy/H)            # cielo e alone
rng=np.random.default_rng(7)
def noise(sx,sy):
    g=rng.random((int(H/sy)+3,int(W/sx)+3))
    return np.array(Image.fromarray((g*255).astype('uint8')).resize((W,H),Image.BICUBIC),float)/255
cl=noise(90,16)*.6+noise(36,9)*.4
moon=d<52
L=np.where(moon,0.93-0.24*np.clip((xx-mx+yy-my)/80,0,1)-0.14*(np.hypot(xx-470,yy-60)<9)-0.12*(np.hypot(xx-504,yy-92)<7),L)
L-=np.clip(cl-.5,0,1)*np.where(moon,.95,.38)            # nubi che tagliano la luna
im=Image.fromarray((np.clip(L,0,1)*255).astype('uint8'));D=ImageDraw.Draw(im)
def poly(p,v):D.polygon(p,fill=int(v*255))
def rect(x,y,w,h,v):D.rectangle([x,y,x+w-1,y+h-1],fill=int(v*255))
# colline e alberi spogli
poly([(0,172),(90,150),(190,166),(300,158),(390,170),(640,160),(640,210),(0,210)],.13)
def tree(x,y,l,a,n):
    x2,y2=x+l*np.cos(a),y+l*np.sin(a);D.line([x,y,x2,y2],fill=8,width=max(1,n-2))
    if n>0:
        for da in (-.55,.42):tree(x2,y2,l*.72,a+da+rng.normal(0,.12),n-1)
tree(374,182,17,-1.5,5);tree(626,180,16,-1.75,5)
# castello
def crenel(x,y,w,v,s=5):
    for i in range(0,w-s+1,2*s):rect(x+i,y-5,s,5,v)
def tower(x,y,w,b,v):rect(x,y,w,b-y,v);rect(x-3,y,w+6,8,v);crenel(x-3,y,w+7,v)
K=.015
tower(464,58,36,180,.05);poly([(459,54),(482,12),(505,54)],K);D.line([482,12,482,3],fill=4);poly([(482,3),(497,6),(482,10)],.05)
tower(408,100,30,180,K);tower(536,92,32,180,K)
poly([(405,96),(423,66),(441,96)],K);rect(438,124,100,60,K);crenel(440,124,100,K)
poly([(536,92),(546,84),(552,95),(568,88),(568,80),(575,80),(575,100),(533,100)],K)  # torre diroccata
poly([(340,184),(400,176),(640,176),(640,210),(330,210)],.05)
A=np.array(im,float)/255
# luce radente sul lato luna
for x,y,w,h in [(497,66,3,58),(435,108,3,70),(533,100,3,76)]:A[y:y+h,x:x+w]+=.16
# nebbia bassa
fog=np.clip((yy-150)/45,0,1)*(noise(70,10)*.6+noise(24,6)*.4)
A+=np.where(yy<196,fog*.42,0)
# fossato con riflesso della luna
w=yy>=190;A=np.where(w,.05+.55*np.exp(-((xx-mx)/26)**2)*(np.sin(yy*1.9+xx*.15)>.1)+.10*noise(40,2),A)
# titolo sul lato sinistro: cielo più scuro
A-=np.clip(1-xx/360,0,1)*.10
bay=np.array([[0]])
for _ in range(3):bay=np.block([[4*bay,4*bay+2],[4*bay+3,4*bay+1]])
T=np.tile((bay+.5)/64,(H//8+1,W//8+1))[:H,:W]
q=np.clip(A,0,1)*(len(pal)-1);i=np.clip(np.floor(q+T),0,len(pal)-1).astype(int)
rgb=pal[i]
# luci calde: finestre, portone, lanterna (retino su un alone arancio)
warm=np.zeros((H,W))
def glow(x,y,r,a):
    global warm;warm=np.maximum(warm,a*np.exp(-(np.hypot(xx-x,yy-y)/r)**2))
glow(482,84,9,.55);glow(488,166,24,.75);glow(585,164,26,.95);glow(423,124,6,.35)
rgb=np.where((warm>T)[...,None],np.array([176,72,34.]),rgb)
rgb=np.where((warm*.62>T)[...,None],np.array([240,150,58.]),rgb)
out=Image.fromarray(rgb.astype('uint8'));D=ImageDraw.Draw(out)
O=(255,190,92);N=(11,10,16)
def win(x,y,w,h):D.rectangle([x,y+2,x+w-1,y+h-1],fill=O);D.rectangle([x+1,y,x+w-2,y+2],fill=O)
win(479,78,7,13);win(421,120,5,9)
D.pieslice([474,150,502,178],180,360,fill=O);D.rectangle([474,164,502,183],fill=O)
for x in range(478,502,5):D.line([x,150,x,183],fill=N,width=2)
for y in (160,170,179):D.line([474,y,502,y],fill=N,width=1)
D.polygon([(474,184),(502,184),(510,209),(466,209)],fill=(48,30,28))
for y in (189,195,202):D.line([468,y,508,y],fill=N)
# spettro: corpo retinato che svanisce verso il basso
gx,gy=603,132;ph=np.zeros((H,W))
for y in range(gy,gy+54):
    t=(y-gy)/54;half=9*np.sqrt(min(1,(y-gy+1)/9)) if y-gy<9 else 9+5*t+1.5*np.sin(y*.5)
    for x in range(int(gx-half),int(gx+half)+1):
        if 0<=x<W:ph[y,x]=1.05-t*1.02-.25*((x-gx)/half>.45)
px=np.array(out);mask=ph>0
px[mask]=N;px[ph>T]=(206,214,206);out=Image.fromarray(px);D=ImageDraw.Draw(out)
D.rectangle([597,141,600,146],fill=N);D.rectangle([605,141,608,146],fill=N);D.rectangle([601,151,604,157],fill=N)
D.line([594,156,586,155],fill=(206,214,206),width=2);D.line([586,155,586,158],fill=N)
D.rectangle([581,158,590,160],fill=N);D.rectangle([582,161,589,170],fill=O);D.rectangle([585,163,586,168],fill=(255,240,200));D.rectangle([581,170,590,172],fill=N)
# corvi
for x,y in [(405,38),(424,50),(560,30)]:D.line([x-5,y-3,x,y,x+5,y-3],fill=N,width=2)
# titolo: lettere a soglia netta, riempite con retino verticale
def titolo(s,x,y,f,c1,c2,sh):
    m=Image.new('L',(W,H));ImageDraw.Draw(m).text((x,y),s,font=f,fill=255);m=np.array(m)>120
    a=np.array(out);ys=np.where(m.any(1))[0];y0,y1=ys[0],ys[-1]
    e=np.zeros_like(m)
    for dy in range(-2,sh+3):
        for dx in range(-2,3):e|=np.roll(np.roll(m,dy,0),dx,1)
    a[e]=N;g=np.clip((yy-y0)/(y1-y0+1),0,1)*.95-.18
    a[m]=c1;a[m&(g>T)]=c2;return Image.fromarray(a),np.where(m.any(0))[0][-1]
F=B
f1=font("pirata-one/files/pirata-one-latin-400-normal.woff2","/tmp/p.ttf",38);f2=ImageFont.truetype("/tmp/p.ttf",88)
out,e1=titolo("Il Castello di",30,26,f1,(232,214,184),(186,150,134),2)
out,e2=titolo("Pietranera",26,54,f2,(232,214,184),(150,44,40),4)
f3=font("ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2","/tmp/m.ttf",14)
m=Image.new('L',(W,H));ImageDraw.Draw(m).text((32,158),"> scendo nella cripta",font=f3,fill=255)
a=np.array(out);mk=np.array(m)>110;a[mk]=(186,150,134);out=Image.fromarray(a);x=np.where(mk.any(0))[0][-1]
ImageDraw.Draw(out).rectangle([x+5,161,x+11,173],fill=O)
print("fine titolo",e1,e2)
out=out.resize((W*S,H*S),Image.NEAREST)
out.quantize(32,dither=Image.Dither.NONE).save("docs/banner.png",optimize=True)
