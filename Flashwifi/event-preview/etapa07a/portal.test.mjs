import test from 'node:test'
import assert from 'node:assert/strict'
import {hub} from '../integracao/hub.mjs'
import {simulation} from './simulation.mjs'
import {zapzap} from '../integracao03/zapzap.mjs'
import {setImmediate as settle} from 'node:timers/promises'

function setup(){
 let t=2000000
 const h=hub(':memory:',()=>t,simulation())
 const {id}=h.admin({action:'save',data:{name:'Teste',network:'Lab',router:'Lab',ap:'Lab',starts:t-10,ends:t+7200,auto:true,client:'Pessoa Fictícia',phone:'91990000001',place:'Local',welcome:'Olá',terms:'Uso',consent:'Novidades',slides:[],zone:'America/Belem',type:'Show'}})
 const e=h.events.get(id),admin=(action,mode)=>h.admin({action,id,data:{mode}})
 const {key,version}=h.guest(e.publicId,null,{action:'state'})
 const act=(action,code)=>h.guest(e.publicId,key,{action,code,name:'Pessoa Teste',phone:'91990000001',terms:true,version})
 const app=h.runtimes.get(id).app
 return {h,admin,act,app,d:app.devices.get(key),advance:n=>{t+=n;h.tick()}}
}
for(const mode of ['normal','duplicate','fail','offline','uncertain']){
 test('Envio '+mode,async()=>{
  const {h,admin,act,app}=setup()
  admin('transport',mode)
  assert.equal(act('send').delivery,'PENDING')
  assert.ok(act('verify').error)
  act('send')
  await settle()
  h.tick()
  const s=admin('stats')
  assert.equal(s.transactions,0)
  assert.equal(s.health,1)
  assert.equal(s.posts,mode==='offline'?0:1)
  assert.equal(h.people[0].online,false)
  if(['normal','duplicate'].includes(mode)){
   const {code}=act('inbox')
   assert.ok(code)
   act('verify',code)
   h.flush()
   assert.equal(act('state').status,'online')
   assert.ok(act('verify',code).error)
   assert.equal(app.lab.zap.inbox.size,0)
   assert.equal(h.audit.filter(x=>x.kind==='verified').length,1)
  }else{
   assert.ok(!act('inbox').code)
   assert.equal(h.people[0].status,'Falha')
   assert.equal(act('resend').error,'cooldown')
  }
 })
}
for(const cause of ['pause','end','correct','expiry','offline','terms','attempt','supersede']){
 test('Bloqueio da resposta tardia · '+cause,async()=>{
   const {h,admin,act,app,d,advance}=setup()
   admin('transport','hold')
   act('send')
   await settle()
   assert.equal(admin('stats').pending,1)
   assert.equal(app.lab.db.isTransaction,false)
   if(cause==='expiry')advance(180)
   if(cause==='pause'){admin('pause');admin('resume')}
   if(cause==='end')admin('end')
   if(cause==='correct')act('correct')
   if(cause==='offline')app.net.link.agent=false
   if(cause==='terms')app.config.terms+='!'
   if(cause==='attempt')d.tries--
   if(cause==='supersede'){
     advance(60)
     const {key,version}=h.guest(h.events.values().next().value.publicId,null,{action:'state'})
     const newer=h.guest(h.events.values().next().value.publicId,key,{action:'send',name:'Outro Exemplo',terms:true,version,phone:'91990000001'})
     assert.equal(newer.delivery,'PENDING')
     await settle()
   }
   admin('release')
   await settle()
   h.tick()
   assert.equal(admin('stats').invalid,1)
   assert.ok(!act('inbox').code)
   assert.ok(!h.people.some(p=>p.online))
 })
}
test('Deduplicação limitada, expiração e recusa em saturação',async()=>{
 let t=0
 const p=zapzap({enabled:true,capacity:1,clock:()=>t,transport:async()=>({http:503})})
 const send=id=>p.send({purpose:'authentication',number:'91990000001',code:String(10**5),id})
 const a=send('a')
 assert.equal(a,send('a'))
 t+=601
 await send('b')
 assert.equal(a,send('a'))
 await a
 t+=601
 assert.notEqual(a,send('a'))
 assert.equal(p.size(),1)
})
