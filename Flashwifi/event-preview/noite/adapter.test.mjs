import test from 'node:test'
import assert from 'node:assert/strict'
import {adapter} from './adapter.mjs'
import {scenario} from './scenario.mjs'
const form={action:'send',phone:'91990000001',name:'Teste Local',terms:true}
function fixture(){
  let t=20000
  const a=scenario({adapter,clock:()=>t})
  const k=a.open(),d=a.devices.get(k)
  const send=(action='send')=>a.act(k,{...form,action})
  return {...a,k,d,send,add:s=>t+=s}
}
for(const [mode,expected] of [['fail','FAILED'],['uncertain','REVIEW'],['delay'],['duplicate']]){
 test('Transporte '+mode,()=>{
  const a=fixture()
  a.transport.set(mode)
  assert.equal(a.send().error,expected)
  assert.equal(a.lab.router.writes,0)
  if(expected)assert.equal(a.lab.zap.inbox.size,0)
  else{
    if(mode==='delay'){
      assert.ok(!a.transport.open(a.d.challenge))
      a.add(15)
    }else assert.equal(a.transport.duplicates(),1)
    assert.ok(/^\d{6}$/.test(a.transport.open(a.d.challenge)))
    assert.equal(a.lab.zap.inbox.size,1)
  }
  assert.equal(a.lab.db.prepare('select count(*) n from event_sessions').get().n,0)
 })
}
test('Vínculo, uso único e corrida na confirmação',async()=>{
 const a=fixture()
 a.send()
 const {challenge,ticket}=a.d
 const otp=a.transport.open(challenge)
 const verify=(e=a.id,t=ticket)=>a.lab.confirm(e,t,challenge,otp)
 assert.equal(verify(a.lab.schedule({...a.config,name:'Outro'})).error,'binding')
 assert.equal(verify(a.id,a.devices.get(a.open()).ticket).error,'binding')
 const results=await Promise.all(Array.from({length:12},()=>Promise.resolve().then(()=>verify())))
 assert.equal(results.filter(r=>r.session).length,1)
 assert.equal(results.filter(r=>r.error==='invalid').length,11)
 assert.ok(!a.transport.open(challenge))
})
test('Reenvio e validade exata',()=>{
 const a=fixture()
 a.send()
 const id=a.d.challenge,otp=a.transport.open(id)
 a.add(59)
 assert.equal(a.send('resend').error,'cooldown')
 a.add(1)
 assert.ok(!a.send('resend').error)
 assert.equal(a.lab.confirm(a.id,a.d.ticket,id,otp).error,'invalid')
 const next=a.transport.open(a.d.challenge)
 a.add(180)
 assert.equal(a.lab.confirm(a.id,a.d.ticket,a.d.challenge,next).error,'invalid')
 assert.ok(!a.transport.open(a.d.challenge))
})
test('Limites por dispositivo e por telefone',()=>{
 for(const oneDevice of [false,true]){
  const a=fixture()
  for(let i=0;i<6;i++){
    const r=a.act(oneDevice?a.k:a.open(),{...form,phone:oneDevice?String(91990000010+i):form.phone})
    assert.equal(r.error,i===5?'limit':undefined)
    a.add(60)
  }
 }
})
