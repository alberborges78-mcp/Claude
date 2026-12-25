"""Processos descartáveis da própria suíte. Nunca reinicia o servidor da demonstração."""
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os
out=Path(os.environ['FW_NIGHT_OUT']) if 'FW_NIGHT_OUT' in os.environ else Path(__file__).resolve().parents[1]/'evidencias04r1'
def launch():
    proc=subprocess.Popen(['node','event-preview/server.mjs'],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
    line=proc.stdout.readline()
    assert line.startswith('http://127.0.0.1:'),line
    return proc,line.split()[0]
def stop(proc):
    proc.terminate()
    proc.wait(timeout=10)
proc,base=launch()
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  p=b.new_page(locale='pt-BR')
  p.set_default_timeout(5000)
  expect.set_options(timeout=4500)
  l=p.locator
  def fill(k,v):l('#editor [name='+k+']').fill(v)
  def job(k):l('[data-job="'+k+'"]').first.click()
  def nav(s):p.goto(base+'/#'+s)
  def yes():p.once('dialog',lambda d:d.accept())
  def save():l('#paymentDialog .primary').click()
  nav('new')
  for k,v in dict(name='Encontro de demonstração',client='Cliente Simulado',place='Sala Exemplo',phone='91990000000',network='Rede Exemplo',router='Simulado',ap='AP único',startsD='2030-01-09',endsD='2030-01-10',startsT='23:00',endsT='02:00',price='1500',received='500',due='2030-01-09').items():fill(k,v)
  expect(l('#editor [name=remaining]')).to_have_value('R$ 1.000,00')
  l('[name=free]').click()
  expect(l('[name=free]')).not_to_be_checked()
  fill('received','1501')
  l('[value=save]').click()
  expect(l('#error')).to_contain_text('superior')
  fill('received','500')
  yes();l('[value=save]').click()
  expect(l('h1')).to_have_text('Recibo de pagamento')
  receipt=p.url
  digest=l('.hash').inner_text()
  nav('eventos')
  el=l('tr').filter(has_text='Encontro de demonstração').first
  key=el.locator('[data-cash]').get_attribute('data-cash')
  el.locator('[title="Gerar contrato"]').click()
  yes();job('example');job('issue')
  expect(l('h1')).to_have_text('Prévia do documento')
  contract=p.url
  before=l('.hash').inner_text()
  p.goto('about:blank')
  stop(proc)
  proc,new=launch()
  assert new==base
  nav('eventos')
  expect(el.locator('[data-cash]')).to_have_attribute('data-cash',key)
  expect(el).to_contain_text('1.000,00')
  p.goto(receipt);expect(l('.hash')).to_have_text(digest)
  p.goto(contract);expect(l('.hash')).to_have_text(before)
  nav('eventos')
  el.locator('[data-cash]').click()
  l('#paymentDialog [name=price]').fill('2000')
  l('#paymentDialog [name=received]').fill('400')
  p.screenshot(path=out/'atualizar.png')
  p.once('dialog',lambda d:d.dismiss());save()
  expect(l('#paymentDialog')).to_be_visible()
  yes();save()
  expect(el).to_contain_text('1.600,00')
  el.locator('[title="Visualizar contrato"]').click()
  expect(l('#body')).to_contain_text('Revise a minuta')
  p.goto(contract);expect(l('.hash')).to_have_text(before)
  nav('auditoria')
  l('[name=kind]').select_option('payment')
  expect(l('tbody tr')).to_have_count(2)
  expect(l('tbody')).to_contain_text('Antes:')
  expect(l('tbody')).to_contain_text('Depois:')
  nav('eventos')
  el.locator('[title=Editar]').click()
  expect(l('#editor [name=received]')).to_have_value('R$ 400,00')
  fill('received','600');l('[value=save]').click()
  expect(el).to_contain_text('1.400,00')
  p.reload();expect(el).to_contain_text('1.400,00')
  print('PASS reinicio servidor',base,'UUID, contrato, recibo, edicao, correcao e auditoria')
  b.close()
finally:
 if proc.poll() is None:stop(proc)

