import {WorkerEntrypoint} from 'cloudflare:workers'
import template from '../etapa07c2/portal.html'
import adminTemplate from './admin-eventos.html'
import guestTemplate from './convidados-portal.html'
import guestAdminTemplate from './convidados-admin.html'
import device from './worker.mjs'
import {sharedEdge} from './shared-edge.mjs'
import {eventPortal} from './portal-nuvem.mjs'
import {eventMediaApi} from './media-api.mjs'
import {adminEventsPath,eventAdministration} from './admin-eventos.mjs'
import {createOpenGuests,openAdminPath,openDevicePath,openPublicPath} from './convidados.mjs'
import {nativeProbe} from './vinculo-nativo.mjs'
import {singleBrowser,singleDevice,singlePath} from './fluxo-unico.mjs'
import {privateGuestFetch} from './recuperacao-eventos.mjs'
import {eventModePage} from './event-mode-page.mjs'

const portal=eventPortal({template})
const media=eventMediaApi()
const adminEvents=eventAdministration({template:adminTemplate})
const guests=createOpenGuests({guestTemplate,adminTemplate:guestAdminTemplate})
// Named entrypoint, never routed from the public fetch handler.
export class EventGuest extends WorkerEntrypoint {
  fetch(request){return privateGuestFetch(request,this.env,guests)}
}
export class EventEdge extends WorkerEntrypoint {
  fetch(request){return sharedEdge(request,this.env)}
}
export class EventAdministration extends WorkerEntrypoint {
  fetch(request){
    const path=new URL(request.url).pathname
    if(path.startsWith('/media/events/')){const parts=path.slice('/media/events/'.length).split('/');if(parts.length===2)return media.public(request,this.env,parts[0],parts[1]);return new Response(null,{status:404})}
    if(path.startsWith(adminEventsPath))return adminEvents(request,this.env)
    if(path.startsWith(openAdminPath))return guests.admin(request,this.env)
    if(path==='/admin/events/'&&this.env.EVENT_OPEN_ENABLE_REGISTRATION==='true'&&this.env.FLASH_MODE_CONTROL==='exclusive'&&this.env.EVENT_SHARED_EDGE==='true')return eventModePage(request)
    return portal.fetchAdmin(request,this.env)
  }
}
export default {
async scheduled(controller,env,ctx){
  ctx.waitUntil(media.reconcile(env,{limit:50}).then(result=>{
    if(!result.ok)console.error('event_media_reconcile_incomplete',{processed:result.processed,failures:result.failures})
  }).catch(error=>console.error('event_media_reconcile_failed',error?.message||'unknown')))
},
async fetch(request,env){
  const path=new URL(request.url).pathname
  const asset=path.match(/^\/media\/events\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/i)
  if(asset)return media.public(request,env,asset[1],asset[2])
  // The bridge can read the portal and exchange signed challenges. Registration still goes through EventGuest.
  if(env.EVENT_OPEN_ENABLE_REGISTRATION==='true'){
    if(path===openDevicePath)return guests.router(request,env)
    if(path.startsWith(openPublicPath)&&request.method==='GET')return guests.guest(request,env)
  }
  if(env.FLASH_MODE_CONTROL==='exclusive'||env.EVENT_SHARED_EDGE==='true')return Response.json({error:'private_only'},{status:404})
  if(path.startsWith(singlePath))return singleBrowser(request,env,guests)
  if(path.startsWith('/device/events/single/'))return singleDevice(request,env)
  if(path.startsWith('/prova-nativa/'))return nativeProbe(request,env)
  if(path===openDevicePath)return guests.router(request,env)
  if(path.startsWith(openPublicPath))return guests.guest(request,env)
  return path.startsWith('/device/')?device.fetch(request,env):portal.fetch(request,env)
}}

