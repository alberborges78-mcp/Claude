import base64,json,subprocess,time,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
sys.stdout.reconfigure(encoding='utf8')
root=Path('event-preview')
def start(old=None):
 args=[] if not old else [old['dir'],old['admin'].split(':')[-1],old['guest'].split(':')[-1]]
 proc=subprocess.Popen(['node',str(root/'integracao/server.mjs'),'--lab07a',*args],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
 return proc,json.loads(proc.stdout.readline())
def stop(proc):
 if proc.poll() is None:proc.terminate()
 proc.wait(10)
def login(b,cfg):
 p=b.new_page(locale='pt-BR')
 p.goto(Path(cfg['launcher']).as_uri())
 p.locator('a').click()
 expect(p.locator('h1')).to_have_text('Visão geral')
 return p
def api(p,action,id=None,data=None):
 return p.evaluate("""async ([action,id,data])=>{
 const r=await fetch(action==='state'?'/state':'/action',{method:action==='state'?'GET':'POST',headers:{'Content-Type':'application/json','X-Demo-Admin':sessionStorage.getItem('fw.admin')},body:action==='state'?undefined:JSON.stringify({action,id,data})})
 if(!r.ok)throw Error(action+' '+r.status)
 return r.json()}""",[action,id,data])
def create(p,name,media=False):
 t=int(time.time())
 slides=[]
 if media:
  for ext in ['png','webp']:
   f=next((root/'evidencias02').glob('midia-*/ok.'+ext))
   slides.append(dict(src='data:image/'+ext+';base64,'+base64.b64encode(f.read_bytes()).decode()))
 data=dict(name=name,network=name,router='Lab',ap='Lab',starts=t-10,ends=t+86400,auto=True,client='Pessoa Fictícia',phone='91990000001',place='Local',welcome='Boas-vindas',terms='Uso',consent='Novidades',slides=slides,zone='America/Belem',type='Show',shared=dict(next=api(p,'books')))
 return api(p,'read',api(p,'save',None,data)['id'])
def demo(p,action,code=None):
 return p.evaluate("""async ([action,code])=>{
 const token=location.pathname.split('/')[2],key=localStorage.getItem('device-'+token)
 const call=async action=>(await fetch('/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token,key,code})})).json()
 return action==='race'?Promise.all([call('verify'),call('verify')]):call(action)}""",[action,code])
def wait(p,selector,text):
 expect(p.locator(selector)).to_contain_text(text,timeout=6500)
def send(p,n,marketing=False):
 p.locator('#fill').click()
 p.locator('[name=phone]').fill('9199000'+str(n).zfill(4))
 p.locator('[name=terms]').check()
 if marketing:p.locator('[name=marketing]').check()
 p.locator('#join .primary').click()
 wait(p,'#title','Confirme')
def inbox(p):
 p.locator('#inbox').click()
 p.locator('#msg').wait_for()
 return p.locator('#msg').inner_text()
def verify(p,code):
 p.locator('[name=code]').fill(code)
 p.locator('#verify .primary').click()
def run(b):
 proc,cfg=start()
 try:
  print(cfg['admin'],cfg['guest'])
  admin=login(b,cfg)
  a=create(admin,'Simulação A',True)
  other=create(admin,'Simulação B')
  def op(action,data=None):return api(admin,action,a['id'],data)
  def mode(value):op('transport',dict(mode=value))
  def visit(e=None):
   p=b.new_page(viewport={'width':390,'height':844})
   p.set_default_timeout(5500)
   p.goto(cfg['guest']+'/e/'+(e or a)['publicId'])
   wait(p,'#title','Boas-vindas')
   return p
  p=visit()
  expect(p.locator('#frame img')).to_have_attribute('alt','Mídia do evento 1')
  p.locator('nav button').last.click()
  expect(p.locator('#frame img')).to_have_attribute('alt','Mídia do evento 2')
  p.locator('#fill').click()
  p.locator('[name=phone]').fill('0'*11)
  p.locator('[name=terms]').check()
  p.locator('#join .primary').click()
  wait(p,'#error','Use um exemplo')
  assert op('stats')['health']==0
  send(p,1)
  s=demo(p,'state')
  assert 177<=s['expires']-s['now']<=180 and s['expires']-s['retry']==120
  assert s['attempts']==5 and s['delivery']=='SENT'
  assert not api(admin,'state')['people'][0]['online']
  p.reload()
  wait(p,'#title','Confirme')
  code=inbox(p)
  q=visit()
  assert 'code' not in demo(q,'inbox')
  assert demo(q,'verify',code).get('error')
  race=demo(p,'race',code)
  assert sum(not x.get('error') for x in race)==1
  assert demo(p,'verify',code).get('error')
  p.reload()
  wait(p,'#title','Conexão simulada ativa')
  assert op('contacts',{})['list'][0]['status']=='Recusado'
  print('OK carrossel, retomada, isolamento de caixa, corrida, uso único e consentimento opcional')
  send(q,2)
  code=inbox(q)
  wrong=str((int(code)+1)%1000000).zfill(6)
  for n in reversed(range(5)):
   verify(q,wrong)
   wait(q,'#tries',str(n)+' tentativa')
  assert demo(q,'verify',code).get('error')
  assert demo(q,'resend')['error']=='cooldown'
  op('advance',60)
  q.reload()
  q.locator('#resend').click()
  wait(q,'#tries','5 tentativa')
  newer=inbox(q)
  assert demo(q,'verify',code).get('error')
  op('advance',180)
  assert demo(q,'verify',newer).get('error')
  q.reload()
  wait(q,'#ttl','expirado')
  q.locator('#correct').click()
  wait(q,'#title','Boas-vindas')
  send(q,3,True)
  verify(q,inbox(q))
  wait(q,'#title','Conexão simulada ativa')
  c=op('contacts',{'status':'Autorizado'})['list'][0]
  assert len(op('contacts',{'exportCSV':True})['csv'].splitlines())==2
  api(admin,'withdraw',c['id'])
  assert len(op('contacts',{'exportCSV':True})['csv'].splitlines())==1
  assert demo(q,'state')['status']=='online'
  print('OK cinco erros, prazo, reenvio, troca de telefone e retirada de consentimento')
  mode('timeout')
  timeout=visit()
  send(timeout,4)
  start_timeout=time.monotonic()
  for n,value in enumerate(['offline','fail','uncertain','delay','duplicate'],5):
   mode(value)
   r=visit()
   before=op('stats')
   send(r,n)
   if value in ('offline','fail','uncertain'):
    wait(r,'#info','incerta' if value=='uncertain' else 'indisponível')
    assert 'code' not in demo(r,'inbox')
    assert demo(r,'verify',wrong).get('error')
    if value=='uncertain':
     r.reload()
     wait(r,'#info','incerta')
     assert op('stats')['posts']==before['posts']+1
     mode('normal')
     op('advance',60)
     r.reload()
     r.locator('#resend').click()
     wait(r,'#info','Abra a mensagem')
     verify(r,inbox(r))
     wait(r,'#title','Conexão simulada ativa')
   else:
    if value=='delay':
     wait(r,'#info','Aguardando')
     assert demo(r,'verify',wrong).get('error')
    wait(r,'#info','Abra a mensagem')
    assert op('stats')['posts']==before['posts']+1
   r.close()
  print('OK indisponibilidade, falha, incerteza, recuperação manual, atraso e duplicação')
  admin.goto(cfg['admin']+'/#auditoria')
  wait(admin,'tbody','Entrega incerta')
  wait(admin,'tbody','Envio aceito')
  admin.goto(cfg['admin']+'/#pessoas')
  wait(admin,'tbody','Conectado')
  wait(admin,'tbody','Falha')
  while time.monotonic()-start_timeout<36:timeout.wait_for_timeout(500)
  wait(timeout,'#info','incerta')
  assert op('stats')['review']==2
  print('OK painel e timeout de 35 segundos')
  admin.goto(cfg['admin']+'/#edit/'+a['id'])
  admin.get_by_text('Laboratório · Entrega simulada').click()
  admin.get_by_text('Atualizar contadores').click()
  print('Seções recolhíveis',admin.locator('details').count())
  wait(admin,'details p[aria-live]','Incertos 2')
  net=admin.get_by_label('Rede simulada',exact=False)
  net.select_option('ap-off')
  wait(admin,'#toast','Cenário de rede atualizado')
  assert demo(p,'state')['status']=='waiting'
  net.select_option('normal')
  expect(net).to_have_value('')
  assert demo(p,'state')['status']=='online'
  assert any(x['kind']=='reconnected' for x in api(admin,'state')['audit'])
  print('OK queda e retorno do AP, reconexão observada')
  admin.get_by_label('Resposta simulada').select_option('hold')
  wait(admin,'body','Cenário atualizado')
  print('OK controles administrativos e contadores')
  r=visit()
  send(r,10)
  wait(r,'#info','Aguardando')
  second=visit(other)
  send(second,11)
  verify(second,inbox(second))
  wait(second,'#title','Conexão simulada ativa')
  op('pause')
  assert demo(r,'state')['status']=='paused' and demo(p,'state')['status']=='online'
  op('resume')
  assert demo(r,'state')['delivery']=='invalid' and 'code' not in demo(r,'inbox')
  z=visit()
  send(z,12)
  op('advance',181)
  admin.get_by_text('Liberar resposta').click()
  wait(admin,'details p[aria-live]','Invalidados 2')
  assert demo(z,'state')['delivery']=='invalid'
  last=visit()
  send(last,13)
  op('end')
  assert demo(last,'state')['status']=='closed' and demo(second,'state')['status']=='online'
  stats=op('stats')
  print('A',stats,'B',api(admin,'stats',other['id']))
  assert stats['transactions']==stats['pending']==0 and stats['invalid']==3
  api(admin,'transport',other['id'],dict(mode='hold'))
  pending=visit(other)
  send(pending,14)
  assert demo(pending,'state')['delivery']=='PENDING'
  stop(proc)
  proc,cfg=start(cfg)
  admin=login(b,cfg)
  for v in [second,pending]:
   v.reload()
   wait(v,'#title','Boas-vindas')
   assert 'code' not in demo(v,'inbox')
  assert demo(p,'state')['status']=='closed'
  state=api(admin,'state')
  assert not any(x['online'] for x in state['people'])
  assert any(x['kind']=='restart' for x in state['audit'])
  assert op('contacts',dict(status='Retirado'))['list']
  print('PASS pausa, encerramento, eventos isolados, entrega tardia e reinício seguro')
 finally:stop(proc)
if __name__=='__main__':
 with sync_playwright() as pw:
  browser=pw.chromium.launch()
  try:run(browser)
  except Exception as exc:
   import traceback
   print(type(exc).__name__,[(Path(x.filename).name,x.lineno) for x in traceback.extract_tb(exc.__traceback__) if x.filename==__file__])
   print('verificar etapa indicada')
   sys.exit(1)
  finally:browser.close()
