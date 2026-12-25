const endpoint='https://api.zapzapapi.com/api/v1'
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const instanceName=env=>env.FLASH_DEVICE_ID_SOURCE==='routerboard'
  ?env.ZAPZAP_INSTANCE_NAME:'VENDAS-PRINCIPAL'
export function zapConfigured(env){
  return uuid.test(env.ZAPZAP_INSTANCE_ID||'')&&Boolean(instanceName(env)?.trim()&&env.ZAPZAP_API_KEY&&env.ZAPZAP_API_SECRET)
}

export async function sendPilotCode(env,number,code,request=fetch){
  if(!zapConfigured(env)||!/^55\d{11}$/.test(number)||!/^\d{6}$/.test(code))return 'review'
  const id=env.ZAPZAP_INSTANCE_ID
  const headers={'x-api-key':env.ZAPZAP_API_KEY,'x-api-secret':env.ZAPZAP_API_SECRET,
    'Accept':'application/json','Content-Type':'application/json','User-Agent':'FlashWiFi-Event-HML/1.0'}
  try{
    const check=await request(endpoint+'/instances/'+id,{headers,redirect:'manual',signal:AbortSignal.timeout(8000)})
    if(!check.ok){
      console.warn('zapzap_instance_http',check.status)
      return 'review'
    }
    const own=await check.json()
    if(own?.id!==id||own.name!==instanceName(env)||own.status!=='CONNECTED'){
      console.warn('zapzap_instance_unconfirmed')
      return 'review'
    }
  }catch{
    console.warn('zapzap_instance_transport')
    return 'review'
  }

  try{
    const message=await request(endpoint+'/'+id+'/send/text',{
      method:'POST',headers,redirect:'manual',signal:AbortSignal.timeout(15000),
      body:JSON.stringify({number,text:'FlashWiFi · Código de acesso ao evento '+code+'. Válido por até 3 minutos. Não compartilhe. Teste de acesso FlashWiFi.',digitando:false})
    })
    if(!message.ok){
      console.warn('zapzap_send_http',message.status)
      return message.status===408||message.status>=500?'queued':'review'
    }
    const data=await message.json()
    const status=typeof data?.status==='string'?data.status.trim().toLowerCase():''
    if(data?.success===false||['failed','error','rejected','undeliverable'].includes(status))return 'review'
    const messageId=data?.messageid??data?.messageId
    if(typeof messageId==='string'&&messageId.trim()&&['sent','delivered','read'].includes(status))return 'sent'
    // A requisição já saiu. O código recebido confirma a entrega, sem repetir o envio.
    return 'queued'
  }catch{
    console.warn('zapzap_send_result_unknown')
    return 'queued'
  }
}
