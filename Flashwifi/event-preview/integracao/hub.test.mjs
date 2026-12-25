import {hub} from './hub.mjs'
import {types} from '../rules.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
export const data=(name,t)=>({name,network:name,router:'Lab',ap:'Lab',starts:t-10,ends:t+7200,auto:true,client:'Pessoa Fictícia',phone:'91990000001',place:'Local',welcome:'Olá',terms:'Uso',consent:'Novidades',slides:[],zone:'America/Belem',type:types[0]})
test('Isolamento, pausa antes da primeira visita, vínculo e reinício',()=>{
 let t=2000000
 const path=mkdtempSync('event-preview/evidencias02/base-')+'/lab.db'
 let h=hub(path,()=>t)
 function create(name){
   const {id}=h.admin({action:'save',data:data(name,t)})
   return h.events.get(id)
 }
 const a=create('A'),b=create('B')
 h.admin({action:'pause',id:a.id})
 const visit=(e,marketing=false)=>{
   const read=(action,key,fields)=>h.guest(e.publicId,key,{action,...fields})
   const {version,key}=read('state')
   const x=read('send',key,{name:'Pessoa Teste',phone:'91990000001',terms:true,marketing,version})
   if(x.status==='paused')return 'paused'
   assert.equal(x.status,'challenge')
   const {code}=read('inbox',key)
   assert.ok(code)
   read('verify',key,{code})
   h.flush()
   return read('state',key).status
 }
 assert.equal(visit(a),'paused')
 h.admin({action:'resume',id:a.id})
 assert.equal(visit(a,true),'online')
 const id=h.directory().list[0].id
 h.admin({action:'withdraw',id})
 assert.equal(visit(b),'online')
 assert.equal(h.directory().list.length,1)
 assert.equal(h.directory().list[0].status,'Retirado')
 assert.equal(h.snapshot().people.filter(p=>p.online).length,2)
 h.admin({action:'end',id:a.id})
 assert.equal(h.snapshot().people.filter(p=>p.online)[0].event,b.id)
 assert.ok(h.audit.some(x=>x.kind==='revoke_ack'))
 h.db.close()
 h=hub(path,()=>t)
 assert.equal(h.events.get(a.id).state,'Encerrado')
 assert.ok(!h.people.some(p=>p.online))
 assert.equal(h.directory().list[0].status,'Retirado')
 t+=7201
 h.tick()
 assert.equal(h.events.get(b.id).state,'Encerrado')
 h.db.close()
})
