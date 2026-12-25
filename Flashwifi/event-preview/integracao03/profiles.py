from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from datetime import datetime,timedelta,timezone
from tempfile import mkdtemp
import sys,subprocess,json,hashlib
sys.stdout.reconfigure(encoding='utf-8')
before='--before' in sys.argv
out=Path(mkdtemp(prefix='antes-' if before else 'depois-',dir='event-preview/evidencias03')).resolve()
print(out,flush=True)
def log(msg):
 print(msg,flush=True)
 with (out/'resultado.txt').open('a',encoding='utf8') as f:print(msg,file=f)
def start(prev=None):
 global proc,cfg
 args=['--test'] if before else ['--shared','--test']
 if prev:args.extend([prev['dir'],prev['admin'].split(':')[-1],prev['guest'].split(':')[-1]])
 proc=subprocess.Popen(['node','event-preview/integracao/server.mjs',*args],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
 cfg=json.loads(proc.stdout.readline())
 log(cfg['admin'])
def stop():
 if proc.poll() is None:proc.terminate()
 proc.wait(10)
def login(browser):
 p=browser.new_context(locale='pt-BR').new_page()
 p.set_default_timeout(7000)
 p.goto(Path(cfg['launcher']).as_uri())
 p.locator('a').click()
 expect(p.locator('h1')).to_have_text('Visão geral')
 p.locator('nav a[href="#eventos"]').click()
 expect(p.locator('#filters')).to_be_visible()
 return p
def row(p,name):return p.locator('tbody tr').filter(has=p.get_by_text(name,exact=True)).first
def add(p,name,kind):
 p.locator('a[href="#new"]').click()
 tomorrow=datetime.now(timezone(timedelta(hours=-3)))+timedelta(days=1)
 for k,v in dict(name=name,client='Cliente Simulado',phone='91990000001',place='Belém',network='Rede '+name,router='Lab',ap='Sala',startsD=str(tomorrow.date()),startsT='20:00',endsD=str(tomorrow.date()),endsT='23:00').items():
  p.locator('#editor [name='+k+']').fill(v)
 if kind=='free':p.locator('[name=free]').check()
 if kind=='paid':
  p.locator('[name=price]').fill('1500');p.locator('[name=received]').fill('500')
  p.once('dialog',lambda d:d.dismiss())
 p.locator('#editor [value=save]').click()
 expect(row(p,name)).to_be_visible()
def run(browser):
 a=login(browser)
 add(a,'Orla Simulada','free')
 b=login(browser)
 expect(row(a,'Orla Simulada')).to_contain_text('Cortesia')
 for i in range(2):
  if i:b.reload()
  expect(row(b,'Orla Simulada')).to_contain_text('A definir' if before else 'Cortesia')
 for x,name in [(a,'A'),(b,'B')]:x.screenshot(path=out/(name+'.png'),full_page=True)
 log('A Cortesia, B '+('A definir' if before else 'Cortesia')+' inclusive após recarga')
 if not before:verify(browser,a,b)
def api(p,action,data=None):
 return p.evaluate("""async ([action,data])=>{
 const r=await fetch('/action',{method:'POST',headers:{'Content-Type':'application/json','X-Demo-Admin':sessionStorage.getItem('fw.admin')},body:JSON.stringify({action,data})})
 return [r.status,await r.json()]}""",[action,data])
def quick(p,amount):
 row(p,'Palco Pago').locator('[data-cash]').click()
 p.locator('#paymentDialog [name=received]').fill(str(amount))
def save(p):p.locator('#paymentDialog .primary').click()
def go(p,r):
 p.evaluate("r=>location.hash=r",r)
def download(p,name):
 with p.expect_download() as dl:p.locator('[data-job=pdf]').click()
 dl.value.save_as(out/name)
 return hashlib.sha256((out/name).read_bytes()).hexdigest()
def verify(browser,a,b):
 add(a,'Sem Preço','empty')
 add(a,'Palco Pago','paid')
 b.reload()
 for p in (a,b):
  expect(row(p,'Sem Preço')).to_contain_text('A definir')
  expect(row(p,'Palco Pago')).to_contain_text('1.500,00')
  expect(row(p,'Palco Pago')).to_contain_text('500,00')
  expect(row(p,'Palco Pago')).to_contain_text('1.000,00')
  expect(row(p,'Orla Simulada')).to_contain_text('Cortesia')
 log('Três eventos separados por UUID. Sem preço, cortesia e pagamento parcial corretos.')
 portal=row(a,'Palco Pago').locator('[title="Visualizar portal"]').get_attribute('href')
 public=a.request.post(cfg['guest']+'/demo',headers={'Origin':cfg['guest']},data={'token':portal.split('/')[-1],'action':'state'}).json()
 assert set(public['event'])==set('name welcome message terms consent zone ends state logo slides'.split())
 assert set(public)==set('event now until status'.split())
 row(a,'Palco Pago').locator('[data-act=copy]').click()
 expect(a.locator('#editor')).to_be_visible()
 go(a,'eventos')
 expect(row(a,'Palco Pago (cópia)')).to_contain_text('A definir')
 go(a,'caixa')
 expect(a.locator('.moneyCards article')).to_have_count(3)
 expect(a.locator('.moneyCards article').last).to_contain_text('1.000,00')
 quick(b,700)
 b.once('dialog',lambda d:d.accept())
 save(b)
 expect(b.locator('[data-job=pdf]')).to_be_visible()
 receipt=download(b,'recibo.pdf');receiptRoute=b.evaluate('location.hash')
 expect(a.locator('.moneyCards article').nth(1)).to_contain_text('700,00',timeout=8000)
 go(a,'eventos')
 expect(row(a,'Palco Pago')).to_contain_text('700,00',timeout=8000)
 go(b,'eventos')
 quick(a,750);quick(b,800)
 b.once('dialog',lambda d:d.dismiss())
 save(b)
 expect(row(b,'Palco Pago')).to_contain_text('800,00')
 a.wait_for_timeout(2400)
 save(a)
 expect(a.locator('#paymentDialog [role=alert]')).to_contain_text('desatualizada')
 assert '750' in a.locator('#paymentDialog [name=received]').input_value()
 a.screenshot(path=out/'conflito.png')
 a.reload()
 expect(row(a,'Palco Pago')).to_contain_text('800,00')
 log('B atualizou A, recibo por diferença, edição de A preservada com recusa da revisão obsoleta.')
 original=api(a,'books')[1]
 assert [x['delta'] for x in original['eventChanges'] if x['delta']>0]==[50000,20000,10000]
 assert len([x for x in original['eventChanges'] if 'file' in x])==1
 quick(a,900)
 api(a,'failNext');save(a)
 expect(a.locator('#paymentDialog [role=alert]')).to_contain_text('Falha simulada')
 assert api(b,'books')[1]==original
 a.reload()
 row(a,'Palco Pago').locator('[title="Editar"]').click()
 a.locator('#editor [name=name]').fill('Não salvar')
 a.locator('#editor [name=received]').fill('950')
 api(a,'failNext')
 a.locator('[value=save]').click()
 expect(a.locator('#error')).to_contain_text('Falha simulada')
 b.reload()
 expect(row(b,'Palco Pago')).to_contain_text('800,00')
 assert api(b,'books')[1]==original
 assert api(a,'commitBooks',dict(rev=original['rev'],contracts=[],eventValues={}))[0]==400
 assert api(b,'books')[1]==original
 log('Falha ao gravar pagamento e cadastro com rollback, estado vazio recusado.')
 row(b,'Palco Pago').locator('[title="Gerar contrato"]').click()
 b.once('dialog',lambda d:d.accept())
 b.locator('[data-job=example]').click()
 b.locator('[data-job=issue]').click()
 expect(b.locator('[data-job=pdf]')).to_be_visible()
 pdf=download(b,'contrato.pdf');docRoute=b.evaluate('location.hash')
 b.locator('a[href^="#ficha/"]').first.click()
 b.locator('a[href^="#minuta/"]').first.click()
 b.locator('[name=change]').fill('Atualização simulada de montagem')
 b.locator('[data-job=addendum]').click()
 extra=download(b,'aditivo.pdf');extraRoute=b.evaluate('location.hash')
 b.locator('a[href^="#ficha/"]').first.click()
 b.locator('a[href^="#termo/"]').first.click()
 for k,v in dict(start='2026-12-15T20:00',finish='2026-12-15T23:00',installed='Ponto simulado',collected='Ponto simulado').items():
  b.locator('[name='+k+']').first.fill(v)
 b.locator('[data-job=term]').click()
 term=download(b,'termo.pdf');termRoute=b.evaluate('location.hash')
 go(a,docRoute)
 assert download(a,'contrato-A.pdf')==pdf
 go(a,'auditoria');expect(a.locator('#body')).to_contain_text('Pagamento atualizado')
 with a.expect_download() as dl:a.locator('#exportAudit').click()
 dl.value.save_as(out/'auditoria.csv')
 assert '800,00' in (out/'auditoria.csv').read_text(encoding='utf-8-sig')
 saved=api(b,'books')[1]
 damaged=api(a,'books')[1]
 damaged['contracts'][0]['versions'][0]['file']['bytes']='AA=='
 assert api(a,'commitBooks',damaged)[0]==400
 assert api(b,'books')[1]==saved
 assert a.request.post(cfg['guest']+'/action',headers={'Origin':cfg['guest']},data={'action':'books'}).status==404
 assert a.request.post(cfg['admin']+'/action',headers={'Origin':cfg['admin']},data={'action':'books'}).status==403
 assert not a.evaluate('async()=> (await indexedDB.databases()).length')
 go(a,'eventos')
 expect(row(a,'Palco Pago')).to_be_visible()
 uid=next(iter(saved['eventValues']))
 a.evaluate("""id=>new Promise((ok,no)=>{
 const req=indexedDB.open('flashwifi-eventos-demonstracao-04',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('demo')
 req.onsuccess=()=>{const db=req.result,tx=db.transaction('demo','readwrite')
 tx.objectStore('demo').put({rev:123,eventValues:{[id]:{free:false,total:33300,received:0,method:'Pix',due:''}}},1)
 tx.oncomplete=()=>{db.close();ok()}}
 })""",uid)
 a.locator('#diagnose').click()
 expect(a.locator('dialog[open]')).to_contain_text('Conflito')
 a.screenshot(path=out/'diagnostico.png')
 with a.expect_download() as summary:a.evaluate(Path('event-preview/integracao03/diagnostico.js').read_text(encoding='utf-8-sig'))
 summary.value.save_as(out/'conferencia.json')
 b.locator('#diagnose').click()
 expect(b.locator('dialog[open]')).to_contain_text('Sem IndexedDB')
 b.locator('dialog[open] input').set_input_files(out/'conferencia.json')
 expect(b.locator('dialog[open]')).to_contain_text('Conflito')
 assert a.evaluate("""()=>new Promise(ok=>{const r=indexedDB.open('flashwifi-eventos-demonstracao-04');r.onsuccess=()=>{const q=r.result.transaction('demo').objectStore('demo').get(1);q.onsuccess=()=>ok(q.result.rev)}})""")==123
 assert api(a,'books')[1]==saved
 log('Contrato e auditoria compartilhados. PDF adulterado rejeitado. Diagnóstico destacou conflito sem gravar. Portal e acesso anônimo sem acesso à rota.')
 stop();start(cfg)
 c=login(browser)
 assert api(c,'books')[1]==saved
 expect(row(c,'Orla Simulada')).to_contain_text('Cortesia')
 expect(row(c,'Sem Preço')).to_contain_text('A definir')
 expect(row(c,'Palco Pago')).to_contain_text('800,00')
 go(c,docRoute);assert download(c,'contrato-C.pdf')==pdf
 go(c,'eventos');expect(row(c,'Palco Pago')).to_be_visible()
 go(c,receiptRoute);assert download(c,'recibo-C.pdf')==receipt
 for route,name,reference in [(extraRoute,'aditivo-C.pdf',extra),(termRoute,'termo-C.pdf',term)]:
  go(c,'eventos');expect(row(c,'Palco Pago')).to_be_visible()
  go(c,route);assert download(c,name)==reference
 log('Aditivo e termo idênticos em C. Prévia externa entre perfis passou sem gravação.')
 log('PASS novo perfil C após reinício com valores e histórico idênticos. SHA-256 contrato '+pdf+' e recibo '+receipt)

start()
try:
 with sync_playwright() as pw:
  br=pw.chromium.launch()
  run(br)
  br.close()
finally:stop()




