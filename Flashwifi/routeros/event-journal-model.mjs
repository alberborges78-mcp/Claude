const identity=job=>({id:job.id,event:job.event,mac:job.mac,ip:job.ip,expiresAt:job.expiresAt})
const crash=(requested,point)=>{if(requested===point)throw Object.assign(new Error('simulated_power_loss'),{point})}
const exact=(record,job)=>record&&record.id===job.id&&record.event===job.event&&record.mac===job.mac&&
  record.ip===job.ip&&record.expiresAt===job.expiresAt

export function createJournalRouter(){
  return {journal:new Map(),users:new Map(),active:new Set(),acks:[],counterResets:0}
}
export function rebootJournalRouter(router){
  router.active.clear()
  return router
}
export function guardJournalRouter(router,{now,boot=false,synchronized=true}){
  for(const [id,user] of router.users){
    const record=router.journal.get(id)
    if(boot||!synchronized||!exact(record,user)||record.corrupt||
       ['revoking','revoked'].includes(record.phase)||record.expiresAt<=now+3){
      user.disabled=true
      router.active.delete(id)
    }
  }
}
export function readJournal(router,id){
  const record=router.journal.get(id)
  return record?structuredClone(record):null
}
export function grantJournal(router,job,{now,claim,crashAt=null,present=true,sensitive=true,recovery=null}={}){
  if(!Number.isSafeInteger(now)||!Number.isSafeInteger(job.expiresAt)||!claim)throw Error('invalid_grant')
  if(now>=job.expiresAt)throw Error('grant_expired')
  if(!present)throw Error('device_absent')
  if(!sensitive)throw Error('sensitive_required')
  let record=router.journal.get(job.id)
  if(record?.corrupt)throw Error('journal_corrupt_review_required')
  if(record&&(record.phase==='revoking'||record.phase==='revoked'))throw Error('stale_grant_blocked_by_tombstone')
  if(record&&!exact(record,job))throw Error('journal_identity_conflict')
  if(recovery){
    if(!record)throw Error('journal_required')
    if(!recovery.synchronized||!recovery.guardReady)throw Error('guard_unavailable')
    if(!(recovery.permitUntil>now+1)||job.expiresAt<=now+3)throw Error('permit_unavailable')
    if(recovery.guardAccount===job.id)throw Error('guard_checking_account')
    if(recovery.existingOnly&&!router.users.has(job.id))throw Error('existing_account_required')
  }
  if(!record){
    record={v:1,...identity(job),claim,phase:'prepared'}
    router.journal.set(job.id,record)
  }else{
    record={...record,claim}
    router.journal.set(job.id,record)
  }
  crash(crashAt,'after_prepared')
  let user=router.users.get(job.id)
  if(user&&!exact(user,job))throw Error('router_account_conflict')
  if(!user){
    const password=typeof job.password==='string'&&job.password.length===32?job.password:'b'.repeat(32)
    user={...identity(job),password,disabled:false,uptime:0,limitUptime:job.expiresAt-now}
    router.users.set(job.id,user)
  }
  if(typeof user.password!=='string'||user.password.length!==32||(user.disabled&&!recovery))throw Error('router_account_credential_conflict')
  crash(crashAt,'after_user')
  if(!router.active.has(job.id)){
    user.disabled=false
    user.uptime=0
    user.limitUptime=job.expiresAt-now-(recovery?3:0)
    router.counterResets++
    router.active.add(job.id)
  }
  crash(crashAt,'after_login')
  router.journal.set(job.id,{...record,phase:'applied'})
  crash(crashAt,'before_ack')
  router.acks.push({id:job.id,claim,result:'applied'})
  crash(crashAt,'after_ack')
  router.journal.set(job.id,{...record,phase:'confirmed'})
  return {result:'applied',recovered:!job.password}
}
export function revokeJournal(router,job,{claim,crashAt=null}={}){
  if(!claim)throw Error('invalid_revoke')
  let record=router.journal.get(job.id)
  if(record?.corrupt)throw Error('journal_corrupt_review_required')
  if(record&&!exact(record,job))throw Error('journal_identity_conflict')
  if(!record||!['revoking','revoked'].includes(record.phase)){
    record={v:1,...identity(job),claim,phase:'revoking'}
    router.journal.set(job.id,record)
  }
  crash(crashAt,'after_tombstone')
  router.active.delete(job.id)
  router.users.delete(job.id)
  crash(crashAt,'after_remove')
  router.journal.set(job.id,{v:1,...identity(job),claim,phase:'revoked'})
  crash(crashAt,'after_revoked')
  router.acks.push({id:job.id,claim,result:'removed'})
  return {result:'removed'}
}
