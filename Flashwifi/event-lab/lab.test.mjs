import test from 'node:test'
import assert from 'node:assert/strict'
import {createLab} from './lab.mjs'
import {fixture} from './fixtures.mjs'
import {normalize} from './auth.mjs'

test('isolamento, UTC, fuso e agenda idempotente',()=>{
  assert.throws(()=>createLab(),/disabled/)
  const l=fixture(), config={...l.config,id:'later',starts:l.config.starts+1,zone:'UTC'}
  assert.equal(l.event(l.id).zone,'America/Belem')
  assert.equal(l.schedule(config),l.schedule(config))
  assert.throws(()=>l.schedule({...config,name:'Outro'}))
  assert.throws(()=>l.schedule({...config,zone:'invalido'}))
  assert.throws(()=>l.schedule({...config,ends:0}))
  assert.equal(l.phase(l.event('later')),'scheduled')
  l.advance(1)
  assert.equal(l.phase(l.event('later')),'active')
  assert.equal(l.all("SELECT name FROM sqlite_master WHERE type='table'").length,7)
  assert.throws(()=>l.db.exec("INSERT INTO event_jobs(id,session,action,due) VALUES('x','missing','grant',1)"),/FOREIGN/)
  const g=l.guest()
  g.enter()
  assert.throws(()=>l.db.exec("UPDATE event_jobs SET action='other'"),/CHECK/)
  assert.throws(()=>l.db.exec("INSERT INTO event_jobs SELECT 'new',session,action,state,due,token,tries FROM event_jobs"),/UNIQUE/)
  assert.equal(l.all('PRAGMA foreign_key_check').length,0)
})

test('identidade, consentimento opcional, retirada e dados de auditoria',async()=>{
  const l=fixture()
  assert.ok(normalize('+55 (91) 99000-0001')===normalize('91990000001'))
  assert.throws(()=>normalize('123'))
  for (const extra of [{terms:false},{marketing:'true'},{name:'Ana'},{phone:'0'}])
    assert.ok(l.guest(1,extra).send().error)
  const g=l.guest()
  assert.equal(l.request(l.id,g.key,g.form).error,'context')
  g.enter()
  assert.equal(l.all('SELECT * FROM event_campaign').length,0)
  const {session,participant}=l.guest(2,{marketing:true}).enter()
  assert.equal(l.all('SELECT * FROM event_campaign').length,1)
  l.withdraw(participant)
  l.withdraw(participant)
  assert.equal(l.all('SELECT * FROM event_campaign').length,0)
  assert.equal(l.all('SELECT * FROM event_consents').length,5)
  await l.worker().batch()
  assert.ok(l.router.active(session))
  const logs=JSON.stringify(l.all('SELECT * FROM event_audit'))
  assert.ok(!logs.includes(g.form.phone)&&!logs.includes(g.form.name))
  assert.ok(l.all('SELECT verifier FROM event_challenges').every(c=>c.verifier.length===64))
})

test('erros, cinco tentativas, expiração exata e vínculo',()=>{
  const l=fixture(), g=l.guest(), c=g.send().challenge
  assert.equal(l.guest(2).verify(c).error,'binding')
  const wrong=l.zap.inbox.get(c)==='000000'?'111111':'000000'
  for(let i=0;i<5;i++) assert.equal(g.verify(c,wrong).error,'wrong')
  assert.equal(g.verify(c).error,'invalid')
  l.advance(60)
  const next=g.send().challenge
  l.advance(180)
  assert.equal(g.verify(next).error,'invalid')
  assert.equal(l.all('SELECT * FROM event_jobs').length,0)
})

test('reenvio e limites separados por número e aparelho',()=>{
  const l=fixture({deviceLimit:2,phoneLimit:2}), g=l.guest()
  const old=g.send().challenge
  l.advance(59)
  assert.equal(g.send().error,'cooldown')
  l.advance(1)
  const current=g.send().challenge
  assert.equal(g.verify(old).error,'invalid')
  assert.ok(g.verify(current).session)
  l.advance(60)
  assert.equal(l.guest(2,{phone:g.form.phone}).send().error,'limit')
  assert.equal(l.guest(1,{phone:l.guest(2).form.phone}).send().error,'limit')
  assert.equal(l.all('SELECT * FROM event_participants').length,1)
})

test('provedor fora e entrega incerta não liberam',()=>{
  const l=fixture()
  for (const status of ['FAILED','REVIEW']) {
    l.zap.status=status
    assert.equal(l.guest().send().error,status)
    l.advance(60)
  }
  assert.equal(l.zap.inbox.size,0)
  assert.equal(l.all('SELECT * FROM event_jobs').length,0)
})

test('confirmações concorrentes e repetição',async()=>{
  const l=fixture(),g=l.guest(),c=g.send().challenge
  const results=await Promise.all(Array.from({length:20},()=>Promise.resolve().then(()=>g.verify(c))))
  assert.equal(results.filter(r=>r.session).length,1)
  assert.equal(g.verify(c).error,'invalid')
  assert.equal(l.all('SELECT * FROM event_jobs').length,1)
})

test('reinício, token antigo, ACK perdido, falha temporária e repetição',async()=>{
  const l=fixture(), {session}=l.guest().enter()
  const [old]=l.worker().claim()
  l.advance(30)
  const w=l.worker()
  const [fresh]=w.claim()
  assert.equal(w.execute(old),undefined)
  l.router.loseAck=true
  w.execute(fresh)
  assert.ok(l.router.active(session))
  assert.equal(l.session(session).state,'requested')
  l.advance(4)
  l.router.offline=true
  await w.batch()
  l.router.offline=false
  l.advance(8)
  await w.batch()
  assert.equal(l.router.writes,1)
  assert.equal(l.session(session).state,'authorized')
})

test('observação física simulada separada, encerramento antecipado',async()=>{
  const l=fixture(),g=l.guest(),{session}=g.enter(),w=l.worker()
  await w.batch()
  const kinds=()=>l.all('SELECT kind FROM event_audit').map(r=>r.kind)
  assert.ok(!kinds().includes('connected'))
  for(const on of [true,false,true]) l.observe(session,g.ticket,on)
  assert.ok(kinds().includes('reconnected'))
  l.guest(2).enter()
  l.sweep(l.id)
  l.sweep(l.id)
  assert.equal(l.guest(3).send().error,'inactive')
  await w.batch()
  assert.ok(!l.router.active(session))
  assert.equal(kinds().at(-1),'revoke_ack')
  l.observe(session,g.ticket,false)
  assert.equal(kinds().at(-1),'disconnected')
  assert.equal(l.router.writes,1)
})

test('prazo absoluto sem consumidor e descarte de reserva',async()=>{
  const l=fixture(),w=l.worker(),{session}=l.guest().enter()
  await w.batch()
  l.guest(2).enter()
  const [token]=w.claim()
  l.advance(3600)
  assert.ok(!l.router.active(session))
  assert.equal(l.guest(3).send().error,'inactive')
  w.execute(token)
  await w.batch()
  assert.equal(l.session(session).state,'expired')
  assert.equal(l.router.writes,1)
  assert.equal(l.all("SELECT * FROM event_jobs WHERE state='discarded'").length,1)
})

for(const type of ['paid','manual']) test('preserva '+type+' e prioriza revogação',async()=>{
  const l=fixture(),w=l.worker(),g=l.guest(),other=l.guest(2)
  l.router.protected.set(g.key,type)
  assert.equal(g.send().error,'protected')
  const {session}=other.enter()
  await w.batch()
  l.guest(3).enter()
  l.router.protected.set(other.key,type)
  await w.batch(1)
  assert.ok(!l.router.grants.has(session))
  assert.equal(l.router.writes,1)
  assert.equal(l.router.protected.get(other.key),type)
  const [token]=w.claim()
  l.router.protected.set('sim/02:00:00:00:00:03',type)
  w.execute(token)
  assert.equal(l.router.writes,1)
  assert.equal(l.router.protected.size,3)
})

test('janela proposta limitada ao fim sem concessão',()=>{
  const l=fixture(),g=l.guest()
  l.advance(3590)
  assert.deepEqual(l.authWindow(l.id,g.ticket),{scope:'event-auth-only',until:l.config.ends})
  assert.equal(l.router.writes,0)
  l.advance(10)
  assert.equal(l.authWindow(l.id,g.ticket),null)
})

test('troca de IP invalida contexto antes da confirmação e antes da execução',async()=>{
  const l=fixture(),g=l.guest(),c=g.send().challenge
  const replace=ip=>l.router.observe('sim','isolada','02:00:00:00:00:01',ip)
  const changed=replace('10.0.1.5')
  assert.equal(g.verify(c).error,'context')
  assert.equal(l.confirm(l.id,changed,c,l.zap.inbox.get(c)).error,'binding')
  l.advance(60)
  const {session}=l.guest().enter()
  replace('10.0.1.6')
  await l.worker().batch()
  assert.equal(l.session(session).state,'denied')
  assert.equal(l.router.writes,0)
})

test('falha persistente termina em revisão e limpeza',async()=>{
  const l=fixture(),w=l.worker(),{session}=l.guest().enter()
  l.router.offline=true
  for (const delay of [0,2,4,8,16]) {
    l.advance(delay)
    await w.batch()
  }
  assert.equal(l.session(session).state,'denied')
  assert.equal(l.all("SELECT * FROM event_jobs WHERE state='review'").length,1)
  l.router.offline=false
  assert.equal(await w.batch(),1)
  assert.equal(l.router.writes,0)
})
