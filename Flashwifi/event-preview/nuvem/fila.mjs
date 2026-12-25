const identifier=/^[a-zA-Z0-9_-]{1,80}$/
const benchIp=/^10\.88\.80\.[2-9]\d$/
const macAddress=/^(?:[\da-f]{2}:){5}[\da-f]{2}$/i
const leaseSeconds=30

function requireId(value){
  if(typeof value!=='string'||!identifier.test(value))throw Error('Identificador inválido')
}

export async function createEvent(db,{id,device,startsAt,endsAt},now){
  requireId(id)
  requireId(device)
  if(!Number.isSafeInteger(startsAt)||!Number.isSafeInteger(endsAt)||endsAt<=Math.max(startsAt,now))throw Error('Horário inválido')
  await db.prepare(`INSERT INTO event_cloud_events VALUES (?,?,'active',?,?,?)`)
    .bind(id,device,startsAt,endsAt,now).run()
}

export async function updateEvent(db,{id,device,state},now){
  requireId(id)
  requireId(device)
  if(!['active','paused','ended'].includes(state))throw Error('Estado inválido')
  return db.prepare(`UPDATE event_cloud_events SET state=?,changed_at=?
    WHERE id=? AND device=? AND state<>'ended' AND (?='ended' OR ends_at>?) RETURNING id,state`)
    .bind(state,now,id,device,state,now).first()
}

// Entrada interna, após a autenticação e a confirmação da associação pelo roteador.
export async function enqueueVerified(db,{id,event,device,mac,ip,expiresAt=null},now){
  requireId(id)
  requireId(event)
  requireId(device)
  if(id.length>48||typeof mac!=='string'||!macAddress.test(mac)||typeof ip!=='string'||!benchIp.test(ip))throw Error('Vínculo fora da bancada')
  if(expiresAt!==null&&(!Number.isSafeInteger(expiresAt)||expiresAt<=now))throw Error('Prazo da sessão inválido')
  return db.prepare(`INSERT INTO event_cloud_sessions (id,event,device,mac,ip,expires_at,state,due_at)
    SELECT ?,id,device,?,?,MIN(ends_at,COALESCE(?,ends_at)),'pending',? FROM event_cloud_events
    WHERE id=? AND device=? AND state='active' AND starts_at<=? AND ends_at>?
    ON CONFLICT DO NOTHING RETURNING id,state`).bind(id,mac.toUpperCase(),ip,expiresAt,now,event,device,now,now).first()
}

export function readEventSession(db,{id,event,device}){
  requireId(id)
  requireId(event)
  requireId(device)
  return db.prepare(`SELECT state,expires_at FROM event_cloud_sessions WHERE id=? AND event=? AND device=?`)
    .bind(id,event,device).first()
}

export async function eventQueueReady(db,device,now){
  // One read snapshot. Expired sessions remain open until the queue closes or revokes them.
  const row=await db.prepare(`SELECT (
    EXISTS (SELECT 1 FROM event_cloud_sessions
      WHERE device=? AND state IN ('pending','granting','active','revoking'))
    OR EXISTS (SELECT 1 FROM event_single_bindings b
      JOIN event_cloud_events e ON e.id=b.event
      WHERE e.device=? AND (b.expires_at>? OR b.claim_until>?))
    OR EXISTS (SELECT 1 FROM event_open_codes c
      JOIN event_cloud_events e ON e.id=c.event
      WHERE e.device=? AND c.expires_at>? AND c.state IN ('sending','sent','queued'))
  ) AS held`).bind(device,device,now,now,device,now).first()
  if(row?.held!==0&&row?.held!==1)throw Error('Resultado de prontidão inválido')
  return row.held===0
}

// Revocation and grant eligibility are evaluated against the same authority snapshot.
const expireJobs=(db,device,now)=>db.prepare(`UPDATE event_cloud_sessions
  SET state=CASE
        WHEN state='pending' THEN 'closed'
        WHEN state='granting' AND expires_at>?1 AND last_result='applied'
          AND NOT EXISTS (SELECT 1 FROM event_cloud_grant_permits p
            WHERE p.id=event_cloud_sessions.id AND p.claim=event_cloud_sessions.claim)
          THEN 'active'
        ELSE 'revoking' END,
      due_at=?1,claim=NULL,claim_until=NULL
  WHERE device=?2 AND state IN ('pending','granting','active')
    AND (expires_at<=?1 OR (state='granting' AND claim_until<=?1))`).bind(now,device)

const grantAllowed=`e.starts_at<=?2 AND e.ends_at>?2 AND s.expires_at>?2
  AND (e.state='active' OR (e.state='paused' AND s.last_result='applied'))
  AND NOT EXISTS (SELECT 1 FROM event_cloud_sessions r WHERE r.device=?1 AND r.state='revoking')`

export async function claimEventJob(db,device,now,maintenance=false,replay=false){
  requireId(device)
  const token=crypto.randomUUID()
  const [,claim,initial]=await db.batch([
    expireJobs(db,device,now),
    db.prepare(`UPDATE event_cloud_sessions
      SET state=CASE WHEN state='pending' THEN 'granting' ELSE state END,
          claim=?3,claim_until=?4
      WHERE id=(SELECT s.id FROM event_cloud_sessions s
        JOIN event_cloud_events e ON e.id=s.event AND e.device=s.device
        WHERE s.device=?1 AND s.due_at<=?2 AND (s.claim_until IS NULL OR s.claim_until<=?2)
          AND (s.state='revoking' OR (?5=0 AND s.state='pending' AND e.state='active'
            AND ${grantAllowed}
            AND NOT EXISTS (SELECT 1 FROM event_cloud_sessions leased
              WHERE leased.device=?1 AND leased.claim_until>?2)))
        ORDER BY (s.state='revoking') DESC,s.due_at,s.id LIMIT 1)
      RETURNING id,event,mac,ip,expires_at,claim,claim_until,
        CASE WHEN state='revoking' THEN 'revoke' ELSE 'grant' END AS action
    `).bind(device,now,token,now+leaseSeconds,maintenance?1:0),
    db.prepare(`SELECT s.id,s.event,s.mac,s.ip,s.expires_at,s.claim,s.claim_until,'grant' AS action
      FROM event_cloud_sessions s JOIN event_cloud_events e ON e.id=s.event AND e.device=s.device
      WHERE s.device=?1 AND ?3=1 AND s.state='granting' AND s.claim_until>?2
        AND s.last_result IS NULL AND ${grantAllowed} LIMIT 1`).bind(device,now,replay&&!maintenance?1:0)
  ])
  return claim.results[0]??initial.results[0]??null
}

export async function recoverEventJob(db,device,{id,claim},now){
  requireId(device)
  requireId(id)
  requireId(claim)
  const [, , replay]=await db.batch([
    expireJobs(db,device,now),
    db.prepare(`UPDATE event_cloud_sessions SET state='granting',claim=?5,claim_until=?6,due_at=?2
      WHERE id IN (SELECT s.id FROM event_cloud_sessions s
        JOIN event_cloud_events e ON e.id=s.event AND e.device=s.device
        WHERE s.device=?1 AND s.id=?3 AND s.state='active' AND s.last_claim=?4 AND s.last_result='applied'
          AND ${grantAllowed} AND NOT EXISTS (SELECT 1 FROM event_cloud_sessions other
            WHERE other.device=?1 AND other.id<>?3 AND other.claim_until>?2))
      RETURNING id`).bind(device,now,id,claim,crypto.randomUUID(),now+leaseSeconds),
    db.prepare(`SELECT s.id,s.event,s.mac,s.ip,s.expires_at,s.claim,s.claim_until,'grant' AS action
      FROM event_cloud_sessions s JOIN event_cloud_events e ON e.id=s.event AND e.device=s.device
      WHERE s.device=?1 AND s.id=?3 AND s.state='granting' AND s.claim_until>?2
        AND (s.claim=?4 OR s.last_claim=?4) AND ${grantAllowed}`).bind(device,now,id,claim)
  ])
  return replay.results[0]??null
}

export async function reconcileEventOrphan(db,device,{id,mac,ip,expires_at},now){
  requireId(device)
  requireId(id)
  if(typeof mac!=='string'||!macAddress.test(mac)||typeof ip!=='string'||!benchIp.test(ip)||!Number.isSafeInteger(expires_at))throw Error('Identidade inválida')
  // Missing local proof can only make the central decision more restrictive.
  return db.prepare(`UPDATE event_cloud_sessions SET state='revoking',claim=NULL,claim_until=NULL,due_at=?
    WHERE device=? AND id=? AND mac=? AND ip=? AND expires_at=? AND state IN ('granting','active')
    RETURNING id,state`).bind(now,device,id,mac.toUpperCase(),ip,expires_at).first()
}

// An execution nonce fences simultaneous starts for the same claim. Short validity limits
// the gap between this decision and the router login, which cannot share the SQL transaction.
export async function permitEventGrant(db,device,{id,claim,nonce},now){
  requireId(device)
  requireId(id)
  requireId(claim)
  requireId(nonce)
  const [,permit]=await db.batch([
    expireJobs(db,device,now),
    db.prepare(`INSERT INTO event_cloud_grant_permits (id,claim,nonce,valid_until)
      SELECT s.id,s.claim,?5,MIN(s.expires_at,s.claim_until,?2+4)
      FROM event_cloud_sessions s JOIN event_cloud_events e ON e.id=s.event AND e.device=s.device
      WHERE s.device=?1 AND s.id=?3 AND s.claim=?4 AND s.state='granting'
        AND s.claim_until>?2 AND ${grantAllowed}
      ON CONFLICT(id) DO UPDATE SET claim=excluded.claim,nonce=excluded.nonce,valid_until=excluded.valid_until
        WHERE event_cloud_grant_permits.valid_until<=?2
      RETURNING id,claim,nonce,valid_until`).bind(device,now,id,claim,nonce)
  ])
  const row=permit.results[0]
  return row?{...row,server_now:now}:null
}

export async function acknowledgeEventJob(db,device,{id,claim,result},now,requirePermit=false){
  requireId(device)
  requireId(id)
  requireId(claim)
  if(!['applied','removed'].includes(result))throw Error('Resultado inválido')
  const applied=await db.prepare(`UPDATE event_cloud_sessions
    SET state=CASE WHEN state='revoking' THEN 'closed' ELSE 'active' END,
        claim=NULL,claim_until=NULL,last_claim=?1,last_result=?2
    WHERE device=?3 AND id=?4 AND claim=?1 AND claim_until>?5
      AND ((state='revoking' AND ?2='removed') OR
        (state='granting' AND ?2='applied' AND expires_at>?5
          AND (?6=0 OR EXISTS (SELECT 1 FROM event_cloud_grant_permits p
            WHERE p.id=event_cloud_sessions.id AND p.claim=?1))
          AND EXISTS (SELECT 1 FROM event_cloud_events e
            WHERE e.id=event_cloud_sessions.event AND e.device=event_cloud_sessions.device
              AND e.state IN ('active','paused') AND e.starts_at<=?5 AND e.ends_at>?5)))
    RETURNING id,state`).bind(claim,result,device,id,now,requirePermit?1:0).first()
  if(applied)return applied
  return db.prepare(`SELECT id,state FROM event_cloud_sessions WHERE device=? AND id=? AND last_claim=? AND last_result=?
    AND ((state='closed' AND last_result='removed') OR (state='active' AND last_result='applied' AND expires_at>?))`)
    .bind(device,id,claim,result,now).first()
}
