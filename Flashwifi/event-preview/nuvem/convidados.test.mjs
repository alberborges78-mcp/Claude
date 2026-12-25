import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmdirSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {runInNewContext} from 'node:vm'
import {adminEventsPath,eventAdministration} from './admin-eventos.mjs'
import {confirmGuestEmail,createOpenGuests,eventWorkerOrigin,issueGuestEmailToken,openAdminPath,openDevicePath,openPublicPath} from './convidados.mjs'
import {createBenchBinding,createBenchPortal} from './vinculo-bancada.mjs'
import {bancadaRouter} from '../etapa07c2/routeros-bancada.mjs'
import {eventDeviceApi} from './worker.mjs'
import {singleBrowser,singleDevice,singlePath} from './fluxo-unico.mjs'
import {sign} from './portal-nuvem.mjs'
import {sharedEdge} from './shared-edge.mjs'
import {privateGuestFetch} from './recuperacao-eventos.mjs'
import {buildEdgeHml} from '../../routeros/edge-eventos-hml.mjs'
import {sendPilotCode} from './zapzap-nuvem.mjs'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const sameOrigin='https://admin.invalid'
const bindingOrigin='https://vlan80.invalid:48881'
const browserHeaders=origin=>({Origin:origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'})

function fixture(t,file=':memory:',migrate=true){
  let sql=new DatabaseSync(file)
  t.after(()=>sql.close())
  for(const file of ['eventos.sql','portal.sql','admin-eventos.sql','contrato-revisado.sql',
    'convidados.sql','fluxo-unico.sql','convidados-sem-otp.sql','portal-assets.sql'])sql.exec(read(file))
  if(migrate)sql.exec(read('./convidados-unicidade-003.sql'))
  const prepare=query=>{
    const command=sql.prepare(query)
    const bind=(...args)=>({
      all:()=>({results:command.all(...args)}),first:()=>command.get(...args),
      run:()=>({meta:command.run(...args)})
    })
    return {...bind(),bind}
  }
  const db={prepare,batch(statements){
    sql.exec('BEGIN')
    try{
      const rows=statements.map(statement=>statement.all())
      sql.exec('COMMIT')
      return rows
    }catch(error){sql.exec('ROLLBACK'); throw error}
  }}
  const env={EVENT_DB:db,EVENT_DEVICE_ID:'router-bench',EVENT_DEVICE_KEY:'K'.repeat(48),
    EVENT_OPEN_BIND_KEY:'B'.repeat(48),EVENT_PORTAL_HMAC:'H'.repeat(48),
    EVENT_OPEN_BIND_ORIGIN:bindingOrigin,EVENT_OPEN_ENABLE_ZAPZAP:'true',
    ZAPZAP_INSTANCE_ID:crypto.randomUUID(),ZAPZAP_API_KEY:'sim',ZAPZAP_API_SECRET:'sim'}
  let now=Date.parse('2026-12-14T18:30:00-03:00')/1000
  const inbox=new Map()
  let count=0
  const api=createOpenGuests({guestTemplate:read('./convidados-portal.html'),adminTemplate:read('./convidados-admin.html'),
    clock:()=>now,makeCode:()=>String(++count).padStart(6,'0'),sender:(_env,phone,code)=>{
      inbox.set(phone,code)
      return 'sent'
    }})
  const events=eventAdministration({template:read('./admin-eventos.html')})
  const deviceApi=eventDeviceApi(()=>now)
  const admin=(path,body)=>api.admin(new Request(sameOrigin+openAdminPath+path,body?{
    method:'POST',headers:browserHeaders(sameOrigin),body:JSON.stringify(body)
  }:{}),env)
  const create=id=>events(new Request(sameOrigin+adminEventsPath+'dados',{
    method:'POST',headers:browserHeaders(sameOrigin),
    body:JSON.stringify({id,free:true,name:'Evento <Teste>',client:'Pessoa de Teste',
      place:'Salão fictício',starts:'2026-12-14T18:00',ends:'2026-12-14T22:00'})
  }),db)
  const rpc=(path,body={})=>deviceApi.fetch(new Request(eventWorkerOrigin+'/device/events/'+path,{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.EVENT_DEVICE_KEY},
    body:JSON.stringify(body)
  }),env)
  const guest=(id,path,body={},token='')=>api.guest(new Request(eventWorkerOrigin+openPublicPath+id+'/'+path,{
    method:'POST',headers:{...browserHeaders(eventWorkerOrigin),'X-Event-Session':token},body:JSON.stringify(body)
  }),env)
  const bind=(init,auth=env.EVENT_OPEN_BIND_KEY)=>api.router(new Request(eventWorkerOrigin+openDevicePath,{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify(init)
  }),env)
  const hotspot='https://hotspot-bancada.invalid'
  const single=(path,body={},token='',origin=hotspot,method='POST')=>singleBrowser(new Request(eventWorkerOrigin+singlePath+path,{
    method,headers:{...browserHeaders(origin),'X-Event-Session':token},
    ...(method==='POST'?{body:JSON.stringify(body)}:{})
  }),env,api)
  const native=(path,body={},key=env.EVENT_DEVICE_KEY)=>singleDevice(new Request(eventWorkerOrigin+'/device/events/single/'+path,{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)
  }),env,now)
  const reopenEvents=()=>{sql.close();sql=new DatabaseSync(file);return sql}
  return {sql,env,admin,create,guest,bind,rpc,inbox,api,single,native,hotspot,reopenEvents,clock:()=>now,tick:seconds=>{now+=seconds}}
}

async function edgeFixture(t,offline=false,initial='event',files={}){
  const f=fixture(t,files.events)
  const code=read('../../worker.js').replace(/"(\.\/[a-z/-]+\.mjs)"/g,(_,file)=>
    JSON.stringify(new URL('../../'+file,import.meta.url).href))
  const {coordinatedWorker:worker}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
  const origin='https://flashwifi-api-homologacao.alberborges78.workers.dev'
  const key=crypto.randomUUID(),previous=crypto.randomUUID()
  let paid=new DatabaseSync(files.paid??':memory:')
  t.after(()=>paid.close())
  paid.exec(read('../../schema-preview.sql'))
  paid.exec(read('../../modalidade-hml.sql'))
  paid.prepare('UPDATE flash_mode SET mode=?').run(initial)
  paid.exec(read('../../manual-access.sql'))
  paid.exec(read('../../dashboard-telemetry.sql'))
  const DB={prepare(sql){return {bind(...args){
    const op=paid.prepare(sql)
    return {first:()=>op.get(...args),run:()=>op.run(...args),all:()=>({results:op.all(...args)})}
  }}},batch(ops){
    paid.exec('BEGIN')
    try{
      const results=ops.map(op=>op.all())
      paid.exec('COMMIT')
      return results
    }catch(error){
      paid.exec('ROLLBACK')
      throw error
    }
  }}
  const env={DB,FLASH_MODE_CONTROL:'exclusive',FLASH_ADMIN_PASSWORD:crypto.randomUUID(),FLASH_DEVICE_TOKEN:key,FLASH_DEVICE_TOKEN_PREVIOUS:previous,
    EVENTS_ADMIN:{fetch(){assert.fail('unexpected administration binding call')}},
    EVENTS_GUEST:{fetch:req=>singleBrowser(req,f.env,f.api)},
    EVENTS_EDGE:{fetch(req){
      if(offline)throw Error('simulated outage')
      if(req.headers.has('Authorization'))throw Error('Credencial repassada')
      return sharedEdge(req,f.env,f.clock())
    }}}
  const call=(route,body={},auth=key,host=origin,method='POST',headers={})=>worker.fetch(
    new Request(host+'/device/'+route,{method,headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json',...headers},
      body:method==='POST'?JSON.stringify(body):undefined}),env)
  const rpc=(path,body,auth)=>call((path==='claim'?'queue':'ack')+'?source=event',body,auth)
  const native=(path,body,auth)=>call((path==='claim'?'queue':'ack')+'?source=event&binding='+path,body,auth)
  f.env.EVENT_SHARED_EDGE='true'
  const single=(path,body={},token='',from=f.hotspot,method='POST')=>worker.fetch(
    new Request(origin+singlePath+path,{
      method,headers:{...browserHeaders(from),'X-Event-Session':token},
      ...(method==='POST'?{body:JSON.stringify(body)}:{})
    }),env)
  const mode=(body,auth=true,headers={})=>worker.fetch(new Request(origin+'/admin/api/mode',{
    method:body?'POST':'GET',headers:{...browserHeaders(origin),
      Authorization:auth?'Basic '+btoa('admin:'+env.FLASH_ADMIN_PASSWORD):'',...headers},
    body:body?JSON.stringify(body):undefined
  }),env)
  const poll=()=>call('queue',{},undefined,undefined,'GET').then(res=>res.json())
  const buy=path=>worker.fetch(new Request(origin+'/payments/'+path,{method:'POST',
    headers:browserHeaders(origin),body:'{}'}),env)
  const reopenPaid=()=>{paid.close();paid=new DatabaseSync(files.paid);return paid}
  return {...f,paid,call,previous,rpc,native,single,mode,poll,buy,coordinator:env,worker,origin,
    reopenPaid,reconnect:()=>{offline=false},legacy:f.rpc,legacyNative:f.native}
}

test('readiness RouterBOARD admite cadastro sem OTP sem configurar ZapZap',async t=>{
  const f=await edgeFixture(t,false,'paid')
  const router='rb750r2-ABCDEF123456',recovery='R'.repeat(48)
  Object.assign(f.coordinator,{FLASH_DEVICE_ID_SOURCE:'routerboard',PAYMENT_PROVIDER:'disabled',
    EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_DEVICE_ID:router,FLASH_EVENT_RECOVERY_TOKEN:recovery,
    FLASH_GUEST_VERIFY_RECOVERY:'v1'})
  Object.assign(f.env,{FLASH_DEVICE_ID_SOURCE:'routerboard',FLASH_MODE_CONTROL:'exclusive',
    EVENT_SHARED_EDGE:'true',EVENT_DEVICE_ID:router,EVENT_SINGLE_ENABLE:'true',
    EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_OPEN_BIND_ORIGIN:f.hotspot,
    EVENT_OPEN_ENABLE_REGISTRATION:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  delete f.env.ZAPZAP_INSTANCE_ID
  delete f.env.ZAPZAP_INSTANCE_NAME
  delete f.env.ZAPZAP_API_KEY
  delete f.env.ZAPZAP_API_SECRET
  f.sql.exec(read('./recuperacao-eventos-001.sql'))
  f.paid.exec(read('../../recuperacao-pago-001.sql'))
  await f.worker.scheduled({},f.coordinator)
  const result=await f.mode({mode:'event',revision:0})
  assert.equal(result.status,200)
  const next=await f.mode({mode:'event',revision:1})
  assert.equal(next.status,200)
  assert.deepEqual(await (await f.mode()).json(),{mode:'event',revision:2,busy:0})
  assert.equal(f.inbox.size,0)
})
test('readiness sem migration de cadastro bloqueia a modalidade antes da ativação',async t=>{
  const f=await edgeFixture(t,false,'paid')
  const router='rb750r2-ABCDEF123456'
  Object.assign(f.env,{FLASH_DEVICE_ID_SOURCE:'routerboard',FLASH_MODE_CONTROL:'exclusive',
    EVENT_SHARED_EDGE:'true',EVENT_DEVICE_ID:router,EVENT_SINGLE_ENABLE:'true',
    EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_OPEN_BIND_ORIGIN:f.hotspot,
    EVENT_OPEN_ENABLE_REGISTRATION:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true'})
  f.sql.exec('DROP TABLE event_open_registrations')
  const response=await f.coordinator.EVENTS_EDGE.fetch(new Request(f.origin+'/readiness',{
    headers:{'X-Flash-Router-ID':router,'X-Flash-Portal-Origin':f.hotspot}
  }))
  assert.equal(response.status,503)
  assert.equal((await response.json()).error,'readiness_unavailable')
})
test('HML RB750r2 valida serial, credenciais, origem e dependências antes de admitir Eventos',async t=>{
  const f=await edgeFixture(t,false,'paid')
  const router='rb750r2-ABCDEF123456', recovery='R'.repeat(48)
  Object.assign(f.coordinator,{FLASH_DEVICE_ID_SOURCE:'routerboard',PAYMENT_PROVIDER:'disabled',EVENT_SINGLE_ORIGIN:f.hotspot,
    EVENT_DEVICE_ID:router,FLASH_EVENT_RECOVERY_TOKEN:recovery,FLASH_GUEST_VERIFY_RECOVERY:'v1'})
  Object.assign(f.env,{FLASH_DEVICE_ID_SOURCE:'routerboard',FLASH_MODE_CONTROL:'exclusive',
    EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true'})
  const requestChange=revision=>f.mode({mode:'event',revision})
  const headers={'X-Flash-Router-ID':router}
  const ping=(identity,token)=>f.call('ping',{},token,undefined,'GET',identity)
  assert.equal((await ping({})).status,401)
  assert.equal((await ping({'X-Flash-Router-ID':'rb750r2-OTHER123456'})).status,401)
  assert.equal((await ping(headers,'invalid')).status,401)
  assert.equal((await (await ping(headers)).json()).eventDevice,router)
  assert.equal((await f.single('atual',{},'','https://other.invalid')).status,404)
  assert.equal((await requestChange(0)).status,503)
  f.env.EVENT_DEVICE_ID=router
  f.env.ZAPZAP_INSTANCE_NAME='Instância HML'
  assert.equal((await requestChange(0)).status,503)
  f.sql.exec(read('./recuperacao-eventos-001.sql'))
  f.paid.exec(read('../../recuperacao-pago-001.sql'))
  await f.worker.scheduled({},f.coordinator)
  f.coordinator.EVENTS_GUEST.fetch=request=>privateGuestFetch(request,f.env,f.api)
  assert.equal((await requestChange(0)).status,200)
  assert.equal((await requestChange(1)).status,200)
  const id=crypto.randomUUID(), ip='10.88.80.37', mac='02:00:00:00:00:37'
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {events}=await (await f.admin('dados')).json()
  assert.equal(events[0].portalUrl,f.hotspot+'/login')
  assert.equal((await (await f.single('atual')).json()).verifyProtocol,'v1')
  const session=await f.single(id+'/session',{ip})
  assert.equal(session.status,200)
  const {token}=await session.json()
  const claim='queue?source=event&binding=claim'
  assert.equal((await f.call(claim)).status,401)
  const {binding}=await (await f.call(claim,{},undefined,undefined,'POST',headers)).json()
  assert.equal(binding.ip,ip)
  for(const operation of ['prepared','observed']){
    assert.equal((await f.call('ack?source=event&binding='+operation,
      {username:binding.username,ip,mac},undefined,undefined,'POST',headers)).status,200)
  }
  f.env.EVENT_SINGLE_SIM_EVENT=id
  f.env.EVENT_SINGLE_SIM_SECRET='S'.repeat(48)
  const status=await (await f.single(id+'/state',{},token)).json()
  assert.equal(status.status,'register')
  const form={name:'Pessoa Teste',phone:'91900000037',terms:true,contact:false}
  const challenge=await (await f.single(id+'/request',form,token)).json()
  assert.equal(challenge.status,'verify')
  const code=f.inbox.get('55'+form.phone)
  assert.equal(code,'000001')
  assert.equal((await f.single(id+'/verify',{...form,code},token)).status,409)
  const verify=await f.worker.fetch(new Request(f.origin+singlePath+id+'/verify-v1',{
    method:'POST',headers:{...browserHeaders(f.hotspot),'X-Event-Session':token,'X-Operation-Id':crypto.randomUUID()},
    body:JSON.stringify({...form,code,request_id:challenge.requestId})
  }),f.coordinator)
  assert.equal((await verify.json()).status,'waiting')
  const device=(route,body,auth)=>f.call(route,body,auth,undefined,'POST',headers)
  const {job}=await (await device('queue?source=event&replay=1')).json()
  const grant={id:job.id,claim:job.claim}
  const recover='recover?source=event', body={id,claim:crypto.randomUUID()}
  assert.equal((await f.call(recover,body,recovery)).status,401)
  assert.equal((await f.call(recover,body,undefined,undefined,'POST',headers)).status,401)
  assert.equal((await f.call(recover,body,recovery,undefined,'POST',headers)).status,200)
  const permit='permit?source=event', ack='ack?source=event'
  assert.equal((await device(permit,{...grant,nonce:crypto.randomUUID()},recovery)).status,200)
  const applied={...grant,result:'applied'}
  assert.equal((await device(ack,applied)).status,200)
  assert.equal((await device(ack,applied)).status,200)
  const replay=await (await device(recover,grant,recovery)).json()
  assert.equal(replay.job.expires_at,job.expires_at)
  assert.notEqual(replay.job.claim,job.claim)
  assert.equal((await f.admin('controle',{id,action:'end'})).status,200)
  const cut=await (await device('queue?source=event&maintenance=1')).json()
  assert.equal(cut.job.action,'revoke')
  assert.equal((await device(ack,{id:cut.job.id,claim:cut.job.claim,result:'removed'})).status,200)
  f.env.EVENT_DEVICE_ID='rb750r2-DIFFERENT12'
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,409)
})

test('ZapZap HML confere a instância dedicada e envia o código uma vez pelo contrato do provedor',async ()=>{
  const id=crypto.randomUUID()
  const env={FLASH_DEVICE_ID_SOURCE:'routerboard',ZAPZAP_INSTANCE_ID:id,ZAPZAP_INSTANCE_NAME:'Instância HML',
    ZAPZAP_API_KEY:'synthetic-key',ZAPZAP_API_SECRET:'synthetic-secret'}
  const send=[]
  const provider=name=>async (url,init)=>{
    assert.equal(new URL(url).origin,'https://api.zapzapapi.com')
    assert.equal(init.redirect,'manual')
    if(!init.method)return Response.json({id,name,status:'CONNECTED'})
    send.push(JSON.parse(init.body))
    return Response.json({messageId:'synthetic-message',status:'sent'})
  }
  assert.equal(await sendPilotCode(env,'5591900000037','123456',provider('VENDAS-PRINCIPAL')),'review')
  assert.equal(send.length,0)
  assert.equal(await sendPilotCode(env,'5591900000037','123456',provider('Instância HML')),'sent')
  assert.equal(send.length,1)
  assert.match(send[0].text,/123456/)
})

async function verifyFixture(t,files){
  const f=await edgeFixture(t,false,'event',files)
  f.paid.exec(read('../../recuperacao-pago-001.sql'))
  f.paid.exec(read('../../payment-reconciliation.sql'))
  f.sql.exec(read('./recuperacao-eventos-001.sql'))
  f.coordinator.FLASH_GUEST_VERIFY_RECOVERY='v1'
  const target=req=>privateGuestFetch(req,f.env,f.api)
  f.coordinator.EVENTS_GUEST.fetch=target
  const id=crypto.randomUUID(),ip='10.88.80.37',mac='02:00:00:00:00:37'
  Object.assign(f.env,{FLASH_MODE_CONTROL:'exclusive',EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',
    EVENT_SINGLE_SIM_EVENT:id,EVENT_SINGLE_SIM_SECRET:'S'.repeat(48)})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91900000037',terms:true,contact:false}
  const {requestId}=await (await f.single(id+'/request',form,token)).json()
  const digest=await sign(f.env.EVENT_SINGLE_SIM_SECRET,JSON.stringify(['single-simulation',id,'55'+form.phone]))
  const code=String(parseInt(digest.slice(0,12),16)%1000000).padStart(6,'0')
  const body={...form,code,request_id:requestId}
  const submit=(operationId,changes={})=>f.worker.fetch(new Request(f.origin+singlePath+id+'/verify-v1',{
    method:'POST',headers:{...browserHeaders(f.hotspot),'X-Event-Session':token,'X-Operation-Id':operationId},
    body:JSON.stringify({...body,...changes})
  }),f.coordinator)
  const cron=()=>f.worker.scheduled({},f.coordinator)
  const state=op=>f.coordinator.DB.prepare('SELECT state FROM flash_guest_verify_outbox WHERE id=?').bind(op).first()?.state
  const busy=()=>f.coordinator.DB.prepare('SELECT busy FROM flash_mode WHERE id=?').bind(1).first().busy
  const size=table=>f.env.EVENT_DB.prepare('SELECT count(*) AS n FROM '+table).first().n
  return {...f,id,body,submit,cron,state,busy,size,target}
}

test('verify-v1 deduplica a tentativa incorreta inclusive em concorrência e rejeita outro payload',async t=>{
  const f=await verifyFixture(t),op=crypto.randomUUID()
  const wrong=f.body.code==='000000'?'999999':'000000'
  const responses=await Promise.all([f.submit(op,{code:wrong}),f.submit(op,{code:wrong})])
  for(const response of responses)assert.equal((await response.json()).attempts,4)
  assert.equal(f.state(op),'confirmed')
  assert.equal(f.busy(),0)
  assert.equal(f.size('event_guest_verify_inbox'),1)
  assert.equal(f.size('event_cloud_sessions'),0)
  assert.equal((await (await f.submit(op)).json()).error,'operation_conflict')
})

test('verify-v1 reverte inbox e mutação quando o lote falha antes do commit e aceita o mesmo ID',async t=>{
  const f=await verifyFixture(t),op=crypto.randomUUID()
  f.sql.exec(`CREATE TRIGGER fail_verify BEFORE INSERT ON event_open_guests
    BEGIN SELECT RAISE(ABORT,'simulated loss before commit'); END`)
  assert.equal((await f.submit(op)).status,503)
  assert.equal(f.state(op),'uncertain')
  assert.equal(f.size('event_guest_verify_inbox'),0)
  assert.equal(f.size('event_cloud_sessions'),0)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  await f.cron()
  assert.equal(f.busy(),1)
  f.sql.exec('DROP TRIGGER fail_verify')
  assert.equal((await (await f.submit(op)).json()).status,'waiting')
  assert.equal(f.state(op),'confirmed')
  assert.equal(f.size('event_open_guests'),1)
})

test('verify-v1 reconcilia resposta perdida após commit sem chamar verify ou emitir grant novamente',async t=>{
  const f=await verifyFixture(t),op=crypto.randomUUID()
  let apply=0
  f.coordinator.EVENTS_GUEST.fetch=async req=>{
    const result=await f.target(req)
    if(new URL(req.url).pathname.endsWith('/apply')){
      apply++
      assert.equal((await result.json()).status,'waiting')
      throw Error('response lost after commit')
    }
    return result
  }
  assert.equal((await f.submit(op)).status,503)
  assert.equal(f.state(op),'uncertain')
  assert.equal((await (await f.mode({mode:'paid',revision:0})).json()).error,'in_flight')
  const {job}=await (await f.rpc('claim')).json()
  assert.equal(job.action,'grant')
  const ack={id:job.id,claim:job.claim,result:'applied'}
  await f.rpc('ack',ack) // simula perda da resposta HTTP do ACK
  assert.equal((await f.rpc('ack',ack)).status,200)
  await f.cron()
  assert.equal(f.state(op),'confirmed')
  assert.equal(f.busy(),0)
  assert.equal((await (await f.submit(op)).json()).status,'active')
  assert.equal(apply,1)
  assert.equal((await (await f.rpc('claim')).json()).job,null)
  assert.equal(f.size('event_cloud_sessions'),1)
  assert.equal((await f.mode({mode:'paid',revision:0})).status,200)
  assert.equal((await f.admin('controle',{id:f.id,action:'end'})).status,200)
  const {job:cut}=await (await f.rpc('claim')).json()
  assert.equal(cut.action,'revoke')
  const revoke={id:cut.id,claim:cut.claim,result:'removed'}
  await f.rpc('ack',revoke)
  assert.equal((await f.rpc('ack',revoke)).status,200)
})

test('verify-v1 conserva lease vencido sem prova, cancela no receptor e bloqueia aplicação atrasada',async t=>{
  const f=await verifyFixture(t),op=crypto.randomUUID()
  let delayed
  f.coordinator.EVENTS_GUEST.fetch=req=>{
    if(new URL(req.url).pathname.endsWith('/identity'))return f.target(req)
    if(new URL(req.url).pathname.endsWith('/apply'))delayed=req
    throw Error('receiver down')
  }
  assert.equal((await f.submit(op)).status,503)
  f.paid.exec('UPDATE flash_guest_verify_outbox SET lease_until=0')
  f.coordinator.FLASH_GUEST_VERIFY_RECOVERY='drain'
  assert.equal((await (await f.single('atual')).json()).verifyProtocol,undefined)
  assert.equal((await (await f.submit(crypto.randomUUID())).json()).error,'operation_not_admitted')
  await f.cron()
  assert.equal(f.state(op),'uncertain')
  assert.equal(f.busy(),1)
  assert.equal((await (await f.mode({mode:'paid',revision:0})).json()).error,'in_flight')
  f.coordinator.EVENTS_GUEST.fetch=f.target
  await f.cron()
  assert.equal(f.state(op),'failed_terminal')
  assert.equal(f.busy(),0)
  assert.equal((await f.mode({mode:'paid',revision:0})).status,200)
  assert.equal((await f.target(delayed)).status,409)
  assert.equal(f.size('event_cloud_sessions'),0)
  assert.equal((await (await f.submit(op)).json()).error,'operation_canceled')
})

test('verify-v1 recupera started e uncertain depois de reabrir ambos os bancos',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'flashwifi-recovery-'))
  const files={paid:join(dir,'paid.sqlite'),events:join(dir,'events.sqlite')}
  const f=await verifyFixture(t,files)
  t.after(()=>{Object.values(files).forEach(unlinkSync);rmdirSync(dir)})
  for(const initial of ['started','uncertain']){
    const op=crypto.randomUUID(),wrong=f.body.code==='000000'?'999999':'000000'
    f.coordinator.EVENTS_GUEST.fetch=async req=>{
      const response=await f.target(req)
      if(new URL(req.url).pathname.endsWith('/apply'))throw Error('lost')
      return response
    }
    if(initial==='started'){
      // The failure cannot persist the catch handler, as in a worker interruption.
      f.coordinator.DB.prepare("CREATE TRIGGER stop_worker BEFORE UPDATE OF state ON flash_guest_verify_outbox WHEN NEW.state='uncertain' BEGIN SELECT RAISE(ABORT,'worker stopped'); END").bind().run()
    }
    assert.equal((await f.submit(op,{code:wrong})).status,503)
    assert.equal(f.state(op),initial)
    f.reopenEvents()
    const paid=f.reopenPaid()
    paid.exec('DROP TRIGGER IF EXISTS stop_worker')
    f.coordinator.EVENTS_GUEST.fetch=f.target
    await f.cron()
    assert.equal(f.state(op),'confirmed')
    assert.equal(f.busy(),0)
  }
  assert.equal(f.size('event_guest_verify_inbox'),2)
})

test('verify-v1 serializa dois IDs do dispositivo e preserva ocupação anônima',async t=>{
  const f=await verifyFixture(t),first=crypto.randomUUID(),other=crypto.randomUUID()
  f.paid.exec('UPDATE flash_mode SET busy=1')
  let entered,continueApply
  const dispatched=new Promise(resolve=>{entered=resolve})
  const resume=new Promise(resolve=>{continueApply=resolve})
  f.coordinator.EVENTS_GUEST.fetch=async req=>{
    if(new URL(req.url).pathname.endsWith('/apply')){entered();await resume}
    return f.target(req)
  }
  const request=f.submit(first)
  await dispatched
  try{
    assert.equal(f.busy(),2)
    assert.equal((await (await f.submit(other)).json()).error,'operation_not_admitted')
    assert.equal(f.state(other),undefined)
  }finally{continueApply()}
  assert.equal((await request).status,200)
  await f.cron()
  assert.equal(f.busy(),1)
  assert.equal((await (await f.mode({mode:'paid',revision:0})).json()).error,'in_flight')
})

test('verify-v1 exige código corrente e mantém a ocupação ao trocar o D1 receptor',async t=>{
  const f=await verifyFixture(t),op=crypto.randomUUID()
  assert.equal((await (await f.single('atual')).json()).verifyProtocol,'v1')
  const preflight=await f.single(f.id+'/verify-v1',{},'',f.hotspot,'OPTIONS')
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'),/X-Operation-Id/)
  assert.equal((await (await f.submit(op,{request_id:crypto.randomUUID()})).json()).error,'operation_not_admitted')
  assert.equal(f.busy(),0)
  let paused
  f.coordinator.EVENTS_GUEST.fetch=req=>{
    if(!new URL(req.url).pathname.endsWith('/apply'))return f.target(req)
    paused=req
    throw Error('lost before execution')
  }
  assert.equal((await f.submit(op)).status,503)
  f.paid.exec('UPDATE flash_guest_verify_outbox SET lease_until=0')
  const substitute=fixture(t)
  substitute.sql.exec(read('./recuperacao-eventos-001.sql'))
  f.coordinator.EVENTS_GUEST.fetch=req=>privateGuestFetch(req,{...f.env,EVENT_DB:substitute.env.EVENT_DB},f.api)
  await f.cron()
  assert.equal(f.state(op),'uncertain')
  assert.equal(f.busy(),1)
  assert.equal(substitute.sql.prepare('SELECT count(*) AS n FROM event_guest_verify_inbox').get().n,0)
  f.sql.prepare('UPDATE event_open_codes SET request_id=?').run(crypto.randomUUID())
  assert.equal((await (await f.target(paused)).json()).status,'expired')
  f.coordinator.EVENTS_GUEST.fetch=f.target
  await f.cron()
  assert.equal(f.state(op),'failed_terminal')
  assert.equal(f.size('event_cloud_sessions'),0)
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
})

test('modalidade inicia em paid e reaplicação preserva decisão, revisão e ocupação',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const schema=read('../../modalidade-hml.sql')
  const rows=()=>db.prepare('SELECT id,mode,revision,busy FROM flash_mode').all().map(row=>({...row}))
  db.exec(schema)
  assert.deepEqual(rows(),[{id:1,mode:'paid',revision:0,busy:0}])
  db.exec("UPDATE flash_mode SET mode='drain-event',revision=7,busy=1")
  db.exec(schema)
  assert.deepEqual(rows(),[{id:1,mode:'drain-event',revision:7,busy:1}])
})

test('admin autenticado não troca modo com origem ou contexto inválido',async t=>{
  const f=await edgeFixture(t,false,'paid')
  for(const headers of [{Origin:'https://outra.invalid'},{Origin:''},{'Sec-Fetch-Site':'same-site'},{'Sec-Fetch-Site':''}]){
    assert.equal((await f.mode({mode:'event',revision:0},true,headers)).status,403)
  }
  assert.deepEqual(await (await f.mode()).json(),{mode:'paid',revision:0,busy:0})
})

test('fluxo único pelo executor anterior',t=>exercisePortal(fixture(t)))
test('edge compartilhado vincula dois navegadores, valida código e confirma concessão e corte',async t=>{
  const f=await edgeFixture(t)
  delete f.env.EVENT_DEVICE_KEY
  await exercisePortal(f)
  for(const table of ['payments','orders','device_queue','access_grants']){
    assert.equal(f.paid.prepare('SELECT count(*) n FROM '+table).get().n,0)
  }
})
async function exercisePortal(f){
  const id=crypto.randomUUID()
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  assert.equal((await f.single('atual',{},'','https://outra.invalid')).status,404)
  const preflight=await f.single(id+'/session',{},'',f.hotspot,'OPTIONS')
  assert.equal(preflight.status,204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),f.hotspot)
  assert.equal((await (await f.single('atual')).json()).event.id,id)
  const guests=[]
  for(const suffix of [37,61]){
    const ip='10.88.80.'+suffix,mac='02:00:00:00:00:'+suffix
    const form={name:'Pessoa Teste',phone:'919900000'+suffix,terms:true,contact:suffix===61}
    const started=await (await f.single(id+'/session',{ip,mac:'00:00:00:00:00:00'})).json()
    const {token}=started
    assert.equal(started.status,'binding')
    assert.deepEqual(await (await f.single(id+'/state',{},token)).json(),{status:'binding'})
    assert.equal((await f.single(id+'/request',{...form,proof:'forjada',ip,mac},token)).status,403)
    assert.equal((await f.guest(id,'request',form,token)).status,403)
    const {binding}=await (await f.native('claim')).json()
    assert.equal(binding.ip,ip)
    assert.match(binding.password,/^[a-f0-9]{64}$/)
    const observed={username:binding.username,ip,mac}
    assert.equal((await f.native('observed',observed,'wrong')).status,401)
    assert.equal((await f.native('observed',observed)).status,409)
    assert.equal((await f.native('prepared',observed)).status,200)
    assert.deepEqual(await (await f.single(id+'/state',{},token)).json(),
      {status:'login',username:binding.username,password:binding.password})
    assert.equal((await f.single(id+'/state',{},'outro-navegador')).status,403)
    assert.equal((await f.single(id+'/request',form,token)).status,403)
    assert.equal((await f.native('observed',{...observed,mac:'02:00:00:00:00:99'})).status,409)
    assert.equal((await f.native('observed',observed)).status,200)
    assert.deepEqual(await (await f.single(id+'/state',{},token)).json(),{status:'register'})
    guests.push({token,form,ip,mac})
  }
  assert.equal(f.inbox.size,0)
  assert.deepEqual(await (await f.rpc('claim')).json(),{job:null})
  for(const {token,form,ip,mac} of guests){
    assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
    assert.deepEqual(await (await f.rpc('claim')).json(),{job:null})
    assert.equal((await (await f.single(id+'/verify',{...form,code:'999999'},token)).json()).invalid,true)
    const code=f.inbox.get('55'+form.phone)
    await Promise.all([f.single(id+'/verify',{...form,code},token),f.single(id+'/verify',{...form,code},token)])
    assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'waiting')
    const {job}=await (await f.rpc('claim')).json()
    assert.deepEqual([job.action,job.ip,job.mac],['grant',ip,mac])
    assert.equal((await f.rpc('ack',{id:job.id,claim:job.claim,result:'applied'})).status,200)
    assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'active')
  }
  assert.equal(f.inbox.size,2)
  assert.equal(f.sql.prepare('SELECT COUNT(*) total FROM event_open_guests').get().total,2)
  assert.equal(f.sql.prepare('SELECT COUNT(*) total FROM event_open_guests WHERE contact_phone IS NOT NULL').get().total,1)
  assert.equal((await f.admin('controle',{id,action:'end'})).status,200)
  for(let i=0;i<2;i++){
    const {job}=await (await f.rpc('claim')).json()
    assert.equal(job.action,'revoke')
    assert.equal((await f.rpc('ack',{id:job.id,claim:job.claim,result:'removed'})).status,200)
  }
  for(const {token} of guests)assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'closed')
  assert.deepEqual(await (await f.rpc('claim')).json(),{job:null})
}

test('fluxo único expira credenciais, invalida observação após suspensão e bloqueia envio desativado',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.45',mac='02:00:00:00:00:45'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const first=(await (await f.native('claim')).json()).binding
  assert.ok(first)
  f.tick(13)
  const retry=(await (await f.native('claim')).json()).binding
  assert.deepEqual(retry,first)
  assert.equal((await f.native('prepared',{...retry,mac})).status,200)
  f.tick(77)
  assert.equal((await f.native('observed',{...retry,mac})).status,409)
  assert.deepEqual(await (await f.single(id+'/state',{},token)).json(),{status:'rebind'})
  await f.single(id+'/session',{ip},token)
  const second=(await (await f.native('claim')).json()).binding
  assert.notEqual(second.username,first.username)
  assert.equal((await f.native('prepared',{...second,mac})).status,200)
  assert.equal((await f.admin('controle',{id,action:'pause'})).status,200)
  assert.equal((await f.admin('controle',{id,action:'resume'})).status,200)
  assert.equal((await f.native('observed',{...second,mac})).status,409)
  assert.equal((await (await f.single(id+'/session',{ip},token)).json()).status,'binding')
  const third=(await (await f.native('claim')).json()).binding
  assert.equal((await f.native('prepared',{...third,mac})).status,200)
  assert.equal((await f.native('observed',{...third,mac})).status,200)
  const observation=()=>f.sql.prepare('SELECT confirmed_at, expires_at FROM event_single_bindings WHERE username=?').get(third.username)
  const firstConfirmation=observation()
  f.tick(10)
  assert.equal((await f.native('observed',{...third,mac})).status,200)
  assert.deepEqual(observation(),firstConfirmation)
  assert.deepEqual(await (await f.single(id+'/state',{},token)).json(),{status:'bound_no_send'})
  assert.equal((await f.single(id+'/request',{name:'Pessoa Teste',phone:'91990000045',terms:true,contact:false},token)).status,503)
  assert.equal(f.inbox.size,0)
  assert.deepEqual(await (await f.rpc('claim')).json(),{job:null})
  Object.assign(f.env,{EVENT_SINGLE_SIM_EVENT:id,EVENT_SINGLE_SIM_SECRET:'S'.repeat(48)})
  const form={name:'Pessoa Teste',phone:'91900000037',terms:true,contact:false}
  assert.equal((await f.single(id+'/request',{...form,phone:'91990000045'},token)).status,400)
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  const digest=await sign(f.env.EVENT_SINGLE_SIM_SECRET,JSON.stringify(['single-simulation',id,'55'+form.phone]))
  const simulatedCode=String(parseInt(digest.slice(0,12),16)%1000000).padStart(6,'0')
  assert.equal((await (await f.single(id+'/verify',{...form,code:simulatedCode},token)).json()).status,'waiting')
  assert.equal(f.inbox.size,0)
})

async function binding(f,id,number,previous,start=token=>f.guest(id,'session',{},token)){
  const started=await (await start(previous)).json()
  assert.equal(started.status,'bind')
  const challenge=new URL(started.target).searchParams.get('desafio')
  const ip='10.88.80.'+number,mac='02:00:00:00:00:'+number
  const bridge=bancadaRouter({enabled:true,request:async(_method,path)=>{
    const url=new URL(path,'https://router.invalid')
    assert.equal(url.searchParams.get('address'),ip)
    return url.pathname.includes('lease')
      ?[{server:'dhcp-bancada',address:ip,status:'bound','active-mac-address':mac}]
      :[{server:'hotspot-bancada',address:ip,'mac-address':mac}]
  }})
  const relay=createBenchBinding({observe:bridge.observe,key:f.env.EVENT_OPEN_BIND_KEY,
    endpoint:{host:'vlan80.invalid',port:48881},call:async(url,init)=>{
      assert.equal(url,eventWorkerOrigin+openDevicePath)
      assert.deepEqual(JSON.parse(init.body),{id,challenge,ip,mac})
      return f.api.router(new Request(url,init),f.env)
    }})
  const request={method:'GET',headers:{host:'vlan80.invalid:48881','x-forwarded-for':'10.88.80.99'},
    socket:{remoteAddress:ip},url:'/confirmar?'+new URLSearchParams({evento:id,desafio:challenge,ip:'10.88.80.99'})}
  let location,status
  await relay(request,{writeHead(code,headers){status=code;location=headers.Location;return this},end(){}})
  assert.equal(status,303)
  const landing=new URL(location)
  assert.equal(landing.pathname,openPublicPath+id)
  return {token:started.token,proof:new URLSearchParams(landing.hash.slice(1)).get('prova'),ip,mac}
}

const otpKey=phone=>{const d=phone.replace(/\D/g,'');return '+'+(d.startsWith('55')?d:'55'+d)}
async function otpRequest(f,requestFn,verifyFn,form){
  const res=await requestFn()
  const data=await res.json()
  if(data.status!=='verify')return new Response(JSON.stringify(data),{status:res.status})
  return verifyFn(f.inbox.get(otpKey(form.phone)))
}

test('portal dedicado mantém origem, aceita cadastro somente com prova e nunca chama o sender',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),host='vai.invalid',ip='10.88.80.95',mac='02:00:00:00:00:95'
  const origin='https://'+host
  f.env.EVENT_OPEN_BIND_ORIGIN=origin
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  f.env.EVENT_OPEN_ENABLE_ZAPZAP='false'
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  let observed=0
  const relay=createBenchPortal({endpoint:{host,port:443},key:f.env.EVENT_OPEN_BIND_KEY,
    observe:async source=>{observed++;assert.equal(source,ip);return mac},
    call:async(url,init)=>{
      assert.ok(url.startsWith(eventWorkerOrigin+'/'))
      assert.equal(new Headers(init.headers).has('X-Forwarded-For'),false)
      const request=new Request(url,init)
      return new URL(url).pathname===openDevicePath?f.api.router(request,f.env):f.api.guest(request,f.env)
    }})
  async function visit(path,{source=ip,body,token,site='same-origin',requestOrigin=origin}={}){
    const req={url:path,method:body?'POST':'GET',socket:{remoteAddress:source},headers:{
      host,'x-forwarded-for':ip,...(body?{'origin':requestOrigin,'content-type':'application/json',
        ...(site===null?{}:{'sec-fetch-site':site}),'x-event-session':token}:{})},
      async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(body))}}
    let status,headers,data
    await relay(req,{writeHead(code,next){status=code;headers=next;return this},end(value){data=value?.toString()}})
    return {status,headers,data}
  }
  assert.equal((await visit('/')).headers.Location,openPublicPath)
  assert.equal((await visit(openPublicPath)).headers.Location,openPublicPath+id)
  assert.match((await visit(openPublicPath+id)).headers['Content-Security-Policy'],/connect-src 'self'/)
  assert.equal((await visit('/admin/events/')).status,404)
  assert.equal((await visit('//external.invalid/')).status,404)
  assert.equal((await visit(openPublicPath+id+'/session',{body:{},site:'cross-site'})).status,403)
  assert.equal((await visit(openPublicPath+id+'/session',{body:{},site:null,requestOrigin:'https://externo.invalid'})).status,403)
  assert.equal((await visit(openPublicPath+id+'/session',{body:{},site:null})).status,200)
  const rpc=(action,body,token)=>visit(openPublicPath+id+'/'+action,{body,token})
  const session=JSON.parse((await rpc('session',{})).data)
  assert.equal(session.status,'bind')
  const target=new URL(session.target)
  assert.equal(target.origin,origin)
  assert.equal((await visit(target.pathname+target.search,{source:'10.88.10.199'})).status,403)
  assert.equal(observed,0)
  const confirmed=await visit(target.pathname+target.search+'&ip=10.88.80.99&mac=02:00:00:00:00:99')
  assert.equal(confirmed.status,303)
  assert.equal(observed,1)
  const returned=new URL(confirmed.headers.Location,origin)
  assert.equal(returned.origin,origin)
  const proof=new URLSearchParams(returned.hash.slice(1)).get('prova')
  assert.doesNotMatch(proof,/10\.88\.80\.95|02:00:00:00:00:95/)
  assert.equal((await rpc('state',{proof},session.token)).data,'{"status":"register"}')
  assert.equal((await rpc('state',{},session.token)).status,403)
  assert.equal((await rpc('request',{proof,name:'Pessoa Teste',phone:'91990000011',terms:true},session.token)).status,400)
  assert.equal((await rpc('verify',{proof,code:'123456'})).status,403)
  assert.equal(f.inbox.size,0)
  assert.equal(f.sql.prepare('SELECT COUNT(*) total FROM event_cloud_sessions').get().total,0)
})

test('ponte da VLAN 80 entrega as três imagens same-origin do Worker de Eventos',async t=>{
  const event=crypto.randomUUID()
  const assets=new Map(['image/png','image/jpeg','image/webp'].map(type=>[
    `/media/events/${event}/${crypto.randomUUID()}`,type
  ]))
  const host='bancada.invalid'
  const bytes=Buffer.from([0,137,255,42])
  let calls=0
  const relay=createBenchPortal({endpoint:{host,port:443},key:'B'.repeat(48),
    observe:()=>assert.fail('A mídia não usa o MikroTik'),call:async(url,init)=>{
      calls++
      assert.equal(new URL(url).origin,eventWorkerOrigin)
      assert.equal(init.method,'GET')
      assert.equal(init.redirect,'manual')
      assert.deepEqual(init.headers,{})
      const type=assets.get(new URL(url).pathname)
      return type?new Response(bytes,{headers:{'Content-Type':type}}):new Response(null,{status:404})
    }})
  async function visit(url,{method='GET',source='10.88.80.95'}={}){
    const req={url,method,socket:{remoteAddress:source},headers:{host,cookie:'fixture',authorization:'fixture'}}
    let status,headers,data
    await relay(req,{writeHead(code,next){status=code;headers=next;return this},end(value){data=value}})
    return {status,headers,data}
  }
  for(const [path,type] of assets){
    const result=await visit(path)
    assert.equal(result.status,200)
    assert.equal(result.headers['Content-Type'],type)
    assert.deepEqual(result.data,bytes)
  }
  const path=assets.keys().next().value
  assert.equal((await visit(path,{source:'10.88.10.199'})).status,403)
  assert.equal((await visit(path,{method:'POST'})).status,404)
  assert.equal((await visit(`/media/events/${event}/invalida`)).status,404)
  assert.equal(calls,3)
})

test('cadastro coordenado sem OTP é idempotente, aguarda ACK e corta somente o evento',async t=>{
  const f=await edgeFixture(t,false,'paid'),id=crypto.randomUUID(),other=crypto.randomUUID()
  t.mock.method(globalThis,'fetch',()=>assert.fail('Chamada de rede inesperada'))
  Object.assign(f.env,{EVENT_OPEN_ENABLE_REGISTRATION:'true',FLASH_MODE_CONTROL:'exclusive',
    EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_OPEN_BIND_ORIGIN:f.hotspot,
    EVENT_SINGLE_ENABLE_ZAPZAP:'false'})
  delete f.env.ZAPZAP_INSTANCE_ID
  delete f.env.ZAPZAP_API_KEY
  delete f.env.ZAPZAP_API_SECRET
  f.env.EVENT_OPEN_ENABLE_ZAPZAP='true'
  f.coordinator.EVENTS_GUEST={fetch:req=>privateGuestFetch(req,f.env,f.api)}
  f.coordinator.EVENTS_ADMIN={fetch:req=>f.api.admin(req,f.env)}
  for(const event of [id,other])assert.equal((await f.create(event)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  assert.equal((await f.admin('controle',{id:other,action:'publish'})).status,409)
  const page=await f.api.guest(new Request(eventWorkerOrigin+openPublicPath+id),f.env)
  const markup=await page.text()
  assert.match(markup,/Evento &lt;Teste&gt;/)
  assert.match(markup,/name="email" type="email" required/)
  assert.match(markup,/name="terms" type="checkbox" required/)
  assert.doesNotMatch(markup,/name="marketing"|Retirar aceite de marketing/i)
  assert.match(markup,/WhatsApp/);assert.match(markup,/one-time-code/)
  assert.ok(page.headers.get('Content-Security-Policy').includes('connect-src '+f.origin))
  const call=(action,body={},token='')=>f.single(id+'/'+action,{...body,flow:'registration'},token)
  const start=token=>call('session',{},token)
  assert.equal((await start()).status,409)
  assert.equal((await f.mode({mode:'event',revision:0})).status,200)
  assert.equal((await f.mode({mode:'event',revision:1})).status,200)
  const {status}=await f.guest(id,'session')
  assert.equal(status,403)
  assert.equal((await f.single(id+'/session',{flow:'registration'},'', 'https://outro.invalid')).status,404)
  const a=await binding(f,id,96,undefined,start),b=await binding(f,id,94,undefined,start)
  assert.equal((await f.single(id+'/request',{name:'Pessoa Teste',phone:'91990000011',terms:true,contact:false},a.token)).status,403)
  const formA={name:'Pessoa A',phone:'(91) 99000-0011',email:'  PESSOA@example.invalid ',terms:true}
  const formB={name:'Pessoa B',phone:'+55 91 99000-0012',email:'b@example.invalid',terms:true}
  const request=async(who,form)=>otpRequest(f,()=>call('request',{...form,proof:who.proof,ip:'10.88.80.99',mac:'FA:00:00:00:00:99'},who.token),code=>call('verify',{...form,code,proof:who.proof},who.token),form)
  const state=async who=>(await (await call('state',{},who.token)).json()).status
  const command=action=>f.admin('controle',{id,action})
  const count=table=>f.sql.prepare('SELECT COUNT(*) n FROM '+table).get().n
  assert.equal((await request({...a,proof:b.proof},formA)).status,403)
  assert.equal((await request({...a,proof:''},formA)).status,403)
  const altered=(a.proof[0]==='1'?'2':'1')+a.proof.slice(1)
  assert.equal((await request({...a,proof:altered},formA)).status,403)
  for(const data of [{terms:false},{email:'a..b@invalid'},{email:''},{phone:'9198000001'},
    {name:''},{name:'   '},{marketing:'true'},{phone:'0012345678'}]){
    assert.equal((await request(a,{...formA,...data})).status,400)
  }
  assert.equal(count('event_cloud_sessions'),0)
  // A second tab for the same tuple can obtain its own proof, never another grant.
  const duplicate=await binding(f,id,96,undefined,start)
  const replies=await Promise.all([request(a,formA),request(a,formA)])
  assert.deepEqual(replies.map(reply=>reply.status),[200,200])
  assert.deepEqual(await (await request(duplicate,formA)).json(),{status:'waiting'})
  assert.equal(count('event_cloud_sessions'),1)
  assert.equal(count('event_open_registrations'),1)
  assert.equal(count('event_open_codes'),1)
  assert.equal(count('event_open_email_confirmations'),0)
  assert.equal(f.inbox.size,1)
  assert.equal(await state(a),'waiting')
  assert.equal((await (await start(a.token)).json()).status,'waiting')
  const grantA=(await (await f.rpc('claim')).json()).job
  assert.deepEqual([grantA.action,grantA.ip,grantA.mac],['grant',a.ip,a.mac])
  assert.equal(await state(a),'waiting')
  const ack=(job,result)=>f.rpc('ack',{id:job.id,claim:job.claim,result})
  assert.equal((await ack(grantA,'applied')).status,200)
  assert.equal((await ack(grantA,'applied')).status,200)
  assert.equal(await state(a),'active')
  assert.equal(f.sql.prepare('SELECT email_verified_at FROM event_open_registrations').get().email_verified_at,null)
  assert.equal((await command('pause')).status,200)
  assert.equal(await state(a),'active')
  assert.equal(await state(b),'paused')
  assert.equal((await (await request(b,formB)).json()).status,'paused')
  assert.equal((await command('resume')).status,200)
  assert.equal((await request(b,formB)).status,403)
  const fresh=await binding(f,id,94,b.token,start)
  assert.equal((await (await request(fresh,formB)).json()).status,'waiting')
  const grantB=(await (await f.rpc('claim')).json()).job
  assert.equal(grantB.mac,b.mac)
  assert.equal((await ack(grantB,'applied')).status,200)
  const [rowA,rowB]=f.sql.prepare('SELECT * FROM event_open_registrations ORDER BY name').all()
  assert.equal(rowA.email,'pessoa@example.invalid')
  assert.equal(rowA.email_tag,await sign(f.env.EVENT_PORTAL_HMAC,
    JSON.stringify(['open-guests','registration-email',id,rowA.email])))
  assert.notEqual(rowA.email_tag,rowB.email_tag)
  assert.deepEqual([rowA.marketing_consent,rowA.marketing_phone,rowB.marketing_consent,rowB.marketing_phone],
    [0,null,0,null])
  assert.ok(rowA.phone_ciphertext&&rowB.phone_ciphertext)
  assert.doesNotMatch(rowB.phone_ciphertext,/5591990000012/)
  assert.ok(rowA.service_at&&rowA.service_version&&rowA.service_source)
  // Represent a consent from before the public opt-in was removed.
  f.sql.prepare(`UPDATE event_open_registrations SET marketing_consent=1,marketing_phone=?,phone_tag=NULL
    WHERE access_id=?`).run('+5591990000012',grantB.id)
  const adminList=auth=>f.worker.fetch(new Request(f.origin+openAdminPath+'lista?evento='+id,{
    headers:auth?{Authorization:'Basic '+btoa('admin:'+f.coordinator.FLASH_ADMIN_PASSWORD)}:{}
  }),f.coordinator)
  assert.equal((await adminList(false)).status,401)
  const listResponse=await adminList(true)
  assert.equal(listResponse.headers.get('Cache-Control'),'no-store')
  const listed=await listResponse.text()
  assert.doesNotMatch(listed,/559199|pessoa@example|10\.88\.80|02:00:00|email_tag/)
  const {guests}=JSON.parse(listed)
  assert.deepEqual(guests.sort((x,y)=>x.name.localeCompare(y.name)).map(g=>[g.phone,g.email,g.verification,g.marketing,g.session]),[
    ['•••• 0011','p•••@•••','unverified',false,'active'],
    ['•••• 0012','b•••@•••','unverified',true,'active']
  ])
  const exportResponse=await f.worker.fetch(new Request(f.origin+openAdminPath+'lista?evento='+id+'&export=csv',{
    headers:{Authorization:'Basic '+btoa('admin:'+f.coordinator.FLASH_ADMIN_PASSWORD)}
  }),f.coordinator)
  assert.equal(exportResponse.status,200)
  const exported=await exportResponse.text()
  assert.match(exported,/\+5591990000012/)
  assert.match(exported,/b@example\.invalid/)
  assert.doesNotMatch(exported,/10\.88\.80|02:00:00|email_tag/)
  const historicalCollision=await binding(f,id,98,undefined,start)
  const reuseHistoricalPhone={...formB,email:'novo@example.invalid'}
  assert.equal((await request(historicalCollision,reuseHistoricalPhone)).status,409)
  assert.equal((await (await call('request',{withdrawMarketing:true},fresh.token)).json()).marketing,false)
  const withdrawn=f.sql.prepare('SELECT * FROM event_open_registrations WHERE access_id=?').get(grantB.id)
  assert.deepEqual([withdrawn.marketing_consent,withdrawn.marketing_consent_at,withdrawn.marketing_phone,
    withdrawn.marketing_withdrawn_at,withdrawn.marketing_withdrawn_source],
  [1,rowB.marketing_consent_at,null,f.clock(),'portal-convidados'])
  assert.equal(withdrawn.phone_tag,rowB.phone_tag)
  assert.equal((await request(historicalCollision,reuseHistoricalPhone)).status,409)
  assert.equal(await state(fresh),'active')
  const pending=await binding(f,id,92,undefined,start)
  const formC={...formA,phone:'91990000013',email:'c@example.invalid'}
  assert.equal((await (await request(pending,formC)).json()).status,'waiting')
  assert.equal((await command('pause')).status,200)
  assert.equal(await state(pending),'closed')
  assert.equal((await (await f.rpc('claim')).json()).job,null)
  assert.equal(await state(a),'active')
  assert.equal((await command('resume')).status,200)
  assert.deepEqual(await (await call('session',{},pending.token)).json(),{status:'closed',marketing:false})
  const sameClosed=await binding(f,id,92,undefined,start)
  assert.deepEqual(await (await request(sameClosed,formC)).json(),{status:'closed'})
  f.tick(301)
  assert.equal(await state(a),'active')
  const beforeEnd=await binding(f,id,93,undefined,start)
  assert.equal((await command('end')).status,200)
  assert.equal((await (await request(beforeEnd,formA)).json()).status,'closed')
  assert.equal(await state(a),'closing')
  const cut=new Set()
  for(let n=0;n<2;n++){
    const job=(await (await f.rpc('claim')).json()).job
    assert.equal(job.action,'revoke')
    cut.add(job.id)
    assert.equal((await ack(job,'removed')).status,200)
  }
  assert.deepEqual(cut,new Set([grantA.id,grantB.id]))
  assert.equal(await state(fresh),'closed')
  assert.equal((await (await f.rpc('claim')).json()).job,null)
  assert.equal(count('event_open_registrations'),3)
  assert.equal(count('event_open_email_confirmations'),0)
  assert.equal((await f.admin('controle',{id:other,action:'publish'})).status,200)
})

test('unicidade cobre telefone, e-mail e MAC no evento e permite reuso independente em outro',async t=>{
  const f=fixture(t),first=crypto.randomUUID(),second=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  for(const id of [first,second])assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id:first,action:'publish'})).status,200)
  const form=(number,extra={})=>({name:'Mesmo nome',phone:'919900001'+number,email:number+'@example.invalid',terms:true,...extra})
  const submit=(id,who,values)=>otpRequest(f,()=>f.guest(id,'request',{...values,proof:who.proof},who.token),code=>f.guest(id,'verify',{...values,code,proof:who.proof},who.token),values)
  const state=(id,who)=>f.guest(id,'state',{proof:who.proof},who.token)
  const firstClient=await binding(f,first,91)
  const sameMac=await binding(f,first,91)
  const otherDevice=await binding(f,first,92)
  const initial=form('11')
  assert.equal((await (await submit(first,firstClient,initial)).json()).status,'waiting')
  for(const collision of [
    {...form('12'),phone:'+55 (91) 99000-0111'},
    {...form('13'),email:'  11@EXAMPLE.INVALID  '}
  ]){
    const response=await submit(first,otherDevice,collision)
    assert.equal(response.status,409)
    assert.deepEqual(await response.json(),{status:'limited'})
  }
  assert.deepEqual(await (await state(first,sameMac)).json(),{status:'waiting'})
  assert.deepEqual(await (await submit(first,sameMac,initial)).json(),{status:'waiting'})
  assert.deepEqual(await (await submit(first,sameMac,form('14'))).json(),{status:'waiting'})
  assert.equal((await f.guest(first,'state',{phone:initial.phone,email:initial.email},otherDevice.token)).status,403)
  assert.equal((await f.guest(first,'state',{proof:sameMac.proof},otherDevice.token)).status,403)
  assert.equal((await f.guest(first,'request',{withdrawMarketing:true},sameMac.token)).status,404)
  f.tick(1)
  assert.equal((await (await submit(first,otherDevice,form('15'))).json()).status,'waiting')
  const firstJob=(await (await f.rpc('claim')).json()).job
  assert.equal(firstJob.mac,firstClient.mac)
  await f.rpc('ack',{id:firstJob.id,claim:firstJob.claim,result:'applied'})
  assert.deepEqual(await (await state(first,sameMac)).json(),{status:'active'})
  assert.equal((await f.admin('controle',{id:first,action:'end'})).status,200)
  const revoke=(await (await f.rpc('claim')).json()).job
  assert.equal(revoke.action,'revoke')
  await f.rpc('ack',{id:revoke.id,claim:revoke.claim,result:'removed'})
  assert.equal((await f.admin('controle',{id:second,action:'publish'})).status,200)
  for(const [macNumber,values] of [[93,{...form('16'),phone:initial.phone}],
    [94,{...form('17'),email:initial.email}],[91,form('18')]]){
    const client=await binding(f,second,macNumber)
    assert.equal((await (await submit(second,client,values)).json()).status,'waiting')
  }
  assert.equal(f.sql.prepare('SELECT count(*) n FROM event_open_registrations').get().n,5)
  assert.equal(f.sql.prepare('SELECT count(DISTINCT phone_tag) n FROM event_open_registrations').get().n,5)
  assert.ok(f.inbox.size>0)
})

for(const field of ['phone','email'])test('cadastros simultâneos com o mesmo '+field+' deixam uma única solicitação',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const [a,b]=await Promise.all([binding(f,id,91),binding(f,id,92)])
  const first={name:'Pessoa A',phone:'91990000011',email:'a@example.invalid',terms:true}
  const second={name:'Pessoa B',phone:'91990000012',email:'b@example.invalid',terms:true,[field]:first[field]}
  const results=await Promise.all([[a,first],[b,second]].map(([client,values])=>
    f.guest(id,'request',{...values,proof:client.proof},client.token)))
  const admitted=results.map((r,i)=>({r,i,client:i===0?a:b,form:i===0?first:second}))
    .filter(entry=>entry.r.status===200)
  assert.ok(admitted.length>=1)
  const verified=await Promise.all(admitted.map(async entry=>
    f.guest(id,'verify',{...entry.form,code:f.inbox.get(otpKey(entry.form.phone)),proof:entry.client.proof},entry.client.token)))
  assert.deepEqual(verified.map(r=>r.status).sort(),[200,409].slice(0,verified.length))
  const winnerEntry=admitted[verified.findIndex(r=>r.status===200)]
  for(const table of ['event_cloud_sessions','event_open_registrations']){
    assert.equal(f.sql.prepare('SELECT count(*) n FROM '+table).get().n,1)
  }
  const row=f.sql.prepare('SELECT phone_tag,phone_mask,device_mac FROM event_open_registrations').get()
  const phone=winnerEntry.form.phone
  assert.equal(row.phone_tag,await sign(f.env.EVENT_PORTAL_HMAC,JSON.stringify(['open-guests','phone',id,'+55'+phone])))
  assert.equal(row.phone_mask,'•••• '+phone.slice(-4))
  assert.equal(row.device_mac,winnerEntry.client.mac)
})

test('migração preserva registro mascarado e rollback funcional mantém linhas e tags',async t=>{
  const f=fixture(t,':memory:',false),id=crypto.randomUUID(),access=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const mac='02:00:00:00:00:91'
  f.sql.prepare(`INSERT INTO event_cloud_sessions(id,event,device,mac,ip,expires_at,state,due_at)
    VALUES (?,?,?,?,?,?,'closed',?)`).run(access,id,f.env.EVENT_DEVICE_ID,mac,'10.88.80.91',f.clock()+300,f.clock())
  const email='historico@example.invalid'
  const tag=await sign(f.env.EVENT_PORTAL_HMAC,JSON.stringify(['open-guests','registration-email',id,email]))
  f.sql.prepare(`INSERT INTO event_open_registrations(access_id,event,sid,epoch,name,phone_mask,email,email_tag,
    service_at,service_version,service_source,marketing_consent,marketing_consent_at,marketing_consent_version,marketing_consent_source)
    VALUES (?,?,?,1,'Histórico','•••• 0011',?,?,?,'v1','fixture',0,?,'v1','fixture')`)
    .run(access,id,crypto.randomUUID(),email,tag,f.clock(),f.clock())
  const old=f.sql.prepare('SELECT * FROM event_open_registrations').get()
  f.sql.exec('BEGIN;'+read('./convidados-unicidade-003.sql')+'COMMIT;')
  assert.deepEqual({...f.sql.prepare('SELECT * FROM event_open_registrations').get()},{...old,phone_tag:null,device_mac:mac})
  const historical=await binding(f,id,91)
  assert.deepEqual(await (await f.guest(id,'state',{proof:historical.proof},historical.token)).json(),{status:'closed'})
  const other=await binding(f,id,92)
  const submit=email=>otpRequest(f,()=>f.guest(id,'request',{email,name:'Pessoa nova',phone:'91990000011',terms:true,proof:other.proof},other.token),code=>f.guest(id,'verify',{email,name:'Pessoa nova',phone:'91990000011',terms:true,code,proof:other.proof},other.token),{phone:'91990000011'})
  assert.equal((await submit(email)).status,409)
  f.tick(61)
  assert.equal((await submit('novo@example.invalid')).status,200)
  const rows=()=>f.sql.prepare('SELECT * FROM event_open_registrations ORDER BY access_id').all()
  const preserved=rows()
  const fresh=preserved.find(row=>row.phone_tag!==null)
  for(const column of ['email_tag','device_mac']){
    assert.throws(()=>f.sql.prepare('UPDATE event_open_registrations SET '+column+'=? WHERE access_id=?')
      .run(fresh[column],access),/UNIQUE constraint failed/)
  }
  assert.throws(()=>f.sql.prepare('UPDATE event_open_registrations SET phone_tag=? WHERE access_id=?')
    .run(fresh.phone_tag,access),/UNIQUE constraint failed/)
  f.sql.exec('BEGIN;'+read('./rollback-convidados-unicidade-003.sql')+'COMMIT;')
  f.sql.exec(read('./rollback-convidados-unicidade-003.sql'))
  assert.deepEqual(rows(),preserved)
  assert.equal(f.sql.prepare("SELECT count(*) n FROM sqlite_master WHERE name LIKE 'event_open_reg_event_%' OR name='event_open_reg_require_identity'").get().n,0)
  assert.deepEqual(f.sql.prepare('PRAGMA foreign_key_check').all(),[])
})

test('Atualizar consulta estado e mantém o formulário escondido após recuperar acesso',async()=>{
  const elements=Object.fromEntries(['status','bind','register','verify','resend','retry'].map(id=>[id,{hidden:true,reset(){},elements:{}}]))
  const page={dataset:{}},calls=[]
  const responses=['waiting','active']
  const saved={token:'browser-fixture',proof:'bridge-fixture'}
  const script=read('./convidados-portal.html').split('<script nonce="OPEN_NONCE">')[1].split('</script>')[0]
  runInNewContext(script,{
    document:{getElementById:id=>elements[id],querySelector:()=>page,querySelectorAll:()=>[],addEventListener(){}},
    location:{pathname:'/convidados/fixture',hash:''},URLSearchParams,
    sessionStorage:{getItem:()=>JSON.stringify(saved),setItem(){}},
    setTimeout(){},clearTimeout(){},
    fetch:async(url,options)=>{
      calls.push([url,JSON.parse(options.body).proof])
      return {json:async()=>({status:responses.shift()})}
    }
  })
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(elements.retry.hidden,false)
  assert.equal(elements.register.hidden,true)
  elements.retry.onclick()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(elements.register.hidden,true)
  assert.equal(elements.retry.hidden,false)
  assert.match(elements.status.textContent,/Acesso liberado/)
  assert.deepEqual(calls,[['/convidados/fixture/state',saved.proof],['/convidados/fixture/state',saved.proof]])
})

test('sem habilitação de prova, não cria sessão. A ponte recusa origem externa e DHCP divergente',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  assert.deepEqual(await (await f.guest(id,'session')).json(),{status:'disabled'})
  assert.equal(f.inbox.size,0)
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  for(const [key,value] of [['EVENT_PORTAL_HMAC','curta'],['EVENT_OPEN_BIND_KEY','curta'],
    ['EVENT_OPEN_BIND_ORIGIN','http://vlan80.invalid'],['EVENT_DEVICE_ID',''],['EVENT_DB',null]]){
    const disabled={...f.env,[key]:value}
    const request=new Request(eventWorkerOrigin+openPublicPath+id+'/session',{
      method:'POST',headers:browserHeaders(eventWorkerOrigin),body:'{}'
    })
    assert.deepEqual(await (await f.api.guest(request,disabled)).json(),{status:'disabled'})
  }
  const observe=bancadaRouter({enabled:true,request:async(_m,path)=>path.includes('/lease')
    ?[{server:'dhcp-bancada',address:'10.88.80.94',status:'bound','active-mac-address':'02:00:00:00:00:96'}]
    :[{server:'hotspot-bancada',address:'10.88.80.94','mac-address':'02:00:00:00:00:94'}]}).observe
  const relay=createBenchBinding({observe,key:f.env.EVENT_OPEN_BIND_KEY,call:()=>assert.fail('Chamou a nuvem sem vínculo')})
  const input={method:'GET',headers:{host:'bancada-flashwifi.sevenservicos-ap.com.br:48881','x-forwarded-for':'10.88.80.94'},
    url:'/confirmar?evento='+id+'&desafio=9000000000~'+id+'~1~'+'a'.repeat(64)}
  for(const [peer,status] of [['10.88.10.12',403],['10.88.80.94',503]]){
    await relay({...input,socket:{remoteAddress:peer}},{writeHead(code){assert.equal(code,status);return this},end(){}})
  }
})

test('falha do lote reverte a sessão, e rollback SQLite conserva os registros legados',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const registration=await binding(f,id,97)
  const form={name:'Pessoa Teste',phone:'91990000017',email:'teste@example.invalid',terms:true}
  const submit=()=>otpRequest(f,()=>f.guest(id,'request',{...form,proof:registration.proof},registration.token),code=>f.guest(id,'verify',{...form,code,proof:registration.proof},registration.token),form)
  f.sql.exec(`CREATE TRIGGER test_abort_registration BEFORE INSERT ON event_open_registrations
    BEGIN SELECT RAISE(ABORT,'test'); END;`)
  assert.equal((await submit()).status,503)
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_cloud_sessions').get().n,0)
  f.sql.exec('DROP TRIGGER test_abort_registration')
  f.tick(61)
  assert.equal((await submit()).status,200)
  const original=f.sql.prepare('SELECT id,state FROM event_cloud_sessions').get()
  f.sql.prepare(`INSERT INTO event_cloud_sessions(id,event,device,mac,ip,expires_at,state,due_at)
    VALUES ('legacy',?,?, '02:00:00:00:00:98','10.88.80.98',?,'closed',?)`)
    .run(id,f.env.EVENT_DEVICE_ID,f.clock(),f.clock())
  f.sql.prepare(`INSERT INTO event_open_guests(event,name,access_id,verified_at,terms_version)
    VALUES (?,'Pessoa do piloto','legacy',?,'2026-12-14')`).run(id,f.clock())
  f.sql.exec(read('./convidados-sem-otp.sql'))
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_open_registrations').get().n,1)
  const legacy=f.sql.prepare('SELECT * FROM event_open_guests').get()
  f.sql.exec(`BEGIN;
    DROP TABLE event_open_email_confirmations;
    DROP TABLE event_open_registrations;
    COMMIT;`)
  assert.deepEqual(f.sql.prepare('SELECT * FROM event_open_guests').get(),legacy)
  assert.deepEqual(f.sql.prepare('SELECT id,state FROM event_cloud_sessions WHERE id=?').get(original.id),original)
  assert.equal(f.sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  assert.deepEqual(f.sql.prepare('PRAGMA foreign_key_check').all(),[])
})

test('confirmação local usa hash, vínculo, expiração, reenvio, limite e consumo único',async t=>{
  const f=fixture(t),event=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(event)
  await f.admin('controle',{id:event,action:'publish'})
  const who=await binding(f,event,98)
  await otpRequest(f,()=>f.guest(event,'request',{name:'Pessoa Teste',phone:'91990000011',email:'teste@example.invalid',
    terms:true,proof:who.proof},who.token),code=>f.guest(event,'verify',{name:'Pessoa Teste',phone:'91990000011',email:'teste@example.invalid',
    terms:true,code,proof:who.proof},who.token),{phone:'91990000011'})
  const row=f.sql.prepare('SELECT access_id AS accessId,email_tag AS emailTag FROM event_open_registrations').get()
  const bindingData={event,...row},db=f.env.EVENT_DB,now=f.clock()
  const issue=(offset,scope=bindingData)=>issueGuestEmailToken(db,scope,now+offset)
  const consume=(token,offset,scope=bindingData)=>confirmGuestEmail(db,{...scope,token},now+offset)
  const stored=()=>f.sql.prepare('SELECT * FROM event_open_email_confirmations').get()
  assert.equal(stored(),undefined)
  assert.equal((await f.guest(event,'email',{token:'x'},who.token)).status,404)
  assert.equal(await issue(0,{...bindingData,emailTag:'outro'}),null)
  const first=await issue(0)
  assert.match(first,/^[a-f0-9]{64}$/)
  assert.notEqual(stored().token_hash,first)
  assert.ok(!JSON.stringify(stored()).includes(first))
  assert.equal(await issue(59),null)
  assert.equal(await consume(first,60,{...bindingData,event:crypto.randomUUID()}),false)
  assert.equal(await consume(first,60,{...bindingData,accessId:crypto.randomUUID()}),false)
  assert.equal(await consume(first,60,{...bindingData,emailTag:'outro'}),false)
  const [second,duplicate]=await Promise.all([issue(60),issue(60)])
  const reissued=second??duplicate
  assert.equal([second,duplicate].filter(Boolean).length,1)
  assert.notEqual(reissued,first)
  assert.equal(await consume(first,61),false)
  const third=await issue(120)
  assert.equal(await issue(180),null)
  assert.equal(await consume(third,1020),false)
  assert.equal(await issue(3599),null)
  const fresh=await issue(3600)
  assert.equal(stored().issued_count,1)
  const applied=await Promise.all([consume(fresh,3601),consume(fresh,3601)])
  assert.deepEqual(applied.sort(),[false,true])
  assert.equal(await consume(fresh,3602),false)
  assert.equal(await issue(7200),null)
  assert.equal(f.sql.prepare('SELECT email_verified_at FROM event_open_registrations').get().email_verified_at,now+3601)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'pending')
  assert.equal(f.inbox.size,1)
})

test('edge só aceita o canal privado em HML e impede consumo simultâneo pelo legado',async t=>{
  const f=await edgeFixture(t)
  assert.equal((await f.legacy('claim')).status,404)
  assert.equal((await f.legacyNative('claim')).status,404)
  assert.equal((await f.rpc('claim',{},'invalid')).status,401)
  assert.equal((await f.rpc('claim',{},f.previous)).status,200)
  assert.equal((await f.call('queue?source=event',{},undefined,'https://outro.invalid')).status,404)
  assert.equal((await f.call('queue?source=event',{},undefined,undefined,'GET')).status,405)
  assert.equal((await f.call('queue?source=event&binding=observed')).status,400)
  assert.equal((await f.rpc('ack',{id:'x',success:true})).status,400)
  f.env.EVENT_SHARED_EDGE='false'
  assert.equal((await f.rpc('claim')).status,503)
  assert.equal((await f.legacy('claim')).status,200)
})

test('edge mantém duas sessões de eventos isoladas do Pago, manual e telemetria durante corte e retry',async t=>{
  const f=await edgeFixture(t,false,'paid')
  const {createEvent,enqueueVerified,updateEvent}=await import('./fila.mjs')
  const {EVENT_DB:db,EVENT_DEVICE_ID:device}=f.env
  const paid=f.paid
  paid.exec(`INSERT INTO orders(id,plan_id,amount_cents,duration_seconds,client_id,status)
    VALUES ('order','1h',500,3600,'AA:BB:CC:DD:EE:FF','paid_access_pending');
    INSERT INTO payments(order_id,amount_cents,status) VALUES ('order',500,'confirmed');
    INSERT INTO device_queue(id,order_id,client_id,duration_seconds)
    VALUES ('session1','order','AA:BB:CC:DD:EE:FF',3600);
    INSERT INTO manual_access(id,device,client_key,mac,ip,name,reason,duration,operator,created_at,status)
    VALUES ('manual','FLASH-WIFI','key','02:00:00:00:00:90','192.0.2.2','','',600,'admin',unixepoch(),'active')`)
  assert.equal((await f.call('telemetry',{sequence:Math.floor(Date.now()/1000),router:{},
    clients:[{mac:'AA:BB:CC:DD:EE:FF'}],access_points:[],uptime_seconds:10,download_bytes:1,upload_bytes:2})).status,200)
  const snapshot=()=>paid.prepare('SELECT snapshot FROM dashboard_telemetry').get().snapshot
  const before=snapshot()
  const next=async()=> (await (await f.rpc('claim')).json()).job
  const ack=(job,result)=>f.rpc('ack',{id:job.id,claim:job.claim,result})
  const {item}=await f.poll()
  assert.equal(item.order_id,'order')
  assert.equal((await f.call('ack',{id:item.id,claim_token:item.claim_token,success:true})).status,200)
  assert.equal((await f.mode({mode:'event',revision:0})).status,200)
  assert.equal((await f.mode({mode:'event',revision:1})).status,200)
  for(const i of [1,2]){
    const event='event'+i,id='session'+i
    await createEvent(db,{id:event,device,startsAt:f.clock()-10,endsAt:f.clock()+600},f.clock())
    await enqueueVerified(db,{id,event,device,ip:'10.88.80.2'+i,mac:'02:00:00:00:00:0'+i},f.clock())
    const job=await next()
    assert.equal(job.event,event)
    assert.equal(job.action,'grant')
    assert.equal((await ack(job,'applied')).status,200)
    assert.equal((await ack(job,'applied')).status,200)
  }
  await updateEvent(db,{id:'event1',device,state:'ended'},f.clock())
  const job=await next()
  assert.deepEqual([job.action,job.id],['revoke','session1'])
  assert.equal(await next(),null)
  f.tick(31)
  const retry=await next()
  assert.equal(retry.id,job.id)
  assert.equal((await ack(job,'removed')).status,409)
  assert.equal((await ack(retry,'removed')).status,200)
  assert.equal((await ack(retry,'removed')).status,200)
  assert.equal(await next(),null)
  assert.deepEqual(f.sql.prepare('SELECT state FROM event_cloud_sessions ORDER BY id').all().map(r=>r.state),['closed','active'])
  assert.equal(paid.prepare('SELECT status FROM access_grants').get().status,'active')
  assert.equal(paid.prepare('SELECT status FROM manual_access').get().status,'active')
  assert.equal(paid.prepare('SELECT SUM(amount_cents) cents FROM payments').get().cents,500)
  assert.ok(before===snapshot())
})

test('candidato RouterOS agrega vínculo e corte ao único edge com provisionamento comum',()=>{
  const src=buildEdgeHml()
  for(const fragment of ['script="flashwifi-edge"','/device/queue"','/device/ack"','/device/queue?source=event"',
    '/device/ack?source=event"','binding=prepared','binding=observed','binding=claim','fw80-evento-final',
    'dhcp-bancada','comment=$marker','server=$hotspotName','/ip/hotspot/active/login',
    '$provision $saleMac','$provision $guestUser','$claimNext $cloudUrl','$claimNext $cloud ','$sendAck $cloudUrl','$sendAck $cloud ',':for attempt from=1 to=2','flashwifi-api-homologacao.']){
    assert.ok(src.includes(fragment),fragment)
  }
  assert.equal(src.split('/system/script/job/print').length,4)
  assert.ok(src.includes('script="flashwifi-event-guard"] > 0'))
  assert.ok(src.includes('script="flashwifi-eventos"] > 0'))
  assert.ok(!src.includes('/system/scheduler')&&!src.includes('/device/events/'))
  for(const line of src.split('\n').filter(line=>line.includes('/tool/fetch'))){
    assert.ok(line.includes('check-certificate=yes')&&line.includes('http-max-redirect-count=0'))
  }
})

test('edge não concede novamente após perder ACK ou receber encerramento durante a reserva',async t=>{
  const f=await edgeFixture(t)
  const {createEvent,enqueueVerified,updateEvent}=await import('./fila.mjs')
  const {EVENT_DB:db,EVENT_DEVICE_ID:device}=f.env
  const next=async()=> (await (await f.rpc('claim')).json()).job
  const ack=(job,result)=>f.rpc('ack',{id:job.id,claim:job.claim,result})
  for(const event of ['timeout','end']){
    await createEvent(db,{id:event,device,startsAt:f.clock()-1,endsAt:f.clock()+600},f.clock())
    const data={id:event,event,device,ip:'10.88.80.27',mac:'02:00:00:00:00:27'}
    await enqueueVerified(db,data,f.clock())
    const grant=await next()
    assert.equal(grant.action,'grant')
    if(event==='end'){
      await updateEvent(db,{id:event,device,state:'ended'},f.clock())
    }else{
      assert.equal(await next(),null)
      f.tick(31)
    }
    assert.equal((await ack(grant,'applied')).status,409)
    const revoke=await next()
    assert.deepEqual([revoke.action,revoke.id],['revoke',grant.id])
    assert.equal((await ack(revoke,'removed')).status,200)
    assert.equal(await enqueueVerified(db,data,f.clock()),undefined)
    assert.equal(await next(),null)
  }
})

test('queda de Eventos não consome venda e o Pago confirma uma única concessão',async t=>{
  const f=await edgeFixture(t,true,'paid')
  f.paid.exec(`INSERT INTO orders(id,plan_id,amount_cents,duration_seconds,client_id,status)
      VALUES ('p','1h',500,3600,'AA:BB:CC:DD:EE:FF','paid_access_pending');
    INSERT INTO payments(order_id,amount_cents,status) VALUES ('p',500,'confirmed');
    INSERT INTO device_queue(id,order_id,client_id,duration_seconds)
      VALUES ('q','p','AA:BB:CC:DD:EE:FF',3600)`)
  assert.equal((await f.rpc('claim')).status,409)
  const {item}=await (await f.call('queue',{},undefined,undefined,'GET')).json()
  assert.equal(item.attempts,1)
  const body={id:item.id,claim_token:item.claim_token,success:true}
  assert.equal((await f.rpc('ack',body)).status,503)
  for(let i=0;i<2;i++)assert.equal((await f.call('ack',body)).status,200)
  assert.equal(f.paid.prepare('SELECT COUNT(*) n FROM access_grants').get().n,1)
})

test('evento expirado recusa nova sessão e remoção sem prova conserva a reserva',async t=>{
  const f=await edgeFixture(t)
  const {createEvent,enqueueVerified}=await import('./fila.mjs')
  const {EVENT_DB:db,EVENT_DEVICE_ID:device}=f.env
  await createEvent(db,{id:'expiry',device,startsAt:f.clock()-20,endsAt:f.clock()+10},f.clock())
  const add=id=>enqueueVerified(db,{id,event:'expiry',device,ip:'10.88.80.27',mac:'02:00:00:00:00:27'},f.clock())
  await add('s')
  const next=async()=> (await (await f.rpc('claim')).json()).job
  const grant=await next()
  assert.equal((await f.rpc('ack',{id:'s',claim:grant.claim,result:'applied'})).status,200)
  f.tick(11)
  const cut=await next()
  assert.equal(cut.action,'revoke')
  assert.equal((await f.rpc('ack',{id:'s',claim:grant.claim,result:'removed'})).status,409)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'revoking')
  f.tick(31)
  const retry=await next()
  assert.equal(retry.id,'s')
  assert.equal((await f.rpc('ack',{id:'s',claim:retry.claim,result:'removed'})).status,200)
  assert.equal(await add('late'),undefined)
  assert.equal(await next(),null)
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_cloud_sessions').get().n,1)
})

test('resposta perdida após commit de grant e remoção permite repetir apenas o ACK',async t=>{
  const f=await edgeFixture(t)
  const {createEvent,enqueueVerified,updateEvent}=await import('./fila.mjs')
  const {EVENT_DB:db,EVENT_DEVICE_ID:device}=f.env
  const event='lost-response'
  await createEvent(db,{id:event,device,startsAt:f.clock()-1,endsAt:f.clock()+300},f.clock())
  await enqueueVerified(db,{event,device,id:'one',ip:'10.88.80.27',mac:'02:00:00:00:00:27'},f.clock())
  const next=async()=> (await (await f.rpc('claim')).json()).job
  for(const [action,result,state] of [['grant','applied','active'],['revoke','removed','closed']]){
    if(action==='revoke')await updateEvent(db,{id:event,device,state:'ended'},f.clock())
    const job=await next()
    assert.equal(job.action,action)
    const ack={id:job.id,claim:job.claim,result}
    await f.rpc('ack',ack) // drop the first HTTP response after the database commit
    assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,state)
    f.tick(1)
    const repeated=await f.rpc('ack',ack)
    assert.equal(repeated.status,200)
    assert.equal((await repeated.json()).session.state,state)
    assert.equal(await next(),null)
    assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_cloud_sessions').get().n,1)
  }
})

function pendingSale(f,id='q'){
  f.paid.prepare(`INSERT INTO orders(id,plan_id,amount_cents,duration_seconds,client_id,status)
    VALUES (?,'1h',500,3600,'AA:BB:CC:DD:EE:FF','paid_access_pending')`).run(id)
  f.paid.prepare("INSERT INTO payments(order_id,amount_cents,status) VALUES (?,500,'confirmed')").run(id)
  f.paid.prepare(`INSERT INTO device_queue(id,order_id,client_id,duration_seconds)
    VALUES (?,?,'AA:BB:CC:DD:EE:FF',3600)`).run(id,id)
}

test('modalidade única exige admin, revisão atual e bloqueia comandos simultâneos',async t=>{
  const f=await edgeFixture(t,false,'paid')
  assert.equal((await f.mode(null,false)).status,401)
  assert.equal((await f.mode({mode:'paid,event',revision:0})).status,400)
  assert.equal((await f.mode({mode:['paid','event'],revision:0})).status,400)
  assert.equal((await f.rpc('claim')).status,409)
  assert.equal((await f.single(crypto.randomUUID()+'/session')).status,409)
  assert.equal((await (await f.single('atual')).json()).status,'paid')
  const race=await Promise.all([1,2].map(()=>f.mode({mode:'event',revision:0})))
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409])
  assert.equal((await f.poll()).mode,'drain-paid')
  const finish=await Promise.all(['paid','event'].map(mode=>f.mode({mode,revision:1})))
  assert.deepEqual(finish.map(r=>r.status).sort(),[200,409])
  assert.equal((await (await f.mode()).json()).revision,2)
})

test('Pago para Eventos preserva venda, espera ACK, bloqueia novas vendas e resiste ao reinício',async t=>{
  const f=await edgeFixture(t,false,'paid')
  pendingSale(f)
  const {item}=await f.poll()
  pendingSale(f,'later')
  assert.equal((await f.mode({mode:'event',revision:0})).status,200)
  assert.equal((await f.poll()).item,null)
  assert.equal((await f.mode({mode:'event',revision:1})).status,409)
  const ack={id:item.id,claim_token:item.claim_token,success:true}
  assert.equal((await f.call('ack',ack)).status,200)
  assert.equal((await f.mode({mode:'event',revision:1})).status,200)
  assert.equal((await f.call('ack',ack)).status,200)
  // Fresh requests with no local mode state; even reapplying the schema keeps the decision.
  f.paid.exec(read('../../modalidade-hml.sql'))
  for(const path of ['orders','session'])assert.equal((await f.buy(path)).status,409)
  for(let i=0;i<3;i++){
    const poll=await f.poll()
    assert.equal(poll.mode,'event')
    assert.equal(poll.item,null)
  }
  assert.equal(f.paid.prepare("SELECT attempts FROM device_queue WHERE id='later'").get().attempts,0)
  assert.equal(f.paid.prepare("SELECT count(*) n FROM access_grants WHERE status='active'").get().n,1)
  assert.equal((await f.mode({mode:'paid',revision:2})).status,200)
  assert.equal((await f.mode({mode:'paid',revision:3})).status,200)
  assert.equal((await f.poll()).item.id,'later')
})

test('Eventos para Pago mantém ativo, aceita ACK em trânsito e drena apenas a revogação solicitada',async t=>{
  const f=await edgeFixture(t)
  const {createEvent,enqueueVerified,updateEvent}=await import('./fila.mjs')
  const {EVENT_DB:db,EVENT_DEVICE_ID:device}=f.env
  const event='one'
  await createEvent(db,{id:event,device,startsAt:f.clock()-1,endsAt:f.clock()+300},f.clock())
  for(const i of [1,2])await enqueueVerified(db,{event,device,id:'s'+i,
    ip:'10.88.80.2'+i,mac:'02:00:00:00:00:0'+i},f.clock())
  const next=async()=> (await (await f.rpc('claim')).json()).job
  const ack=(job,result)=>f.rpc('ack',{id:job.id,claim:job.claim,result})
  const grant=await next()
  assert.equal((await f.mode({mode:'paid',revision:0})).status,200)
  const finish=()=>f.mode({mode:'paid',revision:1})
  assert.equal((await finish()).status,409)
  assert.equal((await ack(grant,'applied')).status,200)
  assert.equal((await f.poll()).mode,'drain-event')
  assert.equal((await f.native('claim')).status,409)
  assert.equal(await next(),null)
  assert.deepEqual(f.sql.prepare('SELECT state FROM event_cloud_sessions ORDER BY id').all().map(r=>r.state),['active','pending'])
  assert.equal((await finish()).status,409)
  await updateEvent(db,{id:event,device,state:'ended'},f.clock())
  const cut=await next()
  assert.deepEqual([cut.action,cut.id],['revoke',grant.id])
  assert.equal((await finish()).status,409)
  f.tick(31)
  const retry=await next()
  assert.equal(retry.id,cut.id)
  assert.equal((await ack(cut,'removed')).status,409)
  assert.equal((await ack(retry,'removed')).status,200)
  assert.equal((await finish()).status,200)
  assert.equal((await f.poll()).mode,'paid')
  assert.equal((await f.rpc('claim')).status,409)
  assert.equal((await ack(retry,'removed')).status,200)
})

test('falha de serviço mantém a transição bloqueada e permite retomada ou cancelamento',async t=>{
  const f=await edgeFixture(t,true,'paid')
  const disabled=await f.mode({mode:'event',revision:0})
  assert.equal(disabled.status,503)
  assert.equal((await f.poll()).mode,'paid')
  f.reconnect()
  assert.equal((await f.mode({mode:'event',revision:0})).status,200)
  const edge=f.coordinator.EVENTS_EDGE.fetch
  f.coordinator.EVENTS_EDGE.fetch=async()=>Response.json({error:'offline'},{status:503})
  const finish=()=>f.mode({mode:'event',revision:1})
  assert.equal((await finish()).status,503)
  assert.equal((await f.poll()).mode,'drain-paid')
  f.coordinator.EVENTS_EDGE.fetch=edge
  assert.equal((await finish()).status,200)
  await f.mode({mode:'paid',revision:2})
  assert.equal((await f.mode({mode:'event',revision:3})).status,200)
  assert.equal((await f.poll()).mode,'event')
})

test('edge compartilhado desabilitado mantém Pago e audita a tentativa',async t=>{
  const f=await edgeFixture(t,false,'paid')
  f.env.EVENT_SHARED_EDGE='false'
  pendingSale(f)
  const transition=await f.mode({mode:'event',revision:0})
  assert.equal(transition.status,503)
  assert.deepEqual(await transition.json(),{error:'event_unavailable'})
  assert.deepEqual(await (await f.mode()).json(),{mode:'paid',revision:0,busy:0})
  assert.equal((await f.poll()).item.id,'q')
  const audit=f.paid.prepare(`SELECT actor,previous_mode,requested_mode,new_mode,result
    FROM flash_mode_audit`).get()
  assert.deepEqual({...audit},{actor:'admin',previous_mode:'paid',requested_mode:'event',new_mode:null,result:'event_unavailable'})
})

test('EVENT_SHARED_EDGE=false bloqueia readiness, manutenção e reservas no binding privado',async ()=>{
  const env={EVENT_SHARED_EDGE:'false',EVENT_DEVICE_ID:'fixture',EVENT_DB:{
    prepare(){throw Error('O edge desabilitado deve responder antes de consultar o banco')}
  }}
  for(const path of ['/readiness','/device/events/maintenance','/device/events/claim','/device/events/single/claim']){
    const method=path==='/readiness'?'GET':'POST'
    const result=await sharedEdge(new Request('https://edge.invalid'+path,{method}),env)
    assert.equal(result.status,503)
    assert.deepEqual(await result.json(),{error:'edge_disabled'})
  }
})

async function readinessFixture(t){
  const f=fixture(t)
  f.env.EVENT_SHARED_EDGE='true'
  const event=crypto.randomUUID()
  assert.equal((await f.create(event)).status,201)
  assert.equal((await f.admin('controle',{id:event,action:'publish'})).status,200)
  const now=f.clock()
  const readReady=async()=>{
    const result=await sharedEdge(new Request('https://edge.invalid/readiness'),f.env,now)
    assert.equal(result.status,200)
    assert.equal(result.headers.get('Cache-Control'),'no-store')
    return (await result.json()).ready
  }
  const session=(state,{expires=now+100,claim=null,until=null}={})=>f.sql.prepare(`INSERT INTO event_cloud_sessions
    (id,event,device,mac,ip,expires_at,state,due_at,claim,claim_until) VALUES
    ('readiness-session',?,?,'02:00:00:00:00:01','10.88.80.21',?,?,?,?,?)`)
    .run(event,f.env.EVENT_DEVICE_ID,expires,state,now,claim,until)
  const binding=({expires=now+90,until=0,mac=null,confirmed=null}={})=>f.sql.prepare(`INSERT INTO event_single_bindings
    (event,sid,epoch,username,ip,requested_at,expires_at,claim_until,prepared_mac,confirmed_at)
    SELECT event,'sid',epoch,'link80-readiness','10.88.80.21',?,?,?,?,? FROM event_open_admissions WHERE event=?`)
    .run(now,expires,until,mac,confirmed,event)
  const code=(state,expires=now+90)=>f.sql.prepare(`INSERT INTO event_open_codes
    (event,mac,ip,phone_tag,sid,request_id,form_tag,digest,state,attempts,sends,sent_at,expires_at)
    VALUES (?,'02:00:00:00:00:01','10.88.80.21','phone','sid','request','form','digest',?,5,1,?,?)`)
    .run(event,state,now,expires)
  return {...f,now,readReady,session,binding,code}
}

for(const state of ['pending','granting','active','revoking','closed']){
  test(`readiness de sessão ${state}, inclusive após vencimento`,async t=>{
    const f=await readinessFixture(t)
    f.session(state,{expires:f.now-1})
    assert.equal(await f.readReady(),state==='closed')
    assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,state)
  })
}

for(const [label,values,ready] of [
  ['sem confirmação nem reserva',()=>({}),false],
  ['com claim pendente',now=>({until:now+12}),false],
  ['preparado',()=>({mac:'02:00:00:00:00:01'}),false],
  ['confirmado e válido',now=>({mac:'02:00:00:00:00:01',confirmed:now}),false],
  ['vencido com claim em andamento',now=>({expires:now,until:now+12}),false],
  ['vencido sem claim',now=>({expires:now,until:now}),true]
]){
  test(`readiness de vínculo ${label}`,async t=>{
    const f=await readinessFixture(t)
    f.binding(values(f.now))
    assert.equal(await f.readReady(),ready)
  })
}

for(const state of ['sending','sent','queued','review','invalid','used','exhausted']){
  test(`readiness de código ${state}`,async t=>{
    const f=await readinessFixture(t)
    f.code(state)
    assert.equal(await f.readReady(),!['sending','sent','queued'].includes(state))
    f.sql.prepare('UPDATE event_open_codes SET expires_at=?').run(f.now)
    assert.equal(await f.readReady(),true)
  })
}

test('readiness combina pendências da fila, vínculo e entrega sem modificar as linhas',async t=>{
  const f=await readinessFixture(t)
  assert.equal(await f.readReady(),true)
  f.session('granting',{claim:'grant-claim',until:f.now+30})
  f.binding()
  f.code('sending')
  assert.deepEqual(await Promise.all([f.readReady(),f.readReady()]),[false,false])
  assert.equal(f.sql.prepare('SELECT claim FROM event_cloud_sessions').get().claim,'grant-claim')
  f.sql.exec("UPDATE event_cloud_sessions SET state='closed',claim=NULL,claim_until=NULL")
  assert.equal(await f.readReady(),false)
  f.sql.prepare('UPDATE event_single_bindings SET expires_at=?').run(f.now)
  assert.equal(await f.readReady(),false)
  f.sql.exec("UPDATE event_open_codes SET state='review'")
  assert.equal(await f.readReady(),true)
})

test('readiness isola dispositivo e retorna indisponível quando a consulta falha',async t=>{
  const f=await readinessFixture(t)
  f.session('active')
  f.env.EVENT_DEVICE_ID='other-router'
  assert.equal(await f.readReady(),true)
  f.sql.exec('DROP TABLE event_single_bindings')
  const result=await sharedEdge(new Request('https://edge.invalid/readiness'),f.env,f.now)
  assert.equal(result.status,503)
  assert.deepEqual(await result.json(),{error:'readiness_unavailable'})
})

test('drenagem espera uma sessão apenas pending e a manutenção encerra quando vencer',async t=>{
  const f=await edgeFixture(t)
  const {createEvent,enqueueVerified}=await import('./fila.mjs')
  const {EVENT_DB:db,EVENT_DEVICE_ID:device}=f.env
  const event='pending-drain'
  await createEvent(db,{id:event,device,startsAt:f.clock()-1,endsAt:f.clock()+300},f.clock())
  await enqueueVerified(db,{id:'pending-only',event,device,ip:'10.88.80.21',
    mac:'02:00:00:00:00:01',expiresAt:f.clock()+10},f.clock())
  assert.equal((await f.mode({mode:'paid',revision:0})).status,200)
  const finish=()=>f.mode({mode:'paid',revision:1})
  const held=await finish()
  assert.equal(held.status,409)
  assert.deepEqual(await held.json(),{error:'event_sessions_open'})
  const maintenance=async()=> (await (await f.rpc('claim')).json()).job
  assert.equal(await maintenance(),null)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'pending')
  f.tick(10)
  assert.equal(await maintenance(),null)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'closed')
  assert.equal((await finish()).status,200)
})

test('requisição iniciada impede troca até o serviço liberar a reserva',async t=>{
  const f=await edgeFixture(t)
  let release,started
  const waiting=new Promise(resolve=>{release=resolve})
  const entered=new Promise(resolve=>{started=resolve})
  f.coordinator.EVENTS_EDGE.fetch=async()=>{started();await waiting;return Response.json({job:null})}
  const claim=f.rpc('claim')
  await entered
  assert.equal((await f.mode({mode:'paid',revision:0})).status,409)
  release()
  assert.equal((await claim).status,200)
  assert.equal((await f.mode({mode:'paid',revision:0})).status,200)
})

test('calendário vazio em Eventos não reabre Pago e falha de configuração bloqueia admissões',async t=>{
  const f=await edgeFixture(t)
  f.env.EVENT_SINGLE_ORIGIN=f.hotspot
  f.env.EVENT_SINGLE_ENABLE='true'
  assert.equal((await (await f.single('atual')).json()).status,'paused')
  pendingSale(f)
  delete f.coordinator.EVENTS_EDGE
  assert.equal((await f.buy('orders')).status,503)
  assert.equal((await f.call('queue',{},undefined,undefined,'GET')).status,503)
  assert.equal((await f.single('atual')).status,503)
  assert.equal(f.paid.prepare("SELECT attempts FROM device_queue").get().attempts,0)
})

test('encerramento durante reserva em drenagem permite corte imediato e exige ACK antes da mudança',async t=>{
  const f=await edgeFixture(t)
  const {createEvent,enqueueVerified,updateEvent}=await import('./fila.mjs')
  const {EVENT_DB:db,EVENT_DEVICE_ID:device}=f.env
  const event='drain'
  await createEvent(db,{id:event,device,startsAt:f.clock()-1,endsAt:f.clock()+300},f.clock())
  await enqueueVerified(db,{event,device,id:'s',ip:'10.88.80.27',mac:'02:00:00:00:00:27'},f.clock())
  const next=async()=> (await (await f.rpc('claim')).json()).job
  const grant=await next()
  await f.mode({mode:'paid',revision:0})
  await updateEvent(db,{id:event,device,state:'ended'},f.clock())
  assert.equal((await f.rpc('ack',{id:'s',claim:grant.claim,result:'applied'})).status,409)
  assert.equal((await f.mode({mode:'paid',revision:1})).status,409)
  const cut=await next()
  assert.equal(cut.action,'revoke')
  assert.equal((await f.rpc('ack',{id:'s',claim:cut.claim,result:'removed'})).status,200)
  assert.equal((await f.mode({mode:'paid',revision:1})).status,200)
})

test('portal configurável por evento: persistência, isolamento, CSRF e renderização segura',async t=>{
  const f=fixture(t),a=crypto.randomUUID(),b=crypto.randomUUID()
  f.sql.exec(read('./portal-settings.sql'))
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  f.env.EVENT_OPEN_ENABLE_ZAPZAP='false'
  assert.equal((await f.create(a)).status,201)
  assert.equal((await f.create(b)).status,201)
  assert.equal((await f.admin('controle',{id:a,action:'publish'})).status,200)
  const handler=eventAdministration({template:read('./admin-eventos.html')})
  const call=(id,body,origin=sameOrigin)=>handler(new Request(sameOrigin+adminEventsPath+id+'/portal',body===undefined?{}:{
    method:'POST',headers:browserHeaders(origin),body:JSON.stringify(body)
  }),f.env.EVENT_DB)
  const defaults=(await (await call(a)).json()).settings
  const config={...defaults,title:'Festa <script>alert(1)</script>',brand:'Seven & convidados',welcome:'Bem-vindos!',
    theme:'light',primary:'#ffffff',accent:'#112233',button:'Conectar agora',privacy:'Informação adicional',contact:'Contato do anfitrião',
    logo:'https://wifi.sevenservicos-ap.com.br/logo.webp'}
  assert.equal((await call(a,config,'https://outro.invalid')).status,403)
  for(const input of [{...config,primary:'red;}'},{...config,logo:'https://outro.invalid/x.png'},
    {...config,logo:'https://wifi.sevenservicos-ap.com.br@outro.invalid/x.png'},{...config,unknown:true}]){
    assert.equal((await call(a,input)).status,400)
  }
  assert.equal((await call(a,config)).status,200)
  assert.deepEqual((await (await call(a)).json()).settings,config)
  assert.deepEqual((await (await call(b)).json()).settings,defaults)
  const resp=await f.api.guest(new Request(eventWorkerOrigin+openPublicPath+a),f.env)
  assert.equal(resp.status,200)
  const markup=await resp.text()
  assert.match(markup,/Festa &lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.doesNotMatch(markup,/<script>alert\(1\)<\/script>/)
  assert.match(markup,/Seven &amp; convidados/)
  assert.match(markup,/data-theme="light"/)
  assert.match(markup,/--accent:#112233/)
  assert.match(markup,/Conectar agora/)
  assert.match(markup,/name="terms" type="checkbox" required/)
  assert.doesNotMatch(markup,/name="marketing"|Retirar aceite de marketing/i)
  assert.match(resp.headers.get('Content-Security-Policy'),/img-src 'self' https:\/\/wifi\.sevenservicos-ap\.com\.br/)
  assert.equal((await call(a,defaults)).status,200)
  assert.deepEqual((await (await call(a)).json()).settings,defaults)
})

test('portal público exibe carrossel R2 por evento, em ordem, com controles acessíveis e CSP same-origin',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),first=crypto.randomUUID(),second=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  f.sql.exec(read('./portal-settings.sql'))
  assert.equal((await f.create(id)).status,201)
  f.sql.prepare('INSERT INTO event_portal_settings(event_id,settings,updated_at) VALUES(?,?,?)').run(id,JSON.stringify({title:'',brand:'FlashWiFi',welcome:'',theme:'dark',primary:'#103252',accent:'#57e2cb',logo:'',button:'Solicitar acesso',privacy:'',contact:'',carouselSeconds:2}),'2026-12-24')
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const insert=f.sql.prepare('INSERT INTO event_portal_assets(asset_id,event_id,object_key,mime_type,size_bytes,width,height,position,enabled,etag,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?,?)')
  insert.run(second,id,'events/'+id+'/'+second,'image/webp',12000,960,320,2,'etag-2','2026-12-24','2026-12-24')
  insert.run(first,id,'events/'+id+'/'+first,'image/jpeg',14000,960,320,0,'etag-1','2026-12-24','2026-12-24')
  const response=await f.api.guest(new Request(eventWorkerOrigin+openPublicPath+id),f.env)
  assert.equal(response.status,200)
  const markup=await response.text()
  assert.ok(markup.indexOf('/media/events/'+id+'/'+first)<markup.indexOf('/media/events/'+id+'/'+second))
  assert.match(markup,new RegExp('src="/media/events/'+id+'/'+first+'"'))
  assert.match(markup,new RegExp('src="/media/events/'+id+'/'+second+'"'))
  assert.match(markup,/aria-label="Imagens do evento"/)
  assert.doesNotMatch(markup,/data-previous|data-next|aria-label="Imagem anterior"|aria-label="Pr?xima imagem"/)
  assert.doesNotMatch(markup,/data-count|carousel-count|carousel-controls/)
  assert.doesNotMatch(markup,/data-toggle|Pausar/)
  const portalScript=read('./convidados-portal.html')
  assert.doesNotMatch(portalScript,/prefers-reduced-motion|reduced\.matches/)
  assert.match(portalScript,/slides\.length>1&&!document\.hidden/)
  assert.match(markup,/data-interval="2000"/)
  assert.match(response.headers.get('Content-Security-Policy'),/img-src 'self'/)
  assert.doesNotMatch(markup,/OPEN_CAROUSEL/)
})

test('portal público não cria espaço vazio de carrossel quando evento não tem imagens',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const response=await f.api.guest(new Request(eventWorkerOrigin+openPublicPath+id),f.env)
  const markup=await response.text()
  assert.equal(response.status,200)
  assert.doesNotMatch(markup,/id="event-carousel"/)
})

test('ponte HML usa RPC coordenado same-origin sem liberar WAN ao cliente',async()=>{
  const id=crypto.randomUUID(), host='bancada.invalid', origin='https://'+host
  const coordinator='https://flashwifi-api-homologacao.alberborges78.workers.dev'
  const rpc='/fluxo-evento/'+id+'/'
  let calls=[]
  const relay=createBenchPortal({endpoint:{host,port:443},key:'B'.repeat(48),
    observe:()=>assert.fail('RPC session nao consulta o roteador'),call:async(url,init)=>{
      calls.push({url,init})
      if(url===eventWorkerOrigin+openPublicPath+id)return new Response(
        '<main data-api="'+coordinator+rpc+'" data-origin="'+origin+'"></main>',
        {headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; connect-src "+coordinator+"; script-src 'nonce-test'"}})
      assert.equal(url,coordinator+rpc+'session')
      assert.equal(init.method,'POST')
      assert.equal(init.headers.Origin,origin)
      assert.equal(init.headers['Sec-Fetch-Site'],'cross-site')
      assert.equal(init.headers['X-Event-Session'],'test-token')
      assert.equal(init.headers.Authorization,undefined)
      assert.deepEqual(JSON.parse(init.body),{flow:'registration'})
      return Response.json({status:'bind'})
    }})
  async function visit(url,{method='GET',source='10.88.80.95',from=origin,site='same-origin'}={}){
    const req={url,method,socket:{remoteAddress:source},headers:{host,origin:from,'sec-fetch-site':site,
      'content-type':'application/json','x-event-session':'test-token',authorization:'not-forwarded'},
      async *[Symbol.asyncIterator](){yield Buffer.from('{"flow":"registration"}')}}
    let status,headers,data
    await relay(req,{writeHead(code,next){status=code;headers=next;return this},end(value){data=value?.toString()}})
    return {status,headers,data}
  }
  const page=await visit(openPublicPath+id)
  assert.equal(page.status,200)
  assert.ok(page.data.includes('data-api="'+rpc+'"'))
  assert.ok(!page.data.includes(coordinator))
  assert.equal(page.headers['Content-Security-Policy'],"default-src 'none'; connect-src 'self'; script-src 'nonce-test'")
  assert.equal((await visit(rpc+'session',{method:'POST'})).data,'{"status":"bind"}')
  assert.equal((await visit(rpc+'session',{method:'POST',from:'https://outside.invalid'})).status,403)
  assert.equal((await visit(rpc+'session',{method:'POST',source:'10.88.10.199'})).status,403)
  assert.equal((await visit(rpc+'session',{method:'POST',site:'cross-site'})).status,403)
  assert.equal((await visit(rpc+'admin',{method:'POST'})).status,404)
  assert.equal((await visit(rpc+'session')).status,404)
  assert.equal(calls.length,2)
})

test('OTP do cadastro: sem código não há grant; código errado, expirado, reutilizado e divergente são recusados',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,91)
  const form={name:'Pessoa OTP',phone:'91990000021',email:'otp@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  const ver=code=>f.guest(id,'verify',{...form,code,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_cloud_sessions').get().n,0)
  assert.equal((await ver('000000')).status,200)
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,4)
  assert.equal((await ver(f.inbox.get(otpKey(form.phone)))).status,200)
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_cloud_sessions').get().n,1)
  assert.equal((await ver(f.inbox.get(otpKey(form.phone)))).status,200)
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_cloud_sessions').get().n,1)
  const other=await binding(f,id,92)
  const form2={name:'Pessoa OTP 2',phone:'91990000022',email:'otp2@example.invalid',terms:true}
  assert.equal((await (await f.guest(id,'request',{...form2,proof:other.proof},other.token)).json()).status,'verify')
  assert.equal((await f.guest(id,'verify',{...form2,code:f.inbox.get(otpKey(form2.phone)),proof:who.proof},other.token)).status,403)
  f.tick(181)
  assert.equal((await f.guest(id,'verify',{...form2,code:f.inbox.get(otpKey(form2.phone)),proof:other.proof},other.token)).status,409)
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_cloud_sessions').get().n,1)
})

test('OTP do cadastro: ZapZap indisponível não concede acesso e telefone internacional é recusado',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,93)
  const form={name:'Pessoa OTP',phone:'91990000023',email:'otp3@example.invalid',terms:true}
  assert.equal((await f.guest(id,'request',{...form,phone:'+44 20 7946 0958',proof:who.proof},who.token)).status,400)
  assert.equal((await f.guest(id,'request',{...form,phone:'+55 91 99000-0023',proof:who.proof},who.token)).status,200)
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_cloud_sessions').get().n,0)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
})

test('OS-01B sessão legada sem OTP não contorna a autenticação e state recupera a etapa de verificação',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,91)
  const form={name:'Pessoa Legada',phone:'91990000031',email:'legada@example.invalid',terms:true}
  assert.equal((await (await f.guest(id,'request',{...form,proof:who.proof},who.token)).json()).status,'verify')
  const state=await (await f.guest(id,'state',{proof:who.proof},who.token)).json()
  assert.equal(state.status,'verify')
  assert.equal(state.attempts,5)
  assert.ok(state.expiresAt>f.clock())
  assert.equal((await f.guest(id,'verify',{...form,code:f.inbox.get(otpKey(form.phone)),proof:who.proof},who.token)).status,200)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'waiting')
  const legacy=await binding(f,id,92)
  const legacyForm={name:'Legado',phone:'91990000032',email:'legado@example.invalid',terms:true}
  const legacySid=crypto.randomUUID()
  f.sql.prepare(`INSERT INTO event_cloud_sessions(id,event,device,mac,ip,expires_at,state,due_at)
    VALUES (?,?,?,?,?,?,'pending',?)`).run(crypto.randomUUID(),id,f.env.EVENT_DEVICE_ID,'02:00:00:00:00:99','10.88.80.99',f.clock()+600,f.clock())
  const legacyRow=f.sql.prepare('SELECT id FROM event_cloud_sessions WHERE mac=?').get('02:00:00:00:00:99')
  f.sql.prepare(`INSERT INTO event_open_registrations(access_id,event,sid,epoch,name,phone_mask,email,email_tag,
    service_at,service_version,service_source,marketing_consent,marketing_consent_at,marketing_consent_version,
    marketing_consent_source,phone_ciphertext,phone_tag,device_mac)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,'${'a'.repeat(64)}','02:00:00:00:00:99')`)
    .run(legacyRow.id,id,legacySid,1,'Legado','•••• 0032','legado@example.invalid','tag',
      f.clock(),'2026-12-23','portal-convidados',f.clock(),'2026-12-23','portal-convidados','c'.repeat(48))
  assert.equal((await (await f.guest(id,'state',{proof:legacy.proof},legacy.token)).json()).status,'register')
  assert.equal((await (await f.guest(id,'request',{...legacyForm,proof:legacy.proof},legacy.token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM event_open_codes WHERE sid=?').get(legacy.token.split('~')[1]).n,1)
})

test('OS-01B reenvio após expiração respeita intervalo e limite de três envios',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,93)
  const form={name:'Pessoa Reenvio',phone:'91990000033',email:'reenvio@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal((await (await req()).json()).status,'verify')
  f.tick(61)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  f.tick(120)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,2)
  const rebound=await binding(f,id,93)
  const req2=()=>f.guest(id,'request',{...form,proof:rebound.proof},rebound.token)
  f.tick(181)
  assert.equal((await (await req2()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,3)
  f.tick(181)
  const rebound2=await binding(f,id,93)
  assert.equal((await f.guest(id,'request',{...form,proof:rebound2.proof},rebound2.token)).status,409)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,3)
})

test('OS-01B fluxo único: different_registration inclui attempts, expiresAt e requestId',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.37',mac='02:00:00:00:00:37'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000037',terms:true,contact:false}
  const challenge=await (await f.single(id+'/request',form,token)).json()
  assert.equal(challenge.status,'verify')
  const row=f.sql.prepare('SELECT attempts,expires_at,request_id FROM event_open_codes').get()
  const mismatch=await (await f.single(id+'/verify',{...form,name:'Outra Pessoa',code:'123456'},token)).json()
  assert.equal(mismatch.status,'different_registration')
  assert.equal(mismatch.attempts,row.attempts)
  assert.equal(mismatch.expiresAt,row.expires_at)
  assert.equal(mismatch.requestId,row.request_id)
  assert.ok(mismatch.expiresAt>f.clock())
  // A divergência não consome tentativa nem altera o código reservado.
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,row.attempts)
})

test('OS-02 fluxo único: request preserva exhausted após esgotar tentativas',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.38',mac='02:00:00:00:00:38'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000038',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const real=f.inbox.get('55'+form.phone)
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  for(let i=0;i<5;i++)await f.single(id+'/verify',{...form,code:wrong},token)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'exhausted')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
})

test('OS-02 fluxo único: request preserva expired após três envios',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.39',mac='02:00:00:00:00:39'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000039',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  // Reenvio após 61 s só libera com estado terminal (exhausted); o throttle de 60 s
  // sozinho não basta, pois o código ainda não expirou (180 s).
  const exhaust=async()=>{
    const real=f.inbox.get('55'+form.phone)
    const wrong=real==='999999'?'000000':'999999'
    for(let i=0;i<5;i++)await f.single(id+'/verify',{...form,code:wrong},token)
    assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  }
  f.tick(61)
  await exhaust()
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,2)
  f.tick(61)
  await exhaust()
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,3)
  f.tick(181)
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'expired')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,3)
})

test('OS-03 registro: request preserva rebind quando o código está em estado invalid',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,40)
  const form={name:'Pessoa OS-03',phone:'91990000040',email:'os03@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  f.sql.prepare("UPDATE event_open_codes SET state='invalid', sent_at=?").run(f.clock())
  const again=await (await req()).json()
  assert.equal(again.status,'rebind')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'invalid')
})

test('OS-03 fluxo único: request preserva rebind quando o código está em estado invalid',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.41',mac='02:00:00:00:00:41'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000041',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  f.sql.prepare("UPDATE event_open_codes SET state='invalid', sent_at=?").run(f.clock())
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'rebind')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'invalid')
})

test('OS-04 fluxo único: request preserva closing quando a sessão está revoking',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.42',mac='02:00:00:00:00:42'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000042',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  assert.equal((await (await f.single(id+'/verify',{...form,code},token)).json()).status,'waiting')
  f.sql.prepare("UPDATE event_cloud_sessions SET state='revoking'").run()
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'closing')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'closing')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'revoking')
})

test('OS-04 fluxo único: request preserva closed quando a sessão está closed',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.43',mac='02:00:00:00:00:43'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000043',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  assert.equal((await (await f.single(id+'/verify',{...form,code},token)).json()).status,'waiting')
  f.sql.prepare("UPDATE event_cloud_sessions SET state='closed'").run()
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'closed')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'closed')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'closed')
})

test('OS-05 registro: request preserva closed no fallback quando a reserva falha',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,44)
  const form={name:'Pessoa OS-05',phone:'91990000044',email:'os05@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get(otpKey(form.phone))
  assert.ok(code)
  assert.equal((await (await f.guest(id,'verify',{...form,code,proof:who.proof},who.token)).json()).status,'waiting')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  // Fecha a sessão: sem a linha de registro, os retornos antecipados (327/334)
  // não disparam e o fallback de request precisa devolver o estado admitido.
  f.sql.prepare("UPDATE event_cloud_sessions SET state='closed'").run()
  f.sql.prepare('DELETE FROM event_open_registrations').run()
  const again=await (await req()).json()
  assert.equal(again.status,'closed')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'closed')
})

test('OS-06 registro: request preserva waiting quando a sessão está pendente',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,45)
  const form={name:'Pessoa OS-06 waiting',phone:'91990000045',email:'os06-waiting@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get(otpKey(form.phone))
  assert.ok(code)
  assert.equal((await (await f.guest(id,'verify',{...form,code,proof:who.proof},who.token)).json()).status,'waiting')
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'waiting')
  const before=f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state
  assert.equal(before,'pending')
  const again=await (await req()).json()
  assert.equal(again.status,'waiting')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,before)
})

test('OS-06 registro: request preserva active após grant aplicado',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,46)
  const form={name:'Pessoa OS-06 active',phone:'91990000046',email:'os06-active@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get(otpKey(form.phone))
  assert.ok(code)
  assert.equal((await (await f.guest(id,'verify',{...form,code,proof:who.proof},who.token)).json()).status,'waiting')
  const {job}=await (await f.rpc('claim')).json()
  assert.equal(job.action,'grant')
  assert.equal((await f.rpc('ack',{id:job.id,claim:job.claim,result:'applied'})).status,200)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'active')
  const before=f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state
  assert.equal(before,'active')
  const again=await (await req()).json()
  assert.equal(again.status,'active')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,before)
})

test('OS-06 registro: request preserva closing após o evento encerrar',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,47)
  const form={name:'Pessoa OS-06 closing',phone:'91990000047',email:'os06-closing@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get(otpKey(form.phone))
  assert.ok(code)
  assert.equal((await (await f.guest(id,'verify',{...form,code,proof:who.proof},who.token)).json()).status,'waiting')
  const {job}=await (await f.rpc('claim')).json()
  assert.equal(job.action,'grant')
  assert.equal((await f.rpc('ack',{id:job.id,claim:job.claim,result:'applied'})).status,200)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'active')
  assert.equal((await f.admin('controle',{id,action:'end'})).status,200)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'closing')
  const before=f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state
  const again=await (await req()).json()
  assert.equal(again.status,'closing')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,before)
})

test('OS-07 fluxo único: request preserva waiting após a admissão',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.48',mac='02:00:00:00:00:48'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000048',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  assert.equal((await (await f.single(id+'/verify',{...form,code},token)).json()).status,'waiting')
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'waiting')
  const before=f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state
  assert.equal(before,'pending')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'waiting')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,before)
})

test('OS-07 fluxo único: request preserva active após grant aplicado',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.49',mac='02:00:00:00:00:49'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000049',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  assert.equal((await (await f.single(id+'/verify',{...form,code},token)).json()).status,'waiting')
  const {job}=await (await f.rpc('claim')).json()
  assert.equal(job.action,'grant')
  assert.equal((await f.rpc('ack',{id:job.id,claim:job.claim,result:'applied'})).status,200)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'active')
  const before=f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state
  assert.equal(before,'active')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'active')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,before)
})

test('OS-07 fluxo único: request preserva closing após o evento encerrar',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.50',mac='02:00:00:00:00:50'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000050',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  assert.equal((await (await f.single(id+'/verify',{...form,code},token)).json()).status,'waiting')
  const {job}=await (await f.rpc('claim')).json()
  assert.equal(job.action,'grant')
  assert.equal((await f.rpc('ack',{id:job.id,claim:job.claim,result:'applied'})).status,200)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'active')
  assert.equal((await f.admin('controle',{id,action:'end'})).status,200)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'closing')
  const before=f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state
  // O encerramento já move a sessão para 'revoking' (trigger em eventos.sql);
  // o corte para 'closed' só vem com o ack do job revoke.
  assert.equal(before,'revoking')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'closing')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,before)
})

test('OS-08 fluxo único: ciclo completo até closed via job revoke real',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.51',mac='02:00:00:00:00:51'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000051',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  assert.equal((await (await f.single(id+'/verify',{...form,code},token)).json()).status,'waiting')
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'waiting')
  const {job:grant}=await (await f.rpc('claim')).json()
  assert.equal(grant.action,'grant')
  assert.equal((await f.rpc('ack',{id:grant.id,claim:grant.claim,result:'applied'})).status,200)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'active')
  assert.equal((await f.admin('controle',{id,action:'end'})).status,200)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'closing')
  const {job:revoke}=await (await f.rpc('claim')).json()
  assert.equal(revoke.action,'revoke')
  assert.equal((await f.rpc('ack',{id:revoke.id,claim:revoke.claim,result:'removed'})).status,200)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'closed')
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'closed')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'closed')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_cloud_sessions').get().state,'closed')
})

test('OS-09 fluxo único: request preserva sending quando o código está em estado sending',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.52',mac='02:00:00:00:00:52'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000052',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  f.sql.prepare("UPDATE event_open_codes SET state='sending'").run()
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'sending')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'sending')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sending')
})

test('OS-09 fluxo único: request preserva review quando o código está em estado review',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.53',mac='02:00:00:00:00:53'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000053',terms:true,contact:false}
  assert.equal((await (await f.single(id+'/request',form,token)).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  f.sql.prepare("UPDATE event_open_codes SET state='review'").run()
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'review')
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'review')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'review')
})

test('OS-10 registro: request preserva sending quando o código está em estado sending',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,54)
  const form={name:'Pessoa OS-10 sending',phone:'91990000054',email:'os10-sending@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  f.sql.prepare("UPDATE event_open_codes SET state='sending'").run()
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'sending')
  const again=await (await req()).json()
  assert.equal(again.status,'sending')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sending')
})

test('OS-10 registro: request preserva review quando o código está em estado review',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,55)
  const form={name:'Pessoa OS-10 review',phone:'91990000055',email:'os10-review@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  f.sql.prepare("UPDATE event_open_codes SET state='review'").run()
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'review')
  const again=await (await req()).json()
  assert.equal(again.status,'review')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'review')
})

test('OS-11 registro: request preserva exhausted após esgotar tentativas',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,56)
  const form={name:'Pessoa OS-11 exhausted',phone:'91990000056',email:'os11-exhausted@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  const real=f.inbox.get(otpKey(form.phone))
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  for(let i=0;i<5;i++)await f.guest(id,'verify',{...form,code:wrong,proof:who.proof},who.token)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  const again=await (await req()).json()
  assert.equal(again.status,'exhausted')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
})

test('OS-11 registro: request preserva expired após três envios',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who0=await binding(f,id,57)
  let who=who0
  const form={name:'Pessoa OS-11 expired',phone:'91990000057',email:'os11-expired@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  f.tick(181)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,2)
  // A prova de vínculo expira em 300 s (convidados.mjs:222): após o segundo
  // tick(181) ela venceria e o request devolveria rebind. Revincula passando
  // o token atual para manter o mesmo sid e obter prova fresca, sem alterar
  // o código de produção.
  who=await binding(f,id,57,who.token)
  f.tick(181)
  assert.equal((await (await req()).json()).status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,3)
  who=await binding(f,id,57,who.token)
  f.tick(181)
  const again=await (await req()).json()
  assert.equal(again.status,'expired')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,3)
})

test('OS-12 registro: request imediato preserva verify sem reenviar',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,58)
  const form={name:'Pessoa OS-12 verify',phone:'91990000058',email:'os12-verify@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  const first=await (await req()).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.expiresAt)
  assert.ok(first.requestId)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const code=f.inbox.get(otpKey(form.phone))
  assert.ok(code)
  const again=await (await req()).json()
  assert.equal(again.status,'verify')
  assert.equal(again.requestId,first.requestId)
  assert.equal(again.expiresAt,first.expiresAt)
  assert.equal(again.attempts,5)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.inbox.get(otpKey(form.phone)),code)
})

test('OS-12 registro: request após 30 s preserva verify sem reenviar',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,59)
  const form={name:'Pessoa OS-12 verify 30',phone:'91990000059',email:'os12-verify30@example.invalid',terms:true}
  const req=()=>f.guest(id,'request',{...form,proof:who.proof},who.token)
  const first=await (await req()).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.expiresAt)
  assert.ok(first.requestId)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const code=f.inbox.get(otpKey(form.phone))
  assert.ok(code)
  f.tick(30)
  const again=await (await req()).json()
  assert.equal(again.status,'verify')
  assert.equal(again.requestId,first.requestId)
  assert.equal(again.expiresAt,first.expiresAt)
  assert.equal(again.attempts,5)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.inbox.get(otpKey(form.phone)),code)
})

test('OS-13 fluxo único: request imediato preserva verify sem reenviar',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.60',mac='02:00:00:00:00:60'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000060',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.expiresAt)
  assert.ok(first.requestId)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'verify')
  assert.equal(again.requestId,first.requestId)
  assert.equal(again.expiresAt,first.expiresAt)
  assert.equal(again.attempts,5)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.inbox.get('55'+form.phone),code)
})

test('OS-13 fluxo único: request após 30 s preserva verify sem reenviar',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.61',mac='02:00:00:00:00:61'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000061',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.expiresAt)
  assert.ok(first.requestId)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  f.tick(30)
  const again=await (await f.single(id+'/request',form,token)).json()
  assert.equal(again.status,'verify')
  assert.equal(again.requestId,first.requestId)
  assert.equal(again.expiresAt,first.expiresAt)
  assert.equal(again.attempts,5)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.inbox.get('55'+form.phone),code)
})

test('OS-14 registro: limited com telefone já usado por outro aparelho',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who1=await binding(f,id,62)
  const form={name:'Pessoa OS-14 primeiro',phone:'91990000062',email:'os14-limited-1@example.invalid',terms:true}
  const first=await (await f.guest(id,'request',{...form,proof:who1.proof},who1.token)).json()
  assert.equal(first.status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_codes').get().n,1)
  const code=f.inbox.get(otpKey(form.phone))
  assert.ok(code)
  assert.equal((await (await f.guest(id,'verify',{...form,code,proof:who1.proof},who1.token)).json()).status,'waiting')
  const who2=await binding(f,id,63)
  const form2={name:'Pessoa OS-14 segundo',phone:'91990000062',email:'os14-limited-2@example.invalid',terms:true}
  const second=await f.guest(id,'request',{...form2,proof:who2.proof},who2.token)
  assert.equal(second.status,409)
  assert.deepEqual(await second.json(),{status:'limited'})
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_codes').get().n,1)
  assert.equal(f.inbox.get(otpKey(form2.phone)),code)
})

test('OS-14 fluxo único: limited com telefone já usado por outro aparelho',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const ip1='10.88.80.64',mac1='02:00:00:00:00:64'
  const {token:token1}=await (await f.single(id+'/session',{ip:ip1})).json()
  const {binding:binding1}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding1,mac:mac1})).status,200)
  assert.equal((await f.native('observed',{...binding1,mac:mac1})).status,200)
  const form={name:'Pessoa OS-14 primeiro',phone:'91990000064',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token1)).json()
  assert.equal(first.status,'verify')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_codes').get().n,1)
  const code=f.inbox.get('55'+form.phone)
  assert.ok(code)
  assert.equal((await (await f.single(id+'/verify',{...form,code},token1)).json()).status,'waiting')
  const ip2='10.88.80.65',mac2='02:00:00:00:00:65'
  const {token:token2}=await (await f.single(id+'/session',{ip:ip2})).json()
  const {binding:binding2}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding2,mac:mac2})).status,200)
  assert.equal((await f.native('observed',{...binding2,mac:mac2})).status,200)
  const form2={name:'Pessoa OS-14 segundo',phone:'91990000064',terms:true,contact:false}
  const second=await f.single(id+'/request',form2,token2)
  assert.equal(second.status,409)
  assert.deepEqual(await second.json(),{status:'limited'})
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_codes').get().n,1)
  assert.equal(f.inbox.get('55'+form2.phone),code)
})

test('OS-15 registro: código errado decrementa tentativas e a quinta tentativa esgota',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,66)
  const form={name:'Pessoa OS-15 errado',phone:'91990000066',email:'os15-wrong-1@example.invalid',terms:true}
  const first=await (await f.guest(id,'request',{...form,proof:who.proof},who.token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get(otpKey(form.phone))
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  const firstWrong=await f.guest(id,'verify',{...form,code:wrong,proof:who.proof},who.token)
  assert.equal(firstWrong.status,200)
  const firstWrongBody=await firstWrong.json()
  assert.equal(firstWrongBody.status,'verify')
  assert.equal(firstWrongBody.invalid,true)
  assert.equal(firstWrongBody.attempts,4)
  assert.equal(firstWrongBody.requestId,first.requestId)
  assert.equal(firstWrongBody.expiresAt,first.expiresAt)
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,4)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  let last
  for(let i=0;i<4;i++)last=await f.guest(id,'verify',{...form,code:wrong,proof:who.proof},who.token)
  assert.equal(last.status,409)
  assert.deepEqual(await last.json(),{status:'exhausted'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,0)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
})

test('OS-15 fluxo único: código errado decrementa tentativas e a quinta tentativa esgota',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.68',mac='02:00:00:00:00:68'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa OS-15 errado',phone:'91990000068',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get('55'+form.phone)
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  const firstWrong=await f.single(id+'/verify',{...form,code:wrong},token)
  assert.equal(firstWrong.status,200)
  const firstWrongBody=await firstWrong.json()
  assert.equal(firstWrongBody.status,'verify')
  assert.equal(firstWrongBody.invalid,true)
  assert.equal(firstWrongBody.attempts,4)
  assert.equal(firstWrongBody.requestId,first.requestId)
  assert.equal(firstWrongBody.expiresAt,first.expiresAt)
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,4)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.inbox.get('55'+form.phone),real)
  let last
  for(let i=0;i<4;i++)last=await f.single(id+'/verify',{...form,code:wrong},token)
  // Adaptação OS-15: no fluxo único a quinta tentativa devolve {status:'exhausted'}
  // com HTTP 200 (verifyResponse/status), ao contrário do registro (409).
  assert.equal(last.status,200)
  assert.deepEqual(await last.json(),{status:'exhausted'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,0)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.inbox.get('55'+form.phone),real)
})

test('OS-16 registro: código correto após um erro devolve waiting sem novo decremento',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,69)
  const form={name:'Pessoa OS-16 correto',phone:'91990000069',email:'os16-correct-1@example.invalid',terms:true}
  const first=await (await f.guest(id,'request',{...form,proof:who.proof},who.token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get(otpKey(form.phone))
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  const firstWrong=await f.guest(id,'verify',{...form,code:wrong,proof:who.proof},who.token)
  assert.equal(firstWrong.status,200)
  const firstWrongBody=await firstWrong.json()
  assert.equal(firstWrongBody.status,'verify')
  assert.equal(firstWrongBody.invalid,true)
  assert.equal(firstWrongBody.attempts,4)
  assert.equal(firstWrongBody.requestId,first.requestId)
  assert.equal(firstWrongBody.expiresAt,first.expiresAt)
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,4)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  const correct=await (await f.guest(id,'verify',{...form,code:real,proof:who.proof},who.token)).json()
  assert.equal(correct.status,'waiting')
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'used')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,4)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'waiting')
})

test('OS-16 fluxo único: código correto após um erro devolve waiting sem novo decremento',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.70',mac='02:00:00:00:00:70'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa Teste',phone:'91990000070',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get('55'+form.phone)
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  const firstWrong=await f.single(id+'/verify',{...form,code:wrong},token)
  assert.equal(firstWrong.status,200)
  const firstWrongBody=await firstWrong.json()
  assert.equal(firstWrongBody.status,'verify')
  assert.equal(firstWrongBody.invalid,true)
  assert.equal(firstWrongBody.attempts,4)
  assert.equal(firstWrongBody.requestId,first.requestId)
  assert.equal(firstWrongBody.expiresAt,first.expiresAt)
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,4)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.inbox.get('55'+form.phone),real)
  const correct=await (await f.single(id+'/verify',{...form,code:real},token)).json()
  assert.equal(correct.status,'waiting')
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'used')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,4)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get('55'+form.phone),real)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'waiting')
})

test('OS-17 registro: código correto na última tentativa devolve waiting sem novo decremento',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,71)
  const form={name:'Pessoa OS-17 ultimo',phone:'91990000071',email:'os17-last-1@example.invalid',terms:true}
  const first=await (await f.guest(id,'request',{...form,proof:who.proof},who.token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get(otpKey(form.phone))
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  for(let i=0;i<4;i++){
    const resp=await f.guest(id,'verify',{...form,code:wrong,proof:who.proof},who.token)
    assert.equal(resp.status,200)
    const body=await resp.json()
    assert.equal(body.status,'verify')
    assert.equal(body.invalid,true)
    assert.equal(body.requestId,first.requestId)
    assert.equal(body.expiresAt,first.expiresAt)
    assert.equal(body.attempts,4-i)
  }
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  const correct=await (await f.guest(id,'verify',{...form,code:real,proof:who.proof},who.token)).json()
  assert.equal(correct.status,'waiting')
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'used')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,1)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'waiting')
})

test('OS-17 fluxo único: código correto na última tentativa devolve waiting sem novo decremento',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.71',mac='02:00:00:00:00:71'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa OS-17 ultimo',phone:'91990000071',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get('55'+form.phone)
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  for(let i=0;i<4;i++){
    const resp=await f.single(id+'/verify',{...form,code:wrong},token)
    assert.equal(resp.status,200)
    const body=await resp.json()
    assert.equal(body.status,'verify')
    assert.equal(body.invalid,true)
    assert.equal(body.requestId,first.requestId)
    assert.equal(body.expiresAt,first.expiresAt)
    assert.equal(body.attempts,4-i)
  }
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.inbox.get('55'+form.phone),real)
  const correct=await (await f.single(id+'/verify',{...form,code:real},token)).json()
  assert.equal(correct.status,'waiting')
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'used')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,1)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get('55'+form.phone),real)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'waiting')
})

test('OS-18 registro: código correto após esgotar não concede acesso',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,72)
  const form={name:'Pessoa OS-18 esgotado',phone:'91990000072',email:'os18-exhausted-1@example.invalid',terms:true}
  const first=await (await f.guest(id,'request',{...form,proof:who.proof},who.token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get(otpKey(form.phone))
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  for(let i=0;i<4;i++){
    const resp=await f.guest(id,'verify',{...form,code:wrong,proof:who.proof},who.token)
    assert.equal(resp.status,200)
    const body=await resp.json()
    assert.equal(body.status,'verify')
    assert.equal(body.invalid,true)
    assert.equal(body.requestId,first.requestId)
    assert.equal(body.expiresAt,first.expiresAt)
    assert.equal(body.attempts,4-i)
  }
  const fifth=await f.guest(id,'verify',{...form,code:wrong,proof:who.proof},who.token)
  assert.equal(fifth.status,409)
  assert.deepEqual(await fifth.json(),{status:'exhausted'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,0)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  const late=await f.guest(id,'verify',{...form,code:real,proof:who.proof},who.token)
  assert.equal(late.status,409)
  assert.deepEqual(await late.json(),{status:'exhausted'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,0)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_cloud_sessions WHERE event=?').get(id).n,0)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_registrations WHERE event=?').get(id).n,0)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'exhausted')
})

test('OS-18 fluxo único: código correto após esgotar não concede acesso',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.72',mac='02:00:00:00:00:72'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa OS-18 esgotado',phone:'91990000072',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get('55'+form.phone)
  assert.ok(real)
  const wrong=real==='999999'?'000000':'999999'
  for(let i=0;i<4;i++){
    const resp=await f.single(id+'/verify',{...form,code:wrong},token)
    assert.equal(resp.status,200)
    const body=await resp.json()
    assert.equal(body.status,'verify')
    assert.equal(body.invalid,true)
    assert.equal(body.requestId,first.requestId)
    assert.equal(body.expiresAt,first.expiresAt)
    assert.equal(body.attempts,4-i)
  }
  const fifth=await f.single(id+'/verify',{...form,code:wrong},token)
  assert.equal(fifth.status,200)
  assert.deepEqual(await fifth.json(),{status:'exhausted'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,0)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get('55'+form.phone),real)
  const late=await (await f.single(id+'/verify',{...form,code:real},token)).json()
  assert.equal(late.status,'exhausted')
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'exhausted')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,0)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_cloud_sessions WHERE event=?').get(id).n,0)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_guests WHERE event=?').get(id).n,0)
  assert.equal(f.inbox.get('55'+form.phone),real)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'exhausted')
})

test('OS-19 registro: código correto após expirar não concede acesso',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,73)
  const form={name:'Pessoa OS-19 expirado',phone:'91990000073',email:'os19-expired-1@example.invalid',terms:true}
  const first=await (await f.guest(id,'request',{...form,proof:who.proof},who.token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get(otpKey(form.phone))
  assert.ok(real)
  f.tick(181)
  assert.ok(first.expiresAt<=f.clock())
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  const late=await f.guest(id,'verify',{...form,code:real,proof:who.proof},who.token)
  assert.equal(late.status,409)
  assert.deepEqual(await late.json(),{status:'expired'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_cloud_sessions WHERE event=?').get(id).n,0)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_registrations WHERE event=?').get(id).n,0)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'expired')
})

test('OS-19 fluxo único: código correto após expirar não concede acesso',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.73',mac='02:00:00:00:00:73'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa OS-19 expirado',phone:'91990000073',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get('55'+form.phone)
  assert.ok(real)
  f.tick(181)
  assert.ok(first.expiresAt<=f.clock())
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get('55'+form.phone),real)
  const late=await f.single(id+'/verify',{...form,code:real},token)
  assert.equal(late.status,200)
  assert.deepEqual(await late.json(),{status:'expired'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_cloud_sessions WHERE event=?').get(id).n,0)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_guests WHERE event=?').get(id).n,0)
  assert.equal(f.inbox.get('55'+form.phone),real)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'expired')
})

test('OS-20 registro: código errado após expirar não decrementa tentativas',async t=>{
  const f=fixture(t),id=crypto.randomUUID()
  f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'
  await f.create(id)
  await f.admin('controle',{id,action:'publish'})
  const who=await binding(f,id,74)
  const form={name:'Pessoa OS-20 expirado',phone:'91990000074',email:'os20-expired-1@example.invalid',terms:true}
  const first=await (await f.guest(id,'request',{...form,proof:who.proof},who.token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get(otpKey(form.phone))
  assert.ok(real)
  f.tick(181)
  assert.ok(first.expiresAt<=f.clock())
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  const wrong=real==='999999'?'000000':'999999'
  const late=await f.guest(id,'verify',{...form,code:wrong,proof:who.proof},who.token)
  assert.equal(late.status,409)
  assert.deepEqual(await late.json(),{status:'expired'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_cloud_sessions WHERE event=?').get(id).n,0)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_registrations WHERE event=?').get(id).n,0)
  assert.equal(f.inbox.get(otpKey(form.phone)),real)
  assert.equal((await (await f.guest(id,'state',{proof:who.proof},who.token)).json()).status,'expired')
})

test('OS-20 fluxo único: código errado após expirar não decrementa tentativas',async t=>{
  const f=fixture(t),id=crypto.randomUUID(),ip='10.88.80.74',mac='02:00:00:00:00:74'
  Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,EVENT_SINGLE_ENABLE:'true',EVENT_SINGLE_ENABLE_ZAPZAP:'true',
    EVENT_OPEN_ENABLE_ZAPZAP:'false'})
  assert.equal((await f.create(id)).status,201)
  assert.equal((await f.admin('controle',{id,action:'publish'})).status,200)
  const {token}=await (await f.single(id+'/session',{ip})).json()
  const {binding}=await (await f.native('claim')).json()
  assert.equal((await f.native('prepared',{...binding,mac})).status,200)
  assert.equal((await f.native('observed',{...binding,mac})).status,200)
  const form={name:'Pessoa OS-20 expirado',phone:'91990000074',terms:true,contact:false}
  const first=await (await f.single(id+'/request',form,token)).json()
  assert.equal(first.status,'verify')
  assert.equal(first.attempts,5)
  assert.ok(first.requestId)
  assert.ok(first.expiresAt)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  const real=f.inbox.get('55'+form.phone)
  assert.ok(real)
  f.tick(181)
  assert.ok(first.expiresAt<=f.clock())
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.inbox.get('55'+form.phone),real)
  const wrong=real==='999999'?'000000':'999999'
  const late=await f.single(id+'/verify',{...form,code:wrong},token)
  assert.equal(late.status,200)
  assert.deepEqual(await late.json(),{status:'expired'})
  assert.equal(f.sql.prepare('SELECT state FROM event_open_codes').get().state,'sent')
  assert.equal(f.sql.prepare('SELECT attempts FROM event_open_codes').get().attempts,5)
  assert.equal(f.sql.prepare('SELECT sends FROM event_open_codes').get().sends,1)
  assert.ok(!f.sql.prepare('SELECT access_id FROM event_open_codes').get().access_id)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_cloud_sessions WHERE event=?').get(id).n,0)
  assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM event_open_guests WHERE event=?').get(id).n,0)
  assert.equal(f.inbox.get('55'+form.phone),real)
  assert.equal((await (await f.single(id+'/state',{},token)).json()).status,'expired')
})
