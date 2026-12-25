import {listen,mobileGuestEndpoint} from './server.mjs'
import {bancadaFlow} from './bancada-flow.mjs'

export async function startMobileGuest({provider,router,clientIp,endsAt,cert,key,eventProbe=false}={}){
  if(!provider||!router)throw Error('Configure os adaptadores do WhatsApp e do MikroTik')
  const app=bancadaFlow(provider,{router,deviceIp:clientIp,endsAt,eventProbe})
  let operator
  try{
    if(eventProbe)operator=await listen(app,{localBench:true,operatorOnly:true})
    const server=await listen(app,{mobile:{clientIp,cert,key},eventProbe})
    server.once('close',()=>{
      operator?.close()
      operator?.closeAllConnections()
      app.close().catch(()=>{})
    })
    const {host,port}=mobileGuestEndpoint
    const operatorUrl=operator?'http://127.0.0.1:'+operator.address().port+'/':undefined
    return {app,server,url:'https://'+host+':'+port+'/',operatorUrl}
  }catch(error){
    operator?.close()
    operator?.closeAllConnections()
    await app.close().catch(()=>{})
    throw error
  }
}
