"""Cut the cabin renders into layers for the page: wall (with the window cut out, shade down and shade up), reveal and shade.

Usage: python cut-cabin.py RENDER_PREFIX public/media   (needs Pillow)
Prints the position of each layer for .reveal and .shade in style.css."""
import math, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
A,B,N=.1176,.168,2.75; src,dst=sys.argv[1],sys.argv[2]
def outline(o,n=1440):
    p=[]
    for i in range(n):
        t=2*math.pi*i/n; c,s=math.cos(t),math.sin(t); x,y=A*math.copysign(abs(c)**(2/N),c),B*math.copysign(abs(s)**(2/N),s)
        gx,gy=abs(x/A)**(N-1)/A*math.copysign(1,x),abs(y/B)**(N-1)/B*math.copysign(1,y); g=math.hypot(gx,gy) or 1; p.append((x+gx/g*o,y+gy/g*o))
    return p
op=Image.open(f'{src}_open.png').convert('RGBA'); W,H=op.size; ppm=H/(2*B*2.6)
def px(o,z,k=1): f=ppm*(1.15+.06)/(1.15-z); return [((W/2+x*f)*k,(H/2-y*f)*k) for x,y in outline(o)]
m=Image.new('L',(W*2,H*2),255); ImageDraw.Draw(m).polygon(px(.0128,-.0195,2),fill=0); m=m.resize((W,H),Image.LANCZOS)
def holed(im): r,g,b,a=im.split(); return Image.merge('RGBA',(r,g,b,ImageChops.multiply(a,m)))
def save(im,n,q=86):
    im.save(f'{dst}/cabin-{n}.webp',quality=q,method=6,alpha_quality=95); im.resize((im.width//2,im.height//2),Image.LANCZOS).save(f'{dst}/cabin-{n}-s.webp',quality=q-2,method=6,alpha_quality=92)
b=px(.0165,-.0195); xs=[p[0] for p in b]; ys=[p[1] for p in b]; box=[int(min(xs))//2*2,int(min(ys))//2*2,int(max(xs))//2*2+2,int(max(ys))//2*2+2]
css=lambda b: f'left:{b[0]/W*100:.3f}%; top:{b[1]/H*100:.3f}%; width:{(b[2]-b[0])/W*100:.3f}%; height:{(b[3]-b[1])/H*100:.3f}%'
save(holed(op),'open'); save(op.crop(box),'reveal'); print('reveal',css(box))
if len(sys.argv)>3: sys.exit()
save(holed(Image.open(f'{src}_closed.png').convert('RGBA')),'shut'); sh=Image.open(f'{src}_shade.png').convert('RGBA'); sb=[box[0],box[1],box[2],min(box[3],sh.getbbox()[3]//2*2+2)]; save(sh.crop(sb),'shade'); print('shade',css(sb))
