"""Produz registros no formato anterior em navegador descartável e abre na revisão."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import sys
prior=Path(sys.argv[1])/'event-preview'
base=sys.argv[2] if len(sys.argv)>2 else 'http://127.0.0.1:4190'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(locale='pt-BR')
 p.set_default_timeout(4500)
 expect.set_options(timeout=4500)
 l=p.locator
 def job(k):l('[data-job="'+k+'"]').first.click()
 def field(k,v):l('[name='+k+']').first.fill(v)
 def src(route):route.fulfill(path=prior/'ui.mjs',content_type='text/javascript')
 p.route('**/ui.mjs',src)
 p.goto(base+'/#contratos')
 job('newContract')
 p.once('dialog',lambda d:d.accept())
 job('example');job('issue')
 expect(l('.sheet').first).to_be_visible()
 url=p.url
 hash1=l('.hash').inner_text()
 p.goto(base+'/#caixa')
 l('a[href^="#receber/"]').first.click()
 field('amount','300');field('reference','Anterior')
 job('payment');job('receipt:0')
 expect(l('.sheet').first).to_be_visible()
 receipt=p.url
 hash2=l('.hash').inner_text()
 p.unroute('**/ui.mjs',src)
 p.reload()
 expect(l('.hash')).to_have_text(hash2)
 p.goto(url)
 expect(l('.hash')).to_have_text(hash1)
 p.goto(base+'/#caixa')
 expect(l('#summary')).to_contain_text('2.500,00')
 expect(l('#summary')).to_contain_text('300,00')
 l('tbody tr').first.locator('[data-cash]').click()
 l('#paymentDialog [name=received]').fill('350')
 l('#paymentDialog .primary').click()
 expect(l('#summary')).to_contain_text('350,00')
 p.goto(receipt)
 expect(l('.hash')).to_have_text(hash2)
 def stale(route):
  response=route.fetch()
  payload=response.json()
  payload['events'][0]['id']='00000000-0000-0000-0000-000000000000'
  route.fulfill(response=response,json=payload)
 p.route('**/state',stale)
 p.goto(base+'/#contratos')
 expect(l('tbody')).to_contain_text('Vínculo pendente')
 p.goto(url)
 expect(l('.hash')).to_have_text(hash1)
 print('PASS contrato, recebimento e recibo anteriores; mesmo nome com UUID diferente ficou pendente')
 b.close()
