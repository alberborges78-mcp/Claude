import {isDeepStrictEqual as equal} from 'node:util'
import {createHash} from 'node:crypto'
import {initial} from '../contracts/template.mjs'
import {checkValue,paymentDelta,simpleMethods,statusDoc,paid,latest} from '../contracts/core.mjs'

function ensure(ok,msg='Registro inválido. Nenhuma alteração foi aplicada.'){
 if(!ok)throw Error(msg)
}
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x)
const blank={total:null,received:0,method:'Pix',due:'',free:false}
// Mesma referência por UUID da leitura de parcelas antigas em payments.mjs.
function legacy(old,id){
 const found=old.contracts.filter(c=>c.draft.event===id&&latest(c)&&!latest(c).data.eventValue)
 if(!found.length)return blank
 const c=found[0],d=latest(c).data
 if(found.length!==1||c.voided)return {...blank,review:true}
 return {total:d.total,received:paid(c),method:simpleMethods.includes(d.method)?d.method:'Outro',
   due:d.plan?.find((x,i)=>x.amount>paid(c,i))?.due||d.plan?.at(-1)?.due||'',free:false,legacy:true}
}
function value(v){
 ensure(v&&typeof v.free==='boolean'&&(simpleMethods.includes(v.method)||v.free&&v.method===''))
 ensure(typeof v.due==='string'&&(!v.due||/^\d{4}-\d\d-\d\d$/.test(v.due)&&new Date(v.due).toISOString().startsWith(v.due)))
 checkValue(v)
}
function file(doc){
 ensure(doc&&typeof doc.bytes==='string'&&Array.isArray(doc.pages)&&Array.isArray(doc.images))
 const buf=Buffer.from(doc.bytes,'base64')
 ensure(buf.toString('base64')===doc.bytes&&buf.toString('ascii',0,5)==='%PDF-'&&createHash('sha256').update(buf).digest('hex')===doc.hash,'PDF inválido ou alterado.')
 for(const page of doc.pages)for(const op of page){
   for(const k of ['x','y','w','h','size'])if(k in op)ensure(Number.isFinite(op[k]))
 }
}
function unchanged(old,updated){
 ensure(Array.isArray(updated)&&updated.length>=old.length)
 for(let i=0;i<old.length;i++)ensure(equal(old[i],updated[i]),'Histórico ou versão emitida alterada. Recarregue a página.')
}
function validate(old,next,events){
 ensure(next&&next.rev===old.rev,'Revisão desatualizada. Preserve sua edição e recarregue a página antes de salvar novamente.')
 ensure(Array.isArray(next.contracts)&&Array.isArray(next.catalog)&&next.provider?.name&&next.provider?.template&&next.seq)
 for(const [k,n] of Object.entries(old.seq))ensure(next.seq[k]>=n)
 for(const [k,n] of Object.entries(next.seq))ensure(/^(FW|REC)-\d{4}$/.test(k)&&Number.isSafeInteger(n)&&n>0)
 const changes=next.eventChanges??[],prev=old.eventChanges??[]
 ensure(Array.isArray(changes)&&changes.length>=prev.length&&changes.length<=prev.length+1)
 const values=structuredClone(old.eventValues??{}),seen=new Set()
 for(const [i,x] of changes.entries()){
   ensure(uuid(x.id)&&!seen.has(x.id)&&events.has(x.event))
   seen.add(x.id)
   const {file:pdf,...base}=x
   if(i<prev.length){
     const {file:prior,...row}=prev[i]
     ensure(equal(row,base)&&(!prior||equal(pdf,prior)),'Histórico de recebimentos protegido.')
   }else{
     ensure(Number.isSafeInteger(x.at)&&x.party?.name&&equal(x.before,values[x.event]??legacy(old,x.event)))
     value(x.after)
     ensure(x.delta===paymentDelta(x.before,x.after))
     values[x.event]=x.after
   }
   if(pdf){ensure(x.delta>0&&pdf.kind==='Recibo');file(pdf)}
 }
 for(const [id,v] of Object.entries(next.eventValues??{})){
   if(!values[id]&&v.legacy&&events.has(id)&&equal(v,legacy(old,id)))values[id]=v
 }
 ensure(equal(values,next.eventValues??{}),'Valores incompatíveis com o histórico.')
 const ids=new Set(),numbers=new Set()
 for(const c of next.contracts){
   ensure(uuid(c.id)&&!ids.has(c.id)&&events.has(c.draft?.event)&&statusDoc.includes(c.status))
   ids.add(c.id)
   const prior=old.contracts.find(x=>x.id===c.id)
   ensure(!prior||prior.draft.event===c.draft.event&&(!prior.number||prior.number===c.number))
   unchanged(prior?.versions??[],c.versions)
   unchanged(prior?.terms??[],c.terms)
   unchanged(prior?.log??[],c.log)
   ensure(Array.isArray(c.payments)&&c.payments.length===(prior?.payments.length??0))
   for(const [index,p] of c.payments.entries()){
     const {file:pdf,no,...entry}=p,{file:previous,no:oldNumber,...original}=prior.payments[index]
     ensure(equal(entry,original)&&(!previous||equal(pdf,previous)&&no===oldNumber))
     if(pdf){ensure(pdf.kind==='Recibo'&&p.amount>0);file(pdf)}
   }
   if(c.number){
     ensure(/^FW-\d{4}-\d{4,}$/.test(c.number)&&!numbers.has(c.number)&&c.versions.length)
     numbers.add(c.number)
   }
   for(const [i,v] of c.versions.entries()){
     ensure(c.number&&v.data.event===c.draft.event)
     if(i>=(prior?.versions.length??0))ensure(equal(v.data.eventValue,values[c.draft.event])&&v.data.total===v.data.eventValue.total)
     file(v.file)
   }
   for(const t of c.terms){ensure(c.versions[t.version-1]&&t.file.kind==='Termo');file(t.file)}
 }
 for(const c of old.contracts)ensure(ids.has(c.id),'Não é permitido excluir contratos.')
}

export function ledger(db,events,fresh){
 if(fresh){
   db.exec('CREATE TABLE shared_books (id INTEGER PRIMARY KEY CHECK(id=1),rev INTEGER NOT NULL,body TEXT NOT NULL)')
   db.prepare('INSERT INTO shared_books VALUES(1,0,?)').run(JSON.stringify(initial()))
 }
 const select=db.prepare('SELECT * FROM shared_books WHERE id=1')
 const write=db.prepare('UPDATE shared_books SET rev=?,body=? WHERE id=1 AND rev=?')
 function read(){
   const row=select.get()
   ensure(row,'Estado compartilhado indisponível. A base não será reinicializada.')
   const state=JSON.parse(row.body)
   ensure(row.rev===state.rev&&Array.isArray(state.contracts)&&Array.isArray(state.catalog)&&state.provider?.name&&state.seq)
   return state
 }
 read()
 function save(next,e,placeholder){
   const old=read(),allowed=new Set(events.keys())
   if(e){
     allowed.add(e.id)
     if(placeholder){
       ensure(uuid(placeholder)&&!events.has(placeholder))
       if(next.eventValues?.[placeholder]){
         next.eventValues[e.id]=next.eventValues[placeholder]
         delete next.eventValues[placeholder]
         const last=next.eventChanges.at(-1)
         ensure(last.event===placeholder)
         last.event=e.id
       }
     }
   }
   validate(old,next,allowed)
   next.rev++
   ensure(write.run(next.rev,JSON.stringify(next),old.rev).changes===1)
   return next.rev
 }
 function commit(next,fail=false){
   db.exec('BEGIN IMMEDIATE')
   try{
     const rev=save(next)
     if(fail)throw Error('Falha simulada antes da confirmação. Nada foi gravado.')
     db.exec('COMMIT')
     return {rev}
   }catch(err){db.exec('ROLLBACK');throw err}
 }
 const version=db.prepare('SELECT rev FROM shared_books WHERE id=1')
 return {read,save,commit,revision:()=>version.get().rev}
}
