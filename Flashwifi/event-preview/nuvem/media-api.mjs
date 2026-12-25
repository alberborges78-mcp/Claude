import {inspectImageBytes,makeAssetObjectKey,publicAssetHeaders} from './portal-assets.mjs';

const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const MAX=153600;
const MAX_MULTIPART=180*1024;

async function boundedRequest(request){
  const declared=Number(request.headers.get('content-length'));
  if(Number.isFinite(declared)&&declared>MAX_MULTIPART)throw Error('upload_too_large');
  if(!request.body)return request;
  const reader=request.body.getReader(),chunks=[];let total=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_MULTIPART){await reader.cancel();throw Error('upload_too_large');}chunks.push(value);}}
  finally{reader.releaseLock();}
  return new Request(request.url,{method:request.method,headers:request.headers,body:new Blob(chunks)});
}

async function readUpload(request){
  const type=request.headers.get('content-type')||'';
  if(!type.toLowerCase().startsWith('multipart/form-data;'))return null;
  let form;
  try{form=await request.formData()}catch{return null}
  const file=form.get('file'),position=Number(form.get('position'));
  if(!(file instanceof File)||!Number.isInteger(position)||position<0||position>2||file.size<1||file.size>MAX)return null;
  return {file,position};
}

export function eventMediaApi(){
 return {
  async admin(request,env,eventId){
   if(!uuid.test(eventId||''))return json({error:'event_not_found'},404);
   if(!env.EVENT_DB||!env.EVENT_MEDIA)return json({error:'media_unavailable'},503);
   const url=new URL(request.url);
   let boundedUpload=null;
   if(request.method==='POST'&&url.pathname.endsWith('/midias')){try{boundedUpload=await boundedRequest(request)}catch{return json({error:'upload_too_large'},413)}}
   const event=await env.EVENT_DB.prepare('SELECT id FROM event_admin_records WHERE id=?').bind(eventId).first();
   if(!event)return json({error:'event_not_found'},404);
   if(request.method==='GET'&&url.pathname.endsWith('/midias')){
    const rows=await env.EVENT_DB.prepare('SELECT asset_id,mime_type,size_bytes,width,height,position,etag,created_at FROM event_portal_assets WHERE event_id=? AND enabled=1 ORDER BY position').bind(eventId).all();
    return json({assets:rows.results||[]});
   }
   if(request.method==='POST'&&url.pathname.endsWith('/midias')){
    const upload=await readUpload(boundedUpload);
    if(!upload)return json({error:'invalid_upload'},400);
    let metadata;
    try{metadata=inspectImageBytes(new Uint8Array(await upload.file.arrayBuffer()));}
    catch(error){return json({error:error.message},400);}
    const assetId=crypto.randomUUID(),objectKey=makeAssetObjectKey(eventId,assetId),now=new Date().toISOString();
    const occupied=await env.EVENT_DB.prepare('SELECT asset_id FROM event_portal_assets WHERE event_id=? AND position=? AND enabled=1').bind(eventId,upload.position).first();
    if(occupied)return json({error:'position_occupied'},409);
    try{
      await env.EVENT_DB.prepare('INSERT INTO event_portal_asset_orphans(object_key,event_id,created_at) VALUES(?,?,?)').bind(objectKey,eventId,now).run();
    }catch{return json({error:'media_journal_failed'},503)}
    try{
      const object=await env.EVENT_MEDIA.put(objectKey,upload.file.stream(),{httpMetadata:{contentType:metadata.mimeType,cacheControl:'public, max-age=31536000, immutable'},customMetadata:{eventId,assetId}});
      await env.EVENT_DB.prepare('INSERT INTO event_portal_assets(asset_id,event_id,object_key,mime_type,size_bytes,width,height,position,enabled,etag,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?,?)')
       .bind(assetId,eventId,objectKey,metadata.mimeType,metadata.sizeBytes,metadata.width,metadata.height,upload.position,object?.httpEtag||null,now,now).run();
      await env.EVENT_DB.prepare('DELETE FROM event_portal_asset_orphans WHERE object_key=?').bind(objectKey).run();
      return json({asset:{assetId,mimeType:metadata.mimeType,sizeBytes:metadata.sizeBytes,width:metadata.width,height:metadata.height,position:upload.position}},201);
    }catch{return json({error:'media_save_incomplete',retryable:true},503)}
   }
   const match=url.pathname.match(/\/midias\/([a-f0-9-]{36})\/excluir$/i);
   if(request.method==='POST'&&match){
    const asset=await env.EVENT_DB.prepare('SELECT object_key FROM event_portal_assets WHERE event_id=? AND asset_id=?').bind(eventId,match[1]).first();
    if(!asset)return json({error:'asset_not_found'},404);
    try{
      await env.EVENT_DB.prepare('UPDATE event_portal_assets SET enabled=0,updated_at=? WHERE event_id=? AND asset_id=?').bind(new Date().toISOString(),eventId,match[1]).run();
      await env.EVENT_MEDIA.delete(asset.object_key);
      await env.EVENT_DB.prepare('DELETE FROM event_portal_assets WHERE event_id=? AND asset_id=?').bind(eventId,match[1]).run();
      return json({deleted:true});
    }catch{return json({error:'media_delete_incomplete',retryable:true},503);}
   }
   return json({error:'not_found'},404);
  },

  async reconcile(env,{limit=50}={}){
   if(!env.EVENT_DB||!env.EVENT_MEDIA)return {ok:false,error:'media_unavailable',processed:0,remaining:null};
   const bounded=Math.max(1,Math.min(100,Number.isInteger(limit)?limit:50));
   const rows=await env.EVENT_DB.prepare('SELECT object_key,event_id FROM event_portal_asset_orphans ORDER BY created_at LIMIT ?').bind(bounded).all();
   let processed=0,failures=0;
   for(const row of rows.results||[]){
    try{
     const live=await env.EVENT_DB.prepare('SELECT asset_id FROM event_portal_assets WHERE object_key=?').bind(row.object_key).first();
     if(!live)await env.EVENT_MEDIA.delete(row.object_key);
     await env.EVENT_DB.prepare('DELETE FROM event_portal_asset_orphans WHERE object_key=?').bind(row.object_key).run();
     processed++;
    }catch{failures++;}
   }
   return {ok:failures===0,processed,failures,remaining:(rows.results||[]).length-processed};
  },
  async public(request,env,eventId,assetId){
   if(request.method!=='GET'||!uuid.test(eventId||'')||!uuid.test(assetId||''))return new Response(null,{status:404});
   if(!env.EVENT_DB||!env.EVENT_MEDIA)return new Response(null,{status:503});
   const row=await env.EVENT_DB.prepare('SELECT object_key,mime_type,etag FROM event_portal_assets WHERE event_id=? AND asset_id=? AND enabled=1').bind(eventId,assetId).first();
   if(!row)return new Response(null,{status:404});
   const object=await env.EVENT_MEDIA.get(row.object_key);
   if(!object)return new Response(null,{status:404});
   const headers=publicAssetHeaders({mimeType:row.mime_type,etag:row.etag||object.httpEtag});
   if(request.headers.get('if-none-match')&&request.headers.get('if-none-match')===headers.get('ETag'))return new Response(null,{status:304,headers});
   headers.set('Content-Length',String(object.size));
   return new Response(object.body,{headers});
  }
 };
}
