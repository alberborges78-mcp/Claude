from pathlib import Path
import sys
from playwright.sync_api import sync_playwright,expect
guest,admin,out=sys.argv[1:]
with sync_playwright() as pw:
 b=pw.chromium.launch()
 a=b.new_page(locale='pt-BR')
 a.set_default_timeout(5000)
 a.goto(admin)
 l=a.locator
 expect(l('article')).to_have_count(15)
 expect(l('#count')).to_contain_text('36 contatos')
 for w,h in [(1366,768),(360,800)]:
  a.set_viewport_size({'width':w,'height':h})
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
  a.screenshot(path=Path(out)/f'contatos-{w}.png',full_page=True)
 def csv():
  with a.expect_download() as d:l('#csv').click()
  return d.value.path().read_text(encoding='utf-8-sig').splitlines()
 rows=csv()
 assert len(rows)==28 and any(x.startswith('"\'=') for x in rows)
 l('#next').click();expect(l('#count')).to_contain_text('2 / 3')
 l('[name=event]').select_option(label='Feira do Sol');l('.main').click()
 expect(l('#count')).to_contain_text('19 contatos')
 assert len(csv())==11
 l('[type=reset]').click();expect(l('#count')).to_contain_text('36 contatos')
 def guest_join(opt):
  p=b.new_page()
  p.set_default_timeout(5000)
  p.goto(guest)
  p.locator('#fill').click()
  p.locator('[name=name]').fill('Visitante Local')
  p.locator('[name=terms]').check()
  p.locator('[name=phone]').fill('(91) 99000-0710' if opt else '91990000710')
  if opt:p.locator('[name=marketing]').check()
  p.locator('#join .primary').click()
  p.locator('#inbox').click()
  expect(p.locator('#msg')).to_be_visible()
  p.locator('[name=code]').fill(p.locator('#msg').inner_text())
  p.locator('#verify .primary').click()
  expect(p.locator('#title')).to_contain_text('simulada ativa')
  return p
 def search(status):
  a.reload()
  expect(l('#count')).to_contain_text('37 contatos')
  l('[name=q]').fill('Visitante Local');l('.main').click()
  expect(l('article')).to_have_count(1)
  expect(l('article')).to_contain_text(status)
  assert '•••••' in l('article').inner_text()
  assert len(csv())==(2 if status=='Autorizado' else 1)
 def step():
  assert a.request.post(admin+'/control',headers={'Origin':admin},data={'action':'minute'}).ok
 guest_join(False);search('Recusado');step()
 p=guest_join(True);search('Autorizado')
 a.once('dialog',lambda d:d.accept())
 l('article .warn').click()
 expect(l('article')).to_contain_text('Retirado')
 assert len(csv())==1
 p.reload();expect(p.locator('#title')).to_contain_text('simulada ativa')
 step();guest_join(False);search('Retirado')
 step();guest_join(True);search('Autorizado')
 l('article button').first.click()
 expect(l('#history p')).to_have_count(5)
 expect(l('#history')).to_contain_text('v1')
 a.screenshot(path=Path(out)/'historico.png')
 l('#exit').click()
 a.request.post(admin+'/control',headers={'Origin':admin},data={'action':'close'})
 p.reload();expect(p.locator('#title')).to_contain_text('encerrado')
 search('Autorizado')
 print('PASS contatos únicos, recusa, retirada sem desconexão, novo aceite explícito, histórico, CSV integral filtrado, fórmulas, encerramento')
 b.close()

