import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as turn} from 'node:timers/promises'
import {equipment} from './equipment.mjs'
import {simulation} from '../etapa07a/simulation.mjs'
import {hub} from '../integracao/hub.mjs'
function setup(){
 let t=2000000000
 const h=hub(':memory:',()=>t,simulation())
 function create(name){
  const data={name,terms:'Uso',consent:'Marketing',network:name,router:'Lab',ap:'Sala '+name,auto:true,starts:t-5,ends:t+7200,zone:'America/Belem',type:'Show',welcome:'Olá',client:'Teste',phone:'91990000000',place:'Belém',slides:[]}
  const {id}=h.admin({action:'save',data}),token=h.events.get(id).publicId
  const {key,version}=h.guest(token,null,{action:'state'})
  const call=(action,args={})=>h.guest(token,key,{action,version,...args})
  const app=h.runtimes.get(id).app,d=app.devices.get(key)
  async function join(){
   call('send',{phone:'91990000001',name:'Pessoa Exemplo',terms:true})
   await turn()
   const {code}=call('inbox')
   assert.ok(code)
   call('verify',{code})
   h.flush()
  }
  return {id,call,d,app,join,mode:mode=>h.admin({action:'equipment',id,data:{mode}})}
 }
 return {h,create,advance:n=>{t+=n;h.tick()}}
}
test('desligado sem opção explícita, vínculo ao ponto e isolamento em queda',async()=>{
 assert.equal(equipment(),null)
 const {create,h,advance}=setup(),a=create('A'),b=create('B')
 await Promise.all([a.join(),b.join()])
 assert.equal(a.app.net.grandstream.name,'Sala A')
 assert.ok(!a.app.net.connected(a.app.id,b.d))
 const at=a.d.person.entry
 a.mode('ap-off')
 assert.equal(a.call('state').status,'waiting')
 assert.equal(a.d.person.online,false)
 assert.equal(b.call('state').status,'online')
 assert.ok(a.app.net.mikrotik.authorized(a.app.id,a.d))
 advance(10)
 a.mode('normal')
 assert.equal(a.call('state').status,'online')
 assert.equal(a.d.person.entry,at)
 assert.equal(h.audit.filter(x=>x.kind==='reconnected').length,1)
 h.admin({action:'end',id:a.id})
 assert.equal(a.call('state').status,'closed')
 assert.equal(b.call('state').status,'online')
})
for(const mode of ['ack','router-off'])test('recuperação sem dupla autorização · '+mode,async()=>{
 const {create,advance,h}=setup(),a=create('Lab')
 if(mode==='ack')a.mode(mode)
 if(mode==='router-off'){
  a.call('send',{phone:'91990000001',name:'Pessoa Teste',terms:true})
  await turn()
  a.call('verify',{code:a.call('inbox').code})
  // Interromper entre a verificação e o consumidor. A ação administrativa já drena a fila.
  a.app.net.simulate(mode)
  h.flush()
 }else await a.join()
 assert.ok(!a.d.person.online)
 a.mode('normal')
 advance(3)
 assert.equal(a.d.person.online,true)
 assert.equal(a.app.lab.router.writes,1)
 assert.equal(h.audit.filter(x=>x.kind==='authorized').length,1)
})
for(const type of ['pago','manual'])test('proteção após entrada · '+type,async()=>{
 const {create,h}=setup(),a=create('Teste')
 await a.join()
 const key='Lab/'+a.d.mac
 a.app.lab.router.protected.set(key,type)
 h.tick()
 assert.ok(!a.d.person.online)
 assert.equal(a.app.lab.router.protected.get(key),type)
 assert.ok(h.audit.some(x=>x.kind==='revoke_ack'))
})
test('mudança da observação após conexão e encerramento sem ticket antigo',async()=>{
 const {create,advance,h}=setup(),a=create('Sala')
 await a.join()
 a.app.lab.router.loseAck=true
 a.app.lab.router.observe('Lab','Sala',a.d.mac,'10.0.0.87')
 advance(1)
 assert.equal(a.d.person.online,false)
 assert.equal(a.call('state').status,'denied')
 assert.ok(h.audit.some(x=>x.kind==='revoked'&&x.reason==='context'))
 assert.equal(a.app.lab.router.grants.size,0)
 assert.ok(!h.audit.some(x=>x.kind==='revoke_ack'))
 advance(3)
 assert.ok(h.audit.some(x=>x.kind==='revoke_ack'))
 h.admin({action:'end',id:a.id})
 assert.equal(a.app.lab.router.grants.size,0)
})
