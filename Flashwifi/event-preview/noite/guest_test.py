from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import sys
guest,admin,out=sys.argv[1:]
def run(p):
 p.set_default_timeout(5500)
 expect.set_options(timeout=5500)
 errors=[]
 p.on('pageerror',lambda x:errors.append(str(x)))
 l=p.locator
 def control(action):
  r=p.request.post(admin+'/control',headers={'Origin':admin},data={'action':action})
  assert r.ok
 def title(t):expect(l('#title')).to_contain_text(t)
 def send():
  l('#fill').click()
  l('[name=terms]').check()
  l('#join .primary').click()
  title('Confirme')
 def confirm():
  l('#inbox').click()
  expect(l('#msg')).to_be_visible()
  code=l('#msg').inner_text()
  assert len(code)==6 and code.isdigit()
  l('[name=code]').fill(code)
  l('#verify .primary').click()
 p.goto(guest)
 title('Boas-vindas')
 for url in ['/admin','/state','/action','/server.mjs','/contacts.js','/control','/.env','/event-lab/proposal.sql']:
  assert p.request.get(guest+url).status==404
 assert p.request.post(admin+'/control',headers={'Origin':guest},data={'action':'state'}).status==403
 state=p.request.post(guest+'/demo',headers={'Origin':guest},data={'action':'state'}).json()
 assert set(state['event'])==set('name welcome message terms consent zone ends slides'.split())
 assert 'code' not in state
 for w,height in [(1920,1080),(1366,768),(768,1024),(390,844),(360,800)]:
  p.set_viewport_size({'width':w,'height':height})
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.screenshot(path=Path(out)/f'portal-{w}.png',full_page=True)
 l('nav button').nth(2).click()
 expect(l('#slide')).to_have_text('Noite no rio')
 assert not l('[name=marketing]').is_checked()
 l('#fill').click();l('#join .primary').click()
 expect(l('#join')).to_be_visible()
 send()
 expect(l('#resend')).to_be_disabled()
 p.reload();title('Confirme')
 l('#inbox').click();expect(l('#msg')).to_be_visible()
 wrong='111111' if l('#msg').inner_text()!='111111' else '222222'
 for i in range(5):
  l('[name=code]').fill(wrong);l('#verify .primary').click()
  expect(l('#tries')).to_contain_text(str(4-i)+' tentativa')
 expect(l('#verify .primary')).to_be_disabled()
 control('minute');p.reload();expect(l('#resend')).to_be_enabled()
 l('#resend').click();expect(l('#tries')).to_contain_text('5 tentativa')
 control('expire');p.reload();expect(l('#ttl')).to_contain_text('expirado')
 l('#resend').click();expect(l('#resend')).to_be_disabled()
 control('pause');p.reload();title('suspensas')
 control('resume');p.reload();title('Confirme')
 confirm();title('simulada ativa')
 control('pause');p.reload();title('simulada ativa')
 p.screenshot(path=Path(out)/'conectado.png',full_page=True)
 control('deadline');p.reload();title('encerrado')
 assert not errors
 print('PASS portal, campos públicos, isolamento, carrossel, retomada, limites, pausa, conexão e fim',flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch()
 run(b.new_page(locale='pt-BR'))
 b.close()
