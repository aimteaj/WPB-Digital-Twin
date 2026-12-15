from prepare import *
from geo.mesh import Writer
from portable.export import pack
from PIL import Image,ImageDraw
from pathlib import Path
import random,math,gzip,json
random.seed(7)
R=13200
l=pickle.load(open('layers','rb'))
dem=np.zeros((768,768))
for f in glob.glob('tiles/12-*'):
 _,x,y=map(int,f.split('/')[1].split('-'));i=(y-1731)*256;j=(x-1135)*256
 dem[i:i+256,j:j+256]=np.asarray(Image.open(f),float)@[256,1,1/256]-32768
def elev(x,z):
 return max(1,min(18,dem[int((z-Z+5*D)*64/D),min(767,int((x-X+8*D)*64/D))]))
atlas=Image.new('RGB',(8192,8192),(139,148,109));draw=ImageDraw.Draw(atlas)
def pix(r):return [(int((x+R)*4096/R),int((z+R)*4096/R)) for x,z in r]
for layer in ['landuse','landcover']:
 for p,g in l[layer]:
  if g.geom_type=='Polygon':draw.polygon(pix(g.exterior.coords),(168,160,147) if p.get('class') in ['industrial','commercial','retail','residential'] else (78,124,78))
w=Writer(Path('data/geo.bin'))
water=s.union_all([g for p,g in l['water'] if g.geom_type=='Polygon'],grid_size=.05)
land=box(-R,Z-5*D,4700,R).difference(water)
for h in parts(s.GeometryCollection(list(s.intersection(land,[box(x,z,x+220,z+220) for x in range(-R,R,220) for z in range(-R,R,220)])))):
 if h.geom_type=='Polygon':w.roof(h.segmentize(55),1,(1,1,1),5)
w.flush();w.file.close()
a=np.memmap('data/geo.bin','f4','r+').reshape(-1,16)
a[:,8:10]=a[:,[0,2]]/(2*R)+.5
a[:,1]=[elev(x,z) for x,z in a[:,[0,2]]];a.flush()
# Densify inland surfaces by subdividing land into cells before triangulation.
w=Writer(Path('data/detail.bin'))
cars=Writer(Path('data/life.bin'))
for p,g in l['transportation']:
 if g.geom_type!='LineString' or p.get('brunnel')=='tunnel':continue
 k=p.get('class');width={'motorway':13,'trunk':12,'primary':11,'secondary':10,'tertiary':9,'minor':7,'service':4}.get(k,3)
 draw.line(pix(g.coords),(74,74,75),max(1,round(width*.465)))
 if g.distance(s.Point(0,0))>3000 or width<7:continue
 for (x,z),(u,v) in zip(g.coords,list(g.coords)[1:]):
  dx,dz=u-x,v-z;L=math.hypot(dx,dz)
  if L<1:continue
  b=p.get('brunnel')=='bridge';y=6 if b else elev(x,z)+.35;Y=6 if b else elev(u,v)+.35
  dx/=L;dz/=L;t=width/2
  w.quad((x-dz*t,y,z+dx*t),(u-dz*t,Y,v+dx*t),(u+dz*t,Y,v-dx*t),(x+dz*t,y,z-dx*t),(0,1,0),(.28,.27,.26),8)
  if L>45 and (b or random.random()<.48):
   for sign in [1,-1]:
    start=len(cars.vertices);xx,zz=(x+u)/2-sign*dz*2,(z+v)/2+sign*dx*2;yy=max(y,Y)+.15
    cars.box(xx,zz,yy,4.4,1.9,1.45,random.choice([(.9,.82,.62),(.7,.15,.08),(.35,.46,.56)]),13,math.atan2(dz,dx))
    cars.box(xx+dx*sign*2.22,zz+dz*sign*2.22,yy+.62,.15,1.7,.4,(1,.94,.7),14,math.atan2(dz,dx))
    phase=random.random()
    for i in range(start,len(cars.vertices)):
     row=list(cars.vertices[i]);row[8:12]=[dx*sign*(L-6),dz*sign*(L-6),phase,0];row[7]=phase;cars.vertices[i]=row
    if len(cars.vertices)>50000:cars.flush()
cars.flush();cars.file.close();w.flush();w.file.close()
atlas.save('data/ground.jpg',quality=92);atlas.resize((6144,6144)).save('portable/ground.jpg',quality=93)
w=Writer(Path('data/landmarks.bin'));n=0
from selection import choose
for p,g in choose(l['building']):
 x,_,z=g.centroid.x,0,g.centroid.y
 if n==64454:
  w.flush();print('Original triangles',w.count,flush=True)
 g=g.simplify(.65 if abs(x)+abs(z)<3000 else 1.5)
 h=p['render_height'];base=elev(x,z);top=base+h
 col=random.choice([(.87,.8,.69),(.78,.81,.82),(.89,.73,.57),(.69,.73,.72)])
 w.faces(list(g.exterior.coords),base+p.get('render_min_height',0)-2,top,col,1 if h>20 else 2,3.3,1.6)
 w.roof(g,top,random.choice([(.62,.57,.52),(.7,.68,.63),(.46,.32,.26)]))
 if h>22:
  w.box(x,z,top,7,9,2.7,(.65,.66,.64))
 n+=1
w.flush();w.file.close();print(n,flush=True)
with gzip.open('portable/city.gz','wb',compresslevel=4) as out:
 for name in ['geo','detail','life','landmarks']:
  a=np.memmap('data/'+name+'.bin','f4','r').reshape(-1,16)
  print(name,len(a),flush=True)
  for i in range(0,len(a),300000):out.write(pack(a[i:i+300000]))
