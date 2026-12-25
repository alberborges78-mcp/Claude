// Offline experiment only. No files generated, network, or scheduler changes.
import {buildEdgeHml} from './edge-eventos-hml.mjs'

function once(text,from,to){
  if(text.split(from).length!==2)throw Error('Contrato do edge mudou')
  return text.replace(from,()=>to)
}

// Test-only transformation of a single script in memory, not an installation target.
export function trialSource(){
  const src=buildEdgeHml()
  const fetches=src.split('\n').filter(line=>line.includes('/tool/fetch'))
  if(fetches.length!==8)throw Error('Revisar operações de rede')
  let out=src
  for(const line of fetches){
    if(line.includes('"/device/queue"')||line.includes('"/device/permit?source=event"'))continue
    const capped=once(line,line.includes('idle-timeout=5s')?'idle-timeout=5s':'duration=3s','duration=1s')
    if(line.includes('$ackPath')){
      // Return before the unchanged commercial transport only for an event ACK.
      const call=capped.slice(capped.indexOf('[/tool/fetch'),capped.lastIndexOf(';'))
      out=once(out,line,'  :if ($ackPath = "/device/ack?source=event") do={ :return '+call+'; };\n'+line)
    }else{
      if(!line.includes('?source=event'))throw Error('Destino inesperado')
      out=once(out,line,line.includes('binding=observed')?
        '                :set sendObservations false;\n'+capped:capped)
    }
  }
  return out
}

// Assumes one request at a time and a completely silent connection on timeout.
// A productive but slow stream is bounded only by duration, not idle-timeout.
export function policy(src){
  const calls=src.split('\n').filter(l=>l.includes('/tool/fetch'))
  const limit=(match,absolute=false)=>{
    const line=calls.find(l=>l.includes(match))
    const m=line?.match(/(idle-timeout|duration)=(\d+)s/)
    if(!m)throw Error('Limite desconhecido')
    return absolute&&m[1]==='idle-timeout'?Infinity:Number(m[2])*1000
  }
  const ack=calls.some(l=>l.includes('$ackPath ='))?'$ackPath =':'$ackPath)'
  return {queue:limit('queue?source=event"'),stream:limit('queue?source=event"',true),
    ack:limit(ack),binding:limit('binding=claim'),prepared:limit('binding=prepared'),
    observed:limit('binding=observed'),permit:limit('/device/permit?source=event'),
    maxObserved:src.includes(':set sendObservations false;\n                /tool/fetch')?1:Infinity}
}

export function cycle(p,{paid=100,queue=100,stream=false,acks=null,observations=[],binding=100,prepare=0,permit=0}={}){
  let ms=paid, sent=0
  for(const wait of observations.slice(0,p.maxObserved)){
    ms+=Math.min(wait,p.observed)
    sent++
    if(wait>=p.observed)break
  }
  const cap=stream?p.stream:p.queue
  ms+=Math.min(queue,cap)
  if(queue>=cap)return {ms,sent,state:'queue-uncertain'}
  if(!acks){
    ms+=Math.min(binding,p.binding)
    if(binding<p.binding)ms+=Math.min(prepare,p.prepared)
    return {ms,sent,state:'no-session-job'}
  }
  ms+=Math.min(permit,p.permit)
  if(permit>=p.permit)return {ms,sent,state:'permit-uncertain'}
  ms+=50 // single local application, before any retry
  for(const wait of acks.slice(0,2)){
    ms+=Math.min(wait,p.ack)
    if(wait<p.ack)return {ms,sent,state:'confirmed'}
  }
  return {ms,sent,state:'ack-uncertain'}
}

export function simulate(p,work,windowMs=300000){
  let busyUntil=0,skipped=0
  const starts=[]
  for(let t=0;t<windowMs;t+=5000){
    if(t<busyUntil){skipped++;continue}
    starts.push(t)
    busyUntil=t+cycle(p,work(t)).ms
  }
  return {polls:starts.length,skipped,maxGap:Math.max(...starts.slice(1).map((t,i)=>t-starts[i]))}
}
