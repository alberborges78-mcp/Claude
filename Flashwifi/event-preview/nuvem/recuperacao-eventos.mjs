import {sameVerify,validVerify,verifyBody,verifyHash,verifyId,verifyRpc,verifyValues} from '../../guest-verify-protocol.mjs'
import {singleBrowser,singlePath} from './fluxo-unico.mjs'

const reply=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}})
const receipt=(db,id)=>db.prepare('SELECT * FROM event_guest_verify_inbox WHERE id=?').bind(id)
const columns='id,mode,revision,kind,device,entity,payload_hash,event_device,receiver,outcome,execution'

export async function privateGuestFetch(request,env,guests){
  const url=new URL(request.url)
  if(!url.pathname.startsWith(verifyRpc))return singleBrowser(request,env,guests)
  try{
    const command=url.pathname.slice(verifyRpc.length)
    if(request.method!=='POST'||!env.EVENT_DEVICE_ID||
        env.FLASH_MODE_CONTROL!=='exclusive'||env.EVENT_SHARED_EDGE!=='true'){
      return reply({error:'operation_unavailable'},503)
    }
    const db=env.EVENT_DB,device=env.EVENT_DEVICE_ID
    const primary=db.withSession?.('first-primary')??db
    const {identity}=await primary.prepare('SELECT identity FROM event_guest_verify_receiver WHERE singleton=1').first()
    if(command==='identity'){
      const event=request.headers.get('X-Flash-Event')
      const challenge=request.headers.get('X-Flash-Code-Request')
      if(!verifyId.test(event??'')||!verifyId.test(challenge??''))return reply({error:'invalid_operation'},400)
      url.pathname=singlePath+event+'/state'
      const check=await singleBrowser(new Request(url,{method:'POST',headers:request.headers}),env,guests)
      if(check.status>=500)return check
      const result=await check.json()
      if(result.status!=='verify'||result.requestId!==challenge)return reply({error:'invalid_challenge'},403)
      return reply({receiver:identity,event_device:device})
    }
    const op=JSON.parse(request.headers.get('X-Flash-Verify'))
    if(!validVerify(op)||op.receiver!==identity||op.event_device!==device){
      return reply({error:'operation_unavailable'},503)
    }
    if(command==='read'||command==='seal'){
      let saved
      if(command==='seal'){
        const [,read]=await primary.batch([
          primary.prepare(`INSERT INTO event_guest_verify_inbox (${columns})
            VALUES (?,?,?,?,?,?,?,?,?,'canceled',NULL) ON CONFLICT(id) DO NOTHING`)
            .bind(...verifyValues(op)),
          receipt(primary,op.id)
        ])
        saved=read.results[0]
      }else saved=await receipt(primary,op.id).first()
      if(saved&&!sameVerify(saved,op))return reply({error:'operation_conflict'},409)
      return reply({receipt:saved?{...op,outcome:saved.outcome}:null})
    }
    if(command!=='apply'&&command!=='replay')return reply({error:'operation_unavailable'},404)
    const body=await verifyBody(request)
    if(body===null||await verifyHash(request,body)!==op.payload_hash)return reply({error:'operation_conflict'},409)
    if(command==='replay'){
      const saved=await receipt(primary,op.id).first()
      if(!sameVerify(saved,op)||saved.outcome!=='processed'){
        return reply({error:'operation_unavailable'},503)
      }
    }
    url.pathname=singlePath+op.entity+'/verify'
    return singleBrowser(new Request(url,{method:'POST',headers:request.headers,body}),
      env,guests,{op,replay:command==='replay'})
  }catch{return reply({error:'operation_unavailable'},503)}
}

export function verifyInbox(db,op){
  const execution=crypto.randomUUID()
  return {
    begin:db.prepare(`INSERT INTO event_guest_verify_inbox (${columns})
      SELECT ?,?,?,?,?,?,?,?,?,'processed',? WHERE NOT EXISTS (
        SELECT 1 FROM event_guest_verify_inbox WHERE device=? AND outcome='processed' AND revision>?
      ) ON CONFLICT(id) DO NOTHING`).bind(...verifyValues(op),execution,op.device,op.revision),
    guard:' AND EXISTS (SELECT 1 FROM event_guest_verify_inbox WHERE id=? AND execution=?)',
    args:[op.id,execution],
    read:receipt(db,op.id)
  }
}
