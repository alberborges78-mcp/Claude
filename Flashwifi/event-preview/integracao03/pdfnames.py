from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from datetime import datetime,timedelta
import json,subprocess,hashlib
proc=subprocess.Popen(['node','event-preview/integracao/server.mjs','--lab07a'],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
try:
 cfg=json.loads(proc.stdout.readline())
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  p=b.new_page(locale='pt-BR')
  p.set_default_timeout(9000)
  l=p.locator
  def verify(name):
   expect(l('[data-job=pdf]')).to_be_visible()
   with p.expect_download() as dl:l('[data-job=pdf]').click()
   assert dl.value.suggested_filename==name
   data=dl.value.path().read_bytes()
   digest=hashlib.sha256(data).hexdigest()
   assert digest in l('.hash').last.inner_text()
   title=p.title()
   p.evaluate('window.print=()=>{window.suggested=document.title}')
   l('[data-job=printDoc]').click()
   assert p.evaluate('window.suggested')==name[:-4] and p.title()==title
   print('PASS',name,flush=True)
   return digest
  p.goto(Path(cfg['launcher']).as_uri())
  l('a').click()
  expect(l('h1')).to_have_text('Visão geral')
  l('a[href="#new"]').click()
  date=str((datetime.now()+timedelta(days=4)).date())
  for key,value in dict(name='Aniversário: de José?',client='Mônica Silva',phone='91990000001',place='Belém',network='Rede',router='Simulado',ap='Sala',startsD=date,startsT='17:00',endsD=date,endsT='21:00',price='1500',received='500').items():
   l('#editor [name='+key+']').fill(value)
  p.on('dialog',lambda d:d.accept())
  l('#editor [value=save]').click()
  receipt=verify('RECIBO-Aniversário de José.pdf')
  p.reload()
  assert verify('RECIBO-Aniversário de José.pdf')==receipt
  p.goto(cfg['admin']+'/#eventos')
  l('[title="Gerar contrato"]').first.click()
  l('[data-job=example]').click()
  l('#party [name=name]').fill('Mônica Silva')
  l('[data-job=preview]').click()
  verify('CONTRATO-Mônica Silva.pdf')
  l('[data-job=closePreview]').click()
  l('[data-job=issue]').click()
  contract=verify('CONTRATO-Mônica Silva.pdf')
  p.reload()
  assert verify('CONTRATO-Mônica Silva.pdf')==contract
  b.close()
finally:
 if proc.poll() is None:proc.terminate()
 proc.wait(10)
