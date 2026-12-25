"""Revisão suplementar em base nova. Nenhuma gravação no laboratório preservado."""
from abrir04 import connect, Path, sync_playwright, expect
from datetime import datetime, timedelta
from tempfile import mkdtemp
import json, subprocess

out=Path(mkdtemp(prefix='quitacao-',dir='event-preview/evidencias03'))
print(out,flush=True)
proc=subprocess.Popen(['node','event-preview/integracao/server.mjs','--test','--shared'],
    creationflags=subprocess.CREATE_NO_WINDOW,stdout=subprocess.PIPE,text=True)
try:
 cfg=json.loads(proc.stdout.readline())
 with sync_playwright() as pw:
  browser=pw.chromium.launch()
  p=browser.new_page(locale='pt-BR',viewport=dict(width=1366,height=768))
  connect(p,Path(cfg['launcher']),cfg['admin'],cfg['guest'],out)
  l=p.locator
  p.on('dialog',lambda d:d.dismiss())
  p.goto(cfg['admin']+'/#new')
  date=str((datetime.now()+timedelta(days=3)).date())
  for k,v in dict(name='Ensaio de quitação',client='Cliente Simulado',phone='91990000001',place='Belém',network='Ensaio',router='Simulado',ap='Sala',startsD=date,startsT='17:00',endsD=date,endsT='21:00',price='1500',due='2020-01-02').items():
   l('#editor [name='+k+']').fill(v)
  l('#editor [value=save]').click()
  expect(l('tbody')).to_contain_text('Vencido')
  p.goto(cfg['admin']+'/#caixa')
  def check(label,received,balance,stage):
   expect(l('tbody')).to_contain_text(label)
   expect(l('.moneyCards b')).to_have_text(['R$ 1.500,00','R$ '+received,'R$ '+balance])
   p.screenshot(path=out/(stage+'.png'),full_page=True)
   print(stage,label,received,balance,flush=True)
  def pay(value):
   l('[data-cash]').first.click()
   l('#paymentDialog [name=received]').fill(value)
   l('#paymentDialog .primary').click()
   expect(l('#paymentDialog')).to_have_count(0)
  check('Vencido','0,00','1.500,00','aberto')
  pay('500')
  check('Vencido','500,00','1.000,00','parcial')
  l('[name=status]').select_option('Vencido')
  expect(l('tbody tr')).to_have_count(1)
  l('#filters [type=reset]').click()
  pay('1500')
  check('Quitado','1.500,00','0,00','quitado')
  p.reload()
  check('Quitado','1.500,00','0,00','reaberto')
  for status,count in [('dev',0),('Vencido',0),('Quitado',1)]:
   l('[name=status]').select_option(status)
   expect(l('tbody tr')).to_have_count(count)
  l('[data-job=pdfReport]').click()
  expect(l('.sheet').first).to_be_visible()
  with p.expect_download() as dl:l('[data-job=pdf]').click()
  dl.value.save_as(out/'quitacao.pdf')
  doc=(out/'quitacao.pdf').read_bytes()
  assert doc.startswith(b'%PDF-') and b'Quitado' in doc and b'1.500,00' in doc
  browser.close()
  print('PASS quitação, filtros e PDF')
finally:
 if proc.poll() is None:proc.terminate()
 proc.wait(10)
