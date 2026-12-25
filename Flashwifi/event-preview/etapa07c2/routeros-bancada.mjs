import {randomBytes} from 'node:crypto'

const server='hotspot-bancada'
const macPattern=/^(?:[\da-f]{2}:){5}[\da-f]{2}$/i
const idPattern=/^\*[\da-f]+$/i
const validIp=ip=>typeof ip==='string'&&/^10\.88\.80\.(?:[2-9]\d)$/.test(ip)
const menu='/rest/ip/hotspot'
const query=(path,fields,filters)=>path+'?'+new URLSearchParams({'.proplist':fields,...filters})
const exactlyOne=rows=>Array.isArray(rows)&&rows.length===1?rows[0]:undefined
const ownedPath=(path,row)=>{
  if(!idPattern.test(row?.['.id']||''))throw Error('Identificador do RouterOS inválido')
  return path+'/'+row['.id']
}

// request é uma função administrativa injetada no servidor. Nenhuma rota pública usa este módulo.
export function bancadaRouter({enabled=false,request,clock=Date.now,eventProbe=false}={}){
  if(enabled!==true||typeof request!=='function')throw Error('Adaptador de bancada desativado')
  let attempt,pending,stopped=false

  async function observe(ip){
    if(!validIp(ip))throw Error('IP fora do pool da bancada')
    const [hosts,leases]=await Promise.all([
      request('GET',query(menu+'/host','server,address,mac-address',{server,address:ip})),
      request('GET',query('/rest/ip/dhcp-server/lease','server,address,status,active-mac-address',
        {server:'dhcp-bancada',address:ip,status:'bound'}))
    ])
    const host=exactlyOne(hosts),lease=exactlyOne(leases),mac=host?.['mac-address']
    if(host?.server!==server||host.address!==ip||!macPattern.test(mac||'')||
       lease?.server!=='dhcp-bancada'||lease.address!==ip||lease.status!=='bound'||
       lease['active-mac-address']?.toUpperCase()!==mac.toUpperCase())throw Error('Vínculo da bancada não confirmado')
    return mac.toUpperCase()
  }

  async function active({user,ip,mac}){
    const rows=await request('GET',query(menu+'/active','.id,server,user,address,mac-address',{server,user}))
    if(!Array.isArray(rows)||rows.some(row=>row.server!==server||row.user!==user||
       row.address!==ip||row['mac-address']?.toUpperCase()!==mac))throw Error('Sessão não pertence à bancada')
    return rows
  }

  async function cleanup(){
    if(!attempt?.user)return
    const {user,mac}=attempt
    const rows=await request('GET',query(menu+'/user','.id,name,server,mac-address',{name:user,server}))
    if(!Array.isArray(rows)||(rows.length>0&&(!exactlyOne(rows)||rows[0].name!==user||
       rows[0].server!==server||rows[0]['mac-address']?.toUpperCase()!==mac)))throw Error('Usuário não pertence à bancada')
    if(rows.length)await request('PATCH',ownedPath(menu+'/user',rows[0]),{disabled:'true'})
    for(const row of await active(attempt))await request('DELETE',ownedPath(menu+'/active',row))
    if((await active(attempt)).length)throw Error('Corte de sessão não confirmado')
  }

  async function grant({ip,verified,endsAt,expectedMac}={}){
    if(verified!==true||!Number.isFinite(endsAt)||endsAt-clock()<1000)throw Error('Login ou prazo inválido')
    if(attempt)throw Error('Prova já iniciada')
    attempt={ip}
    const mac=await observe(ip)
    if(expectedMac!==undefined&&mac!==expectedMac)throw Error('Aparelho diferente do que iniciou o login')
    const seconds=Math.min(eventProbe?180:60,Math.floor((endsAt-clock())/1000))
    if(stopped||seconds<1)throw Error('Evento encerrado')
    const user='bench80-'+randomBytes(8).toString('hex'),password=randomBytes(24).toString('hex')
    Object.assign(attempt,{user,mac})
    try {
      await request('PUT',menu+'/user',{name:user,password,server,address:ip,'mac-address':mac,
        'limit-uptime':seconds+'s',comment:'FlashWiFi bancada - adaptador de prova'})
      if(await observe(ip)!==mac||stopped||clock()>=endsAt)throw Error('Contexto do aparelho ou evento mudou')
      await request('POST',menu+'/active/login',{ip,user,password,'mac-address':mac})
      if((await active(attempt)).length!==1||stopped||clock()>=endsAt)throw Error('Autorização não confirmada')
      return {authorized:true}
    } catch {
      try{await cleanup()}catch{throw Error('Falha na autorização. Revogação precisa ser conferida')}
      throw Error('Autorização recusada ou não confirmada')
    }
  }

  async function authorize(input){
    if(pending||stopped)throw Error('Prova já iniciada ou encerrada')
    pending=grant(input)
    return pending
  }

  async function cut(){
    stopped=true
    if(pending)await pending.catch(()=>{})
    await cleanup()
  }

  return {observe,authorize,cut}
}
