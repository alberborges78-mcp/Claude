import {receiverId,sameVerify,verifyBody,verifyHash,verifyId,verifyIdentity,verifyKind,verifyRpc} from './guest-verify-protocol.mjs'

export const guestVerifyEnabled=env=>env.FLASH_GUEST_VERIFY_RECOVERY==='v1'
const recoveryEnabled=env=>guestVerifyEnabled(env)||env.FLASH_GUEST_VERIFY_RECOVERY==='drain'
const seconds=()=>Math.floor(Date.now()/1000)
const open=op=>op.state==='started'||op.state==='uncertain'

async function receiver(env,command,op,headers=new Headers(),body){
  const outgoing=new Headers(headers)
  if(op)outgoing.set('X-Flash-Verify',JSON.stringify(verifyIdentity(op)))
  return env.EVENTS_GUEST.fetch(new Request('https://guest.invalid'+verifyRpc+command,{
    method:'POST',headers:outgoing,body,redirect:'manual'
  }))
}

async function resolve(env,op,command){
  const response=await receiver(env,command,op)
  if(!response.ok)throw Error('verify_receipt_unavailable')
  const {receipt}=await response.json()
  if(receipt===null&&command==='read')return
  if(!sameVerify(receipt,op)||!['processed','canceled'].includes(receipt.outcome)){
    throw Error('verify_receipt_mismatch')
  }
  await env.DB.prepare(`UPDATE flash_guest_verify_outbox SET state=?,finished_at=?
    WHERE id=? AND state IN ('started','uncertain')`)
    .bind(receipt.outcome==='processed'?'confirmed':'failed_terminal',seconds(),op.id).run()
}

export async function verifyWithRecovery(request,env,headers,entity,device){
  const origin=headers.get('Origin')
  const error=(code,status)=>Response.json({error:code},{status,headers:{
    'Cache-Control':'no-store',Vary:'Origin',...(origin?{'Access-Control-Allow-Origin':origin}:{})
  }})
  if(!recoveryEnabled(env)||!env.EVENTS_EDGE)return error('operation_unavailable',503)
  const id=request.headers.get('X-Operation-Id')
  if(!verifyId.test(id??'')||!headers.get('X-Event-Session')||headers.get('X-Event-Session').length>240){
    return error('invalid_operation',400)
  }
  const db=env.DB
  let op
  try{
    const body=await verifyBody(request)
    if(body===null)return error('invalid_operation',400)
    const hash=await verifyHash(request,body)
    const read=db.prepare('SELECT * FROM flash_guest_verify_outbox WHERE id=?').bind(id)
    op=await read.first()
    if(!op){
      if(!guestVerifyEnabled(env))return error('operation_not_admitted',409)
      let challenge
      try{challenge=JSON.parse(body)?.request_id}catch{return error('invalid_operation',400)}
      if(!verifyId.test(challenge??''))return error('invalid_operation',400)
      const preflight=new Headers(headers)
      preflight.set('X-Flash-Event',entity)
      preflight.set('X-Flash-Code-Request',challenge)
      const identity=await receiver(env,'identity',null,preflight)
      if(identity.status===403||identity.status===409)return error('operation_not_admitted',409)
      if(!identity.ok)throw Error('verify_receiver_unavailable')
      const {receiver:pin,event_device}=await identity.json()
      if(!receiverId.test(pin)||!/^[a-zA-Z0-9_-]{1,64}$/.test(event_device??'')){
        throw Error('verify_receiver_unavailable')
      }
      const [,saved]=await db.batch([
        db.prepare(`INSERT INTO flash_guest_verify_outbox
          (id,mode,revision,kind,device,entity,payload_hash,event_device,receiver,lease_until)
          SELECT ?,mode,revision,?,?,?,?,?,?,? FROM flash_mode WHERE id=1 AND mode='event'
          ON CONFLICT DO NOTHING`).bind(id,verifyKind,device,entity,hash,event_device,pin,seconds()+60),
        read
      ])
      op=saved.results[0]
    }
    if(!op)return error('operation_not_admitted',409)
    if(op.entity!==entity||op.device!==device||op.payload_hash!==hash)return error('operation_conflict',409)
    if(op.state==='failed_terminal')return error('operation_canceled',409)
    const response=await receiver(env,open(op)?'apply':'replay',op,headers,body)
    if(open(op)){
      if(response.status>=500)throw Error('verify_result_uncertain')
      await resolve(env,op,'seal')
    }
    return response
  }catch{
    if(op&&open(op)){
      try{
        await db.prepare("UPDATE flash_guest_verify_outbox SET state='uncertain' WHERE id=? AND state='started'")
          .bind(id).run()
      }catch{/* A durable started operation remains blocking. */}
    }
    return error('operation_uncertain',503)
  }
}

export async function reconcileGuestVerifications(env){
  if(!recoveryEnabled(env))return
  const now=seconds()
  const {results}=await env.DB.prepare(`SELECT * FROM flash_guest_verify_outbox
    WHERE state IN ('started','uncertain') ORDER BY lease_until,id LIMIT ?`).bind(25).all()
  for(const op of results){
    try{await resolve(env,op,op.lease_until<=now?'seal':'read')}
    catch{/* The receiver has not supplied a decision. Keep the lease. */}
  }
}
