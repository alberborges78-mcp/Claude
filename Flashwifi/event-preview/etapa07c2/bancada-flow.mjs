import {flow} from './flow.mjs'

// O dispositivo é selecionado no servidor da bancada. O navegador fornece apenas os dados do OTP.
export function bancadaFlow(provider,{router,deviceIp,endsAt,clock=Date.now,eventProbe=false}={}){
  if(!router||!Number.isFinite(endsAt)||endsAt<=clock())throw Error('Bancada sem evento ativo')
  const otp=flow(provider,{now:clock,ends:endsAt})
  let owner,deviceMac,networkStatus,closed=false,closing,expiryTimer
  let deadline=endsAt,admissionsPaused=false,discarded=false,started=!eventProbe,closePending=false
  let controls=Promise.resolve()
  const eventTimer=setTimeout(()=>{close().catch(()=>{})},Math.min(endsAt-clock(),2147483647))
  eventTimer.unref?.()

  function state(session){
    if(!closed&&clock()>=deadline)close().catch(()=>{})
    if(closed){
      if(closePending)return {status:'networkClosing'}
      return {status:networkStatus==='networkReview'?'networkReview':'closed'}
    }
    if(!started)return {status:'scheduled'}
    if(admissionsPaused&&(session!==owner||networkStatus!=='networkActive'))return {status:'paused'}
    if(session!==owner&&owner)return {status:'locked'}
    if(discarded)return {status:'invalid'}
    return networkStatus?{status:networkStatus}:otp.state(session)
  }

  async function send(session,phone){
    if(state(session).status!=='ready')return state(session)
    owner=session
    networkStatus='binding'
    try{
      deviceMac=await router.observe(deviceIp)
    }catch{
      networkStatus='networkReview'
      return state(session)
    }
    if(closed||clock()>=endsAt||discarded)return state(session)
    networkStatus=undefined
    const result=await otp.send(session,phone)
    if(result.status==='denied')owner=undefined
    return closed||discarded?state(session):result
  }

  async function verify(session,code,received){
    if(admissionsPaused&&networkStatus!=='networkActive')return state(session)
    if(session!==owner||closed||discarded||networkStatus||clock()>=endsAt)return {status:'invalid'}
    const result=otp.verify(session,code,received)
    if(result.status!=='validated')return result

    // O código já foi consumido antes do primeiro await da autorização.
    networkStatus='networkPending'
    deadline=Math.min(endsAt,clock()+(eventProbe?180000:60000))
    expiryTimer=setTimeout(()=>{close().catch(()=>{})},Math.max(0,deadline-clock()))
    expiryTimer.unref?.()
    try{
      const authorized=await router.authorize({ip:deviceIp,expectedMac:deviceMac,verified:true,endsAt:deadline})
      if(closed)return state(session)
      if(authorized?.authorized!==true)throw Error('Autorização não confirmada')
      if(clock()>=deadline){await close();return {status:'closed'}}
      networkStatus='networkActive'
    }catch{
      if(!closed){
        networkStatus='networkReview'
        await close().catch(()=>{})
      }
    }
    return state(session)
  }

  function close(){
    if(closing)return closing
    closed=true
    closePending=router.confirmClose===true
    clearTimeout(eventTimer)
    clearTimeout(expiryTimer)
    closing=Promise.resolve().then(()=>router.cut()).catch(error=>{
      networkStatus='networkReview'
      throw error
    }).finally(()=>{closePending=false})
    return closing
  }

  function control(session,action){
    const next=controls.then(async()=>{
      if(action==='end')await close()
      else if(!closed&&!started&&clock()<deadline&&action==='start'){
        await router.start?.()
        if(!closed)started=true
      }else if(!closed&&started&&action==='pause'){
        admissionsPaused=true
        if(owner&&networkStatus!=='networkActive')discarded=true
        await router.setAdmissions?.('paused')
        if(discarded&&networkStatus==='networkPending')await close()
      }else if(!closed&&started&&action==='resume'){
        await router.setAdmissions?.('active')
        if(!closed)admissionsPaused=false
      }
      return state(session)
    })
    controls=next.catch(()=>{})
    return next
  }

  return {state,send,verify,close,control,admissionsPaused:()=>admissionsPaused,
    operatorState:()=>({status:state(owner).status})}
}
