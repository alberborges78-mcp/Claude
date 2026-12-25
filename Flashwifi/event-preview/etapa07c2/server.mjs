import {createServer} from 'node:http'
import {createServer as createSecureServer,request} from 'node:https'
import {randomBytes,X509Certificate} from 'node:crypto'
import {userInfo} from 'node:os'
import {mkdirSync,realpathSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {trialModes,pilot07} from '../integracao03/pilot07.mjs'
import {flow} from './flow.mjs'

function once(url,{method,headers,body,signal}){
 return new Promise((resolve,reject)=>{
  const req=request(url,{method,headers,signal,agent:false},res=>{
   let raw=''
   res.setEncoding('utf8')
   res.on('error',reject)
   res.on('data',chunk=>{raw+=chunk;if(raw.length>65536)res.destroy(Error('limite'))})
   res.on('end',()=>resolve({status:res.statusCode,ok:res.statusCode>=200&&res.statusCode<300,json:()=>JSON.parse(raw)}))
  })
  req.on('error',reject)
  req.end(body)
 })
}
function configured(){
 if(!trialModes.includes(process.env.FLASHWIFI_07C2_ENABLED))return
 const privateDir=join(userInfo().homedir,'Backups','Flashwifi','Piloto07C2')
 try{
  mkdirSync(privateDir,{recursive:true,mode:0o700})
  if(realpathSync.native(privateDir)!==privateDir)return
  return pilot07({env:process.env,privateDir,request:once,
   onSendResponse:info=>console.log('Resumo do ZAPZAP · '+JSON.stringify(info))})
 }catch{return}
}
const token=()=>randomBytes(32).toString('hex')
export const mobileGuestEndpoint=Object.freeze({
  host:'bancada-flashwifi.sevenservicos-ap.com.br',address:'10.88.10.199',port:48881
})

export function mobileGuestConfig({clientIp,cert,key}={},now=Date.now()){
  if(typeof clientIp!=='string'||!/^10\.88\.80\.[2-9]\d$/.test(clientIp)||!cert||!key){
    throw Error('Configure o certificado, a chave e o IP do convidado na VLAN 80')
  }
  const leaf=new X509Certificate(cert)
  const {host,address,port}=mobileGuestEndpoint
  if(!leaf.checkHost(host,{wildcards:false,subject:'never'})||
     now<Date.parse(leaf.validFrom)||now>=Date.parse(leaf.validTo)){
    throw Error('Certificado fora da validade ou sem o nome do portal')
  }
  return {clientIp,host,address,port,cert,key}
}

export async function listen(app,{localBench=false,operatorOnly=false,eventProbe=false,mobile,probeOnly=false}={}){
 if(localBench&&mobile||operatorOnly&&!localBench)throw Error('Escolha um único modo de portal')
 const guest=mobile?mobileGuestConfig(mobile):null
 if(probeOnly&&!guest)throw Error('A prova HTTPS exige um convidado da bancada')
 let html=probeOnly?'<!doctype html>'+
  '<html lang="pt-BR"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">'+
  '<title>FlashWiFi Bancada HTTPS</title><h1>FlashWiFi Bancada HTTPS</h1>'+
  '<p>Conexão protegida com o portal de prova da VLAN 80.</p></html>':
  readFileSync(new URL('portal.html',import.meta.url),'utf8')
 if(localBench){
  html=html.replace('<main>',operatorOnly?'<main data-local-bench="true" data-operator-only="true">':'<main data-local-bench="true">')
    .replace('<!-- Controles da bancada -->',`<section id="bench-controls" aria-label="Controles do evento de bancada">
      <h2>Controles do evento</h2>
      <p id="bench-state" role="status">Consultando entradas…</p>
      ${operatorOnly?'<button id="start-event" disabled>Iniciar evento</button>':''}
      <button id="pause-entry" disabled>Suspender entradas</button>
      <button id="resume-entry" disabled>Retomar entradas</button>
      <button id="end-event" disabled>Encerrar evento</button>
    </section>`)
    .replace('FlashWiFi · Piloto WhatsApp','FlashWiFi · Prova local de bancada')
    .replace('PILOTO 07C.2','BANCADA VLAN 80')
    .replace('Verifique seu WhatsApp','Valide o código de bancada')
    .replace('Evento de teste local · Somente o operador autorizado pode solicitar uma mensagem para o número final 1173.',
      'O código aparece no terminal do operador. Use esta tela no computador para autorizar o celular da bancada.')
    .replace('<label>WhatsApp com DDD','<label hidden>WhatsApp com DDD')
    .replace('Abra seu WhatsApp','Confira o código no terminal')
    .replace('Copie o código de 6 dígitos da mensagem da FlashWiFi. Volte a esta tela e cole o código no campo abaixo.',
      'Copie o código de 6 dígitos do terminal e cole no campo abaixo.')
    .replace('Recebi a mensagem no WhatsApp','Li o código no terminal')
    .replace('Uma única tentativa de envio. A validação libera apenas uma sessão simulada, sem conexão real à internet.',
      'Uma prova de até 60 segundos no MikroTik. A saída para a internet permanece bloqueada.')
 }
 if(operatorOnly){
  html=html.replace('Valide o código de bancada','Evento de teste FlashWiFi')
    .replace('O código aparece no terminal do operador. Use esta tela no computador para autorizar o celular da bancada.',
      'Inicie o evento aqui e faça o login por WhatsApp no celular de bancada.')
    .replace('Uma prova de até 60 segundos no MikroTik. A saída para a internet permanece bloqueada.',
      'Piloto de um convidado na VLAN 80. A navegação termina em até 3 minutos ou ao encerrar o evento.')
 }
 if(guest&&!probeOnly){
  html=html.replace('PILOTO 07C.2','PILOTO MÓVEL · VLAN 80')
    .replace('Uma única tentativa de envio. A validação libera apenas uma sessão simulada, sem conexão real à internet.',
      'Uma única tentativa de envio. O código válido autoriza uma sessão curta no MikroTik. A navegação geral permanece bloqueada.')
  if(eventProbe)html=html.replace('<main>','<main data-event-probe="true">')
    .replace('PILOTO MÓVEL · VLAN 80','EVENTO DE TESTE')
    .replace('Evento de teste local · Somente o operador autorizado pode solicitar uma mensagem para o número final 1173.',
      'Informe seu WhatsApp para acessar o evento de teste FlashWiFi.')
    .replace('Uma única tentativa de envio. O código válido autoriza uma sessão curta no MikroTik. A navegação geral permanece bloqueada.',
      'O código libera uma sessão de até 3 minutos para este aparelho.')
 }
 const sessions=new Map()
 const options={requestTimeout:10000,headersTimeout:8000}
 const onRequest=async(req,res)=>{
  const host=guest?guest.host+':'+guest.port:'127.0.0.1:'+server.address().port
  const origin=(guest?'https://':'http://')+host
  const nonce=token()
  function reply(status,value){
   res.writeHead(status,{'Content-Type':typeof value==='string'?'text/html; charset=utf-8':'application/json',
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Cross-Origin-Resource-Policy':'same-origin','Cross-Origin-Opener-Policy':'same-origin',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'"})
   res.end(typeof value==='string'?value:JSON.stringify(value))
  }
  const deny=()=>reply(403,{status:'denied'})
  const result=value=>reply(200,localBench?{...value,admissionsPaused:app.admissionsPaused()}:value)
  try{
   const h=req.headers
   if(guest&&req.socket.remoteAddress!==guest.clientIp)return deny()
   if(h.host!==host||req.headersDistinct.host.length!==1||h.origin!==undefined&&h.origin!==origin)return deny()
   if(req.method==='GET'&&req.url==='/')return reply(200,html.replaceAll('NONCE',nonce))
   if(probeOnly)return deny()
   if(req.method!=='POST'||h.origin!==origin||h['content-type']!=='application/json'||h['sec-fetch-site']!=='same-origin')return deny()
   if(!['/session','/state','/request','/verify'].includes(req.url)&&!(localBench&&req.url==='/bench-control'))return deny()
   let raw=''
   for await(const chunk of req){raw+=chunk;if(raw.length>512)return deny()}
   const data=JSON.parse(raw)
   for(const [id,s] of sessions)if(s.until<=Date.now())sessions.delete(id)
   const id=h['x-session'],s=sessions.get(id)
   if(req.url==='/session'&&!s){
    if(sessions.size>=256)return deny()
    const sid=token(),csrf=token()
    sessions.set(sid,{csrf,until:Date.now()+86400000})
    return reply(200,{sid,csrf})
   }
   if(!s||s.csrf!==h['x-csrf'])return deny()
   if(req.url==='/session')return reply(200,{sid:id,csrf:s.csrf})
   if(req.url==='/bench-control'){
    if(!['pause','resume','end'].includes(data.action)&&!(operatorOnly&&data.action==='start'))return deny()
    const status=await app.control(id,data.action)
    return result(operatorOnly?app.operatorState():status)
   }
   if(operatorOnly)return req.url==='/state'?result(app.operatorState()):deny()
   if(req.url==='/request'){
    if(data.deliberate!==true)return deny()
    return result(await app.send(id,data.phone))
   }
   if(req.url==='/verify')return result(await app.verify(id,data.code,data.received))
   return result(app.state(id))
  }catch{return deny()}
 }
 const server=guest?createSecureServer({...options,cert:guest.cert,key:guest.key,minVersion:'TLSv1.2'},onRequest):createServer(options,onRequest)
 await new Promise((ok,no)=>server.once('error',no).listen(guest?.port??0,guest?.address??'127.0.0.1',ok))
 return server
}
export async function startPilot(){
 const app=flow(configured())
 const server=await listen(app)
 console.log(JSON.stringify({url:'http://127.0.0.1:'+server.address().port+'/',pid:process.pid,status:app.state('').status}))
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await startPilot()
