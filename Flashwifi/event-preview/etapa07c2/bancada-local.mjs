import {listen} from './server.mjs'
import {bancadaFlow} from './bancada-flow.mjs'

export function localCodeProvider(showCode){
  let used=false
  return {
    instance:'codigo-local',used:()=>used,allowed:number=>number==='5591990000001',
    async transport({method,path,body}){
      if(method==='GET'&&path==='/instances/codigo-local'){
        return {http:200,data:{id:'codigo-local',status:'CONNECTED'}}
      }
      if(method!=='POST'||path!=='/codigo-local/send/text'||used)return {http:409,data:{}}
      const code=body?.text?.match(/Código de acesso ao evento (\d{6})\./)?.[1]
      if(!code)return {http:400,data:{}}
      used=true
      showCode(code)
      return {http:200,data:{messageId:'codigo-local',status:'sent'}}
    }
  }
}

export async function startLocalBench({router,ip,showCode,log=console.log}){
  await router.observe(ip)
  const monitoredRouter={
    observe:address=>router.observe(address),
    authorize:async options=>{
      const result=await router.authorize(options)
      if(result.authorized===true)log('MikroTik: sessão de bancada confirmada pela API.')
      return result
    },
    cut:async()=>{
      await router.cut()
      log('MikroTik: revogação confirmada pela API.')
    }
  }
  const app=bancadaFlow(localCodeProvider(showCode),{router:monitoredRouter,deviceIp:ip,endsAt:Date.now()+300000})
  const server=await listen(app,{localBench:true})
  server.once('close',()=>app.close().catch(()=>{}))
  return {app,server,url:'http://127.0.0.1:'+server.address().port+'/'}
}
