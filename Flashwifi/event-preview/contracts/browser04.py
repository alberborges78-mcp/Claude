from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import hashlib,sys,re
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4190'
import os
out=Path(os.environ['FW_NIGHT_OUT']) if 'FW_NIGHT_OUT' in os.environ else Path(__file__).resolve().parents[1]/'evidencias04r1'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(locale='pt-BR',viewport={'width':1366,'height':768})
 p.set_default_timeout(4500)
 expect.set_options(timeout=4500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 l=p.locator
 def click(sel):l(sel).first.click()
 def job(key):click('[data-job="'+key+'"]')
 def title(s):expect(l('h1')).to_have_text(s)
 def nav(addr):p.goto(base+'/#'+addr)
 def fill(k,v,part=''): l(part+' [name="'+k+'"]').first.fill(v)
 def getdownload(selector,name):
  with p.expect_download() as dl:click(selector)
  dl.value.save_as(out/name)
  return (out/name).read_bytes()
 def screen(name):
  l('#toast').wait_for(state='hidden',timeout=6000)
  for w,ht in [(1920,1080),(1366,768),(768,1024),(390,844),(360,800)]:
   p.set_viewport_size(dict(width=w,height=ht))
   over=p.evaluate("""()=>[...document.querySelectorAll('html,body,#body,article,fieldset,section,header,main,form,td,.fields')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.tagName,e.className,e.scrollWidth,e.clientWidth])""")
   assert not over,(name,w,over)
   if w in [1366,390]:p.screenshot(path=out/(name+'-'+str(w)+'.png'),full_page=True)
  p.set_viewport_size(dict(width=1366,height=768))
 def doc(name):
  title('Recibo de pagamento' if name in ['recibo','quitacao'] else 'Prévia do documento')
  l('.sheet').first.wait_for()
  n=l('.sheet').count()
  data=getdownload('[data-job=pdf]',name+'.pdf')
  assert hashlib.sha256(data).hexdigest() in l('.hash').inner_text()
  assert data.startswith(b'%PDF-1.4') and data.count(b'/MediaBox [0 0 595 842]')==n
  start=int(data.split(b'startxref\n')[-1].splitlines()[0])
  assert data[start:start+4]==b'xref'
  for index,r in enumerate(data[start:].splitlines()[3:],1):
   if r==b'trailer':break
   assert data[int(r[:10]):].startswith(str(index).encode()+b' 0 obj')
  printed=p.pdf(prefer_css_page_size=True)
  assert len(re.findall(rb'/Type /Page\b',printed))==n,(name,n,len(re.findall(rb'/Type /Page\b',printed)))
  print(name,n,'A4',len(data),flush=True)
  assert not p.evaluate("()=>[...document.querySelectorAll('.sheet text')].some(t=>t.getBBox().x+t.getBBox().width>560)")
  return data
 try:
  nav('pessoas');title('Participantes — Todos os eventos')
  l('[name=event]').select_option(index=1)
  event=l('[name=event] option:checked').inner_text()
  title('Participantes — '+event)
  click('[type=reset]');title('Participantes — Todos os eventos')
  nav('auditoria');title('Auditoria')
  l('[name=event]').select_option(index=1)
  count=int(l('.foot span').inner_text().split()[0])
  with p.expect_download() as dl:click('#exportAudit')
  lines=dl.value.path().read_text('utf-8-sig').splitlines()
  assert len(lines)==count+1 and count>15 and all(event in x for x in lines[1:])
  print('Participantes + auditoria',count,flush=True)
  nav('contratos');title('Contratos')
  click('a[href="#configurar"]');title('Configurações contratuais')
  job('settings');title('Contratos')
  click('a[href="#catalogo"]');title('Catálogo de equipamentos e serviços')
  assert l('.item').count()==19
  job('blankItem');l('.item').last.locator('[name=description]').fill('Serviço de exemplo');job('catalog');title('Contratos')
  nav('eventos');title('Meus eventos')
  def pay(index,amount,received,due='',receipt=False):
   l('tbody tr').nth(index).locator('[data-cash]').click()
   dialog='#paymentDialog'
   fill('price',amount,dialog);fill('received',received,dialog)
   fill('due',due,dialog)
   if receipt:p.once('dialog',lambda d:d.accept())
   click(dialog+' .primary')
   expect(l(dialog)).not_to_be_visible()
  pay(0,'1500','500','2099-12-20')
  pay(1,'1500','0','2099-12-20')
  pay(2,'1500','500','2020-01-01')
  pay(3,'1500','100','2020-01-01')
  pay(4,'1500','0','2020-01-01')
  l('[data-cash]').nth(5).click()
  l('#paymentDialog [name=free]').check()
  expect(l('#paymentDialog [name=price]')).to_be_disabled()
  click('#paymentDialog .primary')
  screen('eventos')
  click('[title="Gerar contrato"]');title('Gerar contrato')
  assert l('#party [name=name]').input_value()
  assert l('#service [name=name]').input_value()==event
  for k,v in dict(cnpj='12345678000195',rep='Pessoa de Exemplo',cpf='11144477735',role='Diretora',trade='Horizonte fictício',address='Rua Modelo, 10, Centro',cep='66000000',city='Belém',uf='pa',email='teste@example.invalid').items():fill(k,v,'#party')
  for k,v in dict(guests='200',connections='150',extra='125,00',setup='2026-12-10T18:00',start='2026-12-10T20:00',finish='2026-12-11T01:00',remove='2026-12-11T02:00').items():fill(k,v,'#service')
  assert '5 h 0 min' in l('#duration').inner_text()
  job('addItem');job('delItem:6')
  assert not l('[name=gross],[name=parts],[name=price]').count()
  expect(l('#body')).to_contain_text('1.500,00')
  p.once('dialog',lambda d:d.accept());job('restore')
  screen('minuta')
  job('saveDraft');title('Contrato')
  click('a[href^="#minuta/"]');title('Editar minuta')
  job('preview');l('.sheet').first.wait_for()
  job('closePreview')
  job('issue')
  original=doc('contrato')
  assert original.count(b'/Type /Page ')>=3
  url=p.url
  p.reload();title('Prévia do documento')
  assert getdownload('[data-job=pdf]','contrato.pdf')==original
  click('a[href^="#ficha/"]');title('Contrato')
  screen('contrato')
  click('a[href^="#minuta/"]');title('Editar minuta')
  job('issue');expect(l('#problem')).to_contain_text('já foi emitida')
  fill('change','Alteração acordada do responsável técnico fictício.')
  job('addendum');doc('aditivo')
  p.goto(url);title('Prévia do documento')
  expect(l('.hash')).to_contain_text(hashlib.sha256(original).hexdigest())
  assert getdownload('[data-job=pdf]','contrato.pdf')==original
  click('a[href^="#ficha/"]');title('Contrato')
  click('a[href^="#termo/"]');title('Execução e encerramento')
  for k,v in dict(start='2026-12-10T20:00',finish='2026-12-11T01:00',installed='Antena e ponto de acesso',collected='Todos os itens fornecidos',incidents='Nenhuma informada',breaks='Nenhuma informada',actions='Conferência do inventário',supplier='Registro simulado',buyer='Manifestação pendente',disputes='Campo aberto para ressalvas').items():fill(k,v)
  job('term');term=doc('termo')
  assert b'Pendente de manifesta' in term
  nav('caixa');title('Relatório de recebimentos')
  expect(l('#summary')).to_contain_text('4.500,00')
  expect(l('#summary')).to_contain_text('1.100,00')
  expect(l('#summary')).to_contain_text('3.500,00')
  expect(l('.moneyCards article')).to_have_count(3)
  expect(l('.receivedParts')).to_contain_text('1.000,00')
  expect(l('.receivedParts')).to_contain_text('100,00')
  expect(l('.receivedParts')).to_contain_text('Adiantamentos de rascunhos · R$ 0,00')
  screen('recebimentos')
  for status,n in [('dev',3),('Vencido',1),('Pendente',1),('Parcial',1),('Cortesia',1),('A definir',14)]:
   l('[name=status]').select_option(status)
   expect(l('tbody tr')).to_have_count(n)
  click('[type=reset]');expect(l('tbody tr')).to_have_count(15)
  export=getdownload('[data-job=export]','recebimentos.csv')
  assert len(export.decode('utf-8-sig').splitlines())==21
  job('pdfReport')
  expect(l('.sheet').first).to_be_visible()
  report=getdownload('[data-job=pdf]','relatorio.pdf')
  assert report.count(b'/Type /Page ')>=2
  assert len(re.findall(rb'/Type /Page\b',p.pdf(prefer_css_page_size=True)))==report.count(b'/Type /Page ')
  job('returnReport')
  l('[name=status]').select_option('dev')
  assert len(getdownload('[data-job=export]','devedores.csv').decode('utf-8-sig').splitlines())==4
  click('[type=reset]');expect(l('tbody tr')).to_have_count(15)
  for i,amount in enumerate(['750','1500']):
   pay(0,'1500',amount,'2099-12-20',True)
   r=doc('recibo' if i==0 else 'quitacao')
   assert (b'PARCIAL' if i==0 else b'INTEGRAL') in r
   assert (b'250,00' if i==0 else b'750,00') in r
   nav('caixa');title('Relatório de recebimentos')
  expect(l('#body')).to_contain_text('Quitado')
  click('[data-cash]')
  assert l('[data-proof]').count()==3
  click('#paymentDialog summary')
  click('[data-proof]')
  assert getdownload('[data-job=pdf]','segunda-via.pdf')==r
  nav('eventos');title('Meus eventos')
  click('[title="Visualizar contrato"]');title('Contrato');job('duplicate');title('Editar minuta')
  l('[name=kind]').select_option('Pessoa física')
  fill('name','Nome Fictício','#party');fill('cpf','11144477735','#party')
  assert not l('.item [name=price]').count()
  job('issue');pf=doc('contrato-pf')
  assert b'Nome Fict' in pf
  click('a[href^="#ficha/"]');title('Contrato')
  l('[name=status]').select_option('Cancelado')
  p.once('dialog',lambda d:d.accept());job('status')
  expect(l('#body')).to_contain_text('Situação documental: Cancelado')
  nav('contratos');title('Contratos');screen('contratos')
  nav('caixa');title('Relatório de recebimentos');screen('recebimentos-final')
  expect(l('#summary')).to_contain_text('4.500,00')
  assert not errors,errors
  print('PASS interfaces, documentos, caixa, regressões e cinco dimensões')
 except Exception:
  print(errors,p.url,l('body').inner_text()[-480:].encode('ascii','replace'),flush=True)
  raise
 finally:b.close()





