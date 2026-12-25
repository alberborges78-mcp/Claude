// Catálogo por UUID no mesmo banco local. Registros antigos ficam intactos na chave 1.
let booted=false
async function catalogRequest(write){
  const database=await localDB
  return new Promise((resolve,reject)=>{
    const tx=database.transaction('demo',write?'readwrite':'readonly')
    const os=tx.objectStore('demo'),r=os.get('eventCatalog')
    r.onsuccess=()=>{if(write){
      const additions=Object.fromEntries(Object.entries(write).filter(([id])=>!r.result?.[id]))
      os.put({...additions,...r.result,...write},'eventCatalog')
    }}
    tx.oncomplete=()=>resolve(Object.values(r.result||{}))
    tx.onabort=()=>reject(Error('Não foi possível preservar os eventos neste navegador.'))
  })
}
async function bootEvents(restart=false){
  if(booted&&!restart)return
  const home=await fetch('/',{cache:'no-store'})
  if(home.headers.has('X-Event-Preview'))await api('initEvents',null,await catalogRequest())
  booted=true
}
let synced=false
async function syncEvents(){
  if(synced)return
  const saved=await catalogRequest()
  const map=new Map(saved.map(e=>[e.id,e]))
  const changes={}
  for(const e of db.events){
    const old=map.get(e.id)
    if(!old||Object.keys(e).some(k=>!['points','media'].includes(k)&&old[k]!==e[k]))changes[e.id]=await api('read',e.id)
  }
  if(Object.keys(changes).length)await catalogRequest(changes)
  synced=true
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
async function commitEvent(action,k,data){
  const value=data?.eventValue,old=k?valueFor(k):blank()
  if(value&&!pendingCorrection(old,value))return null
  if(value)delete data.eventValue
  if((await readStore()).rev!==store.rev)throw Error('Alteração em outra aba. Atualize a página.')
  const r=await api(action,k,data)
  const e=await api('read',r.id)
  await catalogRequest({[e.id]:e})
  if(value){
    const next=structuredClone(store),change=applyValue(next,e,value,old)
    if(change)await saveState(next)
    if(change?.delta>0&&confirm('Recebimento de '+reais(change.delta)+' salvo. Emitir recibo dessa diferença?')){
      await issueReceipt(change.id);return null
    }
  }
  return r
}


