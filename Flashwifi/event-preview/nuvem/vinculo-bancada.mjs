import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createServer} from 'node:https'
import {bancadaRouter} from '../etapa07c2/routeros-bancada.mjs'
import {routerosHttps} from '../etapa07c2/routeros-https.mjs'
import {mobileGuestEndpoint} from '../etapa07c2/server.mjs'
import {eventWorkerOrigin,guestMac,guestVlanIp,openDevicePath,openPublicPath} from './convidados.mjs'

const coordinatorOrigin='https://flashwifi-api-homologacao.alberborges78.workers.dev'
const uuidPath='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
const uuid=new RegExp(`^${uuidPath}$`)
const coordinatedPage=new RegExp('^/convidados/('+uuidPath+')/?$')
const coordinatedAction=new RegExp('^/fluxo-evento/'+uuidPath+'/(?:session|state|request)$')
const guestMedia=new RegExp(`^/media/events/${uuidPath}/${uuidPath}$`)
const challengePattern=/^\d{1,12}~[a-f0-9-]{36}~\d{1,12}~[a-f0-9]{64}$/
const proofPattern=/^[A-Za-z0-9.~:-]{32,240}$/
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}

const authorityFor=({host,port})=>port===443?host:host+':'+port

export function createBenchBinding({observe,key,call=fetch,endpoint=mobileGuestEndpoint,localPortal=false}){
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(key??''))throw Error('Configure a chave exclusiva do vínculo de homologação.')
  const authority=authorityFor(endpoint)
  return async function bind(req,res){
    const source=req.socket.remoteAddress?.replace(/^::ffff:/,'')
    function close(status,message){
      res.writeHead(status,{...headers,'Content-Type':'text/plain; charset=utf-8'}).end(message)
    }
    if(req.method!=='GET'||req.headers.host!==authority||!guestVlanIp.test(source??'')||
      typeof req.url!=='string'||!req.url.startsWith('/confirmar?')||req.url.length>400){
      return close(403,'Abra o portal a partir do Wi-Fi da VLAN 80.')
    }
    try{
      const url=new URL(req.url,'https://'+authority)
      const id=url.searchParams.get('evento'),challenge=url.searchParams.get('desafio')
      if(url.pathname!=='/confirmar'||!uuid.test(id??'')||!challengePattern.test(challenge??'')){
        return close(400,'Volte ao portal e atualize a confirmação do aparelho.')
      }
      const mac=(await observe(source)).toUpperCase()
      if(!guestMac.test(mac))return close(403,'Vínculo do aparelho indisponível.')
      const result=await call(eventWorkerOrigin+openDevicePath,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
        body:JSON.stringify({id,challenge,ip:source,mac})
      })
      if(!result.ok)return close(409,'Vínculo expirado ou entradas fechadas. Volte ao portal e atualize a confirmação.')
      const {proof}=await result.json()
      if(!proofPattern.test(proof??''))return close(502,'Confirmação do aparelho indisponível.')
      const location=(localPortal?'':eventWorkerOrigin)+openPublicPath+id+'#'+new URLSearchParams({prova:proof})
      return res.writeHead(303,{...headers,Location:location}).end()
    }catch{return close(503,'A confirmação do aparelho está indisponível. Confira a rede do evento.')}
  }
}

export function createBenchPortal({observe,key,call=fetch,endpoint}){
  const bind=createBenchBinding({observe,key,call,endpoint,localPortal:true})
  const authority=authorityFor(endpoint)
  const guestPage=/^\/convidados\/(?:[a-f0-9-]{36}\/?|)$/
  const guestAction=/^\/convidados\/[a-f0-9-]{36}\/(?:session|state|request|verify)$/
  return async function portal(req,res){
    function close(status,message,extra={}){
      res.writeHead(status,{...headers,'Content-Type':'text/plain; charset=utf-8',...extra}).end(message)
    }
    const source=req.socket.remoteAddress?.replace(/^::ffff:/,'')
    if(req.headers.host!==authority||!guestVlanIp.test(source??''))return close(403,'Abra pela rede Wi-Fi do evento.')
    const path=req.url??''
    if(path.startsWith('/confirmar?'))return bind(req,res)
    if(req.method==='GET'&&(path==='/'||path==='/convidados'))return close(302,'Abrir portal.',{Location:openPublicPath})
    const media=req.method==='GET'&&guestMedia.test(path)
    const post=req.method==='POST'
    const coordinated=post&&coordinatedAction.test(path)
    if(!media&&!(post?(guestAction.test(path)||coordinated):req.method==='GET'&&guestPage.test(path)))return close(404,'Página indisponível.')
    const upstreamHeaders={}
    let body
    try{
      if(post){
        const site=req.headers['sec-fetch-site']
        if(req.headers.origin!=='https://'+authority||(site!==undefined&&site!=='same-origin')||
          req.headers['content-type']!=='application/json')return close(403,'Solicitação inválida.')
        const parts=[]
        let size=0
        for await(const chunk of req){
          size+=chunk.length
          if(size>4096){
            close(413,'Solicitação acima do limite.',{Connection:'close'})
            return
          }
          parts.push(chunk)
        }
        body=Buffer.concat(parts)
        upstreamHeaders.Origin=coordinated?'https://'+authority:eventWorkerOrigin
        upstreamHeaders['Sec-Fetch-Site']=coordinated?'cross-site':'same-origin'
        upstreamHeaders['Content-Type']='application/json'
        const token=req.headers['x-event-session']
        if(typeof token==='string'&&token.length<=240)upstreamHeaders['X-Event-Session']=token
      }
      const result=await call((coordinated?coordinatorOrigin:eventWorkerOrigin)+path,{method:req.method,headers:upstreamHeaders,body,
        redirect:'manual',signal:AbortSignal.timeout(8000)})
      const responseHeaders={...headers}
      if(result.status>=300&&result.status<400){
        const location=result.headers.get('Location')??''
        if(media||result.status!==307||!guestPage.test(location)||location===path)return close(502,'Endereço do portal indisponível.')
        responseHeaders.Location=location
      }
      for(const name of ['Content-Type','Content-Security-Policy']){
        const value=result.headers.get(name)
        if(value)responseHeaders[name]=value
      }
      let payload=Buffer.from(await result.arrayBuffer())
      // Captive clients are isolated: route only the known registration RPC through the HTTPS bridge.
      const pageId=req.method==='GET'&&coordinatedPage.exec(path)?.[1]
      if(pageId&&result.status===200&&responseHeaders['Content-Type']?.startsWith('text/html')){
        const remote=coordinatorOrigin+'/fluxo-evento/'+pageId+'/'
        const local='/fluxo-evento/'+pageId+'/'
        const html=payload.toString('utf8')
        const marker='data-api="'+remote+'"'
        if(html.includes(marker)){
          const csp=responseHeaders['Content-Security-Policy']??''
          const connect='connect-src '+coordinatorOrigin+';'
          if(!html.includes('data-origin="https://'+authority+'"')||!csp.includes(connect))return close(502,'Portal config mismatch.')
          payload=Buffer.from(html.replace(marker,'data-api="'+local+'"'),'utf8')
          responseHeaders['Content-Security-Policy']=csp.replace(connect,"connect-src 'self';")
        }
      }
      res.writeHead(result.status,responseHeaders).end(payload)
    }catch{return close(503,'O portal está indisponível. Tente novamente em instantes.')}
  }
}

function run(){
  const username=process.env.FLASHWIFI_OPEN_ROUTER_USER
  const password=process.env.FLASHWIFI_OPEN_ROUTER_PASSWORD
  if(!username||!password)throw Error('Configure a credencial RouterOS exclusiva para leitura.')
  const request=routerosHttps({username,password})
  const {observe}=bancadaRouter({enabled:true,request})
  const host=process.env.FLASHWIFI_OPEN_PORTAL_HOST
  const address=process.env.FLASHWIFI_OPEN_PORTAL_ADDRESS
  const certDir=host?process.env.FLASHWIFI_OPEN_CERT_DIR:join(process.env.LOCALAPPDATA,'FlashWiFi','AcmeBancada')
  if(host&&(!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host)||!address||!certDir)){
    throw Error('Informe o nome DNS, o endereço local e a pasta do certificado do portal.')
  }
  const endpoint=host?{host,address,port:443}:mobileGuestEndpoint
  const handler=(host?createBenchPortal:createBenchBinding)({observe,key:process.env.FLASHWIFI_OPEN_BIND_KEY,endpoint})
  const server=createServer({
    cert:readFileSync(join(certDir,'portal-fullchain.pem')),
    key:readFileSync(join(certDir,'portal-key.pem')),
    minVersion:'TLSv1.2'
  },handler)
  server.requestTimeout=15000
  server.on('error',error=>{console.error('Vínculo da bancada indisponível ('+(error.code||'erro TLS')+').');process.exitCode=1})
  server.listen(endpoint.port,endpoint.address,()=>{
    console.log('Vínculo de homologação pronto em https://'+authorityFor(endpoint))
  })
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{run()}catch(error){console.error(error.message);process.exitCode=1}
}
