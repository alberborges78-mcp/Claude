// One coordinator on the paid HML DB. No device or browser chooses the mode.
export const usesModeControl = env => env.FLASH_MODE_CONTROL === 'exclusive' || Boolean(env.EVENTS_EDGE)

export async function currentMode(env){
  const row=await env.DB.prepare('SELECT mode,revision,busy FROM flash_mode WHERE id=?').bind(1).first()
  if(!row)throw Error('mode_unavailable')
  return row
}

// Serialize the start of cross-service operations against transitions. Do not
// automatically release an uncertain reservation after a process crash.
export async function admitted(env,mode,run,deny){
  const row=await env.DB.prepare('UPDATE flash_mode SET busy=busy+1 WHERE id=1 AND mode=? RETURNING revision')
    .bind(mode).first()
  if(!row)return deny()
  try{return await run()}
  finally{
    await env.DB.prepare('UPDATE flash_mode SET busy=busy-1 WHERE id=1 AND revision=? AND busy>0')
      .bind(row.revision).run()
  }
}

export async function modeAdmin(request,env,url,json,actor,device){
  const headers={'Cache-Control':'no-store'}
  if(request.method==='GET')return json(await currentMode(env),200,headers)
  if(request.method!=='POST')return json({error:'origin_not_allowed'},403,headers)
  const allowed=request.headers.get('Origin')===url.origin&&request.headers.get('Sec-Fetch-Site')==='same-origin'
  const data=allowed?await request.json().catch(()=>null):null
  const target=['paid','event'].includes(data?.mode)?data.mode:null
  const revision=Number.isSafeInteger(data?.revision)?data.revision:null
  const id=crypto.randomUUID()
  const {DB:db}=env
  try{
    await db.prepare(`INSERT INTO flash_mode_audit (id,actor,requested_mode,requested_revision)
      VALUES (?,?,?,?)`).bind(id,actor,target,revision).run()
  }catch{
    return json({error:'mode_unavailable'},503,headers)
  }

  const finish=(result)=>db.prepare(`UPDATE flash_mode_audit SET
    finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'), result=?
    WHERE id=? AND result='started'`).bind(result,id).run()
  const reject=async(error,status=409)=>{
    await finish(error)
    return json({error},status,headers)
  }
  try{
    const state=await currentMode(env)
    await db.prepare(`UPDATE flash_mode_audit SET previous_mode=?,previous_revision=? WHERE id=?`)
      .bind(state.mode,state.revision,id).run()
    if(!allowed)return await reject('origin_not_allowed',403)
    if(!target||revision===null)return await reject('invalid_mode',400)
    if(revision!==state.revision)return await reject('stale_revision')
    if(state.mode===target){
      await finish('unchanged')
      return json(state,200,headers)
    }
    if(state.busy)return await reject('in_flight')
    const draining=state.mode.startsWith('drain-')
    const previous=state.mode.replace('drain-','')
    if(!env.EVENTS_EDGE&&!(draining&&target===previous))return await reject('event_unavailable',503)
    const next=draining?target:'drain-'+previous
    const enteringPaidDrain=next==='drain-paid'
    const completing=draining&&target!==previous
    const leavingPaid=state.mode==='drain-paid'&&target==='event'
    const paidInFlight="SELECT 1 FROM device_queue WHERE device_id=? AND status='claimed'"
    const manualInFlight="SELECT 1 FROM manual_access WHERE device=? AND status IN ('granting','revoking')"
    if(leavingPaid){
      const held=await db.prepare(`SELECT EXISTS(${paidInFlight}) AS paid,
        EXISTS(${manualInFlight}) AS manual`).bind(device,device).first()
      if(held.paid)return await reject('paid_ack_pending')
      if(held.manual)return await reject('manual_access_open')
    }
    if(enteringPaidDrain||completing){
      const checkBench=(enteringPaidDrain||leavingPaid)&&env.FLASH_DEVICE_ID_SOURCE==='routerboard'
      const recovery=env.FLASH_EVENT_RECOVERY_TOKEN
      if(checkBench&&(!/^rb750r2-[A-Za-z0-9]{6,32}$/.test(env.EVENT_DEVICE_ID??'')||
          !/^[A-Za-z0-9_-]{32,128}$/.test(recovery??'')||!env.FLASH_DEVICE_TOKEN||
          [env.FLASH_DEVICE_TOKEN,...(env.FLASH_DEVICE_TOKEN_PREVIOUS??'').split(',').map(token=>token.trim())].includes(recovery)||
          env.FLASH_GUEST_VERIFY_RECOVERY!=='v1'))return await reject('event_unavailable',503)
      let check
      try{
        const res=await env.EVENTS_EDGE.fetch(new Request('https://edge.invalid/readiness',checkBench?{
          headers:{'X-Flash-Router-ID':env.EVENT_DEVICE_ID,'X-Flash-Portal-Origin':env.EVENT_SINGLE_ORIGIN??''}
        }:{}))
        if(res.ok)check=await res.json()
      }catch{/* Record the fixed failure code below. */}
      if(typeof check?.ready!=='boolean')return await reject('event_unavailable',503)
      if(completing&&!check.ready)return await reject('event_sessions_open')
    }

    // D1 runs this batch atomically. changes() refers to the preceding UPDATE.
    const [,,read]=await db.batch([
      db.prepare(`UPDATE flash_mode SET mode=?,revision=revision+1
        WHERE id=1 AND mode=? AND revision=? AND busy=0
        AND EXISTS (SELECT 1 FROM flash_mode_audit WHERE id=? AND result='started')
        ${leavingPaid?`AND NOT EXISTS (${paidInFlight}) AND NOT EXISTS (${manualInFlight})`:''}`)
        .bind(next,state.mode,revision,id,...(leavingPaid?[device,device]:[])),
      db.prepare(`UPDATE flash_mode_audit SET finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
        result=CASE changes() WHEN 1 THEN 'applied' ELSE 'stale_or_busy' END,
        new_mode=CASE changes() WHEN 1 THEN ? END,
        new_revision=CASE changes() WHEN 1 THEN ? END
        WHERE id=? AND result='started'`).bind(next,revision+1,id),
      db.prepare(`SELECT new_mode AS mode,new_revision AS revision,0 AS busy FROM flash_mode_audit
        WHERE id=? AND result='applied'`).bind(id)
    ])
    const updated=read.results[0]
    return updated?json(updated,200,headers):json({error:'stale_or_busy'},409,headers)
  }catch{
    // If D1 is unavailable, the initial attempt remains for operator review.
    try{await finish('storage_error')}catch{/* The recorded attempt stays open. */}
    return json({error:'mode_unavailable'},503,headers)
  }
}
