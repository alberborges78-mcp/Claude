import {readFileSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {userInfo} from 'node:os'
import {createSecureContext} from 'node:tls'
import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {listen,mobileGuestConfig,mobileGuestEndpoint} from './event-preview/etapa07c2/server.mjs'
import {startMobileGuest} from './event-preview/etapa07c2/bancada-mobile.mjs'
import {bancadaRouter} from './event-preview/etapa07c2/routeros-bancada.mjs'
import {routerosHttps} from './event-preview/etapa07c2/routeros-https.mjs'
import {pilot07,reservation,earlierTrialsCompleted,MOBILE_IP98_TRIAL,MOBILE_PREOTP_TRIAL,MOBILE_HOMOLOGATION_TRIAL,MOBILE_EVENT_TRIAL} from './event-preview/integracao03/pilot07.mjs'

async function prompt(names){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Abra o portal em um terminal interativo')
 const quiet=new Writable({write(_chunk,_encoding,done){done()}})
 const input=createInterface({input:process.stdin,output:quiet,terminal:true,historySize:0})
 const abort=new AbortController()
 input.once('SIGINT',()=>abort.abort())
 input.once('close',()=>abort.abort())
 const values=[]
 try{
  for(const name of names){
   for(;;){
    console.log(name+' (digitação oculta, pressione Enter)')
    const value=(await input.question('',{signal:abort.signal})).trim()
    if(!value){
     console.log(name+': campo em branco. Digite ou cole o valor e pressione Enter.')
     continue
    }
    if(name.startsWith('ID da instância')&&!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)){
     console.log('O ID da instância precisa estar completo. Confira em Ver credenciais e tente de novo.')
     continue
    }
    values.push(value)
    break
   }
  }
  return values
 }finally{input.close()}
}

function stopWith(server,cleanup){
 const stop=async()=>{
  try{await cleanup()}catch{console.error('Verifique o corte da sessão no MikroTik.')}
  server.close()
  server.closeAllConnections()
 }
 process.once('SIGINT',stop)
 process.once('SIGTERM',stop)
 const timer=setTimeout(stop,600000)
 timer.unref()
 server.once('close',()=>{
  clearTimeout(timer)
  process.off('SIGINT',stop)
  process.off('SIGTERM',stop)
 })
}

async function main(){
 const args=process.argv.slice(2)
 if(args.length>1||args.length===1&&!['--verificar-certificado','--whatsapp'].includes(args[0]))throw Error('Argumento inválido')
 const dir=join(process.env.LOCALAPPDATA,'FlashWiFi','AcmeBancada')
 const mobile={clientIp:'10.88.80.98',cert:readFileSync(join(dir,'portal-fullchain.pem')),
  key:readFileSync(join(dir,'portal-key.pem'))}
 mobileGuestConfig(mobile)
 createSecureContext({cert:mobile.cert,key:mobile.key,minVersion:'TLSv1.2'})
 if(args[0]==='--verificar-certificado'){
  console.log('Certificado e chave verificados para '+mobileGuestEndpoint.host)
  return
 }
 if(args[0]!=='--whatsapp'){
  const server=await listen(null,{mobile,probeOnly:true})
  console.log('Portal HTTPS pronto por 10 minutos: https://'+mobileGuestEndpoint.host+':'+mobileGuestEndpoint.port+'/')
  stopWith(server,async()=>{})
  return
 }

 const eventProbe=process.env.FLASHWIFI_BANCADA_PREOTP==='evento'
 let trial=MOBILE_IP98_TRIAL
 if(process.env.FLASHWIFI_BANCADA_PREOTP==='1')trial=MOBILE_PREOTP_TRIAL
 if(process.env.FLASHWIFI_BANCADA_PREOTP==='homologacao')trial=MOBILE_HOMOLOGATION_TRIAL
 if(eventProbe)trial=MOBILE_EVENT_TRIAL
 const privateDir=join(userInfo().homedir,'Backups','Flashwifi','Piloto07C2')
 if(realpathSync.native(privateDir)!==privateDir||!earlierTrialsCompleted(privateDir,trial)||
    reservation(privateDir,trial).used())throw Error('Piloto móvel bloqueado pela conferência das reservas')
 const creds=await prompt(['Usuário RouterOS','Senha RouterOS','ID da instância VENDAS-PRINCIPAL','Chave API ZAPZAP','Segredo API ZAPZAP'])
 try{
  const [username,password,instance,key,secret]=creds
  const adapter=bancadaRouter({enabled:true,eventProbe,request:routerosHttps({username,password,benchIp:mobile.clientIp,eventProbe})})
  await adapter.observe(mobile.clientIp)
  const provider=pilot07({privateDir,env:{FLASHWIFI_07C2_ENABLED:trial,ZAPZAP_INSTANCE_ID:instance,
   ZAPZAP_API_KEY:key,ZAPZAP_API_SECRET:secret},onSendResponse:info=>console.log('Resumo do ZAPZAP · '+JSON.stringify(info))})
  const router={...adapter,
   async authorize(payload){const result=await adapter.authorize(payload);console.log('MikroTik: sessão de bancada confirmada pela API.');return result},
   async cut(){await adapter.cut();console.log('MikroTik: revogação confirmada pela API.')}
  }
  const {app,server,url,operatorUrl}=await startMobileGuest({provider,router,endsAt:Date.now()+540000,eventProbe,...mobile})
  if(operatorUrl)console.log('Painel do evento de teste: '+operatorUrl)
  console.log('Portal WhatsApp pronto no celular da bancada: '+url)
  stopWith(server,()=>app.close())
 }finally{creds.fill(undefined)}
}

try{await main()}catch(error){
 console.error(error.message)
 process.exitCode=1
}
