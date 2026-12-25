import {mkdtempSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {routerosHttps} from './routeros-https.mjs'

async function checkStorage(directory){
  const {DatabaseSync}=await import('node:sqlite')
  const scratch=mkdtempSync(join(resolve(directory),'.flashwifi-prova-'))
  const file=join(scratch,'persistencia.sqlite')
  try{
    let db=new DatabaseSync(file)
    try{
      db.exec("CREATE TABLE prova (valor TEXT NOT NULL); BEGIN IMMEDIATE; INSERT INTO prova VALUES ('ok'); COMMIT")
    }finally{db.close()}

    db=new DatabaseSync(file,{readOnly:true})
    try{
      if(db.prepare('SELECT valor FROM prova').get()?.valor!=='ok')throw Error('Reabertura não confirmou a gravação')
    }finally{db.close()}
  }finally{
    rmSync(scratch,{recursive:true,force:true})
  }
}

async function checkPrivateRouter(){
  const get=routerosHttps()
  try{
    await get('GET','/rest/ip/hotspot?.proplist=name')
    return {ok:false,reason:'A API respondeu sem exigir autenticação'}
  }catch(error){
    if(error.status===401||error.status===403)return {ok:true,http:error.status}
    return {ok:false,reason:'TLS ou rota privada indisponível',code:error.code??'ROUTER_UNAVAILABLE'}
  }
}

try{
  const {values}=parseArgs({options:{
    'storage-dir':{type:'string'},
    'probe-router':{type:'boolean'}
  }})
  if(!values['storage-dir'])throw Error('Informe --storage-dir com um diretório de dados existente.')

  const result={node:process.versions.node}
  try{
    await checkStorage(values['storage-dir'])
    result.sqlite={ok:true}
  }catch(error){
    result.sqlite={ok:false,code:error.code??'STORAGE_CHECK_FAILED'}
  }
  if(values['probe-router'])result.router=await checkPrivateRouter()
  const failed=!result.sqlite.ok||result.router?.ok===false
  result.status=failed?'bloqueado':result.router?'preflight-aprovado':'armazenamento-aprovado'
  console.log(JSON.stringify(result))
  process.exitCode=failed?1:0
}catch(error){
  console.error(error.message)
  process.exitCode=1
}
