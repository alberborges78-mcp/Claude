import test from 'node:test'
import assert from 'node:assert/strict'
import {createJournalRouter,rebootJournalRouter,guardJournalRouter,readJournal,grantJournal,revokeJournal} from './event-journal-model.mjs'

const job={id:'job-001',event:'event-001',mac:'AA:BB:CC:DD:EE:FF',ip:'10.88.80.21',
  expiresAt:1900000000,password:'a'.repeat(32)}
const attempt=(fn,point)=>assert.throws(()=>fn(),error=>error.point===point)

test('diário persistente recupera grant após queda em cada fronteira física',()=>{
  for(const point of ['after_prepared','after_user','after_login','before_ack','after_ack']){
    const router=createJournalRouter()
    attempt(()=>grantJournal(router,job,{now:1800000000,claim:'claim-1',crashAt:point}),point)
    rebootJournalRouter(router)
    const before=router.counterResets
    const result=grantJournal(router,{...job,password:undefined},{now:1800000001,claim:'claim-2'})
    assert.equal(result.result,'applied')
    assert.equal(router.active.has(job.id),true)
    assert.equal(router.users.get(job.id).password.length,32)
    assert.equal(router.counterResets,before+1)
    assert.deepEqual(router.acks.at(-1),{id:job.id,claim:'claim-2',result:'applied'})
  }
})

test('grant já ativo repete somente ACK sem resetar contador ou criar segunda conta',()=>{
  const router=createJournalRouter()
  grantJournal(router,job,{now:1800000000,claim:'claim-1'})
  router.users.get(job.id).uptime=123
  const resets=router.counterResets
  grantJournal(router,{...job,password:undefined},{now:1800000001,claim:'claim-2'})
  assert.equal(router.users.size,1)
  assert.equal(router.users.get(job.id).uptime,123)
  assert.equal(router.counterResets,resets)
  assert.equal(router.acks.length,2)
})

test('tombstone de revogação é gravado antes do corte e bloqueia grant atrasado',()=>{
  const router=createJournalRouter()
  grantJournal(router,job,{now:1800000000,claim:'claim-1'})
  attempt(()=>revokeJournal(router,job,{claim:'revoke-1',crashAt:'after_tombstone'}),'after_tombstone')
  rebootJournalRouter(router)
  assert.equal(readJournal(router,job.id).phase,'revoking')
  assert.throws(()=>grantJournal(router,{...job,password:undefined},{now:1800000001,claim:'stale-grant'}),/stale_grant_blocked_by_tombstone/)
  revokeJournal(router,job,{claim:'revoke-2'})
  assert.equal(router.users.has(job.id),false)
  assert.equal(router.active.has(job.id),false)
  assert.equal(readJournal(router,job.id).phase,'revoked')
})

test('queda depois do corte físico permite repetir revoke e somente ACK',()=>{
  const router=createJournalRouter()
  grantJournal(router,job,{now:1800000000,claim:'claim-1'})
  attempt(()=>revokeJournal(router,job,{claim:'revoke-1',crashAt:'after_remove'}),'after_remove')
  rebootJournalRouter(router)
  assert.equal(readJournal(router,job.id).phase,'revoking')
  revokeJournal(router,job,{claim:'revoke-2'})
  assert.equal(router.users.size,0)
  assert.deepEqual(router.acks.at(-1),{id:job.id,claim:'revoke-2',result:'removed'})
})

test('queda depois de tombstone final preserva decisão e confirma revoke repetido',()=>{
  const router=createJournalRouter()
  attempt(()=>revokeJournal(router,job,{claim:'revoke-1',crashAt:'after_revoked'}),'after_revoked')
  assert.equal(readJournal(router,job.id).phase,'revoked')
  assert.throws(()=>grantJournal(router,{...job,password:undefined},{now:1800000000,claim:'stale'}),/stale_grant_blocked_by_tombstone/)
  revokeJournal(router,job,{claim:'revoke-2'})
  assert.equal(readJournal(router,job.id).phase,'revoked')
})

test('journal corrompido, identidade divergente e prazo vencido falham fechados',()=>{
  const router=createJournalRouter()
  grantJournal(router,job,{now:1800000000,claim:'claim-1'})
  router.journal.set(job.id,{corrupt:true})
  assert.throws(()=>grantJournal(router,job,{now:1800000001,claim:'claim-2'}),/journal_corrupt_review_required/)
  const other=createJournalRouter()
  grantJournal(other,job,{now:1800000000,claim:'claim-1'})
  assert.throws(()=>grantJournal(other,{...job,ip:'10.88.80.22',password:undefined},{now:1800000001,claim:'claim-2'}),/journal_identity_conflict/)
  assert.throws(()=>grantJournal(createJournalRouter(),job,{now:job.expiresAt,claim:'claim-1'}),/grant_expired/)
})

test('recuperação sem presença ou sensitive não altera diário, senha, sessão ou contador',()=>{
  const router=createJournalRouter()
  grantJournal(router,job,{now:job.expiresAt-60,claim:'first'})
  const password=router.users.get(job.id).password
  rebootJournalRouter(router)
  const before=readJournal(router,job.id)
  const resets=router.counterResets
  for(const options of [{present:false},{sensitive:false}]){
    assert.throws(()=>grantJournal(router,job,{now:job.expiresAt-30,claim:'second',...options}))
    assert.deepEqual(readJournal(router,job.id),before)
    assert.equal(router.active.size,0)
    assert.equal(router.counterResets,resets)
    assert.equal(router.users.get(job.id).password,password)
  }
  grantJournal(router,{...job,password:undefined},{now:job.expiresAt-10,claim:'second'})
  assert.equal(router.users.get(job.id).limitUptime,10)
  assert.equal(router.users.get(job.id).password,password)
  assert.equal(readJournal(router,job.id).phase,'confirmed')
  assert.ok(!JSON.stringify(readJournal(router,job.id)).includes(password))
})

const bootTime=job.expiresAt-30
function confirmedRouter(){
  const router=createJournalRouter()
  grantJournal(router,job,{now:bootTime-30,claim:'initial'})
  return router
}
function quarantine(router,now=bootTime){
  rebootJournalRouter(router)
  guardJournalRouter(router,{now,boot:true})
}
function recover(router,target=job,options={},now=bootTime){
  return grantJournal(router,target,{now,claim:'recovered',recovery:{
    synchronized:true,guardReady:true,permitUntil:now+4,...options
  }})
}

test('reboot válido, mesmo no teto, reabilita conta com a senha e o prazo originais',()=>{
  const router=confirmedRouter()
  const password=router.users.get(job.id).password
  quarantine(router)
  assert.equal(router.users.get(job.id).disabled,true)
  assert.equal(router.active.size,0)
  recover(router,job,{existingOnly:true})
  assert.equal(router.users.get(job.id).disabled,false)
  assert.equal(router.users.get(job.id).password,password)
  assert.equal(router.users.get(job.id).limitUptime,27)
  assert.equal(readJournal(router,job.id).expiresAt,job.expiresAt)
})

test('reboot após vencimento não permite reabilitação',()=>{
  const router=confirmedRouter()
  quarantine(router,job.expiresAt)
  assert.throws(()=>recover(router,job,{},job.expiresAt),/grant_expired/)
  assert.equal(router.users.get(job.id).disabled,true)
})

test('reboot durante revogação ou após tombstone não reabre concessão',()=>{
  for(const point of ['after_tombstone','after_revoked']){
    const router=confirmedRouter()
    attempt(()=>revokeJournal(router,job,{claim:'revoke',crashAt:point}),point)
    quarantine(router)
    assert.throws(()=>recover(router),/stale_grant_blocked_by_tombstone/)
    assert.equal(router.active.size,0)
  }
})

test('reboot com diário ausente, corrompido ou divergente mantém a conta em quarentena',()=>{
  for(const [entry,error] of [[null,/journal_required/],[{corrupt:true},/journal_corrupt/],[{...job,ip:'10.88.80.22'},/journal_identity/]]){
    const router=confirmedRouter()
    if(entry)router.journal.set(job.id,entry)
    else router.journal.delete(job.id)
    quarantine(router)
    assert.throws(()=>recover(router),error)
    assert.equal(router.users.get(job.id).disabled,true)
    assert.equal(router.active.size,0)
  }
})

test('reboot após ACK perdido recupera uma sessão e repetição não reinicia contadores',()=>{
  const router=createJournalRouter()
  attempt(()=>grantJournal(router,job,{now:bootTime-30,claim:'initial',crashAt:'after_ack'}),'after_ack')
  quarantine(router)
  recover(router)
  const resets=router.counterResets
  recover(router)
  assert.equal(router.active.size,1)
  assert.equal(router.counterResets,resets)
  assert.equal(readJournal(router,job.id).phase,'confirmed')
})

test('dois convidados recuperam independentemente sem compartilhar prazo ou sessão',()=>{
  const router=confirmedRouter()
  const other={...job,id:'job-002',mac:'AA:BB:CC:DD:EE:FE',ip:'10.88.80.22',expiresAt:job.expiresAt+10}
  grantJournal(router,other,{now:bootTime-30,claim:'second'})
  quarantine(router)
  recover(router)
  assert.equal(router.users.get(other.id).disabled,true)
  recover(router,other)
  assert.deepEqual([...router.active],[job.id,other.id])
  assert.equal(router.users.get(other.id).limitUptime,37)
})

test('sem backend ou com relógio incorreto, a conta só volta após permit e relógio válidos',()=>{
  const router=confirmedRouter()
  quarantine(router)
  for(const options of [{permitUntil:null},{permitUntil:bootTime+1},{synchronized:false},{guardReady:false}]){
    assert.throws(()=>recover(router,job,options))
    assert.equal(router.users.get(job.id).disabled,true)
  }
  recover(router)
  guardJournalRouter(router,{now:bootTime+1,synchronized:false})
  assert.equal(router.active.size,0)
})

test('guarda concorrente adianta a quarentena e o executor tenta novamente no ciclo seguinte',()=>{
  const router=confirmedRouter()
  quarantine(router)
  assert.throws(()=>recover(router,job,{guardAccount:job.id}),/guard_checking_account/)
  assert.equal(router.users.get(job.id).disabled,true)
  recover(router,job,{},bootTime+5)
  assert.equal(router.active.size,1)
})
