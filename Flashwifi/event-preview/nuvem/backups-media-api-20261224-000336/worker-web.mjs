import {WorkerEntrypoint} from 'cloudflare:workers'
import template from '../etapa07c2/portal.html'
import adminTemplate from './admin-eventos.html'
import guestTemplate from './convidados-portal.html'
import guestAdminTemplate from './convidados-admin.html'
import device from './worker.mjs'
import {sharedEdge} from './shared-edge.mjs'
import {eventPortal} from './portal-nuvem.mjs'
import {adminEventsPath,eventAdministration} from './admin-eventos.mjs'
import {createOpenGuests,openAdminPath,openDevicePath,openPublicPath} from './convidados.mjs'
import {nativeProbe} from './vinculo-nativo.mjs'
import {singleBrowser,singleDevice,singlePath} from './fluxo-unico.mjs'
import {privateGuestFetch} from './recuperacao-eventos.mjs'
import {eventModePage} from './event-mode-page.mjs'

const portal=eventPortal({template})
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
    if(path.startsWith(adminEventsPath))return adminEvents(request,this.env.EVENT_DB)
    if(path.startsWith(openAdminPath))return guests.admin(request,this.env)
    if(path==='/admin/events/'&&this.env.EVENT_OPEN_ENABLE_REGISTRATION==='true'&&this.env.FLASH_MODE_CONTROL==='exclusive'&&this.env.EVENT_SHARED_EDGE==='true')return eventModePage(request)
    return portal.fetchAdmin(request,this.env)
  }
}
export default {fetch(request,env){
  const path=new URL(request.url).pathname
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
