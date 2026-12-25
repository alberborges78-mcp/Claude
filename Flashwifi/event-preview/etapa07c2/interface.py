"""Inspeção local sem acionar Solicitar código. Estados simulados no navegador."""
import json,subprocess,sys,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
sys.stdout.reconfigure(encoding='utf-8')
out=Path('event-preview/evidencias07c2')/('ui-'+str(time.time_ns()))
out.mkdir()
print(out)
# Somente servidor inerte, sem importar configuração do piloto.
src="""import {listen} from './event-preview/etapa07c2/server.mjs'
import {flow} from './event-preview/etapa07c2/flow.mjs'
const s=await listen(flow())
console.log('http://127.0.0.1:'+s.address().port+'/')"""
proc=subprocess.Popen(['node','--input-type=module','-e',src],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
try:
 url=proc.stdout.readline().strip()
 assert url.startswith('http://127.0.0.1:')
 with sync_playwright() as pw:
  browser=pw.chromium.launch()
  page=browser.new_page(locale='pt-BR')
  errors=[]
  page.on('pageerror',lambda _:errors.append('script'))
  page.on('console',lambda m:errors.append('console') if m.type=='error' else None)
  def gate(route):
   if route.request.url not in [url,url+'state',url+'session']:
    errors.append('rota não permitida')
    return route.abort()
   route.continue_()
  page.route('**/*',gate)
  page.goto(url)
  expect(page.locator('#status')).to_contain_text('desativado')
  expect(page.locator('#send')).to_be_disabled()
  page.reload()
  expect(page.locator('#status')).to_contain_text('desativado')
  page.route(url+'state',lambda r:r.fulfill(json={'status':'ready'}))
  page.reload()
  expect(page.locator('#send')).to_be_enabled()
  page.keyboard.press('Tab')
  expect(page.locator('#phone')).to_be_focused()
  page.keyboard.press('Tab')
  expect(page.locator('#send')).to_be_focused()
  for width,height in [(1920,1080),(1366,768),(768,1024),(390,844),(360,800)]:
   page.set_viewport_size({'width':width,'height':height})
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert page.locator('#send').bounding_box()['y']<height
   if width in (1366,360):page.screenshot(path=out/f'simulado-{width}.png')
   print('OK',width,height)
  for state,msg in [('accepted','Solicitação aceita'),('review','incerto'),('validated','Sessão simulada ativa'),('locked','reservado'),('closed','encerrado')]:
   page.route(url+'state',lambda r:r.fulfill(json={'status':state,'seconds':180,'attempts':5}))
   page.reload()
   expect(page.locator('#status')).to_contain_text(msg)
   assert page.locator('#otp').is_visible()==(state=='accepted')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not errors
  print('PASS teclado, estados, recarga, zero solicitações de envio e zero erros de console')
  browser.close()
finally:
 if proc.poll() is None:proc.terminate()
 proc.wait(10)
