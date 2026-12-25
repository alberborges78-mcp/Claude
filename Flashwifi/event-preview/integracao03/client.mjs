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
