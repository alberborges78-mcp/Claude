// Piloto 07C.2 exclusivo do servidor. Nunca publicar como recurso estático.
import {createHash} from 'node:crypto'
import {openSync,closeSync,fsyncSync,existsSync} from 'node:fs'
import {isAbsolute,join} from 'node:path'

export const FIRST_TRIAL='ONE_SHOT'
export const SECOND_TRIAL='ONE_SHOT_RETEST'
export const FINAL_TRIAL='ONE_SHOT_FINAL'
export const MOBILE_TRIAL='ONE_SHOT_MOBILE'
export const MOBILE_IP98_TRIAL='ONE_SHOT_MOBILE_IP98'
export const MOBILE_PREOTP_TRIAL='ONE_SHOT_MOBILE_PREOTP'
export const MOBILE_HOMOLOGATION_TRIAL='ONE_SHOT_MOBILE_HOMOLOGATION'
export const MOBILE_EVENT_TRIAL='ONE_SHOT_MOBILE_EVENT'
export const trialModes=Object.freeze([
  FIRST_TRIAL,SECOND_TRIAL,FINAL_TRIAL,MOBILE_TRIAL,MOBILE_IP98_TRIAL,MOBILE_PREOTP_TRIAL,MOBILE_HOMOLOGATION_TRIAL,MOBILE_EVENT_TRIAL
])

export function earlierTrialsCompleted(privateDir,mode){
  const index=trialModes.indexOf(mode)
  return index>=0&&trialModes.slice(0,index).every(previous=>existsSync(reservationPath(privateDir,previous)))
}

export function reservationPath(privateDir, mode=FIRST_TRIAL){
  switch(mode){
    case FIRST_TRIAL: return join(privateDir,'flashwifi-07c2-1173.used')
    case SECOND_TRIAL: return join(privateDir,'flashwifi-07c2-1173-retest.used')
    case FINAL_TRIAL: return join(privateDir,'flashwifi-07c2-1173-final.used')
    case MOBILE_TRIAL: return join(privateDir,'flashwifi-07c2-1173-mobile.used')
    case MOBILE_IP98_TRIAL: return join(privateDir,'flashwifi-07c2-1173-mobile-ip98.used')
    case MOBILE_PREOTP_TRIAL: return join(privateDir,'flashwifi-07c2-1173-mobile-preotp.used')
    case MOBILE_HOMOLOGATION_TRIAL: return join(privateDir,'flashwifi-07c2-1173-mobile-homologation.used')
    case MOBILE_EVENT_TRIAL: return join(privateDir,'flashwifi-07c2-1173-mobile-event.used')
    default: throw Error('PILOT_DISABLED')
  }
}

export function reservation(privateDir, mode=FIRST_TRIAL){
  const lock=reservationPath(privateDir,mode)
  return {used:()=>existsSync(lock),claim(){
    try{
      if(!earlierTrialsCompleted(privateDir,mode))return false
      const fd=openSync(lock,'wx',0o600)
      try{fsyncSync(fd)}finally{closeSync(fd)}
      return true
    }catch{return false}
  }}
}

export function pilot07({env={},privateDir,request=globalThis.fetch,onSendResponse}={}){
  const {FLASHWIFI_07C2_ENABLED:enabled,ZAPZAP_INSTANCE_ID:id,ZAPZAP_API_KEY:key,ZAPZAP_API_SECRET:secret}=env
  if(!trialModes.includes(enabled)||!isAbsolute(privateDir||'')||!key||!secret||
     !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id||'')) throw Error('PILOT_DISABLED')
  const target='e863b0c2e141053ad0f535f66a26572dc79021192da5a933591223d144608a33'
  const allowed=n=>typeof n==='string'&&/^55\d{11}$/.test(n)&&createHash('sha256').update(n).digest('hex')===target
  const base='https://api.zapzapapi.com/api/v1'
  if(!earlierTrialsCompleted(privateDir,enabled))throw Error('EARLIER_TRIAL_REQUIRED')
  const lock=reservation(privateDir,enabled)
  let ready=false
  async function transport({method,path,body,signal}){
    const cfg={method,signal,redirect:'error',headers:{'x-api-key':key,'x-api-secret':secret,'Content-Type':'application/json'}}
    if(method==='GET'&&path==='/instances/'+id){
      ready=false
      const res=await request(base+path,cfg)
      const data=await res.json()
      ready=!signal?.aborted&&res.ok&&data?.id===id&&data.status==='CONNECTED'&&data.name==='VENDAS-PRINCIPAL'
      return {http:ready?200:403,data:ready?{id,status:'CONNECTED'}:{}}
    }
    if(method!=='POST'||path!=='/'+id+'/send/text'||!ready||!allowed(body?.number)||
       typeof body?.text!=='string'||!/^FlashWiFi · Código de acesso ao evento \d{6}\. Válido por até 3 minutos\.$/.test(body.text))
      return {http:403,data:{}}
    ready=false
    // Reserva atômica anterior à rede. Qualquer erro mantém o bloqueio.
    if(signal?.aborted||!lock.claim())return {http:409,data:{}}
    const note=enabled===MOBILE_EVENT_TRIAL?' Não compartilhe. Teste de acesso FlashWiFi.':' Não compartilhe. Teste FlashWiFi, sem acesso à internet real.'
    cfg.body=JSON.stringify({number:body.number,text:body.text+note,digitando:false})
    try{
      const res=await request(base+path,cfg)
      let data
      try{data=await res.json()}catch{
        onSendResponse?.({http:res.status,json:false})
        return {http:res.status,data:{}}
      }
      const {messageid,messageId,fromMe,wasSentByApi,status}=data??{}
      const statusText=typeof status==='string'?status.toLowerCase():''
      onSendResponse?.({
        http:res.status,json:true,
        messageId:typeof messageId==='string'&&!!messageId.trim(),
        messageid:typeof messageid==='string'&&!!messageid.trim(),
        fromMe:fromMe===true,wasSentByApi:wasSentByApi===true,
        status:['sent','delivered','read','queued','pending','failed','error'].includes(statusText)?statusText:'unrecognized',
        envelopeData:!!data?.data&&typeof data.data==='object',
        envelopeMessage:!!data?.message&&typeof data.message==='object'
      })
      return {http:res.status,data:{messageid,messageId,fromMe,wasSentByApi,status}}
    }catch{
      onSendResponse?.({error:'transport'})
      return {http:503,data:{}}
    }
  }
  return {instance:id,allowed,transport,used:lock.used}
}
