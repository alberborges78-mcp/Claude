from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from datetime import datetime,timedelta,timezone
import sys,subprocess,json,time,hashlib
sys.stdout.reconfigure(encoding='utf-8')
media=Path(sys.argv[1])
server='event-preview/integracao/server.mjs'
proc=None
def start(old=None):
 global proc,cfg,out
 args=[] if not old else [old['dir'],old['admin'].split(':')[-1],old['guest'].split(':')[-1]]
 shared='--shared' in sys.argv
 proc=subprocess.Popen(['node',server,'--test',*(['--shared'] if shared else []),*args],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
 cfg=json.loads(proc.stdout.readline())
 if shared:
  from tempfile import mkdtemp
  if not old:out=Path(mkdtemp(prefix='fluxo-',dir='event-preview/evidencias03'))
 else:out=Path(cfg['dir'])
 print(out,flush=True)
def stop():
 if proc and proc.poll() is None:proc.terminate();proc.wait(10)
def log(s):
 print(s,flush=True)
 with (out/'fluxo.txt').open('a',encoding='utf8') as file:print(s,file=file)
def run(b):
 errors=[]
 ctx=b.new_context(locale='pt-BR',viewport={'width':1366,'height':768})
 ctx.set_default_timeout(6500)
 p=ctx.new_page()
 def watch(page):
  page.on('pageerror',lambda e:errors.append(str(e)[:120]))
  page.on('console',lambda m:errors.append(m.text[:120]) if m.type=='error' else None)
 watch(p)
 l=p.locator
 def login():
  p.goto(Path(cfg['launcher']).as_uri())
  l('a').click()
  expect(l('h1')).to_have_text('Visão geral')
 def state():
  return p.evaluate("async()=>await (await fetch('/state',{headers:{'X-Demo-Admin':sessionStorage.getItem('fw.admin')}})).json()")
 def go(r):
  p.evaluate("r=>location.hash=r",r)
 def row(name):return l('tbody tr').filter(has_text=name).first
 def click(name,selector):row(name).locator(selector).click()
 def op(name,act):
  click(name,'[data-act='+act+']')
  l('dialog[open] [value=ok]').click()
 def snap(page,label):
  for w,height in [(1920,1080),(1366,768),(768,1024),(390,844),(360,800)]:
   page.set_viewport_size({'width':w,'height':height})
   page.wait_for_timeout(130)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(label,w)
   assert page.evaluate("Array.from(document.querySelectorAll('button,input,select')).every(x=>!x.offsetWidth||x.getBoundingClientRect().right<=innerWidth+1||!!x.closest('table,aside'))"),(label,w,'campos')
   page.screenshot(path=out/(label+'-'+str(w)+'.png'),full_page=True)
  page.set_viewport_size({'width':1366,'height':768})
 def download(selector,name):
  with p.expect_download() as dl:l(selector).first.click()
  if name.endswith('.csv') and selector=='#exportContacts':return dl.value.path().read_bytes()
  dl.value.save_as(out/name)
  return (out/name).read_bytes()
 login()
 p.keyboard.press('Tab')
 assert p.evaluate("document.activeElement!==document.body")
 p.on('dialog',lambda d:d.dismiss() if 'recibo' in d.message.lower() else d.accept())
 tomorrow=datetime.now(timezone(timedelta(hours=-3)))+timedelta(days=1)
 def add(name,files):
  go('new')
  l('#editor').wait_for()
  for k,v in dict(name=name,client='Cliente Fictício',phone='91990000001',place='Belém',network='Rede '+name,router='Lab '+name,ap='Sala',startsD=str(tomorrow.date()),startsT='21:00',endsD=str((tomorrow+timedelta(days=1)).date()),endsT='02:00',message='Mensagem '+name,welcome='Bem-vindo '+name).items():
   l('#editor [name='+k+']').fill(v)
  if name=='Festa A':
   l('[name=price]').fill('1500');l('[name=received]').fill('500')
   l('[name=due]').fill('2099-12-20')
   expect(l('[name=remaining]')).to_have_value('R$ 1.000,00')
  else:l('[name=free]').check()
  l('#logo').set_input_files(media/'logo.png')
  if name=='Festa B':
   import base64
   l('.drop').evaluate("""(el,bytes)=>{
    const dt=new DataTransfer()
    dt.items.add(new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],'slide.jpg',{type:'image/jpeg'}))
    el.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}))
   }""",base64.b64encode((media/files[0]).read_bytes()).decode())
  else:l('#files').set_input_files([media/f for f in files])
  expect(l('#slides article')).to_have_count(len(files))
  if name=='Festa A':
   l('[data-right]').first.click()
   with p.expect_popup() as pop:l('#previewPortal').click()
   pre=pop.value
   expect(pre.locator('#title')).to_have_text('Bem-vindo Festa A')
   expect(pre.locator('#join .primary')).to_be_disabled()
   pre.close()
   snap(p,'edicao')
  l('[value=save]').click()
  expect(row(name)).to_be_visible(timeout=14000)
 add('Festa A',['ok.webp','ok.png','ok.mp4'])
 add('Festa B',['ok.jpeg'])
 go('eventos')
 snap(p,'eventos')
 links={n:row(n).locator('[title="Visualizar portal"]').get_attribute('href') for n in ['Festa A','Festa B']}
 a,bname=links.keys()
 def visitor(name):
  v=ctx.new_page();watch(v);v.goto(links[name])
  return v
 va=visitor(a)
 expect(va.locator('#title')).to_contain_text('não iniciado')
 op(a,'start');expect(row(a)).to_contain_text('Ativo')
 op(bname,'start');expect(row(bname)).to_contain_text('Ativo')
 vb=visitor(bname)
 for v,n,fmt in [(va,a,'png'),(vb,bname,'jpeg')]:
  expect(v.locator('#title')).to_have_text('Bem-vindo '+n,timeout=8000)
  src=v.locator('#frame img').get_attribute('src')
  assert src.endswith(hashlib.sha256((media/('ok.'+fmt)).read_bytes()).hexdigest())
  assert v.locator('#brand').is_visible()
  assert not v.locator('[name=marketing]').is_checked()
 va.locator('nav button').nth(2).click()
 expect(va.locator('video')).to_be_visible()
 expect(va.locator('#frame img')).to_be_visible(timeout=4500)
 expect(va.locator('nav button').nth(1)).to_have_attribute('aria-pressed','true',timeout=6800)
 va.locator('#land').evaluate("""el=>{
  for(const [type,x] of [['touchstart',50],['touchend',160]]){
    const e=new Event(type)
    Object.assign(e,{touches:[{clientX:x}],changedTouches:[{clientX:x}]})
    el.dispatchEvent(e)
  }
 }""")
 expect(va.locator('nav button').first).to_have_attribute('aria-pressed','true')
 expect(vb.locator('nav button')).to_have_count(0)
 va.locator('#fill').focus()
 va.keyboard.press('Enter')
 assert va.locator('[name=name]').input_value()
 va.locator('[name=name]').fill('')
 va.locator('[name=phone]').fill('')
 snap(va,'portal')
 log('A/B ativos, agendamento, prévia, ordem, vídeo e imagens por evento')
 def join(v,opt,name):
  x=v.locator
  x('#fill').click();x('[name=name]').fill(name);x('[name=phone]').fill('91990000711')
  x('[name=terms]').check()
  if opt:x('[name=marketing]').check()
  x('#join .primary').click()
  x('#inbox').click();expect(x('#msg')).to_be_visible()
  code=x('#msg').inner_text()
  if opt:
   x('[name=code]').fill('111111' if code!='111111' else '222222')
   x('#verify .primary').click();expect(x('#tries')).to_contain_text('4 tentativa')
   v.reload();x('#inbox').click();expect(x('#msg')).to_be_visible()
  x('[name=code]').fill(code)
  start=time.monotonic()
  x('#verify .primary').click()
  expect(x('#title')).to_contain_text('simulada ativa')
  return start
 go('pessoas');l('#filters').wait_for()
 stamp=join(va,True,'Exemplo Um')
 expect(row('Exemplo Um')).to_contain_text('Conectado',timeout=7000)
 log('Participantes atualizados em '+str(round((time.monotonic()-stamp)*1000))+' ms')
 go('contatos')
 expect(l('#contactRows')).to_contain_text('Autorizado')
 assert len(download('#exportContacts','ativos.csv').splitlines())==2
 l('[data-withdraw]').click()
 expect(l('#contactRows')).to_contain_text('Retirado')
 va.reload();expect(va.locator('#title')).to_contain_text('simulada ativa')
 join(vb,False,'Exemplo Dois')
 expect(l('#contactRows')).to_contain_text('Exemplo Dois')
 assert l('#contactRows tr').count()==2
 assert len(download('#exportContacts','retirados.csv').splitlines())==1
 snap(p,'contatos')
 l('#contactFilters [name=q]').fill('Exemplo Dois')
 l('#contactFilters [name=status]').select_option('Retirado')
 l('#contactFilters .primary').click()
 l('[data-history]').click()
 expect(l('dialog[open]')).to_contain_text('Festa A')
 expect(l('dialog[open]')).to_contain_text('Festa B')
 p.keyboard.press('Escape')
 l('#contactFilters [type=reset]').click()
 go('pessoas')
 l('#filters [name=event]').select_option(label=a)
 expect(l('h1')).to_contain_text(a)
 expect(l('tbody tr')).to_have_count(1)
 snap(p,'participantes')
 go('inicio');expect(l('.cards article').nth(1).locator('b')).to_have_text('2')
 go('eventos');click(a,'[title="Editar"]')
 l('#logo').set_input_files(media/'ok.webp')
 with p.expect_file_chooser() as fc:l('[data-replace]').first.click()
 fc.value.set_files(media/'ok.jpeg')
 expect(l('#slides img').first).to_have_attribute('src',__import__('re').compile('data:image/jpeg.*'))
 l('[value=save]').click()
 expect(row(a)).to_be_visible(timeout=14000)
 expect(va.locator('#brand')).to_have_attribute('src',__import__('re').compile('.*'+hashlib.sha256((media/'ok.webp').read_bytes()).hexdigest()),timeout=7000)
 click(a,'[title="Editar"]')
 l('#slides article').first.wait_for()
 for i in range(3):l('[data-remove]').first.click()
 l('[value=save]').click();expect(row(a)).to_be_visible()
 expect(va.locator('#fallback')).to_be_visible(timeout=7000)
 op(a,'pause');expect(row(a)).to_contain_text('Entradas suspensas')
 other=b.new_page();other.goto(links[a]);expect(other.locator('#title')).to_contain_text('suspensas')
 va.reload();expect(va.locator('#title')).to_contain_text('simulada ativa')
 p.evaluate("""async()=>await fetch('/action',{method:'POST',headers:{'X-Demo-Admin':sessionStorage.getItem('fw.admin'),'Content-Type':'application/json'},body:JSON.stringify({action:'advance',data:120})})""")
 op(a,'end');expect(row(a)).to_contain_text('Encerrado')
 va.reload();expect(va.locator('#title')).to_contain_text('encerrado')
 vb.reload();expect(vb.locator('#title')).to_contain_text('simulada ativa')
 log('Retirada, número repetido, recusa, logo, substituição, banner padrão, pausa e encerramento isolado')
 click(a,'[title="Gerar contrato"]')
 l('[data-job=example]').click()
 l('[data-job=issue]').click()
 problem=p.evaluate("document.querySelector('#problem')?.textContent")
 if problem:log(problem)
 expect(l('h1')).to_have_text('Prévia do documento')
 doc=download('[data-job=pdf]','contrato.pdf')
 docroute=p.evaluate('location.hash')
 go('auditoria')
 audit=download('#exportAudit','auditoria.csv').decode('utf-8-sig')
 assert 'Revogação confirmada' in audit and 'Conexão observada' in audit
 go('caixa')
 assert '1.500,00' in download('[data-job=export]','caixa.csv').decode('utf-8-sig')
 expect(l('#body')).to_contain_text('Cortesia')
 l('[data-job=pdfReport]').click()
 download('[data-job=pdf]','caixa.pdf')
 before=state()
 for v in [va,vb,other]:v.close()
 stop();start(cfg);login()
 after=state()
 assert {e['id'] for e in after['events']}=={e['id'] for e in before['events']}
 assert len(after['people'])==2 and not any(x['online'] for x in after['people'])
 assert len(after['audit'])>=len(before['audit'])
 expect(visitor(a).locator('#title')).to_contain_text('encerrado')
 expect(visitor(bname).locator('#frame img')).to_be_visible()
 go('contatos');expect(l('#contactRows')).to_contain_text('Retirado')
 go('caixa');expect(l('#body')).to_contain_text('1.000,00')
 go(docroute);expect(l('h1')).to_have_text('Prévia do documento')
 assert download('[data-job=pdf]','segunda-via.pdf')==doc
 log('Reinício preservou UUIDs, mídias, auditoria, contatos, valores e contrato idêntico byte a byte')
 assert not errors,errors
 log('PASS integração e console')
start()
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch()
  run(browser)
  browser.close()
finally:stop()


