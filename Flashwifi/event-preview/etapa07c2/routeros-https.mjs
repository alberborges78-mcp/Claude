import {request} from 'node:https'
import {checkServerIdentity} from 'node:tls'
import {readFileSync} from 'node:fs'

const origin='https://10.88.10.1'
const pin='4e4e3ccfcb2995b2bd36eb6aadbf522a038ca9c08381fbc8e88ad2033af4bcf8'
const caFile=new URL('./routeros-bancada-ca.crt',import.meta.url)
const routes=new Set(['/rest/ip/hotspot','/rest/ip/hotspot/host','/rest/ip/hotspot/active',
  '/rest/ip/hotspot/user','/rest/ip/dhcp-server/lease'])
const filters=new Set(['.proplist','name','server','address','status','user'])

export function routerIdentity(host,certificate){
  const error=checkServerIdentity(host,certificate)
  if(error)return error
  if(certificate.fingerprint256?.replaceAll(':','').toLowerCase()!==pin){
    return Error('Certificado do MikroTik diferente do conferido na bancada')
  }
}

export function routerosHttps({username,password,benchIp,requestImpl=request,eventProbe=false}={}){
  return createRouterosHttps({username,password,benchIp,requestImpl,eventProbe})
}

// As leituras de configuração são específicas do inventário de pré-login.
// Os consumidores que observam ou autenticam aparelhos não recebem essas rotas.
export const preloginFirewallFields='chain,comment,disabled,dynamic,action,jump-target,'+
  'in-interface,out-interface,in-interface-list,out-interface-list,src-address,dst-address,'+
  'src-address-list,dst-address-list,hotspot,protocol,src-port,dst-port,connection-state,'+
  'connection-mark,new-connection-mark,tls-host,tcp-flags,packet-size'
const inventoryRoutes = new Map([
  ['/rest/ip/hotspot/profile', ['name','name,dns-name,hotspot-address,html-directory,html-directory-override,login-by,ssl-certificate']],
  ['/rest/certificate', ['name','name,common-name,subject-alt-name,invalid-before,invalid-after,trusted,expired']],
  ['/rest/file', ['name','name,type,size',/^\/?(?:flash\/)?hotspot-bancada[-A-Za-z0-9_/]*\/(?:login\.html|rlogin\.html|alogin\.html|api\.json)$/]],
  ['/rest/ip/dns/static', ['name','name,type,address,ttl,disabled,match-subdomain',/^bancada-flashwifi\.sevenservicos-ap\.com\.br$/]],
  ['/rest/ip/hotspot/walled-garden/ip', ['server','comment,server,disabled,dynamic,action,src-address,dst-host,dst-address,dst-port,protocol',/^hotspot-bancada$/]],
  ['/rest/ip/firewall/filter', ['chain',preloginFirewallFields,/^forward$/]],
  ['/rest/ip/firewall/mangle', ['chain',preloginFirewallFields,/^forward$/]],
  ['/rest/ipv6/firewall/filter', ['chain',preloginFirewallFields,/^forward$/]]
])

export function routerosPreloginInventory({username,password,requestImpl=request}={}){
  if(!username||!password)throw Error('Informe a credencial de leitura para o inventário')
  return createRouterosHttps({username,password,requestImpl,inventory:true})
}

function createRouterosHttps({username,password,benchIp,requestImpl,eventProbe,inventory=false}){
  if(benchIp!==undefined&&(!/^10\.88\.80\.[2-9]\d$/.test(benchIp)||!username)){
    throw Error('A prova de escrita exige credencial e IP do pool de bancada')
  }
  const server='hotspot-bancada',userPath='/rest/ip/hotspot/user',activePath='/rest/ip/hotspot/active'
  const userIds=new Set(),activeIds=new Set()
  let trial,loginAttempted=false

  function permit(method,path,body){
    if(!benchIp||!body&&method!=='DELETE')return false
    if(method==='PUT'&&path===userPath){
      if(trial||body.server!==server||body.address!==benchIp||!/^bench80-[a-f0-9]{16}$/.test(body.name)||
        !/^(?:[\da-f]{2}:){5}[\da-f]{2}$/i.test(body['mac-address']||'')||!/^\d+s$/.test(body['limit-uptime'])||
        parseInt(body['limit-uptime'],10)<1||parseInt(body['limit-uptime'],10)>(eventProbe?180:60)||
        typeof body.password!=='string'||!body.password||
        Object.keys(body).some(k=>!['name','password','server','address','mac-address','limit-uptime','comment'].includes(k)))return false
      trial={user:body.name,mac:body['mac-address']}
      return true
    }
    if(!trial)return false
    if(method==='POST'&&path===activePath+'/login'){
      if(loginAttempted||body.ip!==benchIp||body.user!==trial.user||body['mac-address']!==trial.mac||
        typeof body.password!=='string'||!body.password||Object.keys(body).some(k=>!['ip','user','mac-address','password'].includes(k)))return false
      loginAttempted=true
      return true
    }
    if(method==='PATCH'&&path.startsWith(userPath+'/')){
      return userIds.has(path.slice(userPath.length+1))&&body.disabled==='true'&&Object.keys(body).length===1
    }
    return method==='DELETE'&&path.startsWith(activePath+'/')&&activeIds.has(path.slice(activePath.length+1))
  }

  function observeOwnIds(url,data){
    if(!trial||!Array.isArray(data)||url.searchParams.get('server')!==server)return
    for(const row of data){
      const id=row?.['.id']
      if(!/^\*[a-f0-9]+$/i.test(id||'')||row.server!==server||row['mac-address']?.toUpperCase()!==trial.mac)return
      if(url.pathname===userPath&&row.name===trial.user)userIds.add(id)
      if(url.pathname===activePath&&row.user===trial.user&&row.address===benchIp)activeIds.add(id)
    }
  }
  if(((username===undefined)!==(password===undefined))||
     username!==undefined&&(typeof username!=='string'||typeof password!=='string'||!username||!password||username.includes(':'))){
    throw Error('Informe o usuário e a senha juntos')
  }
  const ca=readFileSync(caFile)
  const authorization=username===undefined?null:'Basic '+Buffer.from(username+':'+password).toString('base64')
  return async function transport(method,path,body){
    if(method!=='GET'&&!benchIp)throw Error('Diagnóstico permite somente leitura')
    const url=new URL(path,origin)
    const [selector,fields,pattern]=inventory?inventoryRoutes.get(url.pathname)??[]:[]
    const allowedRead=selector
      ?url.searchParams.getAll(selector).length===1&&Boolean(url.searchParams.get(selector))&&
        (!pattern||pattern.test(url.searchParams.get(selector)))&&url.searchParams.getAll('.proplist').length===1&&
        url.searchParams.get('.proplist')===fields&&[...url.searchParams.keys()].every(key=>key===selector||key==='.proplist')
      :routes.has(url.pathname)&&[...url.searchParams.keys()].every(key=>filters.has(key))
    if(url.origin!==origin||url.username||url.password||url.hash||
      (method==='GET'?!allowedRead:
        (url.search!==''||!permit(method,url.pathname,body)))){
      throw Error('Rota fora da bancada')
    }
    const payload=body===undefined?undefined:JSON.stringify(body)
    return await new Promise((resolve,reject)=>{
      const req=requestImpl(url,{
        method,ca,rejectUnauthorized:true,checkServerIdentity:routerIdentity,minVersion:'TLSv1.2',
        agent:false,signal:AbortSignal.timeout(8000),
        headers:{Accept:'application/json',...(payload?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}:{}),
          ...(authorization?{Authorization:authorization}:{})}
      },res=>{
        let data='',size=0
        res.setEncoding('utf8')
        res.on('data',chunk=>{
          size+=Buffer.byteLength(chunk)
          if(size>65536){res.destroy(Error('Resposta acima do limite'));return}
          data+=chunk
        })
        res.on('error',reject)
        res.on('end',()=>{
          if(res.statusCode<200||res.statusCode>=300){
            const error=Error('RouterOS HTTP '+res.statusCode)
            error.status=res.statusCode
            reject(error)
            return
          }
          try{
            const parsed=data?JSON.parse(data):null
            if(method==='GET')observeOwnIds(url,parsed)
            resolve(parsed)
          }catch{reject(Error('Resposta JSON inválida'))}
        })
      })
      req.on('error',reject)
      req.end(payload)
    })
  }
}
