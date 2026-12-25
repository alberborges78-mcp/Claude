import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {preloginFirewallFields,routerosPreloginInventory} from '../etapa07c2/routeros-https.mjs'

const server='hotspot-bancada'
const portal='bancada-flashwifi.sevenservicos-ap.com.br'
const vlan='vlan80-bancada'

const appliesToVlan=value=>!value||value===vlan||value.startsWith('!')
const safeAssetPath=value=>/^\/?(?:flash\/)?hotspot-bancada[-A-Za-z0-9_/]*$/.test(value)

export async function inventarioPrelogin(get){
  async function rows(path,fields,filter){
    const url='/rest/'+path+'?'+new URLSearchParams({'.proplist':fields,...filter})
    const result=await get('GET',url)
    if(!Array.isArray(result))throw Error('Resposta de inventário inválida para '+path)
    return result
  }

  const [hotspots,active,dns,walledGarden,filter,mangle,ipv6]=await Promise.all([
    rows('ip/hotspot','name,interface,profile,disabled',{name:server}),
    rows('ip/hotspot/active','server',{server}),
    rows('ip/dns/static','name,type,address,ttl,disabled,match-subdomain',{name:portal}),
    rows('ip/hotspot/walled-garden/ip','comment,server,disabled,dynamic,action,src-address,dst-host,dst-address,dst-port,protocol',{server}),
    rows('ip/firewall/filter',preloginFirewallFields,{chain:'forward'}),
    rows('ip/firewall/mangle',preloginFirewallFields,{chain:'forward'}),
    rows('ipv6/firewall/filter',preloginFirewallFields,{chain:'forward'})
  ])
  if(hotspots.length!==1||hotspots[0]?.name!==server||!hotspots[0].profile||
     active.some(row=>row.server!==server)||dns.some(row=>row.name!==portal)||
     walledGarden.some(row=>row.server!==server)){
    throw Error('Inventário retornou registros fora do escopo de hotspot-bancada')
  }
  const hotspot=hotspots[0]
  const profiles=await rows('ip/hotspot/profile','name,dns-name,hotspot-address,html-directory,html-directory-override,login-by,ssl-certificate',{name:hotspot.profile})
  if(profiles.length!==1||profiles[0]?.name!==hotspot.profile)throw Error('Perfil do Hotspot não confirmado')
  const profile=profiles[0]
  const certificateName=profile['ssl-certificate']
  const folder=profile['html-directory-override']||profile['html-directory']
  const names=safeAssetPath(folder)
    ?['login.html','rlogin.html','alogin.html','api.json'].map(name=>folder.replace(/^\/|\/$/g,'')+'/'+name)
    :[]
  const [certificate,files]=await Promise.all([
    !certificateName||certificateName==='none'?[]:rows('certificate','name,common-name,subject-alt-name,invalid-before,invalid-after,trusted,expired',{name:certificateName}),
    Promise.all(names.map(async name=>{
      const matches=await rows('file','name,type,size',{name})
      if(matches.some(row=>row.name!==name))throw Error('Resultado de arquivo fora da pasta do Hotspot')
      return {nome:name,instalado:matches.length===1,tamanho:matches[0]?.size}
    }))
  ])
  if(certificate.some(row=>row.name!==certificateName))throw Error('Certificado fora do perfil do Hotspot')

  function relevantRules(rules){
    if(rules.some(rule=>rule.chain!=='forward'))throw Error('Cadeia de firewall divergente')
    return rules.flatMap((rule,index)=>{
      if(appliesToVlan(rule['in-interface'])&&appliesToVlan(rule['out-interface']))return [{ordem:index+1,...rule}]
      return []
    })
  }

  return {hotspot,profile,sessoesAtivas:active.length,dns,certificate,files,walledGarden,
    filter:relevantRules(filter),mangle:relevantRules(mangle),ipv6:relevantRules(ipv6)}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  let credentials
  try {
    credentials=JSON.parse(readFileSync(0,'utf8'))
    const result=await inventarioPrelogin(routerosPreloginInventory({
      username:credentials.username,password:credentials.password
    }))
    console.log(JSON.stringify(result,null,2))
  } catch(error) {
    console.error(error instanceof SyntaxError?'Entrada de credenciais inválida.':error.message)
    process.exitCode=1
  }
}
