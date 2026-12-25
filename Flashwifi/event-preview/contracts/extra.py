"""Verifica concorrência, arquivos de imagem e dados simulados sem escrever no servidor."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
from PIL import Image
from io import BytesIO
import sys
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4190'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 ctx=b.new_context(locale='pt-BR')
 p=ctx.new_page()
 expect.set_options(timeout=3500)
 p.set_default_timeout(3500)
 l=p.locator
 def job(k):l('[data-job="'+k+'"]').click()
 def shot():
  with p.expect_download() as dl:job('pdf')
  return dl.value.path().read_bytes()
 p.goto(url+'/#configurar')
 buf=BytesIO()
 Image.new('RGB',(300,80),'#2278ab').save(buf,'PNG')
 img={'name':'ficticio.png','buffer':buf.getvalue(),'mimeType':'image/png'}
 for key in ['logo','flash']:
  l('[data-photo='+key+']').set_input_files(img)
  expect(l('#pic-'+key+' img')).to_have_count(1)
 job('settings')
 expect(l('h1')).to_have_text('Contratos')
 p.goto(url+'/#eventos')
 l('[data-cash]').first.click()
 l('#paymentDialog [name=price]').fill('1000')
 l('#paymentDialog .primary').click()
 l('[title="Gerar contrato"]').first.click()
 p.once('dialog',lambda d:d.accept())
 job('example')
 assert not l('[name=parts]').count()
 other=ctx.new_page()
 other.goto(p.url)
 other.locator('[data-job=saveDraft]').wait_for()
 job('issue')
 expect(l('h1')).to_have_text('Prévia do documento')
 source=shot()
 assert source.count(b'/Subtype /Image')>=2
 other.locator('[data-job=saveDraft]').click()
 expect(other.locator('#problem')).to_contain_text('outra aba')
 def replace(route):
  response=route.fetch()
  data=response.json()
  data['events'][0]['name']='Nome de evento alterado só no teste'
  route.fulfill(response=response,json=data)
 p.route('**/state',replace)
 p.reload()
 expect(l('h1')).to_have_text('Prévia do documento')
 assert source==shot()
 p.goto(url+'/#caixa')
 expect(l('tbody tr')).to_have_count(15)
 job('next')
 expect(l('tbody tr')).to_have_count(5)
 l('[name=status]').select_option('Quitado')
 expect(l('tbody tr')).to_have_count(0)
 l('[type=reset]').click()
 expect(l('tbody tr')).to_have_count(15)
 l('[name=client]').fill('inexistente')
 expect(l('tbody tr')).to_have_count(0)
 p.goto(url+'/#eventos')
 l('[title="Visualizar contrato"]').first.click()
 l('a[href^="#termo/"]').first.click()
 l('[data-photo=photo]').set_input_files(img)
 expect(l('#pic-photo img')).to_have_count(1)
 for k,v in dict(start='2026-12-10T19:30',finish='2026-12-10T21:00',installed='Teste',collected='Teste',disputes='Ressalva de demonstração').items():
  l('[name='+k+']').fill(v)
 l('[name=confirmation]').select_option('Contestada')
 job('term')
 photo=shot()
 assert b'Contestada' in photo and photo.count(b'/Subtype /Image')>=3
 print('PASS imagens, atalho de exemplo, concorrencia, edicao simulada, 20 eventos, filtros e ressalvas')
 b.close()
