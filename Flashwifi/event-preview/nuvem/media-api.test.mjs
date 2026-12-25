import test from 'node:test';
import assert from 'node:assert/strict';
import {eventMediaApi} from './media-api.mjs';

const event='11111111-1111-4111-8111-111111111111';
test('bloqueia evento inválido antes de consultar armazenamento',async()=>{
 const api=eventMediaApi();
 const r=await api.admin(new Request('https://hml/admin/events/x/midias'),{},{});
 assert.equal(r.status,404);
});
test('rota pública exige GET e UUIDs válidos',async()=>{
 const api=eventMediaApi();
 const r=await api.public(new Request('https://hml/media',{method:'POST'}),{},event,'bad');
 assert.equal(r.status,404);
});
test('API falha fechada sem bindings R2 e D1',async()=>{
 const api=eventMediaApi();
 const r=await api.admin(new Request('https://hml/admin/events/'+event+'/midias'),{},event);
 assert.equal(r.status,503);
});

test('upload rejeita Content-Length acima do limite antes de ler multipart',async()=>{
 const api=eventMediaApi();
 const db={prepare(){throw new Error('nao deveria consultar D1')}};
 const media={put(){throw new Error('nao deveria gravar R2')}};
 const req=new Request('https://hml/admin/events/'+event+'/midias',{method:'POST',headers:{'Content-Type':'multipart/form-data; boundary=x','Content-Length':String(200*1024)},body:'--x--\r\n'});
 const r=await api.admin(req,{EVENT_DB:db,EVENT_MEDIA:media},event);
 assert.equal(r.status,413);
 assert.equal((await r.json()).error,'upload_too_large');
});

function mediaEnv({eventExists=true,assetExists=true,failUpdate=false,failDeleteRow=false,failR2=false}={}){
 const state={enabled:true,deleted:[],calls:[]};
 const db={prepare(sql){return {bind:(...args)=>({
  first:async()=>{state.calls.push(['first',sql,args]);if(sql.includes('event_admin_records'))return eventExists?{id:event}:null;if(sql.includes('SELECT object_key'))return assetExists?{object_key:'events/'+event+'/asset'}:null;return null},
  all:async()=>({results:state.enabled?[{asset_id:'asset',mime_type:'image/png',size_bytes:100,width:960,height:320,position:0,etag:'e',created_at:'now'}]:[]}),
  run:async()=>{state.calls.push(['run',sql,args]);if(sql.startsWith('UPDATE')&&failUpdate)throw Error('D1 update failure');if(sql.startsWith('DELETE')&&failDeleteRow)throw Error('D1 delete failure');if(sql.startsWith('UPDATE')||sql.startsWith('DELETE'))state.enabled=false;return {meta:{changes:1}}}
 })}}};
 const bucket={async delete(key){state.deleted.push(key);if(failR2)throw Error('R2 delete failure')}};
 return {env:{EVENT_DB:db,EVENT_MEDIA:bucket},state};
}

test('lista mídias habilitadas do evento',async()=>{
 const api=eventMediaApi(),{env}=mediaEnv();
 const r=await api.admin(new Request('https://hml/admin/events/'+event+'/midias'),env,event);
 assert.equal(r.status,200);assert.equal((await r.json()).assets.length,1);
});

test('exclusão marca mídia desabilitada e remove objeto e metadado',async()=>{
 const api=eventMediaApi(),{env,state}=mediaEnv();
 const r=await api.admin(new Request('https://hml/admin/events/'+event+'/midias/11111111-1111-4111-8111-111111111112/excluir',{method:'POST'}),env,event);
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{deleted:true});assert.equal(state.deleted.length,1);
});

test('falha ao desabilitar no D1 não remove objeto R2',async()=>{
 const api=eventMediaApi(),{env,state}=mediaEnv({failUpdate:true});
 const r=await api.admin(new Request('https://hml/admin/events/'+event+'/midias/11111111-1111-4111-8111-111111111112/excluir',{method:'POST'}),env,event);
 assert.equal(r.status,503);assert.equal(state.deleted.length,0);
});

test('falha no R2 mantém metadado desabilitado para repetição segura',async()=>{
 const api=eventMediaApi(),{env,state}=mediaEnv({failR2:true});
 const r=await api.admin(new Request('https://hml/admin/events/'+event+'/midias/11111111-1111-4111-8111-111111111112/excluir',{method:'POST'}),env,event);
 assert.equal(r.status,503);assert.equal(state.enabled,false);assert.equal(state.deleted.length,1);
});

test('falha ao remover metadado após R2 permite repetição idempotente',async()=>{
 const api=eventMediaApi(),{env,state}=mediaEnv({failDeleteRow:true});
 const r=await api.admin(new Request('https://hml/admin/events/'+event+'/midias/11111111-1111-4111-8111-111111111112/excluir',{method:'POST'}),env,event);
 assert.equal(r.status,503);assert.equal(state.deleted.length,1);assert.equal(state.enabled,false);
});

test('reconcilia órfão R2 sem metadado e preserva objeto com metadado ativo',async()=>{
 const api=eventMediaApi(),deleted=[],orphans=[{object_key:'events/'+event+'/orphan',event_id:event},{object_key:'events/'+event+'/live',event_id:event}];
 const env={EVENT_MEDIA:{async delete(key){deleted.push(key)}},EVENT_DB:{prepare(sql){return {bind:(...args)=>({
  all:async()=>({results:orphans.slice()}),
  first:async()=>sql.includes('SELECT asset_id FROM event_portal_assets')&&args[0].endsWith('/live')?{asset_id:'live-id'}:null,
  run:async()=>{const i=orphans.findIndex(row=>row.object_key===args[0]);if(i>=0)orphans.splice(i,1);return {meta:{changes:1}}}
 })}}}};
 const result=await api.reconcile(env,{limit:10});
 assert.deepEqual(result,{ok:true,processed:2,failures:0,remaining:0});
 assert.deepEqual(deleted,['events/'+event+'/orphan']);
});

test('reconciliador mantém journal quando exclusão R2 falha',async()=>{
 const api=eventMediaApi(),orphans=[{object_key:'events/'+event+'/orphan',event_id:event}];
 const env={EVENT_MEDIA:{async delete(){throw Error('R2 offline')}},EVENT_DB:{prepare(sql){return {bind:()=>({
  all:async()=>({results:orphans.slice()}),first:async()=>null,run:async()=>{orphans.splice(0,1);return {meta:{changes:1}}}
 })}}}};
 const result=await api.reconcile(env,{limit:10});
 assert.equal(result.ok,false);assert.equal(result.failures,1);assert.equal(orphans.length,1);
});

function png960x320(){const b=new Uint8Array(24);b.set([137,80,78,71,13,10,26,10],0);b.set([0,0,0,13,73,72,68,82],8);b.set([0,0,3,192,0,0,1,64],16);return b}

test('upload cria journal antes do R2 e confirma metadado sem órfão',async()=>{
 const api=eventMediaApi(),journal=new Map(),assets=new Map(),puts=[];
 const env={EVENT_MEDIA:{async put(key){puts.push(key);return {httpEtag:'etag'}},async delete(key){puts.push('DELETE '+key)}},EVENT_DB:{prepare(sql){return {bind:(...a)=>({
  first:async()=>sql.includes('event_admin_records')?{id:event}:sql.includes('position')?null:null,
  run:async()=>{if(sql.includes('event_portal_asset_orphans')){if(sql.startsWith('INSERT'))journal.set(a[0],{object_key:a[0],event_id:a[1]});else journal.delete(a[0])}if(sql.includes('event_portal_assets')&&sql.startsWith('INSERT'))assets.set(a[2],{asset_id:a[0]});return {meta:{changes:1}}}
 })}}}};
 const form=new FormData();form.set('position','0');form.set('file',new Blob([png960x320()],{type:'image/png'}),'slide.png');
 const r=await api.admin(new Request('https://hml/admin/events/'+event+'/midias',{method:'POST',body:form}),env,event);
 assert.equal(r.status,201);assert.equal(journal.size,0);assert.equal(assets.size,1);assert.equal(puts.length,1);
});

test('falha de insert D1 mantém journal para reconciliar objeto R2',async()=>{
 const api=eventMediaApi(),journal=new Map(),deleted=[];
 const env={EVENT_MEDIA:{async put(key){return {httpEtag:'etag'}},async delete(key){deleted.push(key)}},EVENT_DB:{prepare(sql){return {bind:(...a)=>({
  first:async()=>sql.includes('event_admin_records')?{id:event}:null,
  all:async()=>({results:[...journal.values()]}),
  run:async()=>{if(sql.includes('event_portal_asset_orphans')){if(sql.startsWith('INSERT'))journal.set(a[0],{object_key:a[0],event_id:a[1]});else journal.delete(a[0])}if(sql.includes('event_portal_assets')&&sql.startsWith('INSERT'))throw Error('D1 insert fail');return {meta:{changes:1}}}
 })}}}};
 const form=new FormData();form.set('position','0');form.set('file',new Blob([png960x320()],{type:'image/png'}),'slide.png');
 const r=await api.admin(new Request('https://hml/admin/events/'+event+'/midias',{method:'POST',body:form}),env,event);
 assert.equal(r.status,503);assert.equal(journal.size,1);
 const reconciled=await api.reconcile(env,{limit:10});assert.equal(reconciled.processed,1);assert.equal(journal.size,0);assert.equal(deleted.length,1);
});
