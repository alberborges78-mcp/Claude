import {claimEventJob,eventQueueReady} from './fila.mjs'
import {processEventJob} from './worker.mjs'
import {processSingleDevice,singleEnabled} from './fluxo-unico.mjs'
import {registrationConfigured} from './convidados.mjs'
import {zapConfigured} from './zapzap-nuvem.mjs'

export async function sharedEdge(request,env,now=Math.floor(Date.now()/1000)){
  if(env.EVENT_SHARED_EDGE!=='true'||!env.EVENT_DB||!env.EVENT_DEVICE_ID){
    return Response.json({error:'edge_disabled'},{status:503})
  }
  const path=new URL(request.url).pathname
  if(path==='/readiness'){
    if(request.method!=='GET')return Response.json({error:'method'},{status:405,headers:{Allow:'GET'}})
    const headers={'Cache-Control':'no-store'}
    try{
      const expected=request.headers.get('X-Flash-Router-ID')
      if(expected!==null){
        const registration=registrationConfigured(env)
        const legacy=!registration&&singleEnabled(env)&&env.EVENT_SINGLE_ENABLE_ZAPZAP==='true'&&zapConfigured(env)
        if(env.EVENT_DEVICE_ID!==expected||request.headers.get('X-Flash-Portal-Origin')!==env.EVENT_SINGLE_ORIGIN||
            !singleEnabled(env)||(!legacy&&!registration)){
          return Response.json({error:'event_configuration_incomplete'},{status:503,headers})
        }
        const schema=await env.EVENT_DB.batch([
          ...(legacy?[env.EVENT_DB.prepare('SELECT identity FROM event_guest_verify_receiver WHERE singleton=1')]:[]),
          ...(registration?[
            env.EVENT_DB.prepare('SELECT access_id,phone_tag,device_mac FROM event_open_registrations LIMIT 0'),
            env.EVENT_DB.prepare('SELECT access_id FROM event_open_email_confirmations LIMIT 0')
          ]:[]),
          env.EVENT_DB.prepare('SELECT nonce FROM event_cloud_grant_permits LIMIT 0'),
          env.EVENT_DB.prepare("SELECT 1 FROM event_cloud_sessions WHERE device<>? AND state<>'closed' LIMIT 1").bind(expected)
        ])
        const permitsIndex=(legacy?1:0)+(registration?2:0)
        const foreignSessions=schema[permitsIndex+1]
        if((legacy&&!schema[0].results[0]?.identity)||foreignSessions.results.length){
          return Response.json({error:'event_configuration_incomplete'},{status:503,headers})
        }
      }
      return Response.json({ready:await eventQueueReady(env.EVENT_DB,env.EVENT_DEVICE_ID,now)},{headers})
    }catch{
      return Response.json({error:'readiness_unavailable'},{status:503,headers})
    }
  }
  if(path==='/device/events/maintenance'&&request.method==='POST'){
    return Response.json({job:await claimEventJob(env.EVENT_DB,env.EVENT_DEVICE_ID,now,true)})
  }
  return path.startsWith('/device/events/single/')
    ?processSingleDevice(request,env,now)
    :processEventJob(request,env,now)
}
