import {randomUUID} from 'node:crypto'

// Transações síncronas curtas. A espera simulada acontece fora da reserva.
export function consumer({sql,tx,session,event,phase,router,audit,now,sweep}) {
  function claim(size=10) {
    if (!Number.isInteger(size)||size<1||size>100) throw Error('batch')
    sweep()
    return tx(()=>sql(`SELECT * FROM event_jobs WHERE state IN ('leased','ready') AND due<=?
      ORDER BY action DESC,due,rowid LIMIT ?`).all(now(),size).map(job=>{
      const token=randomUUID()
      sql("UPDATE event_jobs SET state='leased',token=?,due=?,tries=tries+1 WHERE id=?")
        .run(token,now()+30,job.id)
      return token
    }))
  }
  function execute(token) {
    return tx(()=>{
      const j=sql("SELECT * FROM event_jobs WHERE state='leased' AND token=? AND due>?").get(token,now())
      if (!j) return
      const s=session(j.session), e=event(s.event)
      function finish(state,delay=0) {
        sql('UPDATE event_jobs SET state=?,due=?,token=NULL WHERE id=?').run(state,now()+delay,j.id)
      }
      const grant=j.action==='grant'
      if (grant&&(phase(e)!=='active'||s.state!=='requested'||router.conflict(s)||!router.matches(e,s))) {
        finish('discarded')
        sql("UPDATE event_sessions SET state='denied' WHERE id=? AND state='requested'").run(s.id)
        sql(`INSERT OR IGNORE INTO event_jobs(id,session,action,due)
          VALUES(?,?,'revoke',?)`).run(randomUUID(),s.id,now())
        audit(e,'failure',s,'stale_or_protected')
        return
      }
      let applied
      try { applied=router.apply(s,j.action) }
      catch (error) {
        audit(e,'failure',s,error.message==='ack'?'ack_lost':'offline')
        if (j.tries<5) return finish('ready',2**j.tries)
        finish('review')
        if (grant) {
          sql("UPDATE event_sessions SET state='denied' WHERE id=?").run(s.id)
          sql(`INSERT OR IGNORE INTO event_jobs(id,session,action,due)
            VALUES(?,?,'revoke',?)`).run(randomUUID(),s.id,now())
        }
        return
      }
      if (!applied) {
        finish('discarded')
        audit(e,'failure',s,'rejected')
        return
      }
      if (grant) sql("UPDATE event_sessions SET state='authorized' WHERE id=?").run(s.id)
      finish('done')
      audit(e,grant?'authorized':'revoke_ack',s)
      return s.id
    })
  }
  async function batch(size=10,parallel=2,onAck=()=>{}) {
    if (!Number.isInteger(parallel)||parallel<1||parallel>10) throw Error('parallel')
    const tokens=claim(size)
    const count=tokens.length
    async function lane() {
      while (tokens.length) {
        const token=tokens.shift()
        await new Promise(resolve=>setImmediate(resolve))
        const id=execute(token)
        if (id) onAck(id)
      }
    }
    await Promise.all(Array.from({length:Math.min(tokens.length,parallel)},lane))
    return count
  }
  return {claim,execute,batch}
}
