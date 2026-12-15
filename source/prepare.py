import glob,mercantile as m,mapbox_vector_tile as vt,shapely as s,numpy as np,pickle
from shapely.geometry import shape,box
D=2184
X=(80.05-80.068359375)*99500
Z=(26.712-26.72598681)*111000
def parts(g):
 if g.geom_type.startswith('Multi') or g.geom_type=='GeometryCollection':
  for h in g.geoms:yield from parts(h)
 elif not g.is_empty:yield g
if __name__=='__main__':
 layers={k:[] for k in ['water','transportation','landcover','landuse','building']}
 for f in sorted(glob.glob('tiles/14-*')):
  _,x,y=map(int,f.split('/')[1].split('-'));o=np.array([X+(x-4548)*D,Z+(y-6929)*D])
  data=vt.decode(open(f,'rb').read(),default_options={'y_coord_down':True})
  for k,a in layers.items():
   for feature in data.get(k,{}).get('features',[]):
    g=s.transform(shape(feature['geometry']),lambda c:c*(D/4096)+o)
    p=feature['properties']
    if k=='building':
     if p.get('hide_3d'):continue
     gs=s.get_parts(g);c=s.get_coordinates(s.point_on_surface(gs));gs=gs[((c>=o)&(c<o+D)).all(1)]
     a.extend((p,h) for h in gs)
    else:
     if not g.is_valid:g=s.make_valid(g)
     a.extend((p,h) for h in parts(g.intersection(box(*o,*(o+D)))))
 print({k:len(a) for k,a in layers.items()})
 pickle.dump(layers,open('layers','wb'))
