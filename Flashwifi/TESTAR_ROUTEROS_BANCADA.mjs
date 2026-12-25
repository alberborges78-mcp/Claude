import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {routerosHttps} from './event-preview/etapa07c2/routeros-https.mjs'
import {bancadaRouter} from './event-preview/etapa07c2/routeros-bancada.mjs'
import {startLocalBench} from './event-preview/etapa07c2/bancada-local.mjs'

async function main(){
  const [arg,...extra]=process.argv.slice(2)
  if(extra.length||arg!==undefined&&!['--tls','--sessao','--fluxo'].includes(arg))throw Error('Use sem argumento, --tls, --sessao ou --fluxo')
  if(arg==='--tls'){
    try{
      await routerosHttps()('GET','/rest/ip/hotspot?.proplist=name')
      console.log('TLS confirmado. O endpoint respondeu sem pedir credenciais.')
    }catch(error){
      if(error.status!==401&&error.status!==403)throw error
      console.log('TLS confirmado. A API pediu autenticação (HTTP '+error.status+').')
    }
    return
  }
  if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Abra em um terminal interativo')
  const silent=new Writable({write(_data,_encoding,done){done()}})
  const input=createInterface({input:process.stdin,output:silent,terminal:true,historySize:0})
  const stop=new AbortController()
  input.once('SIGINT',()=>stop.abort())
  input.once('close',()=>stop.abort())
  let user,password,ip
  try{
    for(const field of ['Usuário RouterOS','Senha RouterOS','IP do celular na VLAN 80']){
      console.log(field+' (digitação oculta)')
      const value=(await input.question('',{signal:stop.signal})).trim()
      if(!value)throw Error('Campo vazio')
      if(field==='Usuário RouterOS')user=value
      else if(field==='Senha RouterOS')password=value
      else ip=value
    }
  }finally{input.close()}
  try{
    const sessionTest=arg==='--sessao'
    const adapter=bancadaRouter({enabled:true,request:routerosHttps({username:user,password,benchIp:sessionTest||arg==='--fluxo'?ip:undefined})})
    const mac=await adapter.observe(ip)
    console.log('VLAN 80: IP e MAC confirmados pelo DHCP e pelo Hotspot de bancada.')
    if(arg==='--fluxo'){
      const {app,server,url}=await startLocalBench({router:adapter,ip,
        showCode:code=>console.log('Código local de bancada: '+code)})
      console.log('Abra no computador: '+url)
      console.log('A prova usa um código local. Ctrl+C encerra e corta a sessão de bancada.')
      const stopBench=async()=>{
        try{await app.close()}catch{console.error('Revogação precisa ser conferida no MikroTik.');process.exitCode=1}
        server.close()
      }
      process.once('SIGINT',stopBench)
      process.once('SIGTERM',stopBench)
      server.once('close',()=>{
        process.off('SIGINT',stopBench)
        process.off('SIGTERM',stopBench)
      })
      return
    }
    if(sessionTest){
      try{
        await adapter.authorize({ip,verified:true,expectedMac:mac,endsAt:Date.now()+60000})
        console.log('MikroTik: sessão de bancada confirmada pela API.')
      }finally{
        await adapter.cut()
        console.log('MikroTik: revogação confirmada pela API.')
      }
    }
  }finally{password=undefined}
}
try{await main()}catch(error){
  console.error(error.name==='AbortError'?'Consulta cancelada ou prazo excedido.':error.message)
  process.exitCode=1
}
