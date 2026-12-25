import {DatabaseSync} from 'node:sqlite'
import {randomUUID,createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {ledger} from './ledger.mjs'
import {aggregate,eventLine} from '../contracts/core.mjs'
function fixture(){
 const db=new DatabaseSync(':memory:'),id=randomUUID(),events=new Map([[id,{id}]])
 const books=ledger(db,events,true)
 return {db,id,events,books}
}
test('Ausência, leitura corrompida e armazenamento somente leitura sem restauração implícita',()=>{
 const {db,books,events}=fixture()
 const before=books.read()
 db.exec('PRAGMA query_only=ON')
 assert.throws(()=>books.commit({...before,provider:{...before.provider,name:'Alteração'}}))
 db.exec('PRAGMA query_only=OFF')
 assert.deepEqual(before,books.read())
 db.exec("UPDATE shared_books SET body='inválido'")
 assert.throws(()=>ledger(db,events,false))
 assert.throws(()=>books.commit(before))
 assert.equal(db.prepare('SELECT body FROM shared_books').get().body,'inválido')
 const missing=new DatabaseSync(':memory:')
 assert.throws(()=>ledger(missing,events,false))
 assert.equal(missing.prepare('SELECT count(*) n FROM sqlite_master').get().n,0)
})
test('Valores em centavos, revisão concorrente e rejeição de adulteração',()=>{
 const {books,id}=fixture()
 const old=books.read()
 function update(total,received,free=false){
   const next=structuredClone(old)
   const before={total:null,received:0,due:'',method:'Pix',free:false}
   const after={...before,total,received,free}
   next.eventValues={[id]:after}
   next.eventChanges=[{id:randomUUID(),event:id,party:{name:'Fictício'},before,after,at:Date.now(),delta:received}]
   return books.commit(next)
 }
 for(const args of [[0,0],[1,-1],[1,2],[100.5,1],[300,100,true]])assert.throws(()=>update(...args))
 assert.equal(books.read().rev,0)
 update(150000,50000)
 assert.throws(()=>books.commit(old),/desatualizada/)
 const tamper=books.read()
 tamper.eventChanges[0].delta++
 assert.throws(()=>books.commit(tamper))
 assert.equal(books.read().eventChanges[0].delta,50000)
})
test('Parcelas antigas e pagamento anteriores permanecem congelados por UUID',()=>{
 const {books,events,db,id}=fixture(),state=books.read()
 const d={event:id,total:150000,method:'Pix',plan:[{amount:50000,due:'2026-12-10'},{amount:100000,due:'2026-12-20'}]}
 const bytes=Buffer.from('%PDF-1.4\n%%EOF')
 const file={kind:'Contrato',pages:[],images:[],bytes:bytes.toString('base64'),hash:createHash('sha256').update(bytes).digest('hex')}
 state.contracts.push({id:randomUUID(),number:'FW-2026-0001',status:'Emitido',draft:d,versions:[{data:d,file}],payments:[{index:0,amount:50000,version:1}],terms:[],log:[]})
 db.prepare('UPDATE shared_books SET body=?').run(JSON.stringify(state))
 const next=books.read()
 const before={total:150000,received:50000,method:'Pix',due:'2026-12-20',free:false,legacy:true}
 const after={...before,received:75000};delete after.legacy
 next.eventValues={[id]:after}
 next.eventChanges=[{id:randomUUID(),event:id,before,after,party:{name:'Fictício'},at:Date.now(),delta:25000}]
 books.commit(next)
 const again=ledger(db,events,false).read()
 assert.deepEqual(again.contracts,state.contracts)
 assert.equal(again.eventChanges[0].delta,25000)
 again.contracts[0].versions[0].data.plan[0].amount=1
 assert.throws(()=>books.commit(again))
 again.contracts=structuredClone(state.contracts)
 again.contracts[0].payments[0].amount=0
 assert.throws(()=>books.commit(again))
})
test('Cancelados preservam recebidos sem inflar saldo nem contratado',()=>{
 const lines=['Ativo','Cancelado'].map((state,i)=>eventLine({state},{total:150000,received:i?10000:50000,due:'',method:'Pix',free:false}))
 const {total,received,balance}=aggregate(lines)
 assert.deepEqual([total,received,balance],[150000,60000,100000])
})
