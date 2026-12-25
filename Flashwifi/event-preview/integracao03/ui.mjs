import {formatted as fmt,actions,states,iso} from './rules.mjs'
import {icon,esc as h} from './icons.mjs'
import {editor,previewMedia} from './form.mjs'
const $=s=>document.querySelector(s)
let db,route,id,pg=1,selected,offset=0,timer,revision=0
const titles={inicio:'Visão geral',eventos:'Meus eventos',pessoas:'Participantes',auditoria:'Auditoria',edit:'Editar evento',new:'Novo evento',view:'Detalhes do evento',report:'Relatório do evento',session:'Detalhes da sessão'}
const verbs={view:'Visualizar',edit:'Editar',copy:'Duplicar',start:'Iniciar',pause:'Suspender novas entradas',resume:'Retomar entradas',end:'Encerrar antecipadamente',cancel:'Cancelar evento agendado',pessoas:'Ver participantes',report:'Ver relatório',session:'Detalhes da sessão'}
const labels={payment:'Pagamento atualizado',sent:'Código solicitado',verified:'Telefone verificado',requested:'Acesso solicitado',authorized:'Acesso autorizado',connected:'Conexão observada',reconnected:'Reconexão observada',disconnected:'Desconexão observada',revoked:'Revogação solicitada',expired:'Expiração e solicitação de revogação',revoke_ack:'Revogação confirmada',failure:'Falha de processamento',started:'Evento iniciado',saved:'Cadastro salvo',ended:'Evento encerrado',copied:'Rascunho duplicado',paused:'Entradas suspensas',resumed:'Entradas retomadas',cancelled:'Evento cancelado'}
const reasons={wrong:'Código incorreto',deadline:'Fim programado',early:'Fim antecipado',protected:'Acesso protegido',offline:'Equipamento indisponível',ack_lost:'Confirmação ausente'}
const event=k=>db.events.find(e=>e.id===k)
const people=k=>db.people.filter(p=>p.event===k)
const live=e=>actions.includes(e.state)
const now=()=>Math.floor(Date.now()/1000)+offset
const pad=n=>String(n).padStart(2,'0')
const duration=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(pad).join(':')
const badge=s=>'<span class="badge '+(['Ativo','Conectado','Sim'].includes(s)?'green':['Agendado','Autorizado'].includes(s)?'blue':['Pendente','Entradas suspensas','Rascunho'].includes(s)?'orange':s==='Falha'?'red':'')+'">'+s+'</span>'
const rows=(pairs)=>'<dl>'+pairs.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+h(v||'—')+'</dd></div>').join('')+'</dl>'
function notify(msg){
  clearTimeout(timer)
  $('#toast').textContent=msg
  $('#toast').hidden=false
  timer=setTimeout(()=>$('#toast').hidden=true,4000)
}
async function api(action,id,data){
  const res=await fetch('/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,data})})
  const r=await res.json()
  if(!res.ok)throw Error(r.error)
  return r
}
async function post(action,k,data){
  const r=await contracts.commitEvent(action,k,data)
  if(!r)return
  notify(action==='copy'?'Cópia criada em rascunho.':'Alterações salvas na demonstração.')
  if(action==='copy')location.hash='edit/'+r.id
  else if(data)location.hash='eventos'
  else await render(false)
}
function button(action,k){
  const label=verbs[action],cl='btn small '+({end:'red',cancel:'red',pause:'orange',resume:'green',start:'green',edit:'blue',copy:'orange',report:'green'}[action]||'cyan')
  const tag=['view','edit','pessoas','report','session'].includes(action)?'a':'button'
  return '<'+tag+' class="'+cl+'" title="'+label+'" aria-label="'+label+'" '+(tag==='a'?'href="#'+action+'/'+k+'"':'data-act="'+action+'" data-id="'+k+'"')+'>'+icon(({resume:'start',session:'view'})[action]||action)+'</'+tag+'>'
}
function tools(e){
  const opts=['view']
  if(!['Encerrado','Cancelado'].includes(e.state))opts.push('edit')
  opts.push('copy')
  if(e.state==='Agendado')opts.push('start','cancel')
  if(live(e))opts.push(e.state==='Ativo'?'pause':'resume','end')
  return '<div class="actions">'+opts.concat('pessoas','report').map(a=>button(a,e.id)).join('')+contracts.actionLink(e)+contracts.payTools(e)+'</div>'
}
function metrics(e){
  const p=people(e.id)
  return {unique:p.length,online:p.filter(x=>x.online).length,verified:p.filter(x=>x.session).length,yes:p.filter(x=>x.marketing).length,peak:Math.max(0,...e.points.map(a=>a[1])),pending:p.filter(x=>x.status==='Pendente').length,failed:p.filter(x=>x.failed).length}
}
function strip(items){
  return '<div class="stats">'+items.map(([k,v,i,c])=>'<div><small>'+icon(i)+k+'</small><b class="'+c+'">'+v+'</b></div>').join('')+'</div>'
}
function chart(e){
  if(!e.points.length)return '<p>Histórico de conexões indisponível.</p>'
  const pts=e.points,end=Math.max(e.starts+1,Math.min(now(),e.ends)),top=Math.max(4,Math.ceil(metrics(e).peak/4)*4)
  const x=t=>1000*(t-e.starts)/(end-e.starts)
  const d=pts.map(([t,n],i)=>(i?'H'+x(t)+'V':'M0 ')+(180-180*n/top)).join('')+'H1000'
  return '<section class="panel chart"><div class="row"><h2>Conexões ao longo do evento</h2><small class="cyan">● Simultâneas</small></div><div class="plot"><div class="axis">'+[4,3,2,1,0].map(n=>'<span>'+n*top/4+'</span>').join('')+'</div>'+
    '<svg role="img" aria-label="Pico de '+metrics(e).peak+' conexões simultâneas" viewBox="0 0 1000 180" preserveAspectRatio="none"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#45e4ed" stop-opacity=".32"/><stop offset="1" stop-color="#23adec" stop-opacity=".02"/></linearGradient></defs>'+
    [0,45,90,135,180].map(y=>'<path d="M0 '+y+'H1000" stroke="#304156" stroke-dasharray="4 4"/>').join('')+
    '<path d="'+d+'V180H0Z" fill="url(#fade)"/><path d="'+d+'" vector-effect="non-scaling-stroke" fill="none" stroke="#63e5ed" stroke-width="2.5"/></svg></div><div class="time">'+Array.from({length:7},(_,i)=>'<span>'+fmt(e.starts+(end-e.starts)*i/6,e.zone).slice(11)+'</span>').join('')+'</div></section>'
}
function countdown(){
  const el=$('#remaining')
  if(!el)return
  const e=event(selected)
  el.textContent=duration(Math.max(0,e.ends-now()))
  $('progress').value=Math.min(1,Math.max(0,(now()-e.starts)/Math.max(1,e.ends-e.starts)))
}
function overview(){
  const active=db.events.filter(live)
  const e=active.find(x=>x.id===selected)||active[0]
  selected=e?.id
  const p=db.people.filter(p=>active.some(x=>x.id===p.event))
  const cards=[['Eventos ativos',active.length,'eventos'],['Participantes conectados',p.filter(x=>x.online).length,'wifi'],['Participantes autenticados',p.filter(x=>x.session).length,'check'],['Contatos para marketing',p.filter(x=>x.marketing).length,'heart']]
  let html='<div class="cards">'+cards.map(([label,n,i])=>'<article><div><i>'+icon(i)+'</i>'+label+'</div><b>'+n+'</b></article>').join('')+'</div>'
  if(!e)return html+'<section class="panel">Nenhum evento ativo. <a href="#eventos">Ver meus eventos</a></section>'
  const m=metrics(e)
  if(active.length>1)html+='<label>Acompanhar evento<select id="active">'+opts(active.map(x=>[x.id,x.name]),e.id)+'</select></label>'
  return html+'<section class="panel focus"><div class="row"><div><div class="tools">'+badge(e.state)+'<small>'+h(e.zone)+'</small></div><h2>'+h(e.name)+'</h2><p>'+h(e.client)+'</p></div><div class="clock"><small>'+icon('clock')+'Tempo restante</small><b id="remaining"></b></div></div>'+
    '<div class="info"><span>'+icon('location')+h(e.place)+'</span><span>'+icon('wifi')+h(e.network)+'</span></div>'+
    '<progress aria-label="Progresso temporal" max="1"></progress><div class="row dates"><span>Início <b>'+fmt(e.starts,e.zone)+'</b></span><span>Encerramento <b>'+fmt(e.ends,e.zone)+'</b></span></div>'+
    strip([['Pico simultâneo',m.peak,'report','green'],['Participantes únicos',m.unique,'pessoas','blue'],['Autenticações pendentes',m.pending,'clock','orange'],['Falhas de autenticação',m.failed,'cancel','red'],['Download','Indisponível','down',''],['Upload','Indisponível','up','']])+
    '</section>'+chart(e)+'<div class="tools"><a href="#pessoas/'+e.id+'" class="btn">Ver participantes</a><a href="#report/'+e.id+'" class="btn">Ver relatório</a></div>'
}
function details(e,report){
  const m=metrics(e)
  return '<section class="panel"><div class="row"><h2>'+h(e.name)+'</h2>'+badge(e.state)+'</div>'+
    rows([['Contratante',e.client],['Local',e.place],['Tipo',e.type],['Início',fmt(e.starts,e.zone)],['Encerramento',fmt(e.ends,e.zone)],['Duração',e.starts&&e.ends?duration(e.ends-e.starts):null],['Fuso horário',e.zone],['Rede',e.network],...report?[]:[['Equipamento',e.router],['Ponto de acesso',e.ap],['WhatsApp',e.phone],['Observações internas',e.notes],['Boas-vindas',e.welcome],['Mensagem',e.message],['Termos',e.terms],['Consentimento',e.consent],['Início automático',e.auto?'Sim':'Não'],['Mídias',String(e.slides.length)]]])+
    (report?strip([['Participantes únicos',m.unique,'pessoas','blue'],['Pico simultâneo',m.peak,'wifi','green'],['Autenticações',m.verified,'check','cyan'],['Falhas',m.failed,'cancel','red'],['Marketing autorizado',m.yes,'heart','orange'],['Consumo de internet','Indisponível','down','']]):'<div id="slides">'+[e.logo,...e.slides].filter(Boolean).map(previewMedia).join('')+'</div>'+tools(e))+'</section>'+chart(e)+(report?'<button id="print" class="primary">Imprimir relatório</button>':'')
}
const opts=(pairs,val)=>pairs.map(x=>{const [k,name]=Array.isArray(x)?x:[x,x];return '<option value="'+h(k)+'" '+(val===k?'selected':'')+'>'+h(name)+'</option>'}).join('')
function filters(){
  const input=(k,l,type='search')=>'<label>'+l+'<input name="'+k+'" type="'+type+'"></label>'
  const select=(k,l,values)=>'<label>'+l+'<select name="'+k+'"><option value="">Todos</option>'+opts(values,k==='event'?id:null)+'</select></label>'
  return '<form id="filters" class="panel">'+input('q',route==='eventos'?'Nome':'Pesquisa')+(route==='eventos'?input('client','Contratante')+input('from','De','date')+input('to','Até','date')+select('state','Situação',states):
    select('event','Evento',db.events.map(e=>[e.id,e.name]))+(route==='pessoas'?select('status','Conexão',['Conectado','Desconectado','Autorizado','Pendente','Expirado','Falha'])+select('marketing','Consentimento',['Sim','Não']):select('kind','Ação',Object.entries(labels))))+
    '<button type="reset">MOSTRAR TODOS</button></form><div id="results" class="panel"></div>'
}
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
function table(){
  const f=Object.fromEntries(new FormData($('#filters')))
  const match=(v,q=f.q)=>norm(v).includes(norm(q))
  const eq=(k,v)=>!f[k]||f[k]===v
  let list,heads,row
  if(route==='eventos'){
    heads=['Evento','Contratante','Data','Início','Encerramento','Participantes','Situação','Contratado','Recebido','Saldo','Pagamento','Ações']
    list=db.events.filter(e=>match(e.name)&&match(e.client,f.client)&&eq('state',e.state)&&(!f.from||e.ends&&iso(fmt(e.ends,e.zone))>=f.from)&&(!f.to||e.starts&&iso(fmt(e.starts,e.zone))<=f.to))
    row=e=>{
      const a=fmt(e.starts,e.zone),b=fmt(e.ends,e.zone)
      return [h(e.name),h(e.client),a.slice(0,10),a.slice(11)||'—',b.slice(0,10)===a.slice(0,10)?b.slice(11)||'—':b,people(e.id).length,badge(e.state),...contracts.columns(e),tools(e)]
    }
  }else if(route==='pessoas'){
    heads=['Nome','WhatsApp','Evento','Entrada','Última atividade','Conexão','Verificado','Marketing','Sessão']
    list=db.people.filter(p=>eq('event',p.event)&&match(p.name+' '+p.phone+' '+event(p.event).name)&&eq('status',p.status)&&eq('marketing',p.marketing?'Sim':'Não')).reverse()
    row=p=>{
      const e=event(p.event)
      return [h(p.name),p.phone,h(e.name),fmt(p.entry,e.zone),fmt(p.last,e.zone),badge(p.status),p.session?'Sim':'Não',p.marketing?'Sim':'Não',p.session?button('session',p.session):'—']
    }
  }else{
    heads=['Data e hora','Evento','Sessão','Participante','Equipamento','Ação','Resultado','Motivo']
    list=db.audit.filter(a=>eq('event',a.event)&&eq('kind',a.kind)&&match([a.session,a.name,a.router,labels[a.kind],event(a.event).name].join(' ')))
    row=a=>[fmt(a.at,event(a.event).zone),h(event(a.event).name),a.session?'<a class="mono" href="#session/'+a.session+'">'+a.session+'</a>':'—',h(a.name||'—'),h(a.router),labels[a.kind],a.kind==='failure'?badge('Falha'):'Registrado',a.kind==='payment'?h(a.reason):reasons[a.reason]||'—']
  }
  if(route==='pessoas'){
    const heading=$('#page header h1')
    heading.textContent='Participantes — '+(f.event?event(f.event).name:'Todos os eventos')
    heading.style.overflowWrap='anywhere'
  }
  if(route==='auditoria'){
    let button=$('#exportAudit')
    if(!button){
      button=document.createElement('button')
      button.id='exportAudit'
      button.type='button'
      button.className='primary btn'
      button.textContent='Exportar CSV'
      $('#page header').append(button)
    }
    button.disabled=!list.length
    button.title='Exportar todos os registros filtrados ('+list.length+')'
    button.onclick=()=>{
      const cell=value=>{
        let s=String(value??'')
        if(/^[\s\u0000-\u001f]*[=+@-]|^[\r\n\t]/.test(s))s="'"+s
        return '"'+s.replaceAll('"','""')+'"'
      }
      const rows=list.map(a=>[fmt(a.at,event(a.event).zone),event(a.event).name,a.session||'—',a.name||'—',a.router,labels[a.kind],a.kind==='failure'?'Falha':'Registrado',a.kind==='payment'?a.reason:reasons[a.reason]||'—'])
      const csv=[heads,...rows].map(r=>r.map(cell).join(';')).join('\r\n')
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}))
      link.download='auditoria-'+(f.event?event(f.event).name.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,70):'todos')+'-'+new Date().toISOString().slice(0,10)+'.csv'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }
  }
  const pages=Math.max(1,Math.ceil(list.length/15))
  pg=Math.max(1,Math.min(pg,pages))
  $('#results').innerHTML='<table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+list.slice((pg-1)*15,pg*15).map(item=>'<tr>'+row(item).map((v,i)=>'<td data-label="'+heads[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
    (!list.length?'<p>Nenhum registro encontrado.</p>':'')+'<div class="row foot"><span>'+list.length+' registros · Página '+pg+' de '+pages+'</span><div class="tools"><button data-step="-1" '+(pg===1?'disabled':'')+'>Anterior</button><button data-step="1" '+(pg===pages?'disabled':'')+'>Próxima</button></div></div>'
}

async function refresh(){
  const r=await fetch('/state',{headers:{'X-Event-Catalog':'1'}})
  if(!r.ok)throw Error('Prévia indisponível.')
  db=await r.json()
  if(db.needsCatalog){
    await contracts.bootEvents(true)
    db=await (await fetch('/state')).json()
  }
  offset=db.now-Math.floor(Date.now()/1000)
}
async function render(reset=true){
  const rev=++revision
  const prev=!reset&&$('#filters')?Object.fromEntries(new FormData($('#filters'))):null
  ;[route,id]=location.hash.slice(1).split('/')
  if(!Object.hasOwn(titles,route))route='inicio'
  if(reset)pg=1
  await contracts.bootEvents()
  await refresh()
  await contracts.load()
  const e=['view','edit'].includes(route)?await api('read',id):event(id)
  if(rev!==revision)return
  if(['view','edit','report'].includes(route)&&!e?.id){location.hash='eventos';return}
  const root=['edit','view','report','new'].includes(route)?'eventos':route==='session'?'pessoas':route
  for(const a of document.querySelectorAll('nav a'))a.setAttribute('aria-current',a.hash==='#'+root?'page':'false')
  const title=titles[route]
  document.title=title+' · Eventos · Flash WiFi'
  $('#page').innerHTML='<header><div><small>EVENTOS <span> / </span> DADOS SIMULADOS</small><h1>'+title+'</h1></div>'+
    (['inicio','eventos'].includes(route)?'<a class="primary btn" href="#new">+ NOVO EVENTO</a>':root!==route?'<a class="btn" href="#'+root+'">← Voltar</a>':'')+'</header><div id="body"></div>'
  const b=$('#body')
  b.classList.toggle('eventGrid',route==='eventos')
  if(contracts.titleMap[route])contracts.draw()
  else if(route==='inicio'){b.innerHTML=overview();countdown()}
  else if(['new','edit'].includes(route))editor(e||{},post,contracts)
  else if(['view','report'].includes(route))b.innerHTML=details(e,route==='report')
  else if(route==='session'){
    const p=db.people.find(x=>x.session===id)
    if(!p){location.hash='pessoas';return}
    const ev=event(p.event)
    b.innerHTML='<section class="panel"><h2>'+h(p.name)+'</h2>'+rows([['Evento',ev.name],['Sessão',id],['Conexão',p.status],['WhatsApp',p.phone],['Equipamento',ev.router],['Rede',ev.network],['Entrada',fmt(p.entry,ev.zone)],['Última atividade',fmt(p.last,ev.zone)],['Marketing',p.marketing?'Sim':'Não']])+
      '<h3>Histórico</h3>'+db.audit.filter(a=>a.session===id).map(a=>'<p>'+fmt(a.at,ev.zone)+' · '+labels[a.kind]+'</p>').join('')+'</section>'
  }else{
    b.innerHTML=filters()
    const f=$('#filters')
    if(prev)for(const [k,v] of Object.entries(prev))f.elements[k].value=v
    f.onsubmit=ev=>ev.preventDefault()
    f.oninput=()=>{pg=1;table()}
    f.onreset=ev=>{ev.preventDefault();for(const x of f.querySelectorAll('select,input'))x.value='';pg=1;table()}
    table()
  }
  if(reset){window.scrollTo(0,0);$('main').focus({preventScroll:true})}
}
function go(){render().catch(()=>notify('Falha ao carregar a prévia local.'))}
window.onhashchange=go
const menu=$('#menu')
function toggle(open){$('aside').classList.toggle('open',open);menu.setAttribute('aria-expanded',String(open))}
menu.onclick=()=>toggle(!$('aside').classList.contains('open'))
$('#nav').onclick=()=>toggle(false)
document.onkeydown=ev=>{if(ev.key==='Escape'&&$('aside').classList.contains('open')){toggle(false);menu.focus()}}
document.querySelectorAll('nav>*').forEach((el,i)=>el.insertAdjacentHTML('afterbegin',icon(['inicio','pessoas','eventos','inicio','eventos','auditoria','pessoas','auditoria','sales','sales','plans'][i])))
document.onclick=async ev=>{
  const btn=ev.target.closest('button')
  if(!btn)return
  if(btn.id==='print')return window.print()
  if(btn.dataset.step){pg+=Number(btn.dataset.step);table();$('#results').scrollIntoView();return}
  const {act,k,id}=btn.dataset
  if(!act)return
  if(act!=='copy'){
    const d=$('dialog')
    $('#question').textContent=verbs[act]+'?'
    $('#warning').textContent=event(id).name+' · '+({pause:'As conexões existentes serão mantidas.',end:'Somente as sessões deste evento serão revogadas.',resume:'Novas entradas serão permitidas.',cancel:'O agendamento será cancelado.',start:'O início será antecipado para agora.'})[act]
    d.returnValue=''
    d.showModal()
    await new Promise(resolve=>d.onclose=resolve)
    if(d.returnValue!=='ok')return
  }
  try{await post(act,id)}catch(err){notify(err.message)}
}
document.onchange=ev=>{if(ev.target.id==='active'){selected=ev.target.value;$('#body').innerHTML=overview();countdown()}}
setInterval(countdown,1000)
setInterval(async()=>{
  if(document.hidden||route!=='inicio'||!$('#body')||$('#body').contains(document.activeElement))return
  const rev=revision
  try{
    await refresh()
    if(rev===revision&&route==='inicio'){$('#body').innerHTML=overview();countdown()}
  }catch{notify('Atualização indisponível. Confira o servidor local.')}
},5000)
// Módulo gerado por contracts/build.mjs
const contracts=(function createContracts(){
// Inteiros em centavos. A segunda casa do percentual representa pontos-base.
const methods=['Pix','Dinheiro','Transferência','Cartão','Boleto','Outro']
const statusDoc=['Rascunho','Emitido','Aguardando assinatura','Assinado','Cancelado','Encerrado']
const statusPay=['Pendente','Parcialmente pago','Quitado','Vencido','Cancelado']
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Belem'}).format(new Date())
const br=d=>d?d.slice(0,10).split('-').reverse().join('/')+(d.length>10?' '+d.slice(11,16):''):'—'
const reais=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replaceAll('\u00a0',' ')
const must=(v,msg)=>{if(!v)throw Error(msg)}
function cents(v){
  const s=String(v||'0').replace(/^R\$\s*/,'').trim()
  must(/^(?:\d+|\d{1,3}(?:\.\d{3})+)(,\d{1,2})?$/.test(s),'Use valores positivos no formato 1.000,00.')
  const [a,b='']=s.replaceAll('.','').split(',')
  const n=Number(a+b.padEnd(2,'0'))
  must(Number.isSafeInteger(n)&&n<=99999999999,'Limite de R$ 999.999.999,99.')
  return n
}
function taxId(value,company=false){
  const digits=value.replace(/[.\/-]/g,'')
  if(!/^\d+$/.test(digits)||digits.length!==(company?14:11)||/^(.)\1+$/.test(digits))return false
  for(const i of [digits.length-2,digits.length-1]){
    let s=0
    for(let j=0;j<i;j++)s+=Number(digits[j])*(company?(i-j-1)%8+2:i-j+1)
    const r=s%11
    if((r<2?0:11-r)!==Number(digits[i]))return false
  }
  return true
}
function totals(d){
  const gross=d.mode==='Pacote fechado'?cents(d.gross):d.items.reduce((sum,x)=>sum+cents(x.price)*Number(x.qty),0)
  must(Number.isSafeInteger(gross)&&gross<=99999999999,'Confira os valores e as quantidades.')
  let discount=cents(d.discount)
  if(d.discountType==='%'){
    must(discount<=10000,'Desconto acima de 100%.')
    discount=Math.floor((gross*discount+5000)/10000)
  }
  const total=gross-discount+cents(d.plus)+cents(d.travel)
  const entry=cents(d.entry)
  must(discount<=gross&&total<=99999999999&&entry<=total,'Confira desconto, entrada e valor líquido.')
  return {gross,discount,total,entry}
}
function plan(d){
  const {total,entry}=totals(d)
  const n=Number(d.parts)
  must(total>0&&Number.isInteger(n)&&n>=1&&n<=60,'Informe um valor positivo e de 1 a 60 parcelas.')
  const left=total-entry,base=Math.floor(left/n)
  must(!left||base>0,'Cada parcela precisa ter pelo menos um centavo.')
  const rows=entry?[{label:'Entrada',amount:entry,due:d.entryDate}]:[]
  if(left)for(let i=0;i<n;i++){
    const first=new Date(d.due+'T12:00:00Z')
    must(Number.isFinite(+first),'Informe o primeiro vencimento.')
    const date=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+i+1,0))
    date.setUTCDate(Math.min(first.getUTCDate(),date.getUTCDate()))
    rows.push({label:'Parcela '+(i+1)+'/'+n,amount:base+(i<left%n?1:0),due:d.dates?.[i]||date.toISOString().slice(0,10)})
  }
  must(rows.every((x,i)=>x.due&&(!i||x.due>=rows[i-1].due)),'Informe os vencimentos em ordem cronológica.')
  return rows
}
const latest=c=>c.versions.at(-1)
const paid=(c,i)=>c.payments.filter(x=>i===undefined||x.index===i).reduce((sum,x)=>sum+x.amount,0)
function bills(c,day=today()){
  if(!latest(c))return []
  return latest(c).data.plan.map((r,i)=>{
    const received=paid(c,i),balance=r.amount-received
    const status=c.voided?'Cancelado':!balance?'Quitado':r.due<day?'Vencido':received?'Parcialmente pago':'Pendente'
    return {...r,received,balance,status,i}
  })
}
function financial(c){
  const rows=bills(c)
  return c.voided?'Cancelado':!rows.length?'Pendente':rows.every(x=>!x.balance)?'Quitado':rows.some(x=>x.status==='Vencido')?'Vencido':paid(c)?'Parcialmente pago':'Pendente'
}
function receive(c,index,amount,date,method,reference){
  const bill=bills(c)[index]
  must(bill&&!c.voided&&amount>0&&amount<=bill.balance,'Valor inválido ou superior ao saldo.')
  must(date&&date<=today()&&methods.includes(method),'Verifique a data e a forma de recebimento.')
  must(reference.trim()&&!c.payments.some(x=>x.reference===reference.trim()),'Referência já registrada ou vazia.')
  const p={index,amount,date,method,reference:reference.trim(),version:c.versions.length,balance:latest(c).data.total-paid(c)-amount}
  c.payments.push(p)
  return p
}
function words(value){
  const units='zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' ')
  function group(n){
    if(n<20)return units[n]
    if(n===100)return 'cem'
    const base=n<100?10:100
    const names=(base===10?'_ _ vinte trinta quarenta cinquenta sessenta setenta oitenta noventa':'_ cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos').split(' ')
    return names[Math.floor(n/base)]+(n%base?' e '+group(n%base):'')
  }
  let n=Math.floor(value/100),parts=[]
  const tail=value%100
  for(const [scale,label] of [[1000000,' milhões'],[1000,' mil'],[1,'']]){
    const q=Math.floor(n/scale)%1000
    if(q)parts.push((parts.length?(q<100||q%100===0?' e ':' '):'')+(scale===1000&&q===1?'mil':group(q)+(scale===1000000&&q===1?' milhão':label)))
  }
  return (n?parts.join('')+(n===1?' real':n%1000000?' reais':' de reais'):'')+(tail?(n?' e ':'')+group(tail)+(tail===1?' centavo':' centavos'):'')||'zero reais'
}
async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
function serial(state,prefix){
  const key=prefix+'-'+today().slice(0,4)
  state.seq[key]=(state.seq[key]||0)+1
  return key+'-'+String(state.seq[key]).padStart(4,'0')
}
function csv(rows){
  return '\uFEFF'+rows.map(r=>r.map(value=>{
    let s=String(value??'')
    if(/^\s*[=+@-]|^[\r\n\t]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }).join(';')).join('\r\n')
}
const simpleMethods=['Pix','Dinheiro','Transferência','Cartão de crédito','Cartão de débito','Boleto','Outro']
function checkValue(v){
  must(v.total===null||Number.isSafeInteger(v.total)&&v.total>=0,'Valor contratado inválido.')
  must(Number.isSafeInteger(v.received)&&v.received>=0&&v.received<=(v.total??0),'Recebimento superior ao contratado ou inválido.')
  must(!v.free||v.total===0&&!v.received,'Cortesia exige valores zerados.')
  must(v.free||v.total!==0,'Informe valor positivo, deixe a definir ou marque cortesia.')
  return v
}
function paymentState(v,date=today()){
  if(v.free)return 'Cortesia'
  if(v.total==null)return 'A definir'
  if(v.total===v.received)return 'Quitado'
  if(v.due&&v.due<date)return 'Vencido'
  return v.received?'Parcial':'Pendente'
}
function eventLine(e,v,date=today()){
  const cancelled=e.state==='Cancelado'
  const draft=e.state==='Rascunho'
  const status=draft&&!v.free&&v.total!=null?'Rascunho':paymentState(v,date)
  return {e,...v,cancelled,draft,status,balance:cancelled||draft||v.total==null?0:v.total-v.received}
}
function aggregate(lines){
  const totals={total:0,received:0,balance:0}
  for(const r of lines){
    if(!r.cancelled&&!r.draft)totals.total+=r.total??0
    totals.received+=r.received
    totals.balance+=r.balance
  }
  return totals
}
function paymentDelta(old,v){
  checkValue(v)
  must(!(v.free&&old.received),'Corrija o recebimento anterior antes de marcar cortesia.')
  return v.received-old.received
}

// O nome pertence ao download, nunca ao documento persistido ou à entrada do hash.
function pdfFilename(file,data){
  const receipt=file.kind==='Recibo'
  if(!receipt&&file.kind!=='Contrato')return file.kind+'-'+file.hash.slice(0,12)+'.pdf'
  const prefix=receipt?'RECIBO-':'CONTRATO-'
  const raw=receipt?data?.name:data?.client?.name
  const clean=String(raw??'').normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,'')
    .trim()
  // Limite em unidades UTF-16, sem cortar pares substitutos.
  let name=''
  for(const ch of clean){
    if(prefix.length+name.length+ch.length+4>255)break
    name+=ch
  }
  name=name.replace(/[. ]+$/u,'')||(receipt?'Evento':'Contratante')
  return prefix+name+'.pdf'
}

const heading='CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONECTIVIDADE E ACESSO À INTERNET PARA EVENTOS'
const notice='A conexão via satélite é compartilhada. Chuvas intensas, tempestades, condições atmosféricas adversas, obstruções da antena, interferências, falta de energia e indisponibilidade da operadora podem afetar o serviço. O desempenho varia com a quantidade de usuários simultâneos, a distância dos pontos de acesso e as características dos dispositivos utilizados. Salvo contratação expressa em sentido contrário, não se garante alta velocidade, velocidade mínima individual ou desempenho constante. Permanecem assegurados os direitos legais aplicáveis.'
const clauses=`01. Partes. As partes identificadas no quadro inicial ajustam a prestação descrita neste instrumento. Cada representante deve comprovar os poderes necessários antes da assinatura.
02. Objeto. A contratada disponibilizará conectividade temporária e acesso compartilhado à internet para o evento indicado.
03. Serviços. O escopo compreende os itens selecionados no quadro de fornecimento. Alterações serão documentadas e aprovadas por ambas as partes.
04. Equipamentos. A propriedade dos bens identificados como pertencentes à contratada permanece com ela, inclusive durante a montagem e a operação.
05. Local. A instalação ocorrerá no endereço indicado. Mudança de local depende de avaliação técnica e acordo prévio sobre prazos e custos.
06. Períodos. Montagem e desmontagem são etapas distintas. O tempo de internet contratado corresponde exclusivamente à janela de operação indicada.
07. Obrigações da contratada. Compete à contratada instalar, testar e operar os recursos contratados, orientar o responsável local e registrar e tratar falhas com diligência.
08. Obrigações do contratante. O contratante fornecerá informações corretas, autorizações necessárias, acesso ao espaço e contato de apoio durante toda a execução.
09. Energia. As partes verificarão previamente pontos de alimentação, aterramento e proteção compatíveis. O contratante disponibilizará a alimentação acordada e informará riscos ou interrupções.
10. Disponibilidade do local. O contratante garantirá entrada da equipe nos horários previstos e área segura de montagem. Impedimentos serão comunicados e registrados.
11. Visibilidade do céu. A antena via satélite exige campo de visão livre. A equipe avaliará obstáculos e proporá reposicionamento seguro sempre que possível.
12. Clima. Em tempestades ou outras condições adversas a equipe adotará medidas de segurança, comunicará impactos e retomará a operação assim que possível.
13. Operadora. Em caso de oscilação ou indisponibilidade da operadora, a contratada verificará a causa, buscará suporte e comunicará ao contratante as providências e a evolução.
14. Compartilhamento. Os usuários dividem os recursos da rede. Aplicações críticas devem ser informadas antes da contratação para avaliação específica.
15. Velocidade. As limitações técnicas destacadas integram esta minuta. Garantias específicas de desempenho exigem descrição expressa de parâmetros e forma de aferição.
16. Capacidade e cobertura. O dimensionamento considera as estimativas e áreas informadas. Mudanças de público ou disposição física poderão exigir nova avaliação.
17. Interferências. Paredes, estruturas metálicas e outras redes podem reduzir a cobertura. A equipe verificará ajustes viáveis e registrará limitações relevantes.
18. Uso lícito. As partes orientarão os usuários sobre o uso lícito e seguro da conexão. Medidas de contenção deverão ser proporcionais e respeitar os direitos aplicáveis.
19. Guarda. As partes combinarão local protegido para os equipamentos, controlarão o acesso de terceiros e registrarão a entrega e o recolhimento dos bens.
20. Danos e extravios. Avarias e perdas serão documentadas e apuradas com participação das partes, considerando desgaste normal, nexo causal e responsabilidade comprovada.
21. Pagamento. O preço, forma e vencimentos constam do quadro financeiro. O recebimento será registrado pelo valor efetivamente pago.
22. Inadimplência. A parte credora comunicará a pendência, permitindo conferência e regularização. Nenhum encargo adicional é fixado automaticamente por esta minuta.
23. Prorrogação. Horas adicionais dependem de disponibilidade e autorização documentada, com indicação do período, preço e responsável pela aprovação.
24. Cancelamento e reagendamento. A parte interessada comunicará a outra por escrito. Serão avaliados nova data, custos comprovados e restituições cabíveis, sem retenção automática e respeitando os direitos legais.
25. Caso fortuito e força maior. A parte afetada informará o ocorrido, registrará seus efeitos e buscará reduzir os prejuízos. As partes avaliarão continuidade, reagendamento ou solução proporcional.
26. Privacidade. As partes tratarão apenas dados necessários às finalidades informadas, com fundamento aplicável, segurança, acesso restrito e retenção justificada. O uso para marketing é separado e facultativo.
27. Rescisão. O descumprimento será comunicado com oportunidade de correção quando cabível. Se houver rescisão, serão apurados serviços realizados, pagamentos e restituições, preservados os direitos legais.
28. Comunicações. As partes usarão os contatos indicados e manterão evidência das comunicações relevantes, inclusive alterações e autorizações.
29. Comprovação. O termo de execução poderá registrar horários, ocorrências, métricas agregadas e ressalvas. Sua emissão ou o silêncio do contratante não implicam aceite.
30. Conflitos e foro. As partes buscarão solução consensual, sem impedir o acesso ao Judiciário. Aplica-se o foro competente segundo a legislação, resguardados os direitos do consumidor.
31. Assinaturas e testemunhas. As partes revisarão o documento e poderão assiná-lo fisicamente com as testemunhas identificadas nos campos próprios. A geração automática não comprova assinatura nem garante força executiva.`
const stock=['Antena Starlink','Roteador MikroTik','Access Point Grandstream GWN7660E','Switch','Switch PoE','Fonte de alimentação','Nobreak','Cabeamento de rede','Extensões elétricas','Suportes e estruturas','Infraestrutura de fixação','Sistema FlashWiFi Hotspot','Portal personalizado','Autenticação por WhatsApp','Monitoramento remoto','Suporte técnico presencial','Instalação e configuração','Deslocamento','Desmontagem']
const conditions=['Propriedade da contratada','Serviço','Locação de terceiro','Fornecimento ao contratante']
const initial=()=>({rev:0,seq:{},contracts:[],catalog:stock.map((description,i)=>({description,brand:'',model:'',qty:1,unit:i<11?'un.':'serviço',note:'',condition:conditions[i<11?0:1],price:''})),
  provider:{name:'Conectividade Exemplo Ltda. (fictícia)',trade:'FlashWiFi Demonstração',cnpj:'11.222.333/0001-81',ie:'',im:'',address:'Rua de Demonstração, 100, Centro',cep:'66000-000',city:'Belém',uf:'PA',rep:'Representante de Exemplo',cpf:'123.456.789-09',role:'Administradora',phone:'(91) 99000-0000',email:'contato@example.invalid',pix:'PIX DE DEMONSTRAÇÃO • NÃO PAGAR',bank:'Banco fictício • sem movimentação',commercial:'Pagamento nas datas do quadro financeiro. Alterações dependem de aprovação escrita.',penalties:'',template:clauses}})
const example={kind:'Pessoa jurídica',name:'Produções Modelo Ltda. (fictícia)',trade:'Modelo Eventos',cnpj:'12.345.678/0001-95',address:'Alameda Fictícia, 20, Centro',cep:'66000-000',city:'Belém',uf:'PA',rep:'Pessoa de Exemplo',cpf:'111.444.777-35',role:'Diretora',phone:'(91) 99000-0000',email:'exemplo@example.invalid'}
function timeInput(n,zone){
  if(!n)return ''
  const t=fmt(n,zone)
  return iso(t)+'T'+t.slice(11)
}
function makeDraft(e,state){
  const p=state.provider
  return {event:e.id,name:e.name,type:e.type,place:e.place,address:e.place,local:e.client,phone:e.phone,zone:e.zone,
    setup:timeInput(e.starts?e.starts-3600:null,e.zone),start:timeInput(e.starts,e.zone),finish:timeInput(e.ends,e.zone),remove:timeInput(e.ends?e.ends+3600:null,e.zone),
    client:{kind:'Pessoa jurídica',name:e.client,phone:e.phone},guests:'',connections:'',extra:'',notes:'',
    items:[0,1,2,11,16,18].map(i=>state.catalog[i]).filter(Boolean).map(x=>({...x})),
    template:p.template,commercial:p.commercial,penalties:p.penalties,change:''}
}
function durationText(a,b){
  const mins=(Date.parse(b+'Z')-Date.parse(a+'Z'))/60000
  return mins>0?Math.floor(mins/60)+' h '+mins%60+' min':'Horário incompatível'
}
function validateParty(p,org){
  must(p.name?.trim()&&p.address?.trim()&&p.city?.trim()&&/^[A-Z]{2}$/.test(p.uf)&&/^\d{5}-\d{3}$/.test(p.cep),'Confira nome, endereço, CEP e UF.')
  must(taxId(p.cpf),'Confira o CPF informado.')
  if(org)must(taxId(p.cnpj,true)&&p.rep?.trim()&&p.role?.trim(),'Confira o CNPJ, representante e cargo.')
  else must(p.name.trim().includes(' '),'Informe o nome completo.')
  must(/^\d{10,11}$/.test(p.phone.replace(/\D/g,''))&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email),'Confira telefone e e-mail.')
}
function validateDraft(d){
  validateParty(d.provider,true)
  validateParty(d.client,d.client.kind==='Pessoa jurídica')
  must([d.name,d.type,d.place,d.local,d.address,d.setup,d.start,d.finish,d.remove,d.template].every(x=>x?.trim()),'Preencha os dados da prestação e da minuta.')
  must(d.setup<=d.start&&d.start<d.finish&&d.finish<=d.remove,'Confira a ordem de montagem, início, encerramento e desmontagem.')
  must(/^\d{10,11}$/.test(d.phone.replace(/\D/g,'')),'Confira o telefone do responsável.')
  must([d.guests,d.connections].every(x=>Number.isInteger(+x)&&+x>0),'Informe as estimativas de convidados e conexões.')
  must(d.items.length&&d.items.every(x=>x.description.trim()&&x.unit.trim()&&Number.isInteger(+x.qty)&&+x.qty>0),'Inclua itens com descrição, quantidade e unidade.')
  cents(d.extra)
  must(d.eventValue.total!=null,'Defina o valor no evento ou marque cortesia antes de emitir.')
  checkValue(d.eventValue)
}

// Uma lista de operações por página alimenta tanto a prévia SVG quanto o PDF.
const cp={'–':150,'—':151,'•':149,'“':147,'”':148,'’':146,'…':133,'€':128}
function binaryText(s){
  return Array.from(s,c=>String.fromCharCode(cp[c]??(c.charCodeAt(0)<=255?c.charCodeAt(0):63))).join('').replace(/[()\\]/g,'\\$&')
}
function encodePDF(pages,images){
  const objects=['','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>','']
  const add=s=>objects.push(s)
  const refs=images.map(img=>{
    const bytes=atob(img.src.split(',')[1])
    return add('<< /Type /XObject /Subtype /Image /Width '+img.w+' /Height '+img.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n'+bytes+'\nendstream')
  })
  const kids=pages.map(ops=>{
    let stream=''
    for(const o of ops){
      const y=842-o.y
      if(o.image!==undefined)stream+='q '+o.w+' 0 0 '+o.h+' '+o.x+' '+(y-o.h)+' cm /Im'+o.image+' Do Q\n'
      else if(o.line)stream+='0.77 0.82 0.87 RG 0.65 w '+o.x+' '+y+' m 551 '+y+' l S\n'
      else stream+='BT '+(o.accent?'0.01 0.34 0.40':'0.08 0.14 0.22')+' rg /F'+(o.bold?2:1)+' '+o.size+' Tf '+o.x+' '+y+' Td ('+binaryText(o.text)+') Tj ET\n'
    }
    const id=add('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream')
    return add('<< /Type /Page /Parent 4 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 2 0 R /F2 3 0 R >> /XObject << '+refs.map((r,i)=>'/Im'+i+' '+r+' 0 R').join(' ')+' >> >> /Contents '+id+' 0 R >>')
  })
  objects[0]='<< /Type /Catalog /Pages 4 0 R >>'
  objects[3]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.map(n=>n+' 0 R').join(' ')+'] >>'
  let out='%PDF-1.4\n',xref='0000000000 65535 f \n'
  objects.forEach((s,i)=>{xref+=String(out.length).padStart(10,'0')+' 00000 n \n';out+=(i+1)+' 0 obj\n'+s+'\nendobj\n'})
  out+='xref\n0 '+(objects.length+1)+'\n'+xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF'
  return Uint8Array.from(out,c=>c.charCodeAt(0))
}
function pageSVG(file){
  return file.pages.map(ops=>'<svg class="sheet" role="img" aria-label="Página do documento" viewBox="0 0 595 842" xmlns="http://www.w3.org/2000/svg">'+ops.map(o=>{
    const xy=' x="'+o.x+'" y="'+o.y+'"'
    if(o.image!==undefined)return '<image'+xy+' width="'+o.w+'" height="'+o.h+'" href="'+h(file.images[o.image].src)+'"/>'
    if(o.line)return '<path d="M44 '+o.y+'H551" stroke="#c5d2de"/>'
    return '<text'+xy+' font-family="Arial" font-weight="'+(o.bold?700:400)+'" font-size="'+o.size+'" fill="'+(o.accent?'#035766':'#142438')+'">'+h(o.text)+'</text>'
  }).join('')+'</svg>').join('')
}
async function paper(d,kind,number,date,version,other={}){
  const pages=[],images=[],ctx=document.createElement('canvas').getContext('2d')
  const p=d.provider,c=d.client
  let ops,y
  const text=(s,x,y,size=10,bold=false,accent=false)=>ops.push({text:s,x,y,size,bold,accent})
  const line=y=>ops.push({line:true,x:44,y})
  function image(img,x,y,w,height){
    const ratio=Math.min(w/img.w,height/img.h)
    ops.push({image:images.push(img)-1,x,y,w:Math.round(img.w*ratio),h:Math.round(img.h*ratio)})
  }
  function next(){
    ops=[];pages.push(ops)
    if(p.flash)image(p.flash,44,23,94,32)
    else text('FLASH WIFI',44,45,15,true,true)
    if(p.logo)image(p.logo,157,23,76,32)
    text(number+'   /   '+version,302,37,10,true)
    text('Emissão em '+br(date)+'   •   DEMONSTRAÇÃO',302,52,9,false,true)
    line(65);y=87
  }
  const room=height=>{if(y+height>777)next()}
  function para(s,bold=false,accent=false,size=10){
    if(!s)return
    ctx.font=(bold?'bold ':'')+size+'px Arial'
    const rows=[]
    for(const block of String(s).split('\n')){
      let row=''
      for(let word of block.trim().split(/\s+/)){
        if(ctx.measureText(row+' '+word).width>494&&row){rows.push(row);row=''}
        while(ctx.measureText(word).width>494){
          let n=1
          while(ctx.measureText(word.slice(0,n+1)).width<=494)n++
          rows.push(word.slice(0,n));word=word.slice(n)
        }
        row+=(row?' ':'')+word
      }
      rows.push(row)
    }
    const step=size+4
    if(rows.length<25)room(rows.length*step+5)
    for(const row of rows){room(step);text(row,44,y,size,bold,accent);y+=step}
    y+=5
  }
  function section(label){
    room(74);y+=6;para(label,true,true,12)
  }
  function signatures(witness=false,only=false){
    room(witness?236:155)
    section('Assinaturas físicas • '+number)
    para('Local e data: ______________________________________      _____ / _____ / ________')
    const sign=(x,k,name,cpf)=>{
      text(k,x,y,9,true,true)
      text('Nome: '+(name||'____________________________').slice(0,34),x,y+15,9)
      text('CPF: '+(cpf||'________________________'),x,y+29,9)
      text('Assinatura: __________________________',x,y+55,9)
    }
    y+=9
    sign(44,'CONTRATADA',p.rep,p.cpf)
    if(!only)sign(310,'CONTRATANTE',c.kind==='Pessoa física'?c.name:c.rep,c.cpf)
    y+=79
    if(witness){sign(44,'TESTEMUNHA 01');sign(310,'TESTEMUNHA 02');y+=72}
  }
  function identify(a){
    const org=a.kind!=='Pessoa física'
    para([a.name,org&&a.trade,org?'CNPJ '+a.cnpj:'CPF '+a.cpf,a.ie&&'IE '+a.ie,a.im&&'IM '+a.im].filter(Boolean).join(' • '),true)
    para(a.address+' • CEP '+a.cep+' • '+a.city+' / '+a.uf+' • '+a.phone+' • '+a.email)
    if(org)para('Representação: '+a.rep+' • CPF '+a.cpf+' • '+a.role)
  }
  next()
  const receipt=kind==='Recibo',term=kind==='Termo'
  if(kind==='Relatório'){
    const r=other
    function tableHead(){
      para('RELATÓRIO DE RECEBIMENTOS',true,false,15)
      para(r.period+' • '+r.lines.length+' eventos • '+r.filter,true,true,9)
      const sums=r.sums
      para('Contratado '+reais(sums.total)+'     Recebido '+reais(sums.received)+'     A receber '+reais(sums.balance),true)
      const advances=r.advances??0
      para('Recebido de eventos válidos: '+reais(sums.received-r.cancelled-advances)+' • Cancelados: '+reais(r.cancelled)+' • Rascunhos: '+reais(advances)+'. Rascunhos e cancelados ficam fora do contratado e do saldo.',false,false,8)
      ;['Evento / Data','Contratante','Vencimento','Contratado','Recebido','Saldo','Situação'].forEach((v,i)=>text(v,pos[i],y,8,true,true))
      line(y+6);y+=19
    }
    const pos=[44,145,238,295,367,435,500]
    tableHead()
    for(const row of r.lines){
      const cells=row.map((cell,i)=>{
        const parts=[]
        let value=''
        ctx.font='8px Arial'
        const width=(pos[i+1]||552)-pos[i]-4
        for(const word of cell.split(' ')){
          if(value&&ctx.measureText(value+' '+word).width>width){parts.push(value);value=''}
          if(value)value+=' '
          for(const char of word){
            if(ctx.measureText(value+char).width>width){parts.push(value);value=''}
            value+=char
          }
        }
        return i===0?[...parts,value,row.date]:[...parts,value]
      })
      const height=Math.max(...cells.map(x=>x.length))*11+16
      if(y+height>777){next();tableHead()}
      cells.forEach((col,i)=>col.forEach((v,j)=>text(v,pos[i],y+j*11,8)))
      y+=height;line(y-11)
    }
  }else{
  para(receipt?'RECIBO DE PAGAMENTO':term?'TERMO DE EXECUÇÃO E ENCERRAMENTO DOS SERVIÇOS':kind==='Aditivo'?'ADITIVO AO '+heading:heading,true,false,15)
  para('Contrato '+number+'   •   '+d.name+'   •   '+d.type,true,true)
  if(receipt){
    const r=other
    para('Recibo '+r.no+'   •   '+(r.balance?'RECEBIMENTO PARCIAL':'QUITAÇÃO INTEGRAL DO VALOR CONTRATADO'),true)
    section('Recebedora');identify(p)
    section('Pagador')
    para(r.payer+' • '+r.document)
    section('Recebimento registrado em '+br(r.date))
    para('Valor recebido: '+reais(r.amount)+' ('+words(r.amount)+').',true)
    para('Forma: '+r.method+' • '+r.description+' • Referência: '+r.reference)
    para('Saldo após este recebimento: '+reais(r.balance))
    para('Demonstração com dados fictícios. Este recibo não substitui documento fiscal.',true,true)
    signatures(false,true)
  }else if(term){
    const z=other
    para('Contratada: '+p.name+' • Contratante: '+c.name)
    para('Local: '+d.place+' • '+d.address)
    section('Execução registrada • '+d.zone)
    para('Início efetivo: '+br(z.start)+' • Encerramento efetivo: '+br(z.finish))
    para('Instalados: '+z.installed+'\nRecolhidos: '+z.collected)
    para('Intercorrências: '+z.incidents+'\nInterrupções: '+z.breaks+'\nProvidências: '+z.actions)
    para('Horas adicionais autorizadas: '+z.hours+' • Valor adicional: '+reais(cents(z.extra)))
    para('Participantes únicos: '+z.unique+' • Pico simultâneo: '+z.peak+' • Consumo agregado: indisponível')
    section('Manifestação das partes')
    para('Contratada: '+z.supplier+'\nContratante: '+z.buyer+'\nRessalvas e divergências: '+z.disputes)
    para('Confirmação da prestação: '+z.confirmation+'. Este registro não presume aceite.',true,true)
    if(z.photo){room(158);image(z.photo,44,y,500,140);y+=152}
    signatures()
  }else{
    para('MINUTA SUJEITA À REVISÃO JURÍDICA • Dados fictícios • Sem assinatura digital',true,true)
    if(d.change){section('Alterações acordadas para revisão');para(d.change)}
    section('Contratada');identify(p);section('Contratante');identify(c)
    section('Local e execução • '+d.zone)
    para(d.place+' • '+d.address+'\nResponsável local: '+d.local+' • '+d.phone)
    para('Montagem: '+br(d.setup)+' • Desmontagem prevista: '+br(d.remove))
    para('Internet: '+br(d.start)+' a '+br(d.finish)+' • Duração: '+durationText(d.start,d.finish),true)
    para('Estimativas: '+d.guests+' convidados e '+d.connections+' conexões simultâneas.')
    para(d.notes)
    section('Condições técnicas de conectividade')
    para(notice,true,true)
    section('Equipamentos e serviços')
    d.items.forEach((x,i)=>para((i+1)+'. '+[x.description,x.brand,x.model,x.qty+' '+x.unit,x.condition,x.note].filter(Boolean).join(' • ')))
    section('Condições financeiras')
    const v=d.eventValue
    para(v.free?'Cortesia • sem cobrança.':'Valor contratado '+reais(v.total)+' • Recebido na emissão '+reais(v.received)+' • Saldo '+reais(v.total-v.received),true)
    if(!v.free)para('Forma de pagamento: '+v.method+' • Vencimento: '+(v.due?br(v.due):'a definir'))
    para('Hora adicional: '+(d.extra?reais(cents(d.extra)):'a combinar previamente'))
    if(v.method==='Pix')para('Chave Pix: '+(p.pix||'a informar'))
    if(v.method==='Transferência')para('Dados bancários: '+(p.bank||'a informar'))
    para(d.commercial);para(d.penalties)
    section('Cláusulas contratuais')
    for(const clause of d.template.split('\n'))para(clause)
    signatures(true)
  }
  }
  pages.forEach((page,i)=>{
    ops=page;line(791)
    text('FLASH WIFI    /    DOCUMENTO FICTÍCIO    /    '+number,44,811,8,true,true)
    text('Página '+(i+1)+' de '+pages.length,468,811,9)
  })
  const bytes=encodePDF(pages,images)
  return {pages,images,bytes,hash:await digest(bytes),kind,date,version}
}

// Variante compartilhada. Nenhuma abertura de IndexedDB no fluxo normal.
let store,writing=false
function encode(state){
 return JSON.parse(JSON.stringify(state,(k,v)=>k==='bytes'&&v instanceof Uint8Array?v.toBase64():v))
}
function decode(state){
 if(!Number.isSafeInteger(state?.rev)||!Array.isArray(state.contracts))throw Error('Leitura incompleta. Recarregue sem substituir os dados.')
 return JSON.parse(JSON.stringify(state),(k,v)=>k==='bytes'&&typeof v==='string'?Uint8Array.fromBase64(v):v)
}
async function readStore(){
 const previous=store
 const response=await api('books',null,{rev:previous?.rev})
 return response.unchanged?previous:decode(response)
}
async function saveState(next){
 if(writing)throw Error('Gravação já em andamento.')
 writing=true
 try{
   const res=await api('commitBooks',null,encode(next))
   if(res.rev!==next.rev+1)throw Error('Confira o estado antes de repetir a operação.')
   next.rev=res.rev;store=next
 }finally{writing=false}
}
async function bootEvents(){}
async function syncEvents(){
 if(!document.querySelector('#diagnose')){
   const link=document.createElement('button')
   link.id='diagnose';link.textContent='Conferir dados locais'
   link.onclick=()=>diagnose(store,db.events)
   document.querySelector('aside').append(link)
 }
}
async function refreshCash(){
 const seen=store
 const next=await readStore()
 if(route==='caixa'&&!writing&&store===seen&&!document.querySelector('dialog[open]')&&next.rev>=store.rev){
   store=next;listing(true)
 }
}
async function commitEvent(action,k,data){
 if(!data)return api(action,k,data)
 const value=data.eventValue,old=k?valueFor(k):blank()
 if(!pendingCorrection(old,value))return null
 const placeholder=k?null:uuid()
 const next=structuredClone(store)
 const change=applyValue(next,{...data,id:k||placeholder},value,old)
 const result=await api(action,k,{...data,shared:{next:encode(next),placeholder}})
 store=decode(result.books)
 if(change?.delta>0&&confirm('Recebimento de '+reais(change.delta)+' salvo. Emitir recibo dessa diferença?')){
   await issueReceipt(change.id);return null
 }
 return result
}
// Leitura opcional, somente no perfil de demonstração escolhido pelo operador.
async function summary03(values,catalog){
 const ids=new Set([...Object.keys(values.eventValues||{}),...Object.keys(catalog||{}),...(values.contracts||[]).map(c=>c.draft.event),...(values.eventChanges||[]).map(c=>c.event)])
 const rows=[]
 for(const id of ids){
   const contracts=(values.contracts||[]).filter(c=>c.draft.event===id)
   const changes=(values.eventChanges||[]).filter(c=>c.event===id)
   const bytes=new TextEncoder().encode(JSON.stringify([contracts,changes],(k,v)=>v instanceof Uint8Array?Array.from(v):v))
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
   const v=values.eventValues?.[id]
   rows.push({id,hash,count:contracts.length,changes:changes.length,value:v?{total:v.total,received:v.received,method:v.method,due:v.due,free:v.free}:null})
 }
 return {format:'fw-03-preview',rows}
}
async function inspect03(){
 const name='flashwifi-eventos-demonstracao-04'
 if(!(await indexedDB.databases()).some(x=>x.name===name))return null
 const legacy=await new Promise((ok,no)=>{
   const req=indexedDB.open(name)
   req.onupgradeneeded=()=>req.transaction.abort()
   req.onerror=()=>no(req.error)
   req.onsuccess=()=>{
     const database=req.result
     try{
       const tx=database.transaction('demo','readonly'),os=tx.objectStore('demo')
       const values=os.get(1),catalog=os.get('eventCatalog')
       tx.oncomplete=()=>ok({values:values.result,catalog:catalog.result})
       tx.onabort=no
     }catch(e){no(e)}finally{database.close()}
   }
 })
 return summary03(legacy.values||{},legacy.catalog)
}
async function diagnose(current,events){
 const box=document.createElement('dialog')
 box.innerHTML='<h2>Conciliação · somente leitura</h2><p>A análise compara UUIDs, valores e históricos. Nada é importado ou enviado.</p><label>Prévia de outro perfil · arquivo local<input type="file" accept=".json"></label><div></div><button>Fechar</button>'
 box.querySelector('button').onclick=()=>box.close()
 box.onclose=()=>box.remove()
 document.body.append(box);box.showModal()
 const output=box.querySelector('div')
 const display=async legacy=>{
   if(!legacy){output.textContent='Sem IndexedDB legado neste perfil e origem.';return}
   if(legacy.format!=='fw-03-preview'||!Array.isArray(legacy.rows))throw Error()
   const server=await summary03(current,Object.fromEntries(events.map(e=>[e.id,1])))
   output.replaceChildren()
   if(!legacy.rows.length)output.textContent='Nenhum vínculo local encontrado.'
   for(const row of legacy.rows){
     const remote=server.rows.find(x=>x.id===row.id)
     const same=remote&&row.hash===remote.hash&&JSON.stringify(row.value)===JSON.stringify(remote.value)
     const message=!remote?'Sem vínculo por UUID':same?'Coincidente':'Conflito · revisar'
     const p=document.createElement('p')
     if(!same)p.className='orange'
     p.textContent=message+' · '+row.id+' · local '+(row.value?describe(row.value):'ausente')+' · servidor '+(remote?.value?describe(remote.value):'ausente')+' · contratos locais '+row.count+' · alterações locais '+row.changes
     output.append(p)
   }
 }
 box.querySelector('input').onchange=async ev=>{
   try{
     const f=ev.target.files[0]
     if(!f||f.size>4000000)throw Error()
     await display(JSON.parse(await f.text()))
   }catch{output.textContent='Prévia inválida. Nada foi alterado.'}
 }
 try{await display(await inspect03())}catch{output.textContent='Não foi possível ler o perfil. Nenhum dado alterado.'}
}

const selectOpts=(list,value)=>list.map(x=>{
  const [key,label]=Array.isArray(x)?x:[x,x]
  return '<option value="'+h(key)+'" '+(key===value?'selected':'')+'>'+h(label)+'</option>'
}).join('')
function field(obj,key,label,type='text'){
  const v=obj[key]??''
  const name=' name="'+key+'"'
  const ctrl=Array.isArray(type)?'<select'+name+'>'+selectOpts(type,v)+'</select>':
    ['area','large'].includes(type)?'<textarea rows="'+(type==='large'?16:3)+'"'+name+'>'+h(v)+'</textarea>':
    '<input'+name+' type="'+(['number','email','date','datetime-local'].includes(type)?type:'text')+'" data-mask="'+type+'" value="'+h(v)+'" '+(type==='money'?'inputmode="decimal"':'')+'>'
  return '<label class="'+(['large','area'].includes(type)?'wide':'')+'">'+label+ctrl+'</label>'
}
const fields=(o,defs)=>defs.map(x=>field(o,...x)).join('')
const group=(label,content)=>'<fieldset><legend>'+label+'</legend><div class="fields">'+content+'</div></fieldset>'
const link=(dest,label,cl='')=>'<a class="btn '+cl+'" href="#'+dest+'">'+label+'</a>'
const btn=(action,label,cl='')=>'<button type="button" class="'+cl+'" data-job="'+action+'">'+label+'</button>'
const formBox=body=>'<form id="contractForm" novalidate>'+body+'<p role="alert" class="red" id="problem"></p></form>'
const locationFields=[['address','Endereço completo'],['cep','CEP','cep'],['city','Município'],['uf','Estado (UF)','uf'],['phone','WhatsApp / telefone','tel'],['email','E-mail','email']]
function identity(o,provider=false){
  const org=provider||o.kind!=='Pessoa física'
  return fields(o,org?[['name','Razão social'],['trade','Nome fantasia'],['cnpj','CNPJ','cnpj'],['rep','Representante legal'],['cpf','CPF do representante','cpf'],['role','Cargo ou função']]:[['name','Nome completo'],['cpf','CPF','cpf']])+fields(o,locationFields)
}
function readFields(el){return Object.fromEntries([...el.querySelectorAll('[name]')].map(x=>[x.name,x.value.trim()]))}
function mask(el){
  const type=el.dataset.mask
  const v=el.value
  let s=v.replace(/\D/g,'')
  if(type==='uf')el.value=v.toUpperCase().slice(0,2)
  if(type==='cpf')el.value=s.slice(0,11).replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3}\.\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,(a,b,c)=>s.length>9?b+'-'+c:a)
  if(type==='cnpj')el.value=s.slice(0,14).replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2}\.\d{3})(\d)/,'$1.$2').replace(/(\.\d{3}\.\d{3})(\d)/,'$1/$2').replace(/(\/\d{4})(\d)/,'$1-$2')
  if(type==='cep')el.value=s.slice(0,8).replace(/^(\d{5})(\d)/,'$1-$2')
  if(type==='tel')el.value=s.slice(0,11).replace(/^(\d\d)(\d)/,'($1) $2').replace(/(\d{4,5})(\d{4})$/,'$1-$2')
}
async function picture(file){
  must(['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<=2000000,'Use imagem PNG, JPG ou WebP de até 2 MB.')
  const img=await createImageBitmap(file)
  const ratio=Math.min(1,1000/img.width,800/img.height)
  const cv=document.createElement('canvas')
  cv.width=Math.max(1,Math.floor(img.width*ratio));cv.height=Math.max(1,Math.floor(img.height*ratio))
  const ctx=cv.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(img,0,0,cv.width,cv.height)
  img.close()
  return {src:cv.toDataURL('image/jpeg',.88),w:cv.width,h:cv.height}
}
function photo(o,k,l){
  return '<label>'+l+'<input type="file" data-photo="'+k+'" accept="image/jpeg,image/png,image/webp"><span id="pic-'+k+'">'+(o[k]?'<img alt="Prévia" src="'+o[k].src+'">':'')+'</span></label>'+btn('clearPic:'+k,'Remover imagem')
}
function serviceFields(d){
  return fields(d,[['name','Nome do evento'],['type','Tipo de evento'],['place','Local'],['address','Endereço completo da instalação'],['local','Responsável no local'],['phone','Telefone do responsável','tel'],['guests','Convidados estimados','number'],['connections','Conexões simultâneas estimadas','number'],['extra','Hora adicional','money'],['setup','Montagem','datetime-local'],['start','Início da internet','datetime-local'],['finish','Encerramento da internet','datetime-local'],['remove','Desmontagem','datetime-local'],['notes','Observações específicas','area']])+'<p class="wide" id="duration"></p>'
}
const itemDefs=[['description','Descrição'],['brand','Marca'],['model','Modelo'],['qty','Quantidade','number'],['unit','Unidade'],['condition','Condição de fornecimento',conditions],['note','Observações']]
function itemCards(items){
  return items.map((x,i)=>'<details class="item"><summary>'+h(x.description||'Novo item')+' · '+h(x.qty)+' '+h(x.unit)+'</summary><div class="fields">'+fields(x,itemDefs)+''+btn('delItem:'+i,'Remover item','red')+'</div></details>').join('')
}
function collectDraft(){
  const d=readFields($('#contractForm'))
  d.client=readFields($('#party'))
  d.items=[...document.querySelectorAll('.item')].map(readFields)
  for(const el of document.querySelectorAll('#contractForm .item [name],#party [name]'))delete d[el.name]
  Object.assign(d,readFields($('#service')))
  d.event=working.event;d.zone=working.zone
  return d
}
function calculate(rebuild=false){
  const d=collectDraft()
  $('#duration').textContent='Internet contratada • '+durationText(d.start,d.finish)+' • '+d.zone
}
function formDraft(d,c){
  return formBox('<p>Use dados fictícios. A validação matemática não comprova identidade nem poderes de representação.</p>'+btn('example','Completar com dados fictícios')+
    group('Contratante','<div class="wide" id="party">'+field(d.client,'kind','Tipo de pessoa',['Pessoa jurídica','Pessoa física'])+'<div class="fields" id="partyData">'+identity(d.client)+'</div></div>')+
    '<div id="service">'+group('Prestação do serviço',serviceFields(d))+'</div>'+
    group('Equipamentos e serviços','<label class="wide">Catálogo<select id="stock">'+selectOpts(store.catalog.map((x,i)=>[i,x.description]))+'</select></label>'+btn('addItem','+ Adicionar item')+btn('blankItem','+ Item livre')+'<div class="wide" id="items">'+itemCards(d.items)+'</div>')+
    group('Valores do evento',valuePreview(d.event))+
    group('Minuta editável',fields(d,[['commercial','Condições comerciais','area'],['penalties','Condições adicionais sujeitas a aprovação','area'],['change','Alterações do aditivo ou da versão','area'],['template','Cláusulas contratuais','large']])+btn('restore','Restaurar modelo padrão'))+
    '<div class="tools">'+link('contratos','Voltar')+btn('saveDraft','Salvar rascunho')+btn('preview','Pré-visualizar PDF')+btn('issue','Gerar versão','primary')+(c?.versions.length?btn('addendum','Emitir aditivo'):'')+'</div>')
}

const blank=()=>({total:null,received:0,method:'Pix',due:'',free:false})
function legacy(k){
  const found=contractsFor(k).filter(c=>latest(c)&&!latest(c).data.eventValue)
  if(!found.length)return blank()
  const c=found[0],d=latest(c).data
  if(found.length!==1||c.voided)return {...blank(),review:true}
  return {total:d.total,received:paid(c),method:simpleMethods.includes(d.method)?d.method:'Outro',due:d.plan?.find((x,i)=>x.amount>paid(c,i))?.due||d.plan?.at(-1)?.due||'',free:false,legacy:true}
}
const valueFor=k=>store.eventValues?.[k]||legacy(k)
const lineFor=e=>eventLine(e,valueFor(e.id))
const colorMap={Rascunho:'gray','A definir':'gray',Cortesia:'blue',Vencido:'orange',Pendente:'red',Parcial:'yellow',Quitado:'green'}
const mark=s=>'<span class="badge payment '+colorMap[s]+'">'+s+'</span>'
function cashFields(v){
  return '<fieldset class="cashBox"><legend>Valores e pagamento</legend><div class="fields">'+
  field({price:v.total==null?'':reais(v.total)},'price','Valor contratado','money')+
  field({received:reais(v.received)},'received','Valor recebido','money')+
  '<label>Saldo a receber<input readonly name="remaining"></label>'+
  field(v,'method','Forma de pagamento',simpleMethods)+field(v,'due','Data de vencimento','date')+
  '<label><input type="checkbox" name="free" '+(v.free?'checked':'')+'> EVENTO CORTESIA</label></div>'+
  '<div class="cashHint" aria-live="polite"></div><small>Informe o total acumulado recebido.'+(v.review?' Há contratos anteriores a conferir.':v.legacy?' Valores anteriores sugeridos. Confira o vencimento.':'')+'</small></fieldset>'
}
function readCash(root){
  const box=root.querySelector('.cashBox')
  const x=k=>box.querySelector('[name='+k+']')
  if(x('free').checked)return {...blank(),total:0,free:true,method:''}
  return checkValue({total:x('price').value.trim()?cents(x('price').value):null,received:cents(x('received').value),method:x('method').value,due:x('due').value,free:false})
}
function bindCash(root,old){
  const box=root.querySelector('.cashBox')
  const x=k=>box.querySelector('[name='+k+']')
  const price=x('price'),received=x('received'),free=x('free'),hint=box.querySelector('.cashHint')
  let saved=[old.free?'':price.value,received.value]
  function refreshBox(ev){
    const el=ev?.target
    if([price,received].includes(el)){
      const raw=el.value.replace(/^R\$\s*/,'')
      if(!raw)el.value=''
      else if(/^\d+(?:\.\d{3})*(?:,\d{0,2})?$/.test(raw)){
        const [whole,decimal]=raw.split(',')
        const tail=el.value.length-el.selectionStart
        el.value='R$ '+whole.replaceAll('.','').replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(decimal===undefined?'':','+decimal)
        const caret=Math.max(3,el.value.length-tail)
        el.setSelectionRange(caret,caret)
      }
    }
    if(free.checked&&(old.received||centsSafe(received.value)>0)){
      free.checked=false
      hint.textContent='Há valor recebido. Corrija e confirme o saldo antes de marcar cortesia.'
      return
    }
    if(ev?.target===free){
      if(free.checked)saved=[price.value,received.value]
      else [price.value,received.value]=saved
    }
    for(const el of [price,received,x('method'),x('due')])el.disabled=free.checked
    if(free.checked)price.value=received.value=reais(0)
    try{
      const v=readCash(root)
      x('remaining').value=v.total==null?'A definir':reais(v.total-v.received)
      hint.innerHTML=mark(paymentState(v))
    }catch(err){x('remaining').value='—';hint.textContent=err.message}
  }
  function centsSafe(s){try{return cents(s)}catch{return 1}}
  box.addEventListener('input',refreshBox)
  box.addEventListener('focusout',ev=>{
    const el=ev.target
    if([price,received].includes(el)&&el.value)try{el.value=reais(cents(el.value))}catch{}
  })
  refreshBox()
}
const displayValue=v=>v.total==null?'A definir':reais(v.total)
const describe=v=>[displayValue(v),'recebido '+reais(v.received),v.method,br(v.due),v.free?'cortesia':''].filter(Boolean).join(' · ')
const moves=k=>(store.eventChanges||[]).filter(x=>x.event===k)
function pendingCorrection(old,v){
  const delta=paymentDelta(old,v)
  if(delta<0||old.total!=null&&old.total!==v.total||old.review){
    return confirm('Confirmar correção? Os registros e recibos anteriores serão preservados.\nAntes: '+describe(old)+'\nDepois: '+describe(v))
  }
  return true
}
function applyValue(next,e,v,old){
  const delta=paymentDelta(old,v)
  if(describe(old)===describe(v)&&!old.review&&!old.legacy)return
  const contract=contractsFor(e.id).find(c=>c.number&&c.status!=='Cancelado')
  const source=contract?latest(contract).data:null
  const item={id:uuid(),event:e.id,at:Date.now(),before:old,after:v,delta,number:contract?.number,contract:contract?.id,
    party:{name:e.name,type:e.type,provider:source?.provider||next.provider,client:source?.client||{name:e.client}}}
  ;(next.eventChanges??=[]).push(item)
  ;(next.eventValues??={})[e.id]=v
  return item
}
function localAudit(){
  const rows=(store.eventChanges||[]).map(x=>({event:x.event,at:Math.floor(x.at/1000),kind:'payment',router:'Prévia local',reason:'Antes: '+describe(x.before)+' → Depois: '+describe(x.after)}))
  db.audit=[...db.audit,...rows.filter(x=>event(x.event))].sort((a,b)=>b.at-a.at)
}
function payTools(e){
  const k=e.id
  return '<button type="button" class="btn small green" data-cash="'+k+'" title="Atualizar pagamento" aria-label="Atualizar pagamento">'+icon('sales')+'</button>'
}
function columns(e){
  const r=lineFor(e)
  return [displayValue(r),reais(r.received),r.total==null?'—':reais(r.balance),r.cancelled?(r.received?'<small>Conferir recebimento</small>':'—'):mark(r.status)]
}
function receiptLink(m){
  return '<button type="button" data-proof="'+m.id+'" class="btn small cyan">'+(m.file?'Ver recibo':'Emitir recibo')+' · '+reais(m.delta)+'</button>'
}
async function issueReceipt(k){
  const next=structuredClone(store),m=next.eventChanges.find(x=>x.id===k)
  must(m?.delta>0,'Não há recebimento para este recibo.')
  if(!m.file){
    const p=m.party.client
    const r={no:serial(next,'REC'),payer:p.name,document:p.cnpj||p.cpf||'Cadastro do evento',amount:m.delta,
      date:iso(fmt(m.at/1000)),method:m.after.method,description:'Conectividade para '+m.party.name,reference:m.id.slice(0,8),balance:m.after.total-m.after.received}
    m.file=await paper(m.party,'Recibo',m.number||'sem emissão contratual',today(),r.no,r)
    await saveState(next)
  }
  $('#paymentDialog')?.close()
  location.hash='comprovante/'+m.id
}
function quick(k,afterSave=false){
  const e=event(k),old=valueFor(k)
  let dlg=$('#paymentDialog')
  if(!dlg){dlg=document.createElement('dialog');dlg.id='paymentDialog';dlg.setAttribute('aria-label','Atualizar pagamento');document.body.append(dlg)}
  const hist=moves(k).slice().reverse()
  dlg.innerHTML='<form><h2>'+h(e.name)+'</h2><p>'+h(e.client)+'</p>'+cashFields(old)+
    '<p role="alert" class="red"></p><div class="tools">'+btn('cancelCash','Cancelar')+'<button class="primary">Salvar</button></div></form>'+
    (hist.length?'<details '+(afterSave?'open':'')+'><summary>Histórico e recibos</summary>'+hist.map(m=>'<p>'+fmt(m.at/1000)+' · '+reais(m.before.received)+' → '+reais(m.after.received)+' '+(m.delta>0?receiptLink(m):'')+'</p>').join('')+'</details>':'')
  bindCash(dlg,old)
  dlg.querySelector('[data-job=cancelCash]').onclick=()=>dlg.close()
  dlg.querySelector('form').onsubmit=async ev=>{
    ev.preventDefault()
    try{
      const v=readCash(dlg)
      if(!pendingCorrection(old,v))return
      const next=structuredClone(store),change=applyValue(next,e,v,old)
      if(change)await saveState(next)
      dlg.close()
      if(route==='caixa')listing(true)
      else if(route==='eventos')table()
      else if($('#service')){
        const target=$('#service').parentNode.querySelector('[data-cash]').parentNode
        target.outerHTML=valuePreview(k)
      }else await render(false)
      notify('Pagamento atualizado.')
      if(change?.delta>0&&confirm('Recebimento de '+reais(change.delta)+' salvo. Emitir recibo dessa diferença?'))await issueReceipt(change.id)
    }catch(err){if(dlg.open)dlg.querySelector('[role=alert]').textContent=err.message;else notify(err.message)}
  }
  dlg.onclose=()=>{if(!dlg.open)dlg.remove()}
  if(!dlg.open)dlg.showModal()
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button')
  if(b?.dataset.cash)quick(b.dataset.cash)
  if(b?.dataset.proof)issueReceipt(b.dataset.proof).catch(showError)
})

const record=k=>store.contracts.find(x=>x.id===k)
const dataOf=c=>latest(c)?.data||c.draft
const contractsFor=k=>store.contracts.filter(x=>x.draft.event===k)
const docName=c=>c.number||'Rascunho'
const titleMap={contratos:'Contratos',caixa:'Relatório de recebimentos',comprovante:'Recibo de pagamento',configurar:'Configurações contratuais',catalogo:'Catálogo de equipamentos e serviços',gerar:'Gerar contrato',minuta:'Editar minuta',ficha:'Contrato',termo:'Execução e encerramento',documento:'Prévia do documento'}
function actionLink(e){
  const c=contractsFor(e.id)[0]
  const dest=c?'ficha/'+c.id:'gerar/'+e.id
  const label=c?'Visualizar contrato':'Gerar contrato'
  return '<a class="btn small cyan" href="#'+dest+'" title="'+label+'" aria-label="'+label+'">'+icon('auditoria')+'</a>'
}
const displayStatus=s=>'<span class="badge '+(s==='Vencido'?'red':s==='Quitado'||s==='Assinado'?'green':s==='Cancelado'?'':'orange')+'">'+s+'</span>'
const tool=(dest,label,key,color)=>'<a class="btn small '+color+'" title="'+label+'" aria-label="'+label+'" href="#'+dest+'">'+icon(key)+'</a>'
const tHead=(names,rows)=>'<table><thead><tr>'+names.map(n=>'<th>'+n+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-label="'+names[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
let pageNo=1,exportRows=[],reportData
function listing(report){
  const f=readFields($('#filters'))
  let list=[],columns
  if(report){
    const lines=db.events.map(lineFor).filter(r=>{
      const date=iso(fmt(r.e.starts,r.e.zone))
      return (!f.event||r.e.id===f.event)&&norm(r.e.client).includes(norm(f.client))&&
       (!f.from||r.e.starts&&date>=f.from)&&(!f.to||r.e.starts&&date<=f.to)&&
       (!f.status||(f.status==='dev'?r.balance>0:r.status===f.status&&!r.cancelled))
    })
    const sums=aggregate(lines)
    const cards=[['Total contratado',sums.total],['Total recebido',sums.received],['Total a receber',sums.balance]]
    const cancelled=aggregate(lines.filter(r=>r.cancelled)).received
    const advances=aggregate(lines.filter(r=>r.draft)).received
    const breakdown=cancelled||advances?'<small class="receivedParts">Eventos válidos · '+reais(sums.received-cancelled-advances)+'<br>Adiantamentos de rascunhos · '+reais(advances)+'<br>Cancelados · '+reais(cancelled)+'</small>':''
    $('#summary').innerHTML='<div class="moneyCards">'+cards.map(([k,v],i)=>'<article class="panel"><small>'+k+'</small><b>'+reais(v)+'</b>'+(i===1?breakdown:'')+'</article>').join('')+'</div><small>Rascunhos e cancelados ficam fora do contratado e do saldo.</small>'
    columns=['Data','Evento','Contratante','Vencimento','Valor contratado','Recebido','Saldo a receber','Situação','Ações']
    const data=lines.map(r=>[fmt(r.e.starts,r.e.zone).slice(0,10),r.e.name,r.e.client,r.draft?'—':br(r.due),r.draft?'—':displayValue(r),reais(r.received),r.draft||r.total===null?'—':reais(r.balance),r.draft?r.status:r.cancelled?'Cancelado'+(r.received?' • conferir':''):r.status])
    exportRows=[columns.slice(0,-1),...data]
    const period=f.from&&f.to?br(f.from)+' a '+br(f.to):f.from?'A partir de '+br(f.from):f.to?'Até '+br(f.to):'Todos os períodos'
    reportData={period,filter:$('#filters [name=status] option:checked').textContent,sums,cancelled,advances,lines:data.map(([date,name,...rest])=>Object.assign([name,...rest],{date}))}
    list=lines.map((r,i)=>[...data[i].slice(0,7).map(h),r.cancelled?h(data[i][7]):mark(r.status),'<div class="actions">'+payTools(r.e)+actionLink(r.e)+'</div>'])
  }else{
    columns=['Contrato','Evento','Contratante','Documento','Pagamento','Valor atual','Ações']
    for(const c of store.contracts){
      const d=dataOf(c)
      if(f.event&&d.event!==f.event||!norm(d.client.name).includes(norm(f.client))||f.status&&c.status!==f.status)continue
      const e=event(d.event)
      list.push([h(docName(c)),h(d.name),h(d.client.name),displayStatus(c.status),e?mark(lineFor(e).status):'Vínculo pendente',e?displayValue(valueFor(e.id)):'—',link('ficha/'+c.id,'Visualizar')])
    }
  }
  const pages=Math.max(1,Math.ceil(list.length/15))
  pageNo=Math.min(pages,Math.max(1,pageNo))
  $('#results').innerHTML=(list.length?tHead(columns,list.slice((pageNo-1)*15,pageNo*15)):'<p>Nenhum registro encontrado. '+link('eventos','Ir a Meus eventos')+'</p>')+
    '<div class="row foot"><span>'+list.length+' registros · Página '+pageNo+' de '+pages+'</span><div class="tools">'+btn('prev','Anterior')+btn('next','Próxima')+'</div></div>'
}
function listView(report){
  pageNo=1
  const events=new Map(db.events.map(x=>[x.id,x.name]))
  const statuses=[['','Todos'],['Quitado','Somente quitados'],['dev','Somente devedores'],['Pendente','Pendentes'],['Parcial','Parciais'],['Vencido','Vencidos'],'Cortesia','A definir']
  const f=fields({},[...report?[['from','Data inicial do evento','date'],['to','Data final do evento','date']]:[],['event','Evento',[['','Todos'],...events]],['client','Contratante'],['status','Situação',report?statuses:[['','Todas'],...statusDoc]]])
  $('#body').innerHTML=(report?'<div id="summary"></div>':'<div class="tools">'+link('eventos','Gerar por evento','primary')+link('configurar','Configurações')+link('catalogo','Catálogo')+'</div><div class="tools"><label>Evento para novo contrato<select id="pick">'+selectOpts([...events])+'</select></label>'+btn('newContract','+ Gerar contrato')+'</div>')+
    '<form class="panel" id="filters">'+f+'<div class="tools wide">'+(report?'<button class="primary">PESQUISAR</button>':'')+'<button type="reset">MOSTRAR TODOS</button>'+(report?btn('export','EXPORTAR CSV')+btn('pdfReport','IMPRIMIR PDF'):'')+'</div></form><div class="panel" id="results"></div>'
  const fEl=$('#filters')
  fEl.oninput=()=>{pageNo=1;listing(report)}
  fEl.onreset=()=>setTimeout(()=>fEl.oninput(),0)
  fEl.onsubmit=e=>{e.preventDefault();fEl.oninput()}
  listing(report)
}
function valuePreview(k){
  if(!event(k))return '<p class="red">Vínculo pendente. Nenhum evento com o identificador original.</p>'
  const r=lineFor(event(k))
  return '<div class="wide">'+mark(r.status)+rows([['Contratado',displayValue(r)],['Recebido',reais(r.received)],['Saldo',reais(r.balance)],['Forma de pagamento',r.method],['Vencimento',br(r.due)]])+payTools(r.e)+(r.review?'<p class="orange">Confira os valores anteriores antes de emitir.</p>':'')+'</div>'
}
function warning(c){
  if(!latest(c)||!event(c.draft.event))return ''
  return latest(c).data.total!==valueFor(c.draft.event).total?'<p class="orange">Valor contratado alterado após a emissão. Revise a minuta ou emita aditivo. A versão anterior foi preservada.</p>':''
}
function summary(c){
  const d=dataOf(c),linked=event(d.event)
  const locked=['Cancelado','Encerrado'].includes(c.status)
  const documents=[...c.versions.map((v,i)=>['v'+i,v.file]),...c.terms.map((v,i)=>['t'+i,v.file]),...c.payments.flatMap((p,i)=>p.file?[['r'+i,p.file]]:[])]
  const receipts=moves(d.event).filter(m=>m.delta>0&&(!m.contract||m.contract===c.id))
  return '<section class="panel"><div class="row"><h2>'+h(docName(c))+' · '+h(d.name)+'</h2>'+displayStatus(c.status)+'</div>'+
    rows([['Contratante',d.client.name],['Operação',br(d.start)+' a '+br(d.finish)],['Valor na emissão',c.number?reais(d.total):'—']])+warning(c)+valuePreview(d.event)+
    '<div class="tools">'+(!locked&&linked?link('minuta/'+c.id,'Editar minuta','primary'):'')+btn('duplicate','Duplicar')+
    (c.number?link('termo/'+c.id,'Termo de execução')+link('documento/'+c.id+'/v'+(c.versions.length-1),'Visualizar contrato'):'')+'</div>'+
    (!locked?'<div class="tools">'+field(c,'status','Situação documental',c.number?statusDoc.slice(1):['Rascunho','Cancelado'])+btn('status','Atualizar situação')+'</div><p>Controle documental manual. Não cria assinatura nem altera valores do evento.</p>':'')+'</section>'+
    '<section class="panel"><h2>Documentos preservados</h2>'+documents.map(([key,v])=>'<div class="docline">'+link('documento/'+c.id+'/'+key,v.kind+' · '+v.version)+'<small>'+br(v.date)+' · SHA-256 '+v.hash+'</small></div>').join('')+
    receipts.map(m=>'<div class="docline">'+receiptLink(m)+'</div>').join('')+
    c.payments.map((p,i)=>'<p>Registro anterior · '+br(p.date)+' · '+reais(p.amount)+' '+(!p.file?btn('receipt:'+i,'Emitir recibo'):'')+'</p>').join('')+'</section>'+
    '<section class="panel"><h2>Histórico de alterações</h2>'+c.log.slice().reverse().map(x=>'<p>'+h(x)+'</p>').join('')+'</section>'
}

let working,current,detail,openFile
const uuid=()=>crypto.randomUUID()
function download(bytes,name,type){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([bytes],{type}))
  a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function showFile(file,data){
  openFile={bytes:file.bytes,name:pdfFilename(file,data)}
  return '<div class="tools paperbar">'+btn('printDoc','Imprimir')+btn('pdf','Salvar PDF','primary')+'<small>'+file.pages.length+' página(s) A4</small></div><small class="hash">SHA-256 do PDF · '+file.hash+' · Não equivale a assinatura digital.</small><div class="papers">'+pageSVG(file)+'</div>'
}
function track(c,msg){
  c.log.push(fmt(Date.now()/1000)+' · '+msg)
}
function fresh(d){
  return {id:uuid(),draft:d,status:'Rascunho',number:'',versions:[],payments:[],terms:[],log:[],voided:false,signatureProvider:null}
}
function showError(err){
  const el=$('#problem')
  if(el){el.textContent=err.message;el.scrollIntoView({block:'center'})}
  else notify(err.message)
}
function termForm(c){
  const d=dataOf(c),e=event(d.event)
  const m=e?metrics(e):null
  working={confirmation:'Pendente de manifestação',unique:m?.unique??'Indisponível',peak:m?.peak??'Indisponível',hours:0,extra:'R$ 0,00'}
  return formBox('<p>Contrato '+c.number+' · '+h(d.name)+' · '+h(d.place)+' · '+d.zone+'</p><p>Itens previstos para conferência: '+h(d.items.map(x=>x.qty+' '+x.description).join(', '))+'</p>'+
    group('Registro efetivo',fields(working,[['start','Início efetivo','datetime-local'],['finish','Encerramento efetivo','datetime-local'],['hours','Horas adicionais autorizadas','number'],['extra','Valor adicional autorizado','money'],['installed','Equipamentos instalados','area'],['collected','Equipamentos recolhidos','area'],['incidents','Intercorrências','area'],['breaks','Interrupções','area'],['actions','Providências','area'],['supplier','Observações da contratada','area'],['buyer','Observações do contratante','area'],['disputes','Ressalvas e divergências','area'],['confirmation','Confirmação da prestação',['Pendente de manifestação','Confirmada pelas partes','Confirmada com ressalvas','Contestada']]])+photo(working,'photo','Foto opcional sem dados de convidados'))+
    '<p>Participantes únicos: '+working.unique+' · Pico: '+working.peak+' · Consumo indisponível. Valores adicionais exigem revisão do contrato.</p>'+btn('term','Gerar termo','primary'))
}
function configure(){
  const o=working=structuredClone(store.provider)
  return formBox(group('Contratada fictícia',identity(o,true)+fields(o,[['ie','Inscrição estadual (opcional)'],['im','Inscrição municipal (opcional)'],['pix','Chave Pix fictícia'],['bank','Dados bancários fictícios','area']])+photo(o,'logo','Logomarca da empresa')+photo(o,'flash','Logomarca FlashWiFi'))+
    group('Padrões para novas minutas',fields(o,[['commercial','Condições comerciais','area'],['penalties','Encargos e condições após aprovação','area'],['template','Modelo padrão editável','large']])+btn('default','Restaurar modelo inicial'))+btn('settings','Salvar configurações','primary'))
}
function draw(){
  const b=$('#body'),c=record(id)
  current=c
  detail=location.hash.split('/')[2]
  working=null
  b.className='contractUI'
  const money=['caixa','comprovante'].includes(route)
  for(const a of document.querySelectorAll('nav a'))a.setAttribute('aria-current',a.hash===(money?'#caixa':'#contratos')?'page':'false')
  if(!['contratos','caixa'].includes(route))$('#page header').insertAdjacentHTML('beforeend','<div class="tools">'+(c&&route!=='ficha'?link('ficha/'+id,'Voltar ao contrato'):'')+link('contratos','Contratos')+link('caixa','Relatório de recebimentos')+'</div>')
  if(['contratos','caixa'].includes(route))listView(route==='caixa')
  else if(route==='configurar')b.innerHTML=configure()
  else if(route==='catalogo')b.innerHTML=formBox('<div class="tools">'+btn('blankItem','+ Novo item')+btn('catalog','Salvar catálogo','primary')+'</div><div id="items">'+itemCards(store.catalog)+'</div>')
  else if(route==='gerar'||route==='minuta'){
    if(route==='gerar'&&!event(id)||route==='minuta'&&!c){location.hash='contratos';return}
    if(c&&['Cancelado','Encerrado'].includes(c.status)){location.hash='ficha/'+id;return}
    working=c?structuredClone(c.draft):makeDraft(event(id),store)
    b.innerHTML=(c?warning(c):'')+formDraft(working,c)
    calculate(true)
  }else if(route==='comprovante'){
    const change=store.eventChanges?.find(x=>x.id===id)
    if(!change?.file){location.hash='caixa';return}
    b.innerHTML=showFile(change.file,change.party)
  }else if(!c){location.hash='contratos';return}
  else if(route==='ficha')b.innerHTML=summary(c)
  else if(route==='termo'&&latest(c))b.innerHTML=termForm(c)
  else if(route==='documento'){
    const source={v:c.versions,t:c.terms,r:c.payments}[detail?.[0]]?.[Number(detail?.slice(1))]
    if(!source?.file){location.hash='ficha/'+id;return}
    const snapshot=detail[0]==='r'?c.versions[source.version-1]?.data:source.data
    b.innerHTML=showFile(source.file,snapshot??dataOf(c))
  }
  else location.hash='contratos'
  b.onclick=handle
  b.oninput=ev=>{
    const x=ev.target
    mask(x)
    if($('#service')){
      if(x.name==='description'||x.name==='qty'||x.name==='unit'){
        const item=x.closest('.item')
        if(item){
          const v=readFields(item)
          item.querySelector('summary').textContent=(v.description||'Novo item')+' · '+v.qty+' '+v.unit
        }
      }
      calculate()
    }
  }
  b.onfocusout=ev=>{
    const x=ev.target
    if(x.dataset.mask==='money'&&x.value){
      try{x.value=reais(cents(x.value))}catch{notify('Valor monetário inválido. Use 1.000,00.')}
    }
  }
  b.onchange=async ev=>{
    const x=ev.target
    if(x.name==='kind'){
      const client=readFields($('#party'))
      client.cpf=''
      $('#partyData').innerHTML=identity(client)
    }
    if(x.dataset.photo&&x.files.length){
      const k=x.dataset.photo
      try{
        const image=await picture(x.files[0])
        if(!x.isConnected)return
        working[k]=image
        $('#pic-'+k).innerHTML='<img alt="Prévia" src="'+image.src+'">'
      }catch(err){showError(err)}
    }
  }
  if($('#contractForm'))$('#contractForm').onsubmit=ev=>ev.preventDefault()
}
async function handle(ev){
  const el=ev.target.closest('[data-job]')
  if(!el||el.disabled)return
  const [job,key]=el.dataset.job.split(':')
  el.disabled=true
  try{await perform(job,key)}
  catch(err){showError(err)}
  finally{el.disabled=false}
}
async function perform(job,key){
  const f=$('#contractForm')
  if(job==='example'){
    if(!confirm('Completar campos vazios com exemplos fictícios? Confira os dados antes da emissão.'))return
    const draft=collectDraft()
    for(const [k,v] of Object.entries(example)){
      const x=$('#party [name="'+k+'"]')
      if(x&&!x.value)x.value=v
    }
    for(const [k,v] of Object.entries({guests:'200',connections:'120',extra:'R$ 150,00'})){
      if(!draft[k])f.elements[k].value=v
    }
    calculate(true)
    return
  }
  if(job==='newContract'){location.hash='gerar/'+$('#pick').value;return}
  if(['prev','next'].includes(job)){
    pageNo+=job==='prev'?-1:1;listing(route==='caixa');$('#results').scrollIntoView();return
  }
  if(job==='pdfReport'){
    const file=await paper({provider:store.provider},'Relatório','Recebimentos',today(),'Eventos',reportData)
    $('#body').innerHTML='<div class="tools">'+btn('returnReport','Voltar ao relatório')+'</div>'+showFile(file)
    return
  }
  if(job==='returnReport'){listView(true);return}
  if(job==='export')return download(csv(exportRows),'recebimentos-eventos-'+today()+'.csv','text/csv;charset=utf-8')
  if(job==='pdf')return download(openFile.bytes,openFile.name,'application/pdf')
  if(job==='printDoc'){
    const title=document.title
    try{
      document.title=openFile.name.slice(0,-4)
      window.print()
    }finally{document.title=title}
    return
  }
  if(job==='clearPic'){delete working[key];$('#pic-'+key).innerHTML='';return}
  if(job==='default'||job==='restore'){
    if(confirm('Restaurar as cláusulas do modelo padrão?'))f.elements.template.value=job==='default'?clauses:store.provider.template
    return
  }
  if(job==='closePreview'){$('#paperPreview').remove();f.hidden=false;return}
  if(['addItem','blankItem','delItem'].includes(job)){
    if(job==='delItem')document.querySelectorAll('.item')[key].remove()
    else{
      const x=job==='blankItem'?{qty:1,unit:'un.'}:store.catalog[$('#stock').value]
      must(x,'Cadastre um item primeiro.')
      const items=$('#items')
      items.insertAdjacentHTML('beforeend',itemCards([x]))
      items.lastElementChild.open=true
      items.lastElementChild.scrollIntoView({block:'center'})
    }
    document.querySelectorAll('.item').forEach((x,i)=>x.querySelector('button').dataset.job='delItem:'+i)
    if($('#service'))calculate(true)
    return
  }
  const next=structuredClone(store)
  let c=next.contracts.find(x=>x.id===current?.id),dest='contratos',msg=''
  if(job==='settings'){
    const p={...working,...readFields(f)}
    validateParty(p,true)
    must(p.template,'Informe o modelo de contrato.')
    next.provider=p
  }else if(job==='catalog'){
    next.catalog=[...document.querySelectorAll('.item')].map(readFields)
    for(const x of next.catalog){
      must(x.description&&x.unit&&+x.qty>0&&Number.isInteger(+x.qty),'Confira descrição, unidade e quantidade.')
      cents(x.price)
    }
  }else if(['saveDraft','preview','issue','addendum'].includes(job)){
    const d=collectDraft()
    if(!c){
      if(contractsFor(d.event).length&&job!=='preview')throw Error('Já existe contrato vinculado. Use Duplicar para uma nova contratação.')
      c=fresh(d);next.contracts.unshift(c)
    }
    c.draft=d
    dest='ficha/'+c.id
    msg='Minuta salva'
    if(job!=='saveDraft'){
      const snapshot=structuredClone({...d,provider:next.provider})
      must(event(d.event),'Vínculo pendente. Confira o evento original.')
      snapshot.eventValue=structuredClone(valueFor(d.event))
      snapshot.total=snapshot.eventValue.total
      validateDraft(snapshot)
      if(job==='addendum')must(c.number&&d.change,'Descreva as alterações do aditivo.')
      const version='V'+(c.versions.length+1)
      const no=c.number||(job==='preview'?'RASCUNHO':serial(next,'FW'))
      const kind=job==='addendum'?'Aditivo':'Contrato'
      const file=await paper(snapshot,kind,no,today(),version)
      if(job==='preview'){
        f.hidden=true
        f.insertAdjacentHTML('afterend','<section id="paperPreview">'+btn('closePreview','Voltar à minuta')+showFile(file,snapshot)+'</section>')
        window.scrollTo(0,0);return
      }
      must(!latest(c)||latest(c).file.hash!==file.hash&&JSON.stringify(latest(c).data)!==JSON.stringify(snapshot),'Esta versão já foi emitida.')
      c.number=no
      ;(next.eventValues??={})[d.event]=snapshot.eventValue
      c.versions.push({data:snapshot,file})
      c.status='Emitido'
      msg=kind+' '+version+' emitido'
      dest='documento/'+c.id+'/v'+(c.versions.length-1)
    }
  }else{
    must(c,'Contrato indisponível.')
    dest='ficha/'+c.id
    if(job==='duplicate'){
      c=fresh(structuredClone(c.draft));next.contracts.unshift(c)
      msg='Cópia independente criada';dest='minuta/'+c.id
    }else if(job==='status'){
      const status=$('[name=status]').value
      if(!confirm('Registrar situação documental “'+status+'”? O financeiro não será alterado.'))return
      c.status=status;msg='Situação documental: '+status
    }else if(job==='receipt'){
      const p=c.payments[key]
      must(p&&!p.file,'Pagamento inexistente ou recibo já emitido.')
      p.no=serial(next,'REC')
      p.file=await paper(c.versions[p.version-1].data,'Recibo',c.number,today(),p.no,p)
      msg='Recibo '+p.no+' emitido';dest='documento/'+c.id+'/r'+key
    }else if(job==='term'){
      const z={...working,...readFields(f)}
      must(z.start&&z.finish>z.start&&z.installed&&z.collected&&z.hours!==''&&+z.hours>=0,'Confira horários, equipamentos e horas adicionais.')
      const file=await paper(latest(c).data,'Termo',c.number,today(),'Termo '+(c.terms.length+1),z)
      must(!c.terms.some(t=>JSON.stringify(t.data)===JSON.stringify(z)),'Termo já registrado.')
      c.terms.push({data:z,file,version:c.versions.length})
      msg='Termo de execução registrado';dest='documento/'+c.id+'/t'+(c.terms.length-1)
    }else return
  }
  if(c&&msg)track(c,msg)
  await saveState(next)
  notify(msg||'Configuração salva na demonstração.')
  if(location.hash==='#'+dest)go()
  else location.hash=dest
}
const contractAPI={titleMap,actionLink,draw,readCash,cashFields,bindCash,valueFor,payTools,columns,commitEvent,bootEvents,async load(){
  store=await readStore()
  await syncEvents()
  localAudit()
}}

return contractAPI
})()
Object.assign(titles,contracts.titleMap)
go()
