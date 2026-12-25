import {equal,readBody,sign} from './portal-nuvem.mjs'

export const singlePath='/fluxo-evento/'
const devicePath='/device/events/single/'
const usernamePattern=/^link80-[a-f0-9]{32}$/
const ipPattern=/^10\.88\.80\.[2-9][0-9]$/
const macPattern=/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/
const keyPattern=/^[A-Za-z0-9_-]{32,128}$/
const portalPattern=/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/
export const singlePortalUrl=env=>portalPattern.test(env.EVENT_SINGLE_ORIGIN??'')?env.EVENT_SINGLE_ORIGIN+'/login':null
export const singleEnabled=env=>env.EVENT_SINGLE_ENABLE==='true'&&portalPattern.test(env.EVENT_SINGLE_ORIGIN??'')&&
  keyPattern.test(env.EVENT_PORTAL_HMAC??'')&&(env.EVENT_SHARED_EDGE==='true'||keyPattern.test(env.EVENT_DEVICE_KEY??''))&&
  (env.FLASH_DEVICE_ID_SOURCE!=='routerboard'||/^rb750r2-[A-Za-z0-9]{6,32}$/.test(env.EVENT_DEVICE_ID??''))
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const password=(env,username)=>sign(env.EVENT_PORTAL_HMAC,JSON.stringify(['single-hotspot-password',username]))

const currentWindow=`SELECT 1 FROM event_cloud_events e JOIN event_open_admissions a ON a.event=e.id
  WHERE e.id=b.event AND e.device=? AND a.epoch=b.epoch AND e.state='active'
  AND e.starts_at<=? AND e.ends_at>?`

export async function browserBinding(env,{id,sid,epoch,endsAt,now,ip}){
  const db=env.EVENT_DB
  if(ip!==undefined){
    if(!ipPattern.test(ip??''))return {status:'outside'}
    // At most one pending login per lease hint, and 16 outstanding accounts in this event.
    // The hint is used only for provisioning; the router independently verifies the tuple.
    await db.batch([
      db.prepare('DELETE FROM event_single_bindings WHERE expires_at<=?').bind(now),
      db.prepare(`INSERT INTO event_single_bindings AS b(event,sid,epoch,username,ip,requested_at,expires_at)
        SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM event_single_bindings
          WHERE event=? AND epoch=? AND ip=? AND confirmed_at IS NULL AND expires_at>?)
        AND (SELECT COUNT(*) FROM event_single_bindings WHERE event=? AND epoch=? AND confirmed_at IS NULL AND expires_at>?)<16
        ON CONFLICT(event,sid) DO UPDATE SET epoch=excluded.epoch,username=excluded.username,
          ip=excluded.ip,requested_at=excluded.requested_at,expires_at=excluded.expires_at,
          claim_until=0,prepared_mac=NULL,confirmed_at=NULL
        WHERE b.epoch<>excluded.epoch`)
        .bind(id,sid,epoch,'link80-'+crypto.randomUUID().replaceAll('-',''),ip,now,Math.min(endsAt,now+90),
          id,epoch,ip,now,id,epoch,now)
    ])
  }
  const row=await db.prepare(`SELECT username,ip,prepared_mac AS mac,confirmed_at,expires_at
    FROM event_single_bindings WHERE event=? AND sid=? AND epoch=? AND expires_at>?`).bind(id,sid,epoch,now).first()
  if(!row)return {status:ip===undefined?'rebind':'binding_busy'}
  if(row.confirmed_at!==null)return {status:'bound',ip:row.ip,mac:row.mac}
  if(row.mac)return {status:'login',username:row.username,password:await password(env,row.username)}
  return {status:'binding'}
}

export async function singleDevice(request,env,now=Math.floor(Date.now()/1000)){
  if(env.EVENT_SHARED_EDGE==='true')return json({error:'disabled'},404)
  if(request.method!=='POST')return json({error:'method'},405)
  if(!keyPattern.test(env.EVENT_DEVICE_KEY??'')||!equal(request.headers.get('Authorization'),'Bearer '+env.EVENT_DEVICE_KEY)){
    return json({error:'unauthorized'},401)
  }
  return processSingleDevice(request,env,now)
}

export async function processSingleDevice(request,env,now){
  const path=new URL(request.url).pathname
  if(request.method!=='POST')return json({error:'method'},405)
  if(!singleEnabled(env)||!env.EVENT_DB)return json({error:'disabled'},404)
  const db=env.EVENT_DB
  try{
    if(path===devicePath+'claim'){
      const job=await db.prepare(`UPDATE event_single_bindings AS b SET claim_until=?
        WHERE username=(SELECT b.username FROM event_single_bindings b
          WHERE b.prepared_mac IS NULL AND b.expires_at>? AND b.claim_until<=? AND EXISTS (${currentWindow})
          ORDER BY b.requested_at,b.username LIMIT 1)
        RETURNING username,ip,expires_at`).bind(now+12,now+20,now,env.EVENT_DEVICE_ID,now,now).first()
      return json({binding:job?{...job,password:await password(env,job.username)}:null})
    }
    if(path!==devicePath+'prepared'&&path!==devicePath+'observed')return json({error:'route'},404)
    const body=await readBody(request)
    if(!usernamePattern.test(body?.username??'')||!ipPattern.test(body?.ip??'')||!macPattern.test(body?.mac??'')){
      return json({error:'identity'},400)
    }
    const {username,ip,mac}=body
    const window=[username,ip,now,env.EVENT_DEVICE_ID,now,now]
    if(path===devicePath+'prepared'){
      const result=await db.prepare(`UPDATE event_single_bindings AS b SET prepared_mac=?
        WHERE username=? AND ip=? AND expires_at>? AND EXISTS (${currentWindow})
        AND claim_until>? AND confirmed_at IS NULL AND (prepared_mac IS NULL OR prepared_mac=?)
        RETURNING username`).bind(mac,...window,now,mac).first()
      return result?json({prepared:true}):json({error:'stale_binding'},409)
    }
    const result=await db.prepare(`UPDATE event_single_bindings AS b
      SET expires_at=CASE WHEN confirmed_at IS NULL THEN MIN(?,(SELECT ends_at FROM event_cloud_events WHERE id=b.event)) ELSE expires_at END,
      confirmed_at=COALESCE(confirmed_at,?)
      WHERE username=? AND ip=? AND expires_at>? AND EXISTS (${currentWindow}) AND prepared_mac=?
      RETURNING username`).bind(now+480,now,...window,mac).first()
    return result?json({observed:true}):json({error:'stale_binding'},409)
  }catch{return json({error:'unavailable'},503)}
}

export async function singleBrowser(request,env,guests,verification){
  const origin=request.headers.get('Origin')
  if(!portalPattern.test(origin??'')||origin!==env.EVENT_SINGLE_ORIGIN)return json({error:'unavailable'},404)
  const cors={'Access-Control-Allow-Origin':origin,Vary:'Origin','Cache-Control':'no-store'}
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,
    'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type,X-Event-Session,X-Operation-Id'}})
  if(request.method!=='POST')return json({error:'method'},405)
  const response=singleEnabled(env)?await guests.single(request,env,verification):
    new URL(request.url).pathname===singlePath+'atual'?json({status:'paid'}):json({error:'unavailable'},404)
  const result=new Response(response.body,response)
  for(const [key,value] of Object.entries(cors))result.headers.set(key,value)
  return result
}
