"""Fluxo de rascunho apenas em banco descartável. --check recebe o log de uma prévia e só consulta o relatório."""
from datetime import datetime,timedelta,timezone
from pathlib import Path
from tempfile import mkdtemp
from playwright.sync_api import sync_playwright,expect
import csv,io,json,sys,subprocess
sys.stdout.reconfigure(encoding='utf8')
out=Path(mkdtemp(dir='event-preview/evidencias03',prefix='r1-caixa-'))
print(out,flush=True)
def log(s):
 print(s,flush=True)
 with (out/'resultado.txt').open('a',encoding='utf8') as f:print(s,file=f)
def start(old=None):
 args=[] if old is None else [old['dir'],old['admin'].split(':')[-1],old['guest'].split(':')[-1]]
 process=subprocess.Popen(['node','event-preview/integracao/server.mjs','--shared','--test',*args],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
 return process,json.loads(process.stdout.readline())
def stop(process):
 if process.poll() is None:process.terminate()
 process.wait(10)
def login(b,cfg):
 p=b.new_context(locale='pt-BR',viewport={'width':1366,'height':768}).new_page()
 p.set_default_timeout(8000)
 p.goto(Path(cfg['launcher']).as_uri());p.locator('a').click()
 expect(p.locator('h1')).to_have_text('Visão geral')
 return p
def nav(p,name):p.locator('nav a[href="#'+name+'"]').click()
def row(p):return p.locator('tbody tr').filter(has_text='Teste de recebimentos 03')
def report(p,stage,totals,debt,validate=True):
 nav(p,'caixa')
 l=p.locator
 expect(l('.moneyCards b')).to_have_count(3)
 money=lambda v:'R$ '+format(v,',.2f').translate(str.maketrans(',.','.,'))
 expect(l('.moneyCards b')).to_have_text([money(v) for v in totals])
 expect(l('tbody tr')).to_have_count(2)
 expect(row(p)).to_contain_text(money(totals[1]))
 if stage.startswith('rascunho'):
  expect(l('.receivedParts')).to_contain_text('Adiantamentos de rascunhos · R$ 700,00')
  expect(row(p)).to_contain_text('Rascunho')
 if stage=='cancelado':expect(l('.receivedParts')).to_contain_text('Cancelados · R$ 900,00')
 p.screenshot(path=out/(stage+'.png'),full_page=True)
 log(stage+' · '+', '.join(l('.moneyCards b').all_text_contents()))
 if not validate:return
 def download(job,name):
  with p.expect_download() as dl:l('[data-job='+job+']').click()
  dl.value.save_as(out/name)
  return (out/name).read_bytes()
 def lines(name):
  return list(csv.reader(io.StringIO(download('export',name+'.csv').decode('utf-8-sig')),delimiter=';'))
 rows=lines(stage)
 assert len(rows)==3
 fields=next(r for r in rows if 'Teste de recebimentos 03' in r)
 assert fields[5]==money(totals[1])
 if stage.startswith('rascunho'):assert fields[4]=='—' and fields[6]=='—' and fields[7]=='Rascunho'
 if debt:assert fields[4]==money(1500) and fields[6]==money(totals[2]) and fields[7]=='Parcial'
 l('[name=status]').select_option('dev')
 expect(l('tbody tr')).to_have_count(debt)
 assert len(lines(stage+'-devedores'))==1+debt
 if not debt:expect(l('.moneyCards b')).to_have_text([money(0)]*3)
 l('[type=reset]').click()
 l('[data-job=pdfReport]').click()
 expect(l('.sheet').first).to_be_visible()
 pdf=download('pdf',stage+'.pdf')
 assert pdf.startswith(b'%PDF-') and all(money(n).encode() in pdf for n in totals)
 if stage.startswith('rascunho'):assert b'Rascunhos: R$ 700,00' in pdf and b'1.500,00' not in pdf
 if stage=='cancelado':assert b'Cancelados: R$ 900,00' in pdf
 l('[data-job=returnReport]').click()
def run(b):
 proc,cfg=start()
 try:
  p=login(b,cfg)
  tomorrow=datetime.now(timezone(timedelta(hours=-3)))+timedelta(days=2)
  for free,name in [(True,'Cortesia fictícia'),(False,'Teste de recebimentos 03')]:
   p.locator('a[href="#new"]').click()
   for k,v in dict(name=name,client='Contratante fictício',phone='91990000001',place='Belém',network='Rede '+name,router='Simulado',ap='Sala',startsD=str(tomorrow.date()),startsT='17:00',endsD=str(tomorrow.date()),endsT='21:00').items():
    p.locator('#editor [name='+k+']').fill(v)
   if free:p.locator('[name=free]').check()
   else:
    p.locator('[name=price]').fill('1500');p.locator('[name=received]').fill('700')
    p.locator('[name=due]').fill('2099-12-20')
    p.once('dialog',lambda d:d.dismiss())
   p.locator('#editor [value='+('save' if free else 'draft')+']').click()
   expect(p.locator('tbody')).to_contain_text(name)
  report(p,'rascunho',[0,700,0],0)
  p.close();stop(proc);proc,cfg=start(cfg)
  p=login(b,cfg)
  report(p,'rascunho-reinicio',[0,700,0],0)
  nav(p,'eventos')
  row(p).locator('[title="Editar"]').click()
  expect(p.locator('[name=price]')).to_have_value('R$ 1.500,00')
  expect(p.locator('[name=received]')).to_have_value('R$ 700,00')
  p.locator('[value=save]').click()
  expect(row(p)).to_contain_text('Agendado')
  report(p,'agendado',[1500,700,800],1)
  row(p).locator('[data-cash]').click()
  p.locator('#paymentDialog [name=received]').fill('900')
  p.once('dialog',lambda d:d.dismiss());p.locator('#paymentDialog .primary').click()
  expect(row(p)).to_contain_text('900,00')
  nav(p,'eventos');expect(row(p)).to_be_visible()
  report(p,'parcial',[1500,900,600],1)
  nav(p,'eventos');row(p).locator('[data-act=cancel]').click()
  p.locator('dialog[open] [value=ok]').click()
  expect(row(p)).to_contain_text('Cancelado')
  report(p,'cancelado',[0,900,0],0)
  log('PASS reinício, edição, devedores, CSV, PDF, pagamento e cancelamento.')
 finally:stop(proc)
with sync_playwright() as pw:
 browser=pw.chromium.launch()
 if len(sys.argv)==1:run(browser)
 elif sys.argv[1]=='--check':
  cfg=json.loads(Path(sys.argv[2]).read_text(encoding='utf-8-sig'))
  assert cfg['admin']=='http://127.0.0.1:4360'
  report(login(browser,cfg),'rascunho-preservado',[0,700,0],0,False)
 browser.close()
