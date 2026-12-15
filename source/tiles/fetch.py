import subprocess
import mercantile as m, urllib.request,json,concurrent.futures,pathlib
def get(t):
 x,y,z=t
 u=json.load(open('planet'))['tiles'][0] if z==14 else 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
 f=pathlib.Path(f'{z}-{x}-{y}')
 if f.exists():return
 for i in range(4):
  try:
   subprocess.run(["curl","-fsSL","--compressed",u.format(x=x,y=y,z=z),"-o",str(f)],check=True);return
  except Exception as e:print(e,flush=True)
with concurrent.futures.ThreadPoolExecutor(10) as p:list(p.map(get,m.tiles(-80.19,26.595,-80.015,26.82,[12,14])))
