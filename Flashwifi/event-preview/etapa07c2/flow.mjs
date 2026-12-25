import {randomBytes,randomInt,randomUUID,createHmac,timingSafeEqual} from 'node:crypto'
import {normalize} from '../../event-lab/auth.mjs'
import {classify} from '../integracao03/zapzap.mjs'

const canVerify=status=>status==='accepted'||status==='queued'

function sendStatus({http,data}){
 if(classify(http,data).status==='SENT')return 'accepted'
 if(http===200&&data?.fromMe===true&&typeof data.messageid==='string'&&data.messageid.trim()&&
    typeof data.status==='string'&&data.status.toLowerCase()==='pending')return 'queued'
 return 'review'
}

async function limited(ms,call){
 const controller=new AbortController()
 let timer
 try{
  return await Promise.race([call(controller.signal),new Promise((_,reject)=>{
   timer=setTimeout(()=>{controller.abort();reject(Error('prazo'))},ms)
  })])
 }finally{clearTimeout(timer)}
}

// Um único evento e um único desafio por processo. A reserva persistente pertence ao transporte.
export function flow(provider,{now=()=>performance.now(),ends=now()+86400000,getMs=10000,postMs=35000}={}){
 const event=randomUUID(),key=randomBytes(32)
 let challenge
 const mac=(session,c,code)=>createHmac('sha256',key).update(JSON.stringify([event,session,c.participant,c.expires,code])).digest()
 function state(session){
  if(now()>=ends){
   if(challenge)delete challenge.digest
   return {status:'closed'}
  }
  if(!provider)return {status:'disabled'}
  if(!challenge)return {status:provider.used()?'locked':'ready'}
  const c=challenge
  if(session!==c.session)return {status:'locked'}
  if(canVerify(c.status)&&now()>=c.expires){c.status='expired';delete c.digest}
  return {status:c.status,received:!!c.received,seconds:Math.max(0,Math.ceil((c.expires-now())/1000)),attempts:c.attempts}
 }
 async function send(session,phone){
  if(state(session).status!=='ready')return state(session)
  let number
  try{number=normalize(phone)}catch{return {status:'denied'}}
  if(!provider.allowed(number))return {status:'denied'}
  const c=challenge={session,participant:randomUUID(),status:'pending',attempts:5,expires:ends}
  const id=provider.instance
  let posting=false
  try{
   const pre=await limited(getMs,signal=>provider.transport({method:'GET',path:'/instances/'+id,signal}))
   if(pre.http!==200||pre.data?.id!==id||pre.data.status!=='CONNECTED'||now()>=ends){
    c.status='failed'
    return state(session)
   }
   const code=String(randomInt(1000000)).padStart(6,'0')
   c.expires=Math.min(now()+180000,ends)
   c.digest=mac(session,c,code)
   posting=true
   const res=await limited(postMs,signal=>provider.transport({method:'POST',path:'/'+id+'/send/text',signal,
    body:{number,text:'FlashWiFi · Código de acesso ao evento '+code+'. Válido por até 3 minutos.'}}))
   c.status=sendStatus(res)
  }catch{c.status=posting?'review':'failed'}
  if(!canVerify(c.status))delete c.digest
  return state(session)
 }
 function verify(session,code,received){
  const current=state(session)
  if(!canVerify(current.status))return {status:'invalid'}
  const c=challenge
  if(received!==true)return current
  c.received=true
  // Nenhum await entre conferência e consumo.
  if(typeof code==='string'&&/^\d{6}$/.test(code)&&timingSafeEqual(mac(session,c,code),c.digest)){
   c.status='validated'
  }else if(--c.attempts===0)c.status='exhausted'
  if(!canVerify(c.status))delete c.digest
  return state(session)
 }
 return {state,send,verify}
}
