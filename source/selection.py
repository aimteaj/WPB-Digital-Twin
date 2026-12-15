import shapely as s,numpy as np
def choose(rows):
 polygons=np.array([g for p,g in rows])
 x,z=s.get_coordinates(s.centroid(polygons)).T
 radius=np.maximum(abs(x),abs(z))
 good=(s.area(polygons)>=6)&s.is_valid(polygons)
 original=np.flatnonzero(good&(radius<=8800))
 candidates=np.flatnonzero(good&(radius>8800))
 seen=set(s.to_wkb(s.normalize(polygons[original])))
 added=[]
 for i in candidates[np.argsort(radius[candidates],kind='stable')]:
  key=s.normalize(polygons[i]).wkb
  if key in seen:continue
  seen.add(key);added.append(i)
  if len(added)==50000:break
 print('Original, added, extent',len(original),len(added),radius[added].max(),flush=True)
 assert len(original)==64454 and len(added)==50000
 return [rows[i] for i in [*original,*added]]
