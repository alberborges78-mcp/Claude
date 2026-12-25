import {bancadaFlow} from '../etapa07c2/bancada-flow.mjs'
import {createEvent,updateEvent,enqueueVerified,readEventSession} from './fila.mjs'

const benchIp=/^10\.88\.80\.[2-9]\d$/
const macAddress=/^(?:[\da-f]{2}:){5}[\da-f]{2}$/i

// O vínculo vem da bancada. A identidade enviada pelo navegador nunca chega à fila.
export function queuedEventFlow({db,provider,event,device,deviceIp,observeDevice,endsAt,
  clock=Date.now,pollMs=250,waitMs=35000}={}){
  if(!db||typeof observeDevice!=='function'||!benchIp.test(deviceIp||'')||
     !Number.isFinite(pollMs)||pollMs<=0||!Number.isFinite(waitMs)||waitMs<=pollMs){
    throw Error('Prévia da fila de eventos incompleta')
  }

  const now=()=>Math.floor(clock()/1000)
  const eventKey={id:event,device}
  let starting,ending,reservation

  const observe=async ip=>{
    if(ip!==deviceIp)throw Error('Aparelho fora da bancada')
    const mac=await observeDevice(ip)
    if(typeof mac!=='string'||!macAddress.test(mac))throw Error('Aparelho não observado')
    return mac.toUpperCase()
  }

  async function waitFor(id,target,waiting){
    const deadline=performance.now()+waitMs
    for(;;){
      const session=await readEventSession(db,{id,event,device})
      if(session?.state===target)return session
      if(!session||!waiting.includes(session.state))return null
      const remaining=deadline-performance.now()
      if(remaining<=0)throw Error('O roteador não confirmou a operação no prazo')
      await new Promise(resolve=>setTimeout(resolve,Math.min(pollMs,remaining)))
    }
  }

  function start(){
    if(ending)throw Error('Evento encerrado')
    const startsAt=now()
    return starting??=createEvent(db,{...eventKey,startsAt,endsAt:Math.floor(endsAt/1000)},startsAt)
  }

  async function setAdmissions(state){
    if(!starting||ending)throw Error('Evento indisponível')
    if(!await updateEvent(db,{...eventKey,state},now()))throw Error('Evento fora do período de acesso')
  }

  async function authorize({ip,expectedMac,verified,endsAt:deadline}){
    if(!starting||ending||reservation||verified!==true||!Number.isFinite(deadline))return {authorized:false}
    const mac=await observe(ip)
    if(ending||reservation||mac!==expectedMac)return {authorized:false}

    const id=crypto.randomUUID()
    const queued=enqueueVerified(db,{id,event,device,mac,ip,expiresAt:Math.floor(deadline/1000)},now())
    reservation={id,queued}
    if(!await queued||ending)return {authorized:false}

    const applied=await waitFor(id,'active',['pending','granting'])
    return {authorized:!ending&&Boolean(applied&&applied.expires_at>now())}
  }

  function cut(){
    if(ending)return ending
    ending=(async()=>{
      if(!starting)return
      await starting
      await updateEvent(db,{...eventKey,state:'ended'},now())
      if(reservation&&await reservation.queued){
        const closed=await waitFor(reservation.id,'closed',['pending','granting','active','revoking'])
        if(!closed)throw Error('Revogação não confirmada pelo roteador')
      }
    })()
    return ending
  }

  return bancadaFlow(provider,{deviceIp,endsAt,clock,eventProbe:true,
    router:{observe,start,setAdmissions,authorize,cut,confirmClose:true}})
}
