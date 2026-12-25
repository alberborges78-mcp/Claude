import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {adminEventsPath,eventAdministration} from './admin-eventos.mjs'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')

test('cadastro comercial e documentos preservam valores, histórico e saldo concorrente',async t=>{
  const sqlite=new DatabaseSync(':memory:')
  t.after(()=>sqlite.close())
  sqlite.exec(read('./admin-eventos.sql'))
  sqlite.exec(read('./contrato-revisado.sql'))
  const db={
    prepare(sql){
      return {bind:(...args)=>({
        run:()=>({meta:sqlite.prepare(sql).run(...args)}),
        first:()=>sqlite.prepare(sql).get(...args)
      }),all:()=>sqlite.prepare(sql).all()}
    },
    batch:queries=>queries.map(query=>({results:query.all()}))
  }
  const setup=()=>eventAdministration({template:read('./admin-eventos.html')})
  let handle=setup()
  const origin='https://painel.invalid'
  const call=(path,body,from=origin)=>handle(new Request(origin+adminEventsPath+path,body===undefined?{}:{
    method:'POST',body:JSON.stringify(body),
    headers:{'Content-Type':'application/json',Origin:from,'Sec-Fetch-Site':'same-origin'}
  }),db)
  const paid={id:crypto.randomUUID(),free:false,price:'1.200,00',method:'Pix',name:'Evento São João',
    client:'João / Teste',place:'Salão',starts:'2026-12-20T19:00',ends:'2026-12-21T02:00'}
  const free={...paid,id:crypto.randomUUID(),name:'Cortesia',free:true}
  const receipt={id:crypto.randomUUID(),amount:'450,00',method:'Pix'}
  const receiptPath=paid.id+'/recibo'
  assert.equal((await call('dados',paid,'https://outra.invalid')).status,403)
  assert.equal((await call('dados',{...paid,ends:paid.starts})).status,400)
  assert.equal((await call('dados',{...paid,starts:'2026-02-30T10:00'})).status,400)
  assert.equal((await call('dados',paid)).status,201)
  assert.equal((await call('dados',paid)).status,200)
  assert.equal((await call('dados',{...paid,price:'500'})).status,409)
  assert.equal((await call('dados',free)).status,201)
  assert.equal((await call(free.id+'/recibo',receipt)).status,409)
  assert.equal((await call(receiptPath,receipt)).status,201)
  assert.equal((await call(receiptPath,receipt)).status,200)
  const competing=await Promise.all([call(receiptPath,{...receipt,id:crypto.randomUUID(),amount:'500'}),
    call(receiptPath,{...receipt,id:crypto.randomUUID(),amount:'500'})])
  assert.deepEqual(competing.map(response=>response.status).sort(),[201,409])
  const contract=free.id+'/contrato'
  assert.equal((await call(contract)).status,404)
  sqlite.prepare('INSERT INTO event_admin_contracts VALUES (?,?)').run(free.id,'2026-12-13')
  const legacy=Buffer.from(await (await call(contract)).arrayBuffer())
  const details={provider:'Prestadora fictícia',providerDoc:'00.000.000/0000-00',providerAddress:'Rua de teste',
    providerRep:'Representante de teste',clientDoc:'000.000.000-00',clientAddress:'Praia de teste',
    setup:'2026-12-20T18:00',remove:'2026-12-21T03:00',equipment:'Antena Starlink • 1 un. • contratada'}
  assert.equal((await call(contract,{})).status,400)
  assert.equal((await call(contract,{...details,setup:paid.ends})).status,400)
  assert.equal((await call(contract,details)).status,201)
  assert.equal((await call(contract,details)).status,200)
  assert.equal((await call(contract,{...details,provider:'Outra prestadora'})).status,409)
  assert.deepEqual(Buffer.from(await (await call(contract+'?versao=anterior')).arrayBuffer()),legacy)
  const paidContract=paid.id+'/contrato'
  assert.equal((await call(paidContract,{...details,due:'2027-02-29'})).status,400)
  assert.equal((await call(paidContract,{...details,due:'2027-02-28'})).status,201)
  const paidSnapshot=Buffer.from(await (await call(paidContract)).arrayBuffer())
  handle=setup()
  const data=await (await call('dados')).json()
  const priced=data.events.find(event=>event.id===paid.id)
  assert.equal(priced.received,95000)
  assert.equal(priced.total-priced.received,25000)
  assert.equal(data.events.find(event=>event.id===free.id).total,0)
  const contractPDF=await call(contract)
  assert.match(contractPDF.headers.get('Content-Disposition'),/CONTRATO-Jo%C3%A3o%20%20Teste\.pdf/)
  const contents=Buffer.from(await contractPDF.arrayBuffer()).toString('latin1')
  for(const text of ['Cortesia','Prestadora fictícia','Antena Starlink','12. Clima.','15. Velocidade.','31. Assinaturas','Testemunha 2']){
    assert.ok(contents.includes(text),text)
  }
  assert.match(contents,/^%PDF-[\s\S]*\/Count [2-9][\s\S]*%%EOF$/)
  const receiptPDF=await call(receiptPath+'/'+receipt.id)
  assert.match(receiptPDF.headers.get('Content-Disposition'),/RECIBO-Evento%20S%C3%A3o%20Jo%C3%A3o\.pdf/)
  assert.match(Buffer.from(await receiptPDF.arrayBuffer()).toString('latin1'),/^%PDF-[\s\S]*750,00[\s\S]*%%EOF$/)
  assert.equal((await call(receiptPath,{...receipt,id:crypto.randomUUID(),amount:'250'})).status,201)
  assert.deepEqual(Buffer.from(await (await call(paidContract)).arrayBuffer()),paidSnapshot)
})


test('handler administrativo encaminha listagem e exclusão à API de mídias',async()=>{
 const eventId=crypto.randomUUID(),assetId=crypto.randomUUID(),key='events/'+eventId+'/'+assetId;
 let enabled=true;const deleted=[];
 const db={prepare(sql){return {bind:(...args)=>({
  first:async()=>sql.includes('event_admin_records')?{id:eventId}:sql.includes('SELECT object_key')&&enabled?{object_key:key}:null,
  all:async()=>({results:enabled?[{asset_id:assetId,mime_type:'image/png',size_bytes:100,width:960,height:320,position:0,etag:'e',created_at:'now'}]:[]}),
  run:async()=>{if(sql.startsWith('UPDATE')||sql.startsWith('DELETE'))enabled=false;return {meta:{changes:1}}}
 })}}};
 const bucket={async delete(k){deleted.push(k)}};
 const handle=eventAdministration({template:read('./admin-eventos.html')});
 const url='https://painel.invalid'+adminEventsPath+eventId+'/midias';
 const env={EVENT_DB:db,EVENT_MEDIA:bucket};
 const list=await handle(new Request(url),env);assert.equal(list.status,200);assert.equal((await list.json()).assets.length,1);
 const remove=await handle(new Request(url+'/'+assetId+'/excluir',{method:'POST',headers:{Origin:'https://painel.invalid','Sec-Fetch-Site':'same-origin'}}),env);
 assert.equal(remove.status,200);assert.deepEqual(await remove.json(),{deleted:true});assert.deepEqual(deleted,[key]);
});
