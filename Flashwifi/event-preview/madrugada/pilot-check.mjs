// Diagnóstico local. Nenhuma consulta ao provedor, leitura de arquivos de configuração ou envio.
import {userInfo} from 'node:os'
import {join} from 'node:path'
import {existsSync,lstatSync,realpathSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {FIRST_TRIAL,trialModes,reservationPath,earlierTrialsCompleted} from '../integracao03/pilot07.mjs'

const required=['ZAPZAP_INSTANCE_ID','ZAPZAP_API_KEY','ZAPZAP_API_SECRET']
export function readiness(present,reserved,unsafe=false){
 const missing=required.filter(k=>!present(k))
 const gate=present('FLASHWIFI_07C2_ENABLED')
 return {missing,gate,reserved,unsafe,canStart:!missing.length&&gate&&!reserved&&!unsafe}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const base=join(userInfo().homedir,'Backups','Flashwifi','Piloto07C2')
 const mode=process.env.FLASHWIFI_07C2_ENABLED
 let unsafe=true,reserved=true,missingPrevious=false
 try{
  unsafe=existsSync(base)&&realpathSync.native(base)!==base
  if(!unsafe){
   if(trialModes.includes(mode))missingPrevious=!earlierTrialsCompleted(base,mode)
   try{lstatSync(reservationPath(base,trialModes.includes(mode)?mode:FIRST_TRIAL))}
   catch(e){if(e.code==='ENOENT')reserved=false}
  }
 }catch{}
 const info=readiness(k=>k==='FLASHWIFI_07C2_ENABLED'?trialModes.includes(mode):Object.hasOwn(process.env,k),reserved,unsafe)
 console.log('Diagnóstico local por presença. Instância e entrega não consultadas.')
 if(info.unsafe)console.log('Diretório não confirmado. Abertura bloqueada.')
 else if(info.reserved)console.log('Reserva existente ou indisponível. Não repetir o envio.')
 if(info.missing.length)console.log('Ausentes · '+info.missing.join(', '))
 if(!info.gate)console.log('Ativação ausente ou inválida · FLASHWIFI_07C2_ENABLED')
 if(missingPrevious)console.log('Uma tentativa anterior não tem reserva nesta pasta.')
 if(!info.canStart||missingPrevious)console.log('Piloto bloqueado. Provisionamento e revisão exclusivos do proprietário.')
 else if(process.argv.length===3&&process.argv[2]==='--abrir'){
  const {startPilot}=await import('../etapa07c2/server.mjs')
  await startPilot()
 }else console.log('Nomes presentes. Para validação local pelo processo dedicado use --abrir. Nenhum envio automático.')
}
