(async()=>{
 if(location.hostname!=='127.0.0.1')throw Error('Apenas na demonstração local.')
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

 const report=await inspect03()
 if(!report)return 'Sem base nesta origem.'
 const a=document.createElement('a')
 a.download='conferencia-flashwifi.json'
 a.href=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'}))
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 return 'Resumo local gerado, sem importação.'
})()
