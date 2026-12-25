import {randomUUID} from 'node:crypto'
import {network} from '../noite/network.mjs'
import {MockRouter} from '../../event-lab/router.mjs'

// Sem transporte físico. Somente a variante de laboratório injeta o simulador.
export function equipment({simulate=false,ap}={}){
 if(simulate!==true)return null
 if(typeof ap!=='string'||!ap.trim())throw Error('Ponto de acesso ausente')
 return (lab,now)=>{
  if(!(lab.router instanceof MockRouter))throw Error('Exige roteador simulado')
  const net=network(lab,now)
  let available=true
  const stations=new Map(),bindings=new Map()
  function binding(id){
   if(!bindings.has(id))bindings.set(id,lab.event(id))
   return bindings.get(id)
  }
  const grandstream={
   name:ap,model:'GWN7660E',available:()=>available,
   observe(id,ticket){
    if(!available)return
    const e=binding(id)
    try{
     const h=lab.router.host(e,ticket)
     const record=Object.freeze({...h,event:id,ap,at:now()})
     stations.set(ticket,record)
     return record
    }catch{return}
   },
   matches(id,d){
    const s=stations.get(d.ticket)
    if(!s||s.event!==id||s.ap!==ap||s.mac!==d.mac||s.ip!==d.ip)return false
    const current=this.observe(id,d.ticket)
    return !!current&&current.mac===s.mac&&current.ip===s.ip
   }
  }
  function current(id,d){
   try{
    const h=lab.router.host(binding(id),d.ticket)
    return h.mac===d.mac&&h.ip===d.ip
   }catch{return false}
  }
  const mikrotik={
   current,
   reconcile(id,d){
    if(!d.session||current(id,d))return
    const s=lab.session(d.session)
    if(s.event!==id||s.state!=='authorized')return
    const db=lab.db,e=lab.event(id)
    db.exec('BEGIN IMMEDIATE')
    try{
     db.prepare("UPDATE event_sessions SET state='revoked',expires=min(expires,?) WHERE id=?").run(now(),s.id)
     db.prepare("INSERT OR IGNORE INTO event_jobs(id,session,action,due) VALUES(?,?,'revoke',?)").run(randomUUID(),s.id,now())
     db.prepare("INSERT INTO event_audit VALUES(NULL,?,?,?,?,?,'revoked','context',?,?,?,?)")
       .run(now(),id,s.participant,s.challenge,s.id,e.router,e.network,s.mac,s.ip)
     db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
   },
   authorized(id,d){
    if(!d.session||!lab.router.active(d.session))return false
    const s=lab.session(d.session)
    return s.event===id&&s.state==='authorized'&&s.mac===d.mac&&s.ip===d.ip
   },
   drain:net.drain
  }
  return {...net,grandstream,mikrotik,
   issue(id,mac,ip){
    const ticket=net.issue(id,mac,ip)
    grandstream.observe(id,ticket)
    return ticket
   },
   refresh(id,d){
    const ticket=d.ticket
    if(!stations.has(ticket))grandstream.observe(id,ticket)
    if(!grandstream.matches(id,d)||!net.refresh(id,d))return false
    if(ticket!==d.ticket){
     stations.delete(ticket)
     grandstream.observe(id,d.ticket)
    }
    return grandstream.matches(id,d)
   },
   connected:(id,d)=>mikrotik.authorized(id,d)&&grandstream.matches(id,d),
   simulate(mode){
    if(!['normal','ap-off','ack','router-off'].includes(mode))throw Error('Cenário de rede inválido')
    available=mode!=='ap-off'
    lab.router.offline=mode==='router-off'
    lab.router.loseAck=mode==='ack'
   }
  }
 }
}
