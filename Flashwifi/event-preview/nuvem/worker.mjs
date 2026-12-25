import {acknowledgeEventJob,claimEventJob,permitEventGrant,recoverEventJob,reconcileEventOrphan} from './fila.mjs'

const encoder=new TextEncoder()
const routes=new Set(['/device/events/claim','/device/events/ack','/device/events/recover','/device/events/permit'])
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})

async function authorized(request,key){
  const header=request.headers.get('authorization')||''
  if(typeof key!=='string'||key.length<32||header.length>512||!header.startsWith('Bearer '))return false
  const digests=await Promise.all([header.slice(7),key].map(value=>crypto.subtle.digest('SHA-256',encoder.encode(value))))
  const [provided,expected]=digests.map(buffer=>new Uint8Array(buffer))
  let diff=0
  for(let i=0;i<expected.length;i++)diff|=provided[i]^expected[i]
  return diff===0
}

async function readAck(request){
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return null
  const reader=request.body?.getReader()
  if(!reader)return null
  const decoder=new TextDecoder()
  let bytes=0,text=''
  try{
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      bytes+=value.length
      if(bytes>1024){await reader.cancel();return null}
      text+=decoder.decode(value,{stream:true})
    }
    const data=JSON.parse(text+decoder.decode())
    const validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value)
    if(!data||typeof data!=='object'||!validId(data.id)||!validId(data.claim)||!['applied','removed'].includes(data.result))return null
    return {id:data.id,claim:data.claim,result:data.result}
  }catch{return null}
  finally{reader.releaseLock()}
}

export async function readRecovery(request,permit=false,timeoutMs=1000){
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return null
  const reader=request.body?.getReader()
  if(!reader)return null
  const decoder=new TextDecoder()
  let bytes=0,text=''
  let timer
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs)})
  try{
    for(;;){
      const chunk=await Promise.race([reader.read(),timeout])
      if(!chunk){void reader.cancel().catch(()=>{});return null}
      const {done,value}=chunk
      if(done)break
      bytes+=value.length
      if(bytes>512){void reader.cancel().catch(()=>{});return null}
      text+=decoder.decode(value,{stream:true})
    }
    const data=JSON.parse(text+decoder.decode())
    const validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value)
    if(!permit&&data?.orphan===true){
      const {id,mac,ip,expires_at}=data
      if(!validId(id)||typeof mac!=='string'||!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)||
        typeof ip!=='string'||!/^10\.88\.80\.[2-9]\d$/.test(ip)||!Number.isSafeInteger(expires_at))return null
      return {orphan:true,id,mac,ip,expires_at}
    }
    if(!data||typeof data!=='object'||!validId(data.id)||!validId(data.claim)||(permit&&!validId(data.nonce)))return null
    return permit?{id:data.id,claim:data.claim,nonce:data.nonce}:{id:data.id,claim:data.claim}
  }catch{return null}
  finally{clearTimeout(timer);reader.releaseLock()}
}

export function eventDeviceApi(clock=()=>Math.floor(Date.now()/1000)){
  return {async fetch(request,env){
    const path=new URL(request.url).pathname
    if(!routes.has(path))return json({error:'not_found'},404)
    if(request.method!=='POST')return json({error:'method_not_allowed'},405)
    if(!env.EVENT_DB||typeof env.EVENT_DEVICE_ID!=='string'||!env.EVENT_DEVICE_ID)return json({error:'unavailable'},503)
    if(env.EVENT_SHARED_EDGE==='true')return json({error:'disabled'},404)
    if(!await authorized(request,env.EVENT_DEVICE_KEY))return json({error:'unauthorized'},401)
    return processEventJob(request,env,clock())
  }}
}

// Internal handler, invoked only by the authenticated legacy API or private edge binding.
export async function processEventJob(request,env,now){
    const url=new URL(request.url)
    const path=url.pathname
    if(!routes.has(path)||request.method!=='POST')return json({error:'not_found'},404)
    try{
      if(path==='/device/events/claim')return json({job:await claimEventJob(env.EVENT_DB,env.EVENT_DEVICE_ID,now,url.searchParams.get('maintenance')==='1',url.searchParams.get('replay')==='1')})
      if(path==='/device/events/permit'){
        const data=await readRecovery(request,true)
        if(!data)return json({error:'invalid_permit'},400)
        const permit=await permitEventGrant(env.EVENT_DB,env.EVENT_DEVICE_ID,data,now)
        return permit?json({permit}):json({error:'stale_claim'},409)
      }
      if(path==='/device/events/recover'){
        const data=await readRecovery(request)
        if(!data)return json({error:'invalid_recovery'},400)
        if(data.orphan)return json({session:await reconcileEventOrphan(env.EVENT_DB,env.EVENT_DEVICE_ID,data,now)})
        return json({job:await recoverEventJob(env.EVENT_DB,env.EVENT_DEVICE_ID,data,now)})
      }
      const data=await readAck(request)
      if(!data)return json({error:'invalid_ack'},400)
      const session=await acknowledgeEventJob(env.EVENT_DB,env.EVENT_DEVICE_ID,data,now,url.searchParams.get('strict')==='1')
      return session?json({session}):json({error:'stale_claim'},409)
    }catch{return json({error:'unavailable'},503)}
}

export default eventDeviceApi()
