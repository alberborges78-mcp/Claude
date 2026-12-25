// Offline model only. No RouterOS output or network. All times in virtual ms.
import {buildEdgeHml} from './edge-eventos-hml.mjs'
import {policy,trialSource} from './latencia-eventos.sim.mjs'

const tick=5000, deadline=4500, localReserve=150, minWait=800, maxWait=1400
const fixed={atual:policy(buildEdgeHml()),curto:policy(trialSource())}

// Reserve before a session claim: application + two replies with the same claim.
// This bound requires hard deadlines and a measured WCET for local work.
export function allowance(elapsed,requests){
  const cap=Math.min(maxWait,Math.floor((deadline-elapsed-localReserve)/requests))
  return cap>=minWait?cap:0
}

export function replay(mode,trace){
  const budget=mode==='orcamento', p=fixed[mode]
  if(!budget&&!p)throw Error('unknown policy')
  const r={polls:0,missed:0,gap:0,peak:0,deferred:0,unknown:0,applications:0,
    retries:0,confirmed:0,observed:0,expired:0,backlog:0,bindings:0,oldest:0,overruns:0}
  const pending=[]
  let free=0,last=0
  for(const [i,row] of trace.entries()){
    const t=i*tick
    for(let j=0;j<(row.arrivals??0);j++)pending.push(t)
    if(t<free){r.missed++;continue}
    r.polls++
    r.gap=Math.max(r.gap,t-last)
    last=t
    let ms=(row.paid??100)+(row.cleanup??50)
    function fetchTime(delay,cap){
      ms+=Math.min(delay,cap)
      return delay<cap
    }
    function expire(){
      while(pending.length && pending[0]+90000<=t+ms){pending.shift();r.expired++}
    }
    function observe(){
      expire()
      const limit=budget?2:p.maxObserved
      for(let j=0;pending.length&&j<limit;j++){
        const cap=budget?allowance(ms,1):p.observed
        if(!cap)break
        const ok=fetchTime(row.obs??100,cap)
        if(!ok)break
        const age=t+ms-pending.shift()
        if(age>=90000)r.expired++
        else{r.observed++;r.oldest=Math.max(r.oldest,age)}
      }
    }
    function events(){
      if(!budget)observe()
      const cap=budget?allowance(ms,3):(row.partial?p.stream:p.queue)
      if(!cap){r.deferred++;return}
      if(!fetchTime(row.lookup??100,cap)){r.unknown++;return}
      if(row.acks){
        r.applications++
        ms+=row.local??50
        for(const [attempt,delay] of row.acks.slice(0,2).entries()){
          if(attempt)r.retries++
          if(fetchTime(delay,budget?cap:p.ack)){
            r.confirmed++
            if(budget)observe()
            return
          }
        }
        r.unknown++
        return
      }
      if(budget)observe()
      const pair=budget?allowance(ms,2):p.binding
      if(!pair||!fetchTime(row.binding??100,pair))return
      if(row.prepare!==undefined){
        ms+=row.local??50
        if(fetchTime(row.prepare,budget?pair:p.prepared))r.bindings++
      }
    }
    events()
    expire()
    r.peak=Math.max(r.peak,ms)
    if(ms>deadline)r.overruns++
    free=t+ms
  }
  r.backlog=pending.length
  return r
}

// A fresh synthetic workload at each tick. Only the observations persist across
// ticks. The real claim and revocation state machine is tested against SQLite.
export function matrix(){
  const all={}
  const slow=[80,210,1200,350,1050,1300,75,920,190,470]
  const cases={
    normal:()=>({acks:[100]}),
    pagoLento:()=>({paid:4200,lookup:Infinity}),
    indisponivel:i=>i<120?{lookup:Infinity}:{acks:[100]},
    ackPerdido:()=>({acks:[Infinity,1200]}),
    perdaDupla:()=>({acks:[Infinity,Infinity]}),
    parcial:()=>({partial:true,lookup:18000}),
    variavel:i=>({lookup:slow[i%10],acks:[slow[(i+3)%10],slow[(i+5)%10]]}),
    convidados:i=>({arrivals:i===0?12:0,obs:850,binding:300,prepare:300}),
    saturacao:i=>({arrivals:i===0?12:0,acks:[100]}),
    sobrecarga:i=>({arrivals:i<20?3:0,obs:850,acks:[100]}),
    pagoAcima:()=>({paid:5200,lookup:Infinity})
  }
  for(const [name,scenario] of Object.entries(cases)){
    const trace=Array.from({length:name==='indisponivel'?132:60},(_,i)=>scenario(i))
    all[name]=Object.fromEntries(['atual','curto','orcamento'].map(mode=>[mode,replay(mode,trace)]))
  }
  return all
}
