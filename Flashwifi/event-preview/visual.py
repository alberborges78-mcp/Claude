from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4190'
import os
out=Path(os.environ['FW_NIGHT_OUT']) if 'FW_NIGHT_OUT' in os.environ else Path(__file__).parent/'evidencias04r1'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(locale='pt-BR')
 p.set_default_timeout(4000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 p.goto(base)
 p.wait_for_selector('#remaining')
 print(p.locator('body').inner_text()[:450])
 for w,ht in [(1920,1080),(1366,768),(768,1024),(390,844),(360,800)]:
  p.set_viewport_size({'width':w,'height':ht})
  for route,sel in [('inicio','#remaining'),('eventos','tbody'),('pessoas','tbody'),('auditoria','tbody'),('new','#editor')]:
   p.goto(base+'/#'+route)
   p.wait_for_selector(sel)
   p.wait_for_function("v=>document.querySelector('h1').textContent===v",arg=dict(inicio='Visão geral',eventos='Meus eventos',pessoas='Participantes — Todos os eventos',auditoria='Auditoria',new='Novo evento')[route])
   overflow=p.evaluate("""()=>[...document.querySelectorAll('html,body,article,section,fieldset,td,main,header,form,div')].filter(x=>x.clientWidth && x.scrollWidth>x.clientWidth+2).map(x=>x.tagName+'.'+x.className).slice(0,4)""")
   assert not overflow,(w,route,overflow)
   if route=='inicio' or w==1366:
    p.screenshot(path=out/f'regressao-{route}-{w}.png',full_page=True)
 print('console',errors)
 assert not errors
 b.close()


