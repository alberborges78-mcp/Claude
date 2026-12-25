import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createEvent,updateEvent,enqueueVerified,claimEventJob,recoverEventJob,permitEventGrant,acknowledgeEventJob} from './fila.mjs'
import {eventDeviceApi,readRecovery} from './worker.mjs'
import {sharedEdge} from './shared-edge.mjs'
import {eventPortal} from './portal-nuvem.mjs'
import {queuedEventFlow} from './fluxo-bancada.mjs'
import {sendPilotCode} from './zapzap-nuvem.mjs'
import {listen} from '../etapa07c2/server.mjs'
import {localCodeProvider} from '../etapa07c2/bancada-local.mjs'

const schema=readFileSync(new URL('./eventos.sql',import.meta.url),'utf8')

test('encerramento administrativo permite fechar evento já vencido sem reabrir pausa ou retomada',async t=>{
  const {db,eventData}=fixture(t)
  await createEvent(db,eventData,100)
  assert.equal(await updateEvent(db,{id:eventData.id,device:eventData.device,state:'paused'},300),null)
  const ended=await updateEvent(db,{id:eventData.id,device:eventData.device,state:'ended'},300)
  assert.equal(ended?.id,eventData.id)
  assert.equal(ended?.state,'ended')
  assert.equal(await updateEvent(db,{id:eventData.id,device:eventData.device,state:'ended'},301),null)
})

test('migração estrutural preserva uma linha ativa e troca somente a lógica de transição',()=>{
  const sqlite=new DatabaseSync(':memory:')
  try{
    sqlite.exec(schema.slice(0,schema.indexOf('CREATE TABLE event_cloud_grant_permits')))
    sqlite.exec(`CREATE TRIGGER event_cloud_close_admissions AFTER UPDATE ON event_cloud_events BEGIN SELECT 1; END;
      INSERT INTO event_cloud_events VALUES ('e','d','active',100,250,100);
      INSERT INTO event_cloud_sessions (id,event,device,mac,ip,expires_at,state,due_at,last_result)
        VALUES ('s','e','d','02:00:00:00:00:01','10.88.80.21',250,'active',110,'applied');`)
    sqlite.exec(readFileSync(new URL('./recuperacao-routeros-002.sql',import.meta.url),'utf8'))
    const select=sqlite.prepare("SELECT state,due_at,expires_at FROM event_cloud_sessions WHERE id='s'")
    assert.deepEqual({...select.get()},{state:'active',due_at:110,expires_at:250})
    sqlite.exec("UPDATE event_cloud_events SET state='ended',changed_at=115 WHERE id='e'")
    assert.deepEqual({...select.get()},{state:'revoking',due_at:115,expires_at:250})
  }finally{sqlite.close()}
})

function fixture(t){
  const sqlite=new DatabaseSync(':memory:')
  sqlite.exec(schema)
  sqlite.exec(readFileSync(new URL('./portal.sql',import.meta.url),'utf8'))
  t.after(()=>sqlite.close())
  function prepare(sql){
    const statement=sqlite.prepare(sql)
    return {bind(...values){
      // O D1 aceita marcadores numerados e posicionais. SQLite do Node
      // recebe os marcadores numerados por nome.
      const args=/\?\d/.test(sql)?[Object.fromEntries(values.map((v,i)=>[String(i+1),v]))]:values
      return {run:()=>statement.run(...args),first:()=>statement.get(...args)??null,all:()=>statement.all(...args)}
    }}
  }
  const db={prepare,async batch(items){
    sqlite.exec('BEGIN')
    try{
      const result=items.map(item=>({results:item.all()}))
      sqlite.exec('COMMIT')
      return result
    }catch(error){sqlite.exec('ROLLBACK');throw error}
  }}
  const device='rb-bancada',event='evento-a'
  const eventData={id:event,device,startsAt:100,endsAt:250}
  const add=(id='sessao-a',mac='02:00:00:00:00:01',now=110)=>enqueueVerified(db,{id,event,device,mac,ip:'10.88.80.98'},now)
  const ack=(job,result,now,at=device)=>acknowledgeEventJob(db,at,{id:job.id,claim:job.claim,result},now)
  return {db,device,event,eventData,add,ack}
}

test('fila separada reserva uma vez e confirma somente no roteador correto',async t=>{
  const {db,device,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  assert.equal((await add()).state,'pending')
  assert.equal(await add('duplicada'),null)
  assert.equal(await claimEventJob(db,'outro-roteador',110),null)
  const [a,b]=await Promise.all([claimEventJob(db,device,110),claimEventJob(db,device,110)])
  assert.equal(a.action,'grant')
  assert.equal(a.claim_until,140)
  assert.equal(b,null)
  assert.equal(await ack(a,'applied',112,'outro-roteador'),null)
  assert.equal((await ack(a,'applied',112)).state,'active')
  assert.equal((await ack(a,'applied',114)).state,'active')
})

test('pausa descarta entradas ainda não concedidas e preserva a sessão ativa',async t=>{
  const {db,device,event,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const active=await claimEventJob(db,device,110)
  await ack(active,'applied',111)
  await add('adiantada','02:00:00:00:00:02')
  const inFlight=await claimEventJob(db,device,112)
  await add('pendente','02:00:00:00:00:03')
  await updateEvent(db,{id:event,device,state:'paused'},113)
  assert.equal(await add('durante','02:00:00:00:00:04',114),null)
  assert.equal(await ack(inFlight,'applied',114),null)
  const cleanup=await claimEventJob(db,device,114)
  assert.equal(cleanup.id,inFlight.id)
  assert.equal(cleanup.action,'revoke')
  await ack(cleanup,'removed',115)
  assert.equal((await ack(active,'applied',144)).state,'active')
  await updateEvent(db,{id:event,device,state:'active'},145)
  assert.equal(await claimEventJob(db,device,145),null)
})

test('revogação tem prioridade, é reentregue na perda de ACK e expiração não concede',async t=>{
  const {db,device,event,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const active=await claimEventJob(db,device,110)
  await ack(active,'applied',111)
  await updateEvent(db,{id:event,device,state:'ended'},112)
  await createEvent(db,{...eventData,id:'evento-b'},112)
  await enqueueVerified(db,{id:'segundo',event:'evento-b',device,mac:'02:00:00:00:00:02',ip:'10.88.80.99'},112)
  const revoke=await claimEventJob(db,device,112)
  assert.equal(revoke.action,'revoke')
  assert.equal(revoke.id,active.id)
  assert.equal(await claimEventJob(db,device,113),null)
  assert.equal(await ack(active,'applied',114),null)
  const replay=await claimEventJob(db,device,142)
  assert.equal(replay.id,active.id)
  assert.notEqual(replay.claim,revoke.claim)
  assert.equal(await ack(revoke,'removed',142),null)
  assert.equal((await ack(replay,'removed',143)).state,'closed')
  assert.equal((await ack(replay,'removed',144)).state,'closed')
  const next=await claimEventJob(db,device,145)
  assert.equal(next.id,'segundo')
  assert.equal((await ack(next,'applied',146)).state,'active')
  const expired=await claimEventJob(db,device,250)
  assert.equal(expired.action,'revoke')
  assert.equal(expired.id,'segundo')
})


test('recuperação após reboot relança somente sessão ativa com novo claim e prazo original',async t=>{
  const {db,device,event,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add('sessao-reboot')
  const original=await claimEventJob(db,device,110)
  await ack(original,'applied',111)
  const recovered=await recoverEventJob(db,device,{id:original.id,claim:original.claim},120)
  assert.equal(recovered.action,'grant')
  assert.equal(recovered.id,original.id)
  assert.equal(recovered.expires_at,250)
  assert.notEqual(recovered.claim,original.claim)
  const duplicate=await recoverEventJob(db,device,{id:original.id,claim:original.claim},120)
  assert.equal(duplicate.claim,recovered.claim)
  assert.equal((await ack(recovered,'applied',121)).state,'active')
  assert.equal(await recoverEventJob(db,device,{id:original.id,claim:original.claim},121),null)
  const rebootAgain=await recoverEventJob(db,device,{id:original.id,claim:recovered.claim},122)
  assert.equal(rebootAgain.action,'grant')
  assert.notEqual(rebootAgain.claim,recovered.claim)
  assert.equal((await ack(rebootAgain,'applied',123)).state,'active')
})

test('resposta perdida na reserva de recuperação pode ser recuperada pelo claim anterior',async t=>{
  const {db,device,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add('sessao-recover-ack')
  const original=await claimEventJob(db,device,110)
  await ack(original,'applied',111)
  const lost=await recoverEventJob(db,device,{id:original.id,claim:original.claim},120)
  const replay=await recoverEventJob(db,device,{id:original.id,claim:original.claim},121)
  assert.equal(replay.action,'grant')
  assert.equal(replay.claim,lost.claim)
  assert.equal(replay.claim_until,lost.claim_until)
  assert.equal((await ack(replay,'applied',122)).state,'active')
  assert.equal(await recoverEventJob(db,device,{id:original.id,claim:original.claim},123),null)
})

test('recuperação de sessão ativa continua válida durante pausa, mas nunca após encerramento',async t=>{
  const {db,device,event,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add('sessao-pausa')
  const original=await claimEventJob(db,device,110)
  await ack(original,'applied',111)
  await updateEvent(db,{id:event,device,state:'paused'},112)
  const recovered=await recoverEventJob(db,device,{id:original.id,claim:original.claim},113)
  assert.equal(recovered.action,'grant')
  const retry=await recoverEventJob(db,device,{id:original.id,claim:original.claim},114)
  assert.deepEqual(retry,recovered)
  assert.equal((await ack(recovered,'applied',114)).state,'active')
  await updateEvent(db,{id:event,device,state:'ended'},115)
  assert.equal(await recoverEventJob(db,device,{id:original.id,claim:recovered.claim},116),null)
  const revoke=await claimEventJob(db,device,116)
  assert.equal(revoke.id,original.id)
  assert.equal(revoke.action,'revoke')
})

test('recuperação concorrente emite um único claim e lease com permit expirado vira revogação',async t=>{
  const {db,device,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add('sessao-concorrente')
  const original=await claimEventJob(db,device,110)
  await ack(original,'applied',111)
  const attempts=await Promise.all([
    recoverEventJob(db,device,{id:original.id,claim:original.claim},120),
    recoverEventJob(db,device,{id:original.id,claim:original.claim},120)
  ])
  const [leased,replay]=attempts
  assert.ok(leased)
  assert.deepEqual(replay,leased)
  assert.ok(await permitEventGrant(db,device,{id:leased.id,claim:leased.claim,nonce:'antes-da-queda'},121))
  assert.equal(await recoverEventJob(db,device,{id:original.id,claim:leased.claim},151),null)
  const revoke=await claimEventJob(db,device,151)
  assert.equal(revoke.id,original.id)
  assert.equal(revoke.action,'revoke')
})

test('falha de comunicação antes do permit permite recuperar o claim aplicado original',async t=>{
  const {db,device,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const original=await claimEventJob(db,device,110)
  await ack(original,'applied',111)
  const identity={id:original.id,claim:original.claim}
  const lost=await recoverEventJob(db,device,identity,120)
  assert.equal(await claimEventJob(db,device,151,true),null)
  const retry=await recoverEventJob(db,device,identity,152)
  assert.notEqual(retry.claim,lost.claim)
  assert.equal(retry.expires_at,original.expires_at)
  assert.equal(await permitEventGrant(db,device,{id:lost.id,claim:lost.claim,nonce:'stale'},153),null)
  assert.ok(await permitEventGrant(db,device,{id:retry.id,claim:retry.claim,nonce:'fresh'},153))
  assert.equal((await acknowledgeEventJob(db,device,{id:retry.id,claim:retry.claim,result:'applied'},154,true)).state,'active')
})

test('duas concessões ativas têm recuperação serial por dispositivo e vencimentos independentes',async t=>{
  const {db,device,event,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const first=await claimEventJob(db,device,110)
  await ack(first,'applied',111)
  await enqueueVerified(db,{id:'segundo',event,device,mac:'02:00:00:00:00:02',ip:'10.88.80.99',expiresAt:230},112)
  const second=await claimEventJob(db,device,112)
  await ack(second,'applied',113)
  const recovery=await recoverEventJob(db,device,first,120)
  assert.equal(await recoverEventJob(db,device,second,120),null)
  assert.ok(await permitEventGrant(db,device,{id:recovery.id,claim:recovery.claim,nonce:'primeiro'},121))
  assert.equal((await ack(recovery,'applied',122)).state,'active')
  const next=await recoverEventJob(db,device,second,123)
  assert.equal(next.id,second.id)
  assert.equal(next.expires_at,230)
  assert.equal(recovery.expires_at,250)
})

test('pausar durante uma recuperação preserva a concessão anterior e o término invalida o permit',async t=>{
  const {db,device,event,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const original=await claimEventJob(db,device,110)
  await ack(original,'applied',111)
  const recovery=await recoverEventJob(db,device,{id:original.id,claim:original.claim},112)
  await updateEvent(db,{id:event,device,state:'paused'},113)
  assert.deepEqual(await recoverEventJob(db,device,{id:original.id,claim:original.claim},114),recovery)
  const input={id:recovery.id,claim:recovery.claim,nonce:'execucao-a'}
  assert.ok(await permitEventGrant(db,device,input,114))
  await updateEvent(db,{id:event,device,state:'ended'},115)
  assert.equal(await permitEventGrant(db,device,input,115),null)
  assert.equal(await ack(recovery,'applied',115),null)
  const revoke=await claimEventJob(db,device,115)
  assert.equal(revoke.action,'revoke')
  assert.equal(revoke.id,original.id)
})

test('revogação ganha prioridade sobre recuperação reservada ou nova',async t=>{
  const {db,device,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await createEvent(db,{...eventData,id:'evento-b'},100)
  await add()
  const original=await claimEventJob(db,device,110)
  await ack(original,'applied',111)
  await enqueueVerified(db,{id:'a-revogar',event:'evento-b',device,mac:'02:00:00:00:00:02',ip:'10.88.80.99'},112)
  const other=await claimEventJob(db,device,112)
  await ack(other,'applied',113)
  const recovery=await recoverEventJob(db,device,{id:original.id,claim:original.claim},114)
  await updateEvent(db,{id:'evento-b',device,state:'ended'},115)
  assert.equal(await recoverEventJob(db,device,{id:original.id,claim:original.claim},115),null)
  assert.equal(await permitEventGrant(db,device,{id:recovery.id,claim:recovery.claim,nonce:'execucao-a'},115),null)
  const revoke=await claimEventJob(db,device,115)
  assert.equal(revoke.action,'revoke')
  assert.equal(revoke.id,other.id)
  await ack(revoke,'removed',116)
  assert.deepEqual(await recoverEventJob(db,device,{id:original.id,claim:original.claim},117),recovery)
})

test('resposta inicial perdida é redescoberta pelo dispositivo com mesmo claim e prazo original',async t=>{
  const {db,device,eventData,add}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const first=await claimEventJob(db,device,110,false,true)
  assert.deepEqual(await claimEventJob(db,device,112,false,true),first)
  assert.equal(await claimEventJob(db,device,112,true,true),null)
  assert.equal(await claimEventJob(db,'outro-roteador',112,false,true),null)
  assert.equal((await claimEventJob(db,device,140,false,true)).action,'revoke')
})

test('claim redescoberto em duas execuções admite apenas um início por janela',async t=>{
  const {db,device,eventData,add}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const job=await claimEventJob(db,device,110,false,true)
  const ack={id:job.id,claim:job.claim,result:'applied'}
  assert.equal(await acknowledgeEventJob(db,device,ack,111,true),null)
  const permits=await Promise.all(['execucao-a','execucao-b'].map(nonce=>permitEventGrant(db,device,{id:job.id,claim:job.claim,nonce},111)))
  assert.equal(permits.filter(Boolean).length,1)
  assert.equal(permits.find(Boolean).valid_until,115)
  assert.equal(permits.find(Boolean).server_now,111)
  assert.equal((await acknowledgeEventJob(db,device,ack,112,true)).state,'active')
  assert.equal((await acknowledgeEventJob(db,device,ack,113,true)).state,'active')
})

test('binding privado de recuperação rejeita corpo acima do limite sem reservar a sessão',async t=>{
  const {db,device,eventData,add,ack}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const original=await claimEventJob(db,device,110)
  await ack(original,'applied',111)
  const env={EVENT_DB:db,EVENT_DEVICE_ID:device,EVENT_SHARED_EDGE:'true'}
  const call=(body,contentType)=>sharedEdge(new Request('https://edge.invalid/device/events/recover',{
    method:'POST',headers:{'content-type':contentType},body
  }),env,120)
  const body=JSON.stringify({id:original.id,claim:original.claim})
  assert.equal((await call(body.padEnd(513),'application/json')).status,400)
  assert.equal((await call(body,'text/plain')).status,400)
  const response=await call(body.padEnd(512),'application/json')
  assert.equal(response.status,200)
  assert.equal(response.headers.get('Cache-Control'),'no-store')
  const {job}=await response.json()
  assert.equal(job.id,original.id)
  assert.equal(job.expires_at,original.expires_at)
  assert.equal(job.claim_until,150)
})

test('órfão confirmado pela identidade completa converge para revogação, inclusive com lease ativo',async t=>{
  const {db,device,eventData,add}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const job=await claimEventJob(db,device,110)
  const env={EVENT_DB:db,EVENT_DEVICE_ID:device,EVENT_SHARED_EDGE:'true'}
  const call=async body=>(await sharedEdge(new Request('https://edge.invalid/device/events/recover',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
  }),env,111)).json()
  const identity={orphan:true,id:job.id,mac:job.mac,ip:job.ip,expires_at:job.expires_at}
  assert.equal((await call({...identity,ip:'10.88.80.23'})).session,null)
  assert.equal((await call(identity)).session.state,'revoking')
  assert.equal((await call(identity)).session,null)
  assert.equal((await claimEventJob(db,device,111,true)).action,'revoke')
})

test('leitura do JSON tem prazo e cancela uma leitura sem corpo concluído',async ()=>{
  let cancelled=false
  const request=new Request('https://edge.invalid/device/events/recover',{
    method:'POST',headers:{'content-type':'application/json'},duplex:'half',
    body:new ReadableStream({cancel(){cancelled=true}})
  })
  assert.equal(await readRecovery(request,false,10),null)
  assert.equal(cancelled,true)
})

test('Worker exige credencial exclusiva e só expõe a fila de eventos',async t=>{
  const {db,device,eventData,add}=fixture(t)
  await createEvent(db,eventData,100)
  await add()
  const worker=eventDeviceApi(()=>110)
  const key='credencial-apenas-ficticia-para-teste-local'
  const env={EVENT_DB:db,EVENT_DEVICE_ID:device,EVENT_DEVICE_KEY:key}
  const call=(path,token,body,method='POST')=>worker.fetch(new Request('https://exemplo.invalid'+path,{method,
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}),env)
  assert.equal((await call('/device/queue',key)).status,404)
  assert.equal((await call('/device/events/claim','incorreto')).status,401)
  assert.equal((await call('/device/events/claim',key,undefined,'GET')).status,405)
  assert.equal((await call('/device/events/recover','incorreto',{id:'sessao-a',claim:'claim'})).status,401)
  assert.equal((await call('/device/events/recover',key,{id:'sessao-a',claim:'claim'})).status,200)
  assert.equal((await call('/device/events/recover',key,{id:'sessao-a'})).status,400)
  const {job}=await (await call('/device/events/claim',key)).json()
  assert.equal(job.action,'grant')
  assert.equal((await call('/device/events/ack',key,{id:job.id,claim:job.claim,result:'tipo inválido'})).status,400)
  assert.equal((await call('/device/events/ack',key,{id:job.id,claim:job.claim,result:'applied'})).status,200)
  const recovered=await (await call('/device/events/recover',key,{id:job.id,claim:job.claim})).json()
  assert.equal(recovered.job.action,'grant')
  assert.equal(recovered.job.expires_at,job.expires_at)
  assert.notEqual(recovered.job.claim,job.claim)
  assert.equal((await call('/device/events/ack',key,{id:job.id,claim:recovered.job.claim,result:'applied'})).status,200)
})

test('painel e portal aguardam a confirmação da fila para liberar e encerrar', {timeout:6000}, async t=>{
  const {db,device,event}=fixture(t)
  const tick=110
  const phone='91990000001',ip='10.88.80.98',mac='02:00:00:00:00:01'
  let code
  const provider=localCodeProvider(value=>{code=value})
  const app=queuedEventFlow({db,device,event,deviceIp:ip,provider,
    observeDevice:async address=>{assert.equal(address,ip);return mac},
    endsAt:350000,clock:()=>tick*1000,pollMs:5,waitMs:1200})
  const operator=await listen(app,{localBench:true,operatorOnly:true})
  const guest=await listen(app)
  t.after(async()=>{operator.close();guest.close();await app.close().catch(()=>{})})

  function client(server){
    const origin='http://127.0.0.1:'+server.address().port
    return (path,body={},session={})=>fetch(origin+'/'+path,{method:'POST',headers:{
      origin,'sec-fetch-site':'same-origin','content-type':'application/json',
      'x-session':session.sid||'','x-csrf':session.csrf||''
    },body:JSON.stringify(body)}).then(r=>r.json())
  }
  const worker=eventDeviceApi(()=>tick)
  const key='credencial-ficticia-do-roteador-de-bancada'
  const env={EVENT_DB:db,EVENT_DEVICE_ID:device,EVENT_DEVICE_KEY:key}
  const router=async(path,body)=>{
    const r=await worker.fetch(new Request('https://exemplo.invalid/device/events/'+path,{
      method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body)
    }),env)
    assert.equal(r.status,200)
    return r.json()
  }
  async function waitForJob(){
    for(let i=0;i<100;i++){
      const {job}=await router('claim')
      if(job)return job
      await new Promise(resolve=>setTimeout(resolve,5))
    }
    assert.fail('O roteador simulado não recebeu operação')
  }

  const admin=client(operator),mobile=client(guest)
  const adminSession=await admin('session'),guestSession=await mobile('session')
  assert.equal((await mobile('request',{phone,deliberate:true},guestSession)).status,'scheduled')
  assert.equal((await admin('bench-control',{action:'start'},adminSession)).status,'ready')
  assert.equal((await mobile('request',{phone,deliberate:true},guestSession)).status,'accepted')
  const wrong=String((Number(code)+1)%1000000).padStart(6,'0')
  assert.equal((await mobile('verify',{code:wrong,received:true},guestSession)).status,'accepted')
  assert.equal((await router('claim')).job,null)
  const verification=mobile('verify',{code,received:true,ip:'10.88.80.99',mac:'AA:BB:CC:DD:EE:FF'},guestSession)
  const grant=await waitForJob()
  assert.equal(grant.action,'grant')
  assert.equal(grant.ip,ip)
  assert.equal(grant.mac,mac)
  assert.equal(grant.expires_at,tick+180)
  assert.equal((await mobile('state',{},guestSession)).status,'networkPending')
  const connected=new Set([grant.id])
  await router('ack',{id:grant.id,claim:grant.claim,result:'applied'})
  assert.equal((await verification).status,'networkActive')
  assert.equal((await admin('bench-control',{action:'pause'},adminSession)).admissionsPaused,true)
  assert.equal((await mobile('state',{},guestSession)).status,'networkActive')
  assert.equal((await mobile('request',{phone,deliberate:true},await mobile('session'))).status,'paused')
  assert.equal((await router('claim')).job,null)
  assert.ok(connected.has(grant.id))

  const closing=admin('bench-control',{action:'end'},adminSession)
  const revoke=await waitForJob()
  assert.equal(revoke.action,'revoke')
  assert.equal(revoke.id,grant.id)
  assert.equal((await admin('state',{},adminSession)).status,'networkClosing')
  assert.equal(connected.delete(revoke.id),true)
  await router('ack',{id:revoke.id,claim:revoke.claim,result:'removed'})
  assert.equal((await closing).status,'closed')
  assert.equal((await mobile('state',{},guestSession)).status,'closed')
  assert.equal((await router('claim')).job,null)
})

test('confirmação de corte ausente mantém a situação em revisão', {timeout:4000}, async t=>{
  const {db,device,event}=fixture(t)
  const tick=110
  let code
  const app=queuedEventFlow({db,device,event,deviceIp:'10.88.80.98',
    observeDevice:async()=> '02:00:00:00:00:01',provider:localCodeProvider(value=>{code=value}),
    endsAt:350000,clock:()=>tick*1000,pollMs:4,waitMs:350})
  t.after(()=>app.close().catch(()=>{}))
  await app.control('painel','start')
  assert.equal((await app.send('convidado','91990000001')).status,'accepted')
  const verification=app.verify('convidado',code,true)
  let job
  for(let i=0;i<30&&!job;i++){
    await new Promise(resolve=>setTimeout(resolve,4))
    job=await claimEventJob(db,device,tick)
  }
  assert.equal(job?.action,'grant')
  await acknowledgeEventJob(db,device,{id:job.id,claim:job.claim,result:'applied'},tick)
  assert.equal((await verification).status,'networkActive')

  const persisted=app.control('painel','end')
  await assert.rejects(persisted,/não confirmou a operação no prazo/)
  assert.equal(app.operatorState().status,'networkReview')
  assert.equal((await claimEventJob(db,device,tick)).action,'revoke')
})

async function cloudPanelFixture(t,withSecond=false){
  const {db,device,ack}=fixture(t)
  const event='evento-portal-hml',phone='5591990000001',origin='https://eventos.exemplo.invalid'
  const template=readFileSync(new URL('../etapa07c2/portal.html',import.meta.url),'utf8')
  const phoneB='5591990000002',inviteB='D'.repeat(44)
  const delivered=new Map()
  let posts=0
  const portal=()=>eventPortal({template,clock:()=>110,sender:async(_,number,code)=>{
    assert.ok(number===phone||(withSecond&&number===phoneB))
    posts++
    delivered.set(number,code)
    return 'queued'
  }})
  const hash=async number=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(number))).toString('hex')
  const phoneHash=await hash(phone)
  const env={EVENT_DB:db,EVENT_DEVICE_ID:device,EVENT_PILOT_ID:event,EVENT_PILOT_IP:'10.88.80.98',
    EVENT_PILOT_MAC:'02:00:00:00:00:01',EVENT_OPERATOR_PASSWORD:'A'.repeat(44),EVENT_PORTAL_HMAC:'B'.repeat(44),
    EVENT_PILOT_INVITE:'C'.repeat(44),EVENT_PILOT_PHONE_SHA256:phoneHash,
    ZAPZAP_INSTANCE_ID:'00000000-0000-0000-0000-000000000001',ZAPZAP_API_KEY:'test',ZAPZAP_API_SECRET:'test'}
  if(withSecond)env.EVENT_PILOT_GUESTS=JSON.stringify([
    {hash:phoneHash,invite:env.EVENT_PILOT_INVITE,ip:env.EVENT_PILOT_IP,mac:env.EVENT_PILOT_MAC,suffix:'0001'},
    {hash:await hash(phoneB),invite:inviteB,ip:'10.88.80.94',mac:'02:00:00:00:00:02',suffix:'0002'}
  ])
  let worker=portal()
  function client(operator,credential=true,invite=env.EVENT_PILOT_INVITE,integrated=false){
    const prefix=integrated?'/admin/events':operator?'/painel':''
    return (route,body={},session={},method='POST')=>(prefix==='/admin/events'?worker.fetchAdmin:worker.fetch)(new Request(origin+prefix+'/'+route,{
      method,headers:{origin,'sec-fetch-site':'same-origin','content-type':'application/json',
        authorization:operator&&credential?'Basic '+btoa('operador:'+env.EVENT_OPERATOR_PASSWORD):'',
        'x-invite':credential?invite:'','x-session':session.sid||'','x-csrf':session.csrf||''},
      body:method==='POST'?JSON.stringify(body):undefined
    }),env)
  }
  const admin=client(true),guest=client(false)
  return {db,device,ack,admin,guest,client,env,phone,phoneB,guestB:client(false,true,inviteB),
    code:(number=phone)=>delivered.get(number),posts:()=>posts,restart:()=>{worker=portal()}}
}

test('portal Cloudflare preserva o OTP na troca de instância e integra o painel à fila',async t=>{
  const f=await cloudPanelFixture(t)
  const {admin,guest,db,device,ack,phone}=f
  const denied=await f.client(true,false)('',{}, {},'GET')
  assert.equal(denied.status,401)
  const page=await (await admin('',{}, {},'GET')).text()
  assert.match(page,/Iniciar evento/)
  assert.doesNotMatch(page,/Solicitar agora a única mensagem/)
  assert.match(page,/Encerrar o evento e cortar a sessão de bancada/)
  const guestPage=await (await guest('evento',{}, {},'GET')).text()
  assert.doesNotMatch(guestPage,/Gerar o código local|Solicitar agora a única mensagem/)
  assert.match(guestPage,/Abra seu WhatsApp e cole o código recebido aqui/)
  assert.match(guestPage,/SEVEN SERVIÇOS TECNOLOGIA/)
  assert.doesNotMatch(guestPage,/Uma tentativa de envio/)
  assert.match(guestPage,/Feche esta tela para continuar navegando/)
  assert.match(guestPage,/Você pode fechar esta tela\. A liberação da internet está em andamento/)
  assert.match(guestPage,/visibilitychange/)
  assert.match(guestPage,/networkPending'\)timer=setTimeout\(refresh,2000\)/)
  const guestScript=guestPage.match(/<script nonce="[^"]+">([\s\S]+?)<\/script>/)[1]
  assert.doesNotThrow(()=>new Function(guestScript))
  assert.match(page,/fetch\(\(operatorOnly\?'/)
  assert.equal((await f.client(false,false)('session')).status,403)
  const adminSession=await (await admin('session')).json()
  const guestSession=await (await guest('session')).json()
  const run=(action)=>admin('bench-control',{action},adminSession).then(r=>r.json())
  assert.equal((await (await guest('state',{},guestSession)).json()).status,'scheduled')
  assert.equal((await run('start')).status,'ready')
  const attempted=await guest('request',{phone,deliberate:true},guestSession)
  assert.equal((await attempted.json()).status,'queued')
  assert.equal(f.posts(),1)
  f.restart()
  assert.deepEqual(await (await guest('session',{},guestSession)).json(),guestSession)
  assert.equal((await (await guest('request',{phone,deliberate:true},guestSession)).json()).status,'queued')
  assert.equal(f.posts(),1)
  const wrong=String((Number(f.code())+1)%1000000).padStart(6,'0')
  assert.equal((await (await guest('verify',{code:wrong,received:true},guestSession)).json()).attempts,4)
  assert.equal(await claimEventJob(db,device,110),null)
  await Promise.all([1,2].map(()=>guest('verify',{code:f.code(),received:true,ip:'10.88.80.99'},guestSession)))
  const job=await claimEventJob(db,device,110)
  assert.equal(job.ip,'10.88.80.98')
  assert.equal(job.action,'grant')
  assert.equal(await claimEventJob(db,device,110),null)
  assert.equal((await (await guest('state',{},guestSession)).json()).status,'networkPending')
  await ack(job,'applied',110)
  assert.equal((await run('pause')).status,'networkActive')
  assert.equal((await run('end')).status,'networkClosing')
  const revoke=await claimEventJob(db,device,110)
  assert.equal(revoke.action,'revoke')
  await ack(revoke,'removed',110)
  assert.equal((await (await admin('state',{},adminSession)).json()).status,'closed')
})

test('suspender invalida o código pendente e retomar preserva a tentativa única',async t=>{
  const f=await cloudPanelFixture(t)
  const {admin,guest,phone,db,device}=f
  const a=await (await admin('session')).json()
  const s=await (await guest('session')).json()
  await admin('bench-control',{action:'start'},a)
  assert.equal((await (await guest('request',{phone,deliberate:true},s)).json()).status,'queued')
  await admin('bench-control',{action:'pause'},a)
  await admin('bench-control',{action:'resume'},a)
  assert.equal((await (await guest('verify',{code:f.code(),received:true},s)).json()).status,'invalid')
  assert.equal((await (await guest('request',{phone,deliberate:true},s)).json()).status,'invalid')
  assert.equal(f.posts(),1)
  assert.equal(await claimEventJob(db,device,110),null)
})


test('ZapZap permite validar após uma resposta incerta ao POST e bloqueia recusas explícitas',async()=>{
  const id='00000000-0000-0000-0000-000000000001'
  const env={ZAPZAP_INSTANCE_ID:id,ZAPZAP_API_KEY:'test',ZAPZAP_API_SECRET:'test'}
  const attempt=async(send,check=()=>Response.json({id,name:'VENDAS-PRINCIPAL',status:'CONNECTED'}))=>{
    const calls=[]
    const status=await sendPilotCode(env,'5591990000001','123456',async(_,options)=>{
      assert.equal(options.headers['User-Agent'],'FlashWiFi-Event-HML/1.0')
      assert.equal(options.redirect,'manual')
      calls.push(options.method??'GET')
      return options.method==='POST'?send():check()
    })
    return {status,calls}
  }
  const sent=builder=>({status:builder,calls:['GET','POST']})
  assert.deepEqual(await attempt(()=>Response.json({status:'pending',messageid:'id',fromMe:true})),sent('queued'))
  assert.deepEqual(await attempt(()=>Response.json({status:'delivered',messageid:'id'})),sent('sent'))
  assert.deepEqual(await attempt(()=>new Response('')),sent('queued'))
  assert.deepEqual(await attempt(()=>{throw Error('timeout')}),sent('queued'))
  assert.deepEqual(await attempt(()=>new Response(null,{status:503})),sent('queued'))
  assert.deepEqual(await attempt(()=>new Response(null,{status:403})),sent('review'))
  assert.deepEqual(await attempt(()=>Response.redirect('https://example.invalid',307)),sent('review'))
  assert.deepEqual(await attempt(()=>Response.json({status:'failed'})),sent('review'))
  assert.deepEqual(await attempt(()=>assert.fail('Não deve enviar'),()=>new Response(null,{status:403})),
    {status:'review',calls:['GET']})
})


test('dois convidados recebem códigos independentes e o encerramento revoga ambas as sessões',async t=>{
  const {admin,guest,guestB,phone,phoneB,code,posts,db,device,ack}=await cloudPanelFixture(t,true)
  const a=await (await admin('session')).json()
  const s1=await (await guest('session')).json()
  const s2=await (await guestB('session')).json()
  const act=action=>admin('bench-control',{action},a).then(r=>r.json())
  assert.equal((await act('start')).status,'ready')
  const adminPage=await (await admin('',{}, {},'GET')).text()
  assert.match(adminPage,/Abrir portal do convidado · final 0001/)
  assert.match(adminPage,/Abrir portal do convidado · final 0002/)
  assert.equal((await guestB('request',{phone:phoneB,deliberate:true},s1)).status,403)
  assert.equal((await (await guest('request',{phone:phoneB,deliberate:true},s1)).json()).status,'denied')
  await Promise.all([guest('request',{phone,deliberate:true},s1),guest('request',{phone,deliberate:true},s1)])
  assert.equal(posts(),1)
  assert.equal((await (await guestB('state',{},s2)).json()).status,'ready')
  await guest('verify',{code:code(),received:true},s1)
  const first=await claimEventJob(db,device,110)
  assert.equal(first.ip,'10.88.80.98')
  await ack(first,'applied',110)
  assert.equal((await (await admin('state',{},a)).json()).activeSessions,1)
  assert.equal(await claimEventJob(db,device,110),null)
  await guestB('request',{phone:phoneB,deliberate:true},s2)
  assert.equal(posts(),2)
  await guestB('verify',{code:code(phoneB),received:true},s2)
  const second=await claimEventJob(db,device,110)
  assert.equal(second.ip,'10.88.80.94')
  await ack(second,'applied',110)
  const live=await (await admin('state',{},a)).json()
  assert.equal(live.participants,2)
  assert.equal(live.activeSessions,2)
  assert.equal((await act('end')).status,'networkClosing')
  const cut=[]
  for(let i=0;i<2;i++){
    const job=await claimEventJob(db,device,110)
    assert.equal(job.action,'revoke')
    cut.push(job.ip)
    await ack(job,'removed',110)
  }
  assert.deepEqual(cut.sort(),['10.88.80.94','10.88.80.98'])
  assert.deepEqual(await (await admin('state',{},a)).json(),
    {status:'closed',admissionsPaused:false,participants:2,activeSessions:0})
})


test('entrada privada do admin serve os controles pelo caminho integrado com links ao portal',async t=>{
  const f=await cloudPanelFixture(t,true)
  f.env.EVENT_GUEST_ORIGIN='https://flashwifi-eventos-hml-1214.alberborges78.workers.dev'
  const admin=f.client(true,false,undefined,true)
  const result=await admin('',{}, {},'GET')
  assert.equal(result.status,200)
  const page=await result.text()
  for(const label of ['Visão geral','Clientes e acessos','Vendas e financeiro','Editar planos','Modo Evento','Meus eventos']){
    assert.ok(page.includes(label),label)
  }
  assert.match(page,/fetch\(\(operatorOnly\?'\/admin\/events\/'/)
  assert.match(page,/href="https:\/\/flashwifi-eventos-hml-1214\.alberborges78\.workers\.dev\/evento#convite=/)
  const js=page.match(/<script nonce="[^"]+">([\s\S]+?)<\/script>/)[1]
  assert.doesNotThrow(()=>new Function(js))
  const session=await (await admin('session')).json()
  assert.ok(session.csrf)
  assert.equal((await (await admin('bench-control',{action:'start'},session)).json()).status,'ready')
  assert.equal((await f.client(true,false)('state')).status,401)
})

test('002 e retorno preservam histórico e restauram a regra de pausa anterior',()=>{
  const sqlite=new DatabaseSync(':memory:')
  const rollback=readFileSync(new URL('./rollback-routeros-002.sql',import.meta.url),'utf8')
  const migration=readFileSync(new URL('./recuperacao-routeros-002.sql',import.meta.url),'utf8')
  try{
    sqlite.exec(schema.slice(0,schema.indexOf('CREATE TABLE event_cloud_grant_permits')))
    sqlite.exec(rollback.slice(rollback.indexOf('CREATE TRIGGER event_cloud_close_admissions')))
    sqlite.exec(`INSERT INTO event_cloud_events VALUES ('e','d','active',100,250,100);
      INSERT INTO event_cloud_sessions (id,event,device,mac,ip,expires_at,state,due_at)
      VALUES ('history','e','d','02:00:00:00:00:01','10.88.80.21',150,'closed',150)`)
    sqlite.exec(migration)
    assert.throws(()=>sqlite.exec(migration),/already exists/)
    sqlite.exec(rollback)
    assert.equal(sqlite.prepare("SELECT state FROM event_cloud_sessions WHERE id='history'").get().state,'closed')
    sqlite.exec(`INSERT INTO event_cloud_sessions (id,event,device,mac,ip,expires_at,state,due_at,claim_until,last_result)
      VALUES ('r','e','d','02:00:00:00:00:02','10.88.80.22',250,'granting',160,190,'applied');
      UPDATE event_cloud_events SET state='paused',changed_at=165 WHERE id='e'`)
    const row=sqlite.prepare("SELECT state,due_at FROM event_cloud_sessions WHERE id='r'").get()
    assert.deepEqual({...row},{state:'revoking',due_at:190})
    assert.equal(sqlite.prepare('PRAGMA foreign_key_check').all().length,0)
  }finally{sqlite.close()}
})
