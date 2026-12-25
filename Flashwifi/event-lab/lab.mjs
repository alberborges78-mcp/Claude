import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomUUID as uuid} from 'node:crypto'
import {MockZap,authentication,normalize} from './auth.mjs'
import {MockRouter} from './router.mjs'
import {consumer} from './queue.mjs'

export function createLab({enabled=false,now=()=>Math.floor(Date.now()/1000),options}={}) {
  if (enabled!==true) throw Error('disabled')
  const db=new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys=ON')
  db.exec(readFileSync(new URL('./proposal.sql',import.meta.url),'utf8'))
  const cache=new Map()
  function sql(query) {
    if (!cache.has(query)) cache.set(query,db.prepare(query))
    return cache.get(query)
  }
  function tx(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result=fn()
      db.exec('COMMIT')
      return result
    } catch(error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const auth=authentication(options), zap=new MockZap(), router=new MockRouter(now)
  function schedule({id=uuid(),name,client,starts,ends,zone='America/Belem',router,network}) {
    if (![name,client,router,network,id].every(s=>typeof s==='string'&&s.trim()) ||
        ![starts,ends].every(Number.isSafeInteger)||ends<=starts) throw Error('schedule')
    new Intl.DateTimeFormat('pt-BR',{timeZone:zone})
    sql('INSERT INTO events VALUES(?,?,?,?,?,?,?,?,NULL) ON CONFLICT(id) DO NOTHING')
      .run(id,name,client,starts,ends,zone,router,network)
    const e=event(id)
    const fields={name,client,starts,ends,zone,router,network}
    if (Object.keys(fields).some(k=>fields[k]!==e[k])) throw Error('id conflict')
    return id
  }
  function event(id) {
    const e=sql('SELECT * FROM events WHERE id=?').get(id)
    if (!e) throw Error('event')
    return e
  }
  function phase(e) {
    return e.closed!==null||now()>=e.ends?'closed':now()<e.starts?'scheduled':'active'
  }
  function audit(e,kind,{participant=null,challenge=null,session=null,mac=null,ip=null}={},reason=null) {
    sql('INSERT INTO event_audit VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?)')
      .run(now(),e.id,participant,challenge,session,kind,reason,e.router,e.network,mac,ip)
  }
  function fail(e,reason,ctx) {
    audit(e,'failure',ctx,reason)
    return {error:reason}
  }
  // Apenas uma proposta de janela. Não concede acesso nem consome trial.
  function authWindow(id,ticket) {
    const e=event(id), h=router.host(e,ticket)
    if (phase(e)!=='active'||router.conflict(h)) return null
    return {scope:'event-auth-only',until:Math.min(e.ends,now()+auth.ttl)}
  }
  function request(id,ticket,{name,phone,terms,marketing=false},reserve) {
    return tx(()=>{
      const e=event(id)
      if (phase(e)!=='active') return fail(e,'inactive')
      let h
      try { h=router.host(e,ticket) } catch { return fail(e,'context') }
      if (router.conflict(h)) return fail(e,'protected',h)
      if (terms!==true||typeof marketing!=='boolean'||typeof name!=='string'||
          !/^\p{L}[\p{L}'-]*( +\p{L}[\p{L}'-]*)+$/u.test(name.trim())) return fail(e,'registration',h)
      try { phone=normalize(phone) } catch { return fail(e,'phone',h) }
      const key=auth.index(phone), at=now(), since=at-auth.window
      const previous=sql(`SELECT count(*) n,max(c.created) last FROM event_challenges c
        JOIN event_participants p ON p.id=c.participant WHERE p.phone_key=? AND c.created>?`)
        .get(key,at-Math.max(auth.window,auth.cooldown))
      if (previous.last!==null&&at-previous.last<auth.cooldown) return fail(e,'cooldown',h)
      if (previous.n>=auth.phoneLimit ||
        sql('SELECT count(*) n FROM event_challenges WHERE mac=? AND created>?').get(h.mac,since).n>=auth.deviceLimit)
        return fail(e,'limit',h)
      const box=auth.seal(name.trim(),phone)
      sql('INSERT OR IGNORE INTO event_participants VALUES(?,?,?,?,NULL)').run(uuid(),id,key,box)
      const participant=sql('SELECT id FROM event_participants WHERE event=? AND phone_key=?').get(id,key).id
      const challenge=uuid(), ctx={...h,participant,challenge}
      sql("UPDATE event_challenges SET status='invalid' WHERE participant=? AND status='SENT'").run(participant)
      const {code,verifier}=auth.issue(challenge)
      const expires=Math.min(e.ends,at+auth.ttl)
      // Somente o laboratório assíncrono captura a intenção. O transporte começa após COMMIT.
      const status=reserve?'REVIEW':zap.send(challenge,phone,code)
      sql('INSERT INTO event_challenges VALUES(?,?,?,?,?,?,?,0,?,?,?)')
        .run(challenge,participant,h.mac,h.ip,verifier,at,expires,status,+marketing,box)
      if(reserve){
        reserve({id:challenge,number:phone,code,purpose:'authentication'})
        audit(e,'dispatch_pending',ctx)
        return {challenge,expires}
      }
      if (status!=='SENT') return fail(e,status,ctx)
      audit(e,'sent',ctx)
      return {challenge,expires}
    })
  }
  function choice(p,purpose,value) {
    sql("INSERT INTO event_consents VALUES(NULL,?,?,?,'v1',?)").run(p,purpose,value,now())
  }
  function withdraw(p) {
    return tx(()=>{
      const row=sql('SELECT event FROM event_participants WHERE id=? AND verified IS NOT NULL').get(p)
      if (!row) throw Error('participant')
      if (sql('SELECT id FROM event_campaign WHERE id=?').get(p)) {
        choice(p,'marketing',0)
        audit(event(row.event),'withdrawn',{participant:p})
      }
    })
  }
  function enqueue(session,action) {
    sql('INSERT INTO event_jobs(id,session,action,due) VALUES(?,?,?,?) ON CONFLICT(session,action) DO NOTHING')
      .run(uuid(),session,action,now())
  }
  function confirm(id,ticket,challenge,code) {
    return tx(()=>{
      const e=event(id)
      if (phase(e)!=='active') return fail(e,'inactive')
      let h
      try { h=router.host(e,ticket) } catch { return fail(e,'context') }
      const c=sql(`SELECT c.* FROM event_challenges c JOIN event_participants p ON p.id=c.participant
        WHERE c.id=? AND p.event=?`).get(challenge,id)
      if (!c||c.mac!==h.mac||c.ip!==h.ip) return fail(e,'binding',h)
      const ctx={...h,participant:c.participant,challenge}
      if (c.status!=='SENT'||c.attempts>=auth.max||c.expires<=now()) return fail(e,'invalid',ctx)
      if (!auth.valid(c,code)) {
        sql('UPDATE event_challenges SET attempts=attempts+1 WHERE id=?').run(challenge)
        return fail(e,'wrong',ctx)
      }
      if (router.conflict(h)||sql("SELECT id FROM event_sessions WHERE router=? AND mac=? AND state IN ('requested','authorized')")
          .get(h.router,h.mac)) return fail(e,'conflict',ctx)
      if (!sql("UPDATE event_challenges SET status='used' WHERE id=? AND status='SENT' AND expires>?")
          .run(challenge,now()).changes) return fail(e,'invalid',ctx)
      sql('UPDATE event_participants SET verified=?,identity_box=? WHERE id=?').run(now(),c.pending_box,c.participant)
      choice(c.participant,'terms',1)
      choice(c.participant,'marketing',c.marketing)
      const session=uuid()
      sql("INSERT INTO event_sessions VALUES(?,?,?,?,?,'requested')").run(session,challenge,h.router,h.mac,e.ends)
      ctx.session=session
      audit(e,'verified',ctx)
      audit(e,'requested',ctx)
      enqueue(session,'grant')
      return {session,participant:c.participant}
    })
  }
  const sessionQuery=`SELECT s.*,s.id session,c.participant,c.ip,p.event FROM event_sessions s
    JOIN event_challenges c ON c.id=s.challenge JOIN event_participants p ON p.id=c.participant`
  const session=id=>sql(sessionQuery+' WHERE s.id=?').get(id)
  function sweep(stop=null) {
    tx(()=>{
      if (stop!==null) sql('UPDATE events SET closed=? WHERE id=? AND closed IS NULL AND ends>?').run(now(),stop,now())
      for (const s of sql(sessionQuery+" WHERE s.state IN ('requested','authorized')").all()) {
        const e=event(s.event)
        if (phase(e)==='active'&&!router.conflict(s)) continue
        const state=s.expires<=now()?'expired':'revoked'
        sql('UPDATE event_sessions SET state=?, expires=min(expires,?) WHERE id=?').run(state,now(),s.id)
        sql("UPDATE event_jobs SET state='discarded' WHERE session=? AND action='grant' AND state!='done'").run(s.id)
        enqueue(s.id,'revoke')
        audit(e,state,s,router.conflict(s)?'protected':state==='expired'?'deadline':'early')
      }
    })
  }
  function observe(id,ticket,online) {
    const s=session(id), e=event(s.event), h=router.host(e,ticket)
    if (s.mac!==h.mac||typeof online!=='boolean') return fail(e,'binding',h)
    const last=sql(`SELECT kind FROM event_audit WHERE session=? AND kind IN ('connected','reconnected','disconnected')
      ORDER BY seq DESC LIMIT 1`).get(id)
    if (online&&!router.active(id)) return fail(e,'unexpected_connection',s)
    if (last && online===(last.kind!=='disconnected')) return
    audit(e,online?(last?'reconnected':'connected'):'disconnected',{...s,ip:h.ip})
  }
  const worker=()=>consumer({sql,tx,session,event,phase,router,audit,now,sweep})
  return {db,schedule,event,phase,authWindow,request,confirm,withdraw,router,zap,worker,sweep,observe,session}
}
