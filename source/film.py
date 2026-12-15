from playwright.sync_api import sync_playwright
from pathlib import Path
import time,base64,sys
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':3840,'height':2160},reduced_motion='reduce')
 page.on('pageerror',lambda e:print(e));page.on('console',lambda m:print(m.text[:120]))
 page.goto(Path('build/release/WPB-Expanded.html').resolve().as_uri())
 page.wait_for_function("!!window.captureWPB",timeout=90000)
 Path('frames').mkdir(exist_ok=True)
 for i in range(int(sys.argv[1])):
  f=Path(f'frames/{i:04}.jpg')
  if f.exists():continue
  t=time.time();f.write_bytes(base64.b64decode(page.evaluate('t=>captureWPB(t)',i/24).split(',')[1]));print(i,time.time()-t,flush=True)
