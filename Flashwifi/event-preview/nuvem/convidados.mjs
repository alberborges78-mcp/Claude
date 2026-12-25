import {updateEvent,readEventSession} from './fila.mjs'
import {code,equal,readBody,sign} from './portal-nuvem.mjs'
import {sendPilotCode,zapConfigured} from './zapzap-nuvem.mjs'
import {eventNavigation,eventSidebar,eventStyles} from './admin-layout.mjs'
import {browserBinding,singleEnabled,singlePath,singlePortalUrl} from './fluxo-unico.mjs'
import {verifyInbox} from './recuperacao-eventos.mjs'
import {sameVerify} from '../../guest-verify-protocol.mjs'
import {readPortal,accentText,logoOrigin} from './portal-settings.mjs'

export const openAdminPath='/admin/events/convidados/'
export const openPublicPath='/convidados/'
export const openDevicePath='/device/events/bind'
export const eventWorkerOrigin='https://flashwifi-eventos-hml-1214.alberborges78.workers.dev'
const coordinatorOrigin='https://flashwifi-api-homologacao.alberborges78.workers.dev'
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const keyPattern=/^[A-Za-z0-9_-]{32,128}$/
const signature=/^[a-f0-9]{64}$/
const termsVersion='2026-12-14'
const serviceVersion='2026-12-23'
const marketingVersion='2026-12-23'
const browserSessionSeconds=86700
export const guestVlanIp=/^10\.88\.80\.[2-9][0-9]$/
export const guestMac=/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
const json=(body,status=200)=>Response.json(body,{status,headers})
const post=request=>request.method==='POST'&&request.headers.get('Origin')===new URL(request.url).origin&&
  request.headers.get('Sec-Fetch-Site')==='same-origin'
const openAccess=['pending','granting','active','revoking']
const escape=value=>value.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))

function bindOrigin(env){
  if(typeof env.EVENT_OPEN_BIND_ORIGIN!=='string'||!/^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(env.EVENT_OPEN_BIND_ORIGIN))return ''
  try{return new URL(env.EVENT_OPEN_BIND_ORIGIN).origin}catch{return ''}
}

const sharedMode=env=>env.FLASH_MODE_CONTROL==='exclusive'||env.EVENT_SHARED_EDGE==='true'
const strongKey=key=>typeof key==='string'&&keyPattern.test(key)
export const registrationConfigured=env=>env.EVENT_OPEN_ENABLE_REGISTRATION==='true'&&Boolean(env.EVENT_DB&&bindOrigin(env))&&
  typeof env.EVENT_DEVICE_ID==='string'&&Boolean(env.EVENT_DEVICE_ID.trim())&&
  strongKey(env.EVENT_OPEN_BIND_KEY)&&strongKey(env.EVENT_PORTAL_HMAC)&&env.EVENT_OPEN_BIND_KEY!==env.EVENT_PORTAL_HMAC&&
  (sharedMode(env)?env.FLASH_MODE_CONTROL==='exclusive'&&env.EVENT_SHARED_EDGE==='true'&&
    singleEnabled(env)&&bindOrigin(env)===env.EVENT_SINGLE_ORIGIN:env.FLASH_DEVICE_ID_SOURCE!=='routerboard')
const registrationScope=(env,purpose)=>'registration-'+(sharedMode(env)?'coordinated-':'')+purpose
const authenticator=(env,event,scope,parts)=>sign(env.EVENT_PORTAL_HMAC,JSON.stringify(['open-guests',scope,event,...parts]))
const eventRow=(env,id)=>env.EVENT_DB.prepare(`SELECT record.name, record.starts, record.ends,
  e.state,e.starts_at,e.ends_at,a.epoch FROM event_open_admissions a
  JOIN event_admin_records record ON record.id=a.event
  JOIN event_cloud_events e ON e.id=a.event
  WHERE a.event=? AND e.device=?`).bind(id,env.EVENT_DEVICE_ID).first()
const available=(event,now)=>event?.state==='active'&&event.starts_at<=now&&event.ends_at>now

async function carouselMarkup(db,eventId,seconds=5){
  const {results}=await db.prepare('SELECT asset_id,position FROM event_portal_assets WHERE event_id=? AND enabled=1 ORDER BY position LIMIT 3').bind(eventId).all()
  const assets=(results||[]).filter(item=>uuid.test(item.asset_id)&&Number.isInteger(item.position)&&item.position>=0&&item.position<=2)
  if(!assets.length)return ''
  const slides=assets.map((asset,index)=>'<img data-slide alt="Imagem '+(index+1)+' do evento" src="/media/events/'+eventId+'/'+asset.asset_id+'" '+(index===0?'':'hidden')+' loading="'+(index===0?'eager':'lazy')+'" decoding="async">').join('')
  return '<section class="event-carousel" id="event-carousel" data-interval="'+(Math.max(2,Math.min(30,Number(seconds)||5))*1000)+'" aria-label="Imagens do evento"><div class="carousel-viewport" aria-live="off">'+slides+'</div></section>'
}
const openWindow=`SELECT 1 FROM event_cloud_events e JOIN event_open_admissions a ON a.event=e.id
  WHERE e.id=? AND e.device=? AND a.epoch=? AND e.state='active' AND e.starts_at<=? AND e.ends_at>?
  AND NOT EXISTS (SELECT 1 FROM event_cloud_sessions old
    WHERE old.device=e.device AND old.event<>e.id AND old.state<>'closed')`

async function checkToken(env,id,scope,raw,now,maxAge,count){
  if(typeof raw!=='string'||raw.length>240)return null
  const fields=raw.split('~')
  const tag=fields.pop()
  const expiry=Number(fields[0])
  if(fields.length!==count||!signature.test(tag??'')||!/^\d{1,12}$/.test(fields[0]??'')||
    expiry<=now||expiry>now+maxAge||!uuid.test(fields[1]??''))return null
  return equal(tag,await authenticator(env,id,scope,fields))?fields:null
}

async function issueToken(env,id,scope,values){
  const fields=values.map(String)
  return [...fields,await authenticator(env,id,scope,fields)].join('~')
}

const hexBytes=hex=>Uint8Array.from(hex.match(/../g),byte=>parseInt(byte,16))
const asHex=bytes=>Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('')
const encoder=new TextEncoder()
const proofKey=async (env,id)=>crypto.subtle.importKey('raw',
  hexBytes(await authenticator(env,id,registrationScope(env,'proof-encryption'),[])),'AES-GCM',false,['encrypt','decrypt'])
const phoneKey=async (env,id)=>crypto.subtle.importKey('raw',
  hexBytes(await authenticator(env,id,registrationScope(env,'phone-encryption'),[])),'AES-GCM',false,['encrypt','decrypt'])

async function sealPhone(env,id,phone){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await phoneKey(env,id),encoder.encode(phone))
  const packed=new Uint8Array(iv.length+cipher.byteLength)
  packed.set(iv);packed.set(new Uint8Array(cipher),iv.length)
  return btoa(String.fromCharCode(...packed)).replaceAll('+','-').replaceAll('/','.').replace(/=+$/,'')
}

async function openPhone(env,id,encoded){
  if(typeof encoded!=='string'||!/^[A-Za-z0-9.-]{48,96}$/.test(encoded))return null
  try{
    const packed=Uint8Array.from(atob(encoded.replaceAll('-','+').replaceAll('.','/')),c=>c.charCodeAt(0))
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:packed.slice(0,12)},await phoneKey(env,id),packed.slice(12))
    return new TextDecoder().decode(clear)
  }catch{return null}
}

async function sealBinding(env,id,ip,mac){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},await proofKey(env,id),encoder.encode(ip+'~'+mac))
  return btoa(String.fromCharCode(...iv,...new Uint8Array(ciphertext)))
    .replaceAll('+','-').replaceAll('/','.').replace(/=+$/,'')
}

async function readBinding(env,id,encoded){
  if(!/^[A-Za-z0-9.-]{72,84}$/.test(encoded))return null
  try{
    const packed=Uint8Array.from(atob(encoded.replaceAll('-','+').replaceAll('.','/')),char=>char.charCodeAt(0))
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:packed.slice(0,12)},await proofKey(env,id),packed.slice(12))
    const [ip,mac]=new TextDecoder().decode(clear).split('~')
    return guestVlanIp.test(ip)&&guestMac.test(mac)?{ip,mac}:null
  }catch{return null}
}

function normalizeRegistrationPhone(raw){
  const value=raw.trim()
  if(!/^\+?[\d(). -]{1,28}$/.test(value))return ''
  const digits=value.replace(/\D/g,'')
  const normalized=value.startsWith('+')?digits:digits.length===11?'55'+digits:''
  if(!/^55[1-9]\d9\d{8}$/.test(normalized))return ''
  return '+'+normalized
}

function information(body,registration=false){
  const name=typeof body?.name==='string'?body.name.trim().replace(/ +/g,' '):''
  const rawPhone=typeof body?.phone==='string'?body.phone:''
  if(name.length<2||name.length>100||/[\p{C}<>]/u.test(name)||!/[\p{L}]/u.test(name)||body.terms!==true)return null
  if(registration){
    const phone=normalizeRegistrationPhone(rawPhone)
    const email=typeof body.email==='string'?body.email.trim().toLowerCase():''
    const [local,domain,extra]=email.split('@')
    if(!phone||email.length>254||local.length>64||extra!==undefined||
      !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local)||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain??'')||
      body.marketing!==undefined)return null
    return {name,phone,email}
  }
  const digits=/^[\d+(). -]{1,22}$/.test(rawPhone)?rawPhone.replace(/\D/g,''):''
  const phone=digits.length===11?'55'+digits:digits
  if(!/^55[1-9]\d9\d{8}$/.test(phone)||typeof body.contact!=='boolean')return null
  return {name,phone,contact:body.contact}
}

const maskPhone=phone=>phone?'•••• '+phone.slice(-4):null
const maskEmail=email=>email?email[0]+'•••@•••':null
const csvCell=value=>{
  let text=String(value??'')
  if(/^[=+\-@\t\r]/.test(text))text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
}
const localDate=seconds=>seconds?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Belem',dateStyle:'short',timeStyle:'short'}).format(new Date(seconds*1000)):''
const sha256=async value=>asHex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))))

// Internal primitives. No HTTP route or provider calls these until delivery is available.
export async function issueGuestEmailToken(db,{event,accessId,emailTag},now){
  const token=asHex(crypto.getRandomValues(new Uint8Array(32)))
  const saved=await db.prepare(`INSERT INTO event_open_email_confirmations AS t
    (access_id,token_hash,issued_at,expires_at,window_start,issued_count)
    SELECT access_id,?,?,?,?,1 FROM event_open_registrations
    WHERE event=? AND access_id=? AND email_tag=? AND email_verified_at IS NULL
    ON CONFLICT(access_id) DO UPDATE SET token_hash=excluded.token_hash,issued_at=excluded.issued_at,
      expires_at=excluded.expires_at,window_start=CASE WHEN t.window_start<=excluded.issued_at-3600
      THEN excluded.issued_at ELSE t.window_start END,issued_count=CASE WHEN t.window_start<=excluded.issued_at-3600
      THEN 1 ELSE t.issued_count+1 END
    WHERE t.consumed_at IS NULL AND t.issued_at<=excluded.issued_at-60
      AND (t.issued_count<3 OR t.window_start<=excluded.issued_at-3600) RETURNING access_id`)
    .bind(await sha256(token),now,now+900,now,event,accessId,emailTag).first()
  return saved?token:null
}

export async function confirmGuestEmail(db,{event,accessId,emailTag,token},now){
  if(typeof token!=='string'||!signature.test(token))return false
  const digest=await sha256(token)
  const [,updated]=await db.batch([
    db.prepare(`UPDATE event_open_email_confirmations SET consumed_at=?
      WHERE access_id=? AND token_hash=? AND consumed_at IS NULL AND expires_at>?
      AND EXISTS (SELECT 1 FROM event_open_registrations
        WHERE access_id=? AND event=? AND email_tag=? AND email_verified_at IS NULL)`)
      .bind(now,accessId,digest,now,accessId,event,emailTag),
    db.prepare(`UPDATE event_open_registrations SET email_verified_at=?
      WHERE access_id=? AND event=? AND email_tag=? AND email_verified_at IS NULL
      AND EXISTS (SELECT 1 FROM event_open_email_confirmations
        WHERE access_id=? AND token_hash=? AND consumed_at=?) RETURNING access_id`)
      .bind(now,accessId,event,emailTag,accessId,digest,now)
  ])
  return updated.results.length===1
}

function html(template,replacements,connect="'self'"){
  const nonce=crypto.randomUUID()
  const text=template.replace(/<!-- (OPEN_[A-Z_]+) -->/g,(marker,key)=>replacements[key]??marker)
    .replaceAll('OPEN_NONCE',nonce)
  return new Response(text,{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':`default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src ${connect}; img-src 'self' ${logoOrigin}; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'`}})
}

export function createOpenGuests({guestTemplate,adminTemplate,clock=()=>Math.floor(Date.now()/1000),sender=sendPilotCode,makeCode=code}){
  const currentEvents=(env,now)=>env.EVENT_DB.prepare(`SELECT e.id,r.name FROM event_cloud_events e
    JOIN event_open_admissions a ON a.event=e.id JOIN event_admin_records r ON r.id=e.id
    WHERE e.device=? AND e.state IN ('active','paused') AND e.starts_at<=? AND e.ends_at>?
    ORDER BY e.starts_at DESC LIMIT 2`).bind(env.EVENT_DEVICE_ID,now,now).all()
  async function router(request,env){
    if(request.method!=='POST')return json({error:'method_not_allowed'},405)
    if(!strongKey(env.EVENT_OPEN_BIND_KEY)||
      !equal(request.headers.get('Authorization'), 'Bearer '+env.EVENT_OPEN_BIND_KEY))return json({error:'unauthorized'},401)
    if(!registrationConfigured(env))return json({error:'bench_unavailable'},503)
    const body=await readBody(request)
    if(!uuid.test(body?.id??'')||typeof body.ip!=='string'||!guestVlanIp.test(body.ip)||
      typeof body.mac!=='string'||!guestMac.test(body.mac))return json({error:'invalid_binding'},400)
    const {id,ip,mac}=body,now=clock()
    const challenge=await checkToken(env,id,registrationScope(env,'challenge'),body.challenge,now,90,3)
    if(!challenge)return json({error:'invalid_challenge'},403)
    const [,sid,epoch]=challenge
    const event=await eventRow(env,id)
    if(!available(event,now)||String(event.epoch)!==epoch)return json({error:'entries_closed'},409)
    const proof=await issueToken(env,id,registrationScope(env,'proof'),
      [Math.min(now+300,event.ends_at),sid,epoch,await sealBinding(env,id,ip,mac)])
    return json({proof})
  }

  async function withdraw(db,env,id,{access=null,sid=null},now,source){
    const {results}=await db.prepare(`SELECT access_id,marketing_phone FROM event_open_registrations
      WHERE event=? AND (access_id=? OR sid=?) AND marketing_consent=1 AND marketing_withdrawn_at IS NULL`)
      .bind(id,access,sid).all()
    if(!results.length)return
    const updates=await Promise.all(results.map(async row=>{
      const tag=strongKey(env.EVENT_PORTAL_HMAC)&&/^\+[1-9]\d{7,14}$/.test(row.marketing_phone??'')
        ?await authenticator(env,id,'phone',[row.marketing_phone]):null
      return db.prepare(`UPDATE event_open_registrations AS r
        SET phone_tag=COALESCE(r.phone_tag,CASE WHEN NOT EXISTS (
          SELECT 1 FROM event_open_registrations other
          WHERE other.event=r.event AND other.phone_tag=? AND other.access_id<>r.access_id
        ) THEN ? END),
        marketing_withdrawn_at=?,marketing_withdrawn_source=?,marketing_phone=NULL
        WHERE event=? AND access_id=? AND marketing_withdrawn_at IS NULL`)
        .bind(tag,tag,now,source,id,row.access_id)
    }))
    await db.batch(updates)
  }

  async function registration(request,env,coordinated=false,body){
    const url=new URL(request.url)
    const [id,action,extra]=url.pathname.slice((coordinated?singlePath:openPublicPath).length).split('/')
    const ready=registrationConfigured(env)
    if(!coordinated&&request.method==='GET'&&id===''&&action===undefined&&ready){
      const current=await currentEvents(env,clock())
      if(current.results.length===1)return new Response(null,{status:307,headers:{
        ...headers,Location:openPublicPath+current.results[0].id
      }})
      return new Response('Nenhum evento disponível neste horário.',{status:404,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}})
    }
    if(!uuid.test(id)||extra!==undefined)return json({error:'not_found'},404)
    if(env.EVENT_OPEN_ENABLE_REGISTRATION!=='true')return action==='session'?json({status:'disabled'}):json({error:'registration_disabled'},403)
    if(!coordinated&&request.method==='GET'&&!action&&ready){
      const event=await eventRow(env,id)
      if(!event)return json({error:'not_found'},404)
      const api=sharedMode(env)?coordinatorOrigin+singlePath+id+'/':''
      const settings=await readPortal(env.EVENT_DB,id)
      const carousel=await carouselMarkup(env.EVENT_DB,id,settings.carouselSeconds)
      return html(guestTemplate,{OPEN_EVENT:escape(settings.title||event.name),OPEN_CAROUSEL:carousel,OPEN_API:api,
        OPEN_ORIGIN:api?escape(bindOrigin(env)):'',OPEN_BRAND:escape(settings.brand),
        OPEN_THEME:settings.theme,OPEN_PRIMARY:settings.primary,OPEN_ACCENT:settings.accent,
        OPEN_ACCENT_TEXT:accentText(settings.accent),OPEN_WELCOME:escape(settings.welcome),
        OPEN_BUTTON:escape(settings.button),OPEN_PRIVACY:escape(settings.privacy),OPEN_CONTACT:escape(settings.contact),
        OPEN_LOGO:settings.logo?'<img class="event-logo" alt="" src="'+escape(settings.logo)+'">':''},api?coordinatorOrigin:undefined)
    }
    if(!coordinated&&(sharedMode(env)||!post(request)))return json({error:'denied'},403)
    if(!['session','state','request','verify'].includes(action))return json({error:'not_found'},404)
    if(!ready||coordinated!==sharedMode(env))return json({status:'disabled'},action==='session'?200:503)
    const db=env.EVENT_DB.withSession?.('first-primary')??env.EVENT_DB
    try{
      await db.batch([
        db.prepare('SELECT access_id,phone_tag,device_mac FROM event_open_registrations LIMIT 0'),
        db.prepare('SELECT access_id FROM event_open_email_confirmations LIMIT 0')
      ])
    }catch{return json({status:'disabled'},503)}
    const now=clock(),device=env.EVENT_DEVICE_ID
    const event=await eventRow({...env,EVENT_DB:db},id)
    if(!event)return json({error:'not_found'},404)
    const scope=registrationScope(env,'session')
    const session=await checkToken(env,id,scope,request.headers.get('X-Event-Session'),now,browserSessionSeconds,2)
    const sid=session?.[1]
    const record=()=>db.prepare(`SELECT (r.marketing_consent=1 AND r.marketing_withdrawn_at IS NULL) AS marketing,
      s.state,s.expires_at FROM event_open_registrations r JOIN event_cloud_sessions s ON s.id=r.access_id
      WHERE r.event=? AND r.sid=? AND s.device=?
      ORDER BY (s.state<>'closed') DESC,r.epoch DESC LIMIT 1`).bind(id,sid,device).first()
    const byDevice=mac=>db.prepare(`SELECT s.id,s.state,s.expires_at FROM event_cloud_sessions s
      WHERE s.event=? AND s.device=? AND (
        EXISTS (SELECT 1 FROM event_open_registrations r
          WHERE r.event=s.event AND r.access_id=s.id AND r.device_mac=?)
        OR (UPPER(s.mac)=? AND EXISTS (SELECT 1 FROM event_open_guests g
          WHERE g.event=s.event AND g.access_id=s.id))
      ) ORDER BY (s.state<>'closed') DESC,s.due_at DESC,s.id LIMIT 1`).bind(id,device,mac,mac).first()
    function accessStatus(row){
      if(!row)return null
      const status=row.state==='active'&&row.expires_at>now&&event.state!=='ended'?'active':
        row.state==='closed'?'closed':row.state==='revoking'||row.expires_at<=now||event.state==='ended'?'closing':'waiting'
      return row.marketing===undefined?{status}:{status,marketing:row.marketing===1}
    }
    const closed=()=>json({status:event.ends_at<=now||event.state==='ended'?'closed':
      event.state==='paused'?'paused':'scheduled'})
    const codeRecord=()=>db.prepare('SELECT * FROM event_open_codes WHERE event=? AND sid=?').bind(id,sid).first()
    const existing=sid?await record():null
    if(action==='session'){
      if(existing)return json(accessStatus(existing))
      if(!available(event,now))return closed()
      const next=sid??crypto.randomUUID()
      const token=await issueToken(env,id,scope,[Math.min(event.ends_at+300,now+browserSessionSeconds),next])
      const challenge=await issueToken(env,id,registrationScope(env,'challenge'),[Math.min(event.ends_at,now+90),next,event.epoch])
      const target=new URL('/confirmar',bindOrigin(env))
      target.search=new URLSearchParams({evento:id,desafio:challenge})
      return json({status:'bind',token,target:target.href})
    }
    if(!sid)return json({error:'invalid_session'},403)
    if(body===undefined)body=await readBody(request)
    if(action==='request'&&body?.withdrawMarketing===true){
      if(!existing)return json({error:'not_found'},404)
      await withdraw(db,env,id,{sid},now,'portal-convidados')
      return json(accessStatus(await record()))
    }
    if(existing && (existing.state==='closed' || (await codeRecord())?.access_id))return json(accessStatus(existing))
    if(!available(event,now))return closed()
    const proof=await checkToken(env,id,registrationScope(env,'proof'),body?.proof,now,300,4)
    const binding=proof&&proof[1]===sid&&proof[2]===String(event.epoch)&&await readBinding(env,id,proof[3])
    if(!binding)return json({status:'rebind'},403)
    const {ip,mac}=binding
    const recovered=await byDevice(mac)
    if(recovered && (recovered.state==='closed' || (await db.prepare('SELECT 1 FROM event_open_codes WHERE access_id=?').bind(recovered.id).first())))return json(accessStatus(recovered))
    const otpStatus=async()=>{
      const row=await codeRecord()
      if(row?.access_id){
        const admitted=await record()??await byDevice(mac)
        return admitted?accessStatus(admitted):{status:'closed'}
      }
      if(!row)return {status:'register'}
      if(row.state==='invalid')return {status:'rebind'}
      if(row.state==='exhausted')return {status:'exhausted'}
      if(row.expires_at<=now)return {status:'expired'}
      if(row.state==='review')return {status:'review'}
      if(row.state==='sending')return {status:'sending'}
      return {status:'verify',expiresAt:row.expires_at,attempts:row.attempts,requestId:row.request_id}
    }
    if(action==='state')return json(await otpStatus())
    const form=information(body,true)
    if(!form)return json({status:'invalid_form'},400)
    const [emailTag,phoneTag,formTag]=await Promise.all([
      authenticator(env,id,'registration-email',[form.email]),
      authenticator(env,id,'phone',[form.phone]),
      authenticator(env,id,'form',[sid,form.phone,form.name,form.email,termsVersion])
    ])
    const submitted=clock()
    if(Number(proof[0])<=submitted)return json({status:'rebind'},403)
    const window=[id,device,event.epoch,now,now]
    if(action==='request'){
      const challenge=makeCode()
      const requestId=crypto.randomUUID()
      const digest=await authenticator(env,id,'otp',[requestId,sid,challenge])
      const reserved=await db.prepare(`INSERT INTO event_open_codes(event,mac,ip,phone_tag,sid,request_id,form_tag,digest,state,attempts,sends,sent_at,expires_at)
        SELECT ?,?,?,?,?,?,?,?,'sending',5,1,?,?
        WHERE EXISTS (${openWindow}) AND NOT EXISTS (
          SELECT 1 FROM event_open_registrations r WHERE r.event=? AND (
            r.sid=? OR r.device_mac=? OR r.email_tag=? OR r.phone_tag=? OR (r.phone_tag IS NULL AND r.marketing_phone=?))
        ) AND NOT EXISTS (
          SELECT 1 FROM event_cloud_sessions WHERE device=? AND (ip=? OR mac=?) AND state<>'closed'
        ) AND NOT EXISTS (
          SELECT 1 FROM event_open_codes WHERE event=? AND ((phone_tag=? AND mac<>?) OR (sid=? AND mac<>?))
        ) AND NOT EXISTS (
          SELECT 1 FROM event_open_guests g JOIN event_cloud_sessions s ON s.id=g.access_id AND s.event=g.event
          LEFT JOIN event_open_codes c ON c.event=g.event AND c.access_id=g.access_id
          WHERE g.event=? AND (UPPER(s.mac)=? OR c.phone_tag=?)
        )
        ON CONFLICT(event,mac) DO UPDATE SET ip=excluded.ip,sid=excluded.sid,request_id=excluded.request_id,
          form_tag=excluded.form_tag,digest=excluded.digest,state='sending',attempts=5,sends=sends+1,
          sent_at=excluded.sent_at,expires_at=excluded.expires_at
        WHERE event_open_codes.phone_tag=excluded.phone_tag AND access_id IS NULL AND sends<3 AND sent_at<=?
          AND (state IN ('invalid','exhausted','review') OR expires_at<=?) RETURNING request_id`)
        .bind(id,mac,ip,phoneTag,sid,requestId,formTag,digest,now,Math.min(event.ends_at,now+180),
          ...window,id,sid,mac,emailTag,phoneTag,form.phone,device,ip,mac,id,phoneTag,mac,sid,mac,
          id,mac,phoneTag,now-60,now).first()
      if(!reserved){
        const current=await otpStatus()
        return ['verify','sending','review','expired','exhausted','rebind','waiting','active','closing','closed'].includes(current.status)?json(current):json({status:'limited'},409)
      }
      let result
      try{result=await sender(env,form.phone,challenge)}catch{result='queued'}
      const delivery=['sent','queued'].includes(result)?result:'review'
      await db.prepare(`UPDATE event_open_codes SET state=?,digest=CASE WHEN ?='review' THEN '' ELSE digest END
        WHERE event=? AND mac=? AND request_id=? AND state='sending'`).bind(delivery,delivery,id,mac,requestId).run()
      return json(await otpStatus())
    }
    if(action==='verify'){
      if(typeof body?.code!=='string'||!/^\d{6}$/.test(body.code))return json({status:'invalid_code'},400)
      const before=await codeRecord()
      if(!before||before.ip!==ip||before.mac!==mac||before.phone_tag!==phoneTag||!equal(before.form_tag,formTag))
        return json({status:'different_registration',attempts:before?.attempts,expiresAt:before?.expires_at,requestId:before?.request_id},403)
      if(before.expires_at<=now)return json({status:'expired'},409)
      if(before.state==='exhausted')return json({status:'exhausted'},409)
      if(before.state==='invalid')return json({status:'rebind'},403)
      if(before.state==='review')return json({status:'review'},409)
      if(before.state==='sending')return json({status:'sending'},409)
      if(before.state!=='sent'&&before.state!=='queued')return json({status:'expired'},409)
      const digest=await authenticator(env,id,'otp',[before.request_id,sid,body.code])
      const access=crypto.randomUUID()
      const source='portal-convidados'
      const phoneCiphertext=await sealPhone(env,id,form.phone)
      const match=`event=? AND mac=? AND request_id=? AND sid=? AND expires_at>? AND state IN ('sent','queued') AND EXISTS (${openWindow})`
      const codeRow=[id,mac,before.request_id,sid,now,...window]
      await db.batch([
        db.prepare(`UPDATE event_open_codes SET state='used',digest='',access_id=? WHERE ${match} AND digest=?
          AND NOT EXISTS (SELECT 1 FROM event_cloud_sessions WHERE device=? AND (ip=? OR mac=?) AND state<>'closed')
          AND NOT EXISTS (SELECT 1 FROM event_open_registrations r WHERE r.event=? AND (
            r.sid=? OR r.device_mac=? OR r.email_tag=? OR r.phone_tag=? OR (r.phone_tag IS NULL AND r.marketing_phone=?)))
          AND NOT EXISTS (SELECT 1 FROM event_open_guests g JOIN event_cloud_sessions s ON s.id=g.access_id AND s.event=g.event
            LEFT JOIN event_open_codes c ON c.event=g.event AND c.access_id=g.access_id
            WHERE g.event=? AND (UPPER(s.mac)=? OR c.phone_tag=?))`)
          .bind(access,...codeRow,digest,device,ip,mac,id,sid,mac,emailTag,phoneTag,form.phone,id,mac,phoneTag),
        db.prepare(`INSERT INTO event_cloud_sessions (id,event,device,mac,ip,expires_at,state,due_at)
          SELECT ?,event,?,mac,ip,?,'pending',? FROM event_open_codes WHERE access_id=?`)
          .bind(access,device,event.ends_at,now,access),
        db.prepare(`INSERT INTO event_open_registrations (access_id,event,sid,epoch,name,phone_mask,email,email_tag,phone_tag,device_mac,
          service_at,service_version,service_source,marketing_consent,marketing_consent_at,marketing_consent_version,
          marketing_consent_source,marketing_phone,phone_ciphertext)
          SELECT id,event,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,NULL,? FROM event_cloud_sessions WHERE id=?`)
          .bind(sid,event.epoch,form.name,maskPhone(form.phone),form.email,emailTag,phoneTag,mac,
            submitted,serviceVersion,source,submitted,marketingVersion,source,phoneCiphertext,access),
        db.prepare(`UPDATE event_open_codes SET attempts=attempts-1,state=CASE WHEN attempts=1 THEN 'exhausted' ELSE state END,
          digest=CASE WHEN attempts=1 THEN '' ELSE digest END WHERE ${match} AND digest<>?`).bind(...codeRow,digest)
      ])
      const admitted=await record()??await byDevice(mac)
      if(admitted)return json(accessStatus(admitted))
      const fresh=await codeRecord()
      if(fresh?.state==='exhausted')return json({status:'exhausted'},409)
      if(fresh&&fresh.state!=='used'&&fresh.attempts<before.attempts)return json({status:'verify',expiresAt:fresh.expires_at,attempts:fresh.attempts,requestId:fresh.request_id,invalid:true})
      return json({status:'limited'},409)
    }
    return json({error:'not_found'},404)
  }

  async function admin(request,env){
    const path=new URL(request.url).pathname.slice(openAdminPath.length)
    if(request.method==='GET'&&path==='')return html(adminTemplate,{
      OPEN_STYLES:eventStyles,OPEN_SIDEBAR:eventSidebar(),OPEN_NAV:eventNavigation('convidados/')
    })
    if(!env.EVENT_DB)return json({error:'Banco de eventos indisponível.'},503)
    const db=env.EVENT_DB, now=clock(), device=env.EVENT_DEVICE_ID
    if(request.method==='GET'&&path==='dados'){
      const {results}=await db.prepare(`SELECT r.id,r.name,r.starts,r.ends,e.state,e.ends_at,
        ((SELECT COUNT(*) FROM event_open_guests g WHERE g.event=r.id)+
         (SELECT COUNT(*) FROM event_open_registrations g WHERE g.event=r.id)) AS guests,
        (SELECT COUNT(*) FROM event_cloud_sessions s WHERE s.event=r.id AND s.state='active' AND s.expires_at>?) AS active,
        (SELECT COUNT(*) FROM event_cloud_sessions s WHERE s.event=r.id AND s.state<>'closed') AS pending
        FROM event_admin_records r LEFT JOIN event_open_admissions a ON a.event=r.id
        LEFT JOIN event_cloud_events e ON e.id=a.event AND e.device=? ORDER BY r.starts DESC,r.id`).bind(now,device??null).all()
      const shared=sharedMode(env)
      const registrationSelected=env.EVENT_OPEN_ENABLE_REGISTRATION==='true'
      let registrationReady=registrationConfigured(env)
      if(registrationReady){
        try{
          await db.batch([
            db.prepare('SELECT access_id,phone_tag,device_mac FROM event_open_registrations LIMIT 0'),
            db.prepare('SELECT access_id FROM event_open_email_confirmations LIMIT 0')
          ])
        }catch{registrationReady=false}
      }
      const single=singleEnabled(env)
      const benchReady=single&&env.EVENT_SINGLE_ENABLE_ZAPZAP==='true'&&zapConfigured(env)
      return json({events:results.map(e=>({...e,expired:e.ends_at!==null&&e.ends_at<=now,
        portalUrl:!e.state?null:registrationSelected?(registrationReady?bindOrigin(env)+openPublicPath+e.id:null):
          shared&&single?singlePortalUrl(env):null})),
        ready:registrationSelected?registrationReady:env.FLASH_DEVICE_ID_SOURCE==='routerboard'?benchReady:single})
    }
    if(request.method==='GET'&&path==='lista'){
      const query=new URL(request.url).searchParams
      const id=query.get('evento'),after=query.get('depois')??''
      if(!uuid.test(id??'')||(after&&!uuid.test(after))||!await eventRow(env,id))return json({error:'Evento indisponível.'},404)
      if(query.get('export')==='csv'){
        if(after)return json({error:'A exportação não aceita paginação.'},400)
        const [registrations,legacy]=await Promise.all([
          db.prepare(`SELECT r.access_id,r.name,r.phone_mask,r.phone_ciphertext,r.email,r.email_verified_at,
            r.service_at,s.state,s.expires_at FROM event_open_registrations r
            JOIN event_cloud_sessions s ON s.id=r.access_id AND s.event=r.event
            WHERE r.event=? AND s.device=? ORDER BY r.access_id`).bind(id,device).all(),
          db.prepare(`SELECT g.access_id,g.name,g.contact_phone,g.verified_at,s.state,s.expires_at
            FROM event_open_guests g JOIN event_cloud_sessions s ON s.id=g.access_id AND s.event=g.event
            WHERE g.event=? AND s.device=? ORDER BY g.access_id`).bind(id,device).all()
        ])
        const rows=[['Nome','Telefone','E-mail','Data do cadastro','Verificação do e-mail','Estado da sessão','Origem']]
        for(const row of registrations.results){
          const phone=row.phone_ciphertext?await openPhone(env,id,row.phone_ciphertext):row.phone_mask
          rows.push([row.name,phone||row.phone_mask,row.email,localDate(row.service_at),
            row.email_verified_at?'Verificado':'Não verificado',
            row.state==='active'&&row.expires_at<=now?'Expirada':row.state,'Cadastro atual'])
        }
        for(const row of legacy.results){
          rows.push([row.name,row.contact_phone||'','',localDate(row.verified_at),
            'Não aplicável',row.state==='active'&&row.expires_at<=now?'Expirada':row.state,'Cadastro anterior'])
        }
        const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')
        return new Response(csv,{headers:{...headers,'Content-Type':'text/csv; charset=utf-8',
          'Content-Disposition':'attachment; filename="convidados-'+id+'.csv"'}})
      }
      const {results}=await db.prepare(`SELECT g.*,s.state,s.expires_at FROM (
          SELECT access_id,event,name,phone_mask,NULL AS contact_phone,email,email_verified_at,
            marketing_consent AND marketing_withdrawn_at IS NULL AS marketing,1 AS registration
          FROM event_open_registrations WHERE event=? AND access_id>?
          UNION ALL
          SELECT access_id,event,name,NULL,contact_phone,NULL,NULL,contact_phone IS NOT NULL,0
          FROM event_open_guests WHERE event=? AND access_id>?
        ) g JOIN event_cloud_sessions s ON s.id=g.access_id AND s.event=g.event
        WHERE s.device=? ORDER BY g.access_id LIMIT 51`).bind(id,after,id,after,device).all()
      return json({guests:results.slice(0,50).map(row=>({
        id:row.access_id,name:row.name,phone:row.phone_mask??maskPhone(row.contact_phone),email:maskEmail(row.email),
        verification:row.email_verified_at!==null?'verified':row.registration?'unverified':'unavailable',
        marketing:Boolean(row.marketing),canWithdraw:Boolean(row.registration&&row.marketing),
        session:row.state==='active'&&row.expires_at<=now?'expired':row.state
      })),next:results.length>50?results[49].access_id:null})
    }
    if(path!=='controle'||!post(request))return json({error:'Operação indisponível.'},403)
    const body=await readBody(request)
    if(!uuid.test(body?.id??''))return json({error:'Selecione um evento.'},400)
    const {id,action}=body
    if(action==='withdraw-marketing'){
      if(!uuid.test(body.access??'')||!await eventRow(env,id))return json({error:'Convidado indisponível.'},404)
      await withdraw(db,env,id,{access:body.access},now,'painel-eventos')
      return json({id})
    }
    if(action==='publish'){
      if(await eventRow(env,id))return json({id})
      if(!device)return json({error:'Identidade do roteador da bancada indisponível.'},503)
      const row=await db.prepare('SELECT starts,ends FROM event_admin_records WHERE id=?').bind(id).first()
      if(!row)return json({error:'Evento cadastrado não encontrado.'},404)
      const start=Date.parse(row.starts+'-03:00')/1000
      const end=Date.parse(row.ends+'-03:00')/1000
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=Math.max(start,now)||end-start>86400){
        return json({error:'Escolha um evento vigente ou futuro com duração de até 24 horas.'},400)
      }
      try{
        const [,,publication]=await db.batch([
          db.prepare('INSERT INTO event_open_admissions(event) VALUES (?) ON CONFLICT DO NOTHING').bind(id),
          db.prepare(`INSERT INTO event_cloud_events VALUES (?,?,'active',?,?,?) ON CONFLICT DO NOTHING`).bind(id,device,start,end,now),
          db.prepare('SELECT device FROM event_cloud_events WHERE id=?').bind(id)
        ])
        if(publication.results[0]?.device!==device){
          return json({error:'Este evento pertence a outro dispositivo. Cadastre um novo evento para a bancada.'},409)
        }
      }catch(error){
        if(String(error.message).includes('event_open_overlap'))return json({error:'A VLAN 80 já tem um evento nesse período ou aguarda revogação.'},409)
        throw error
      }
      return json({id})
    }
    const next={pause:'paused',resume:'active',end:'ended'}[action]
    if(!['paused','active','ended'].includes(next)||!await eventRow(env,id))return json({error:'Evento ou ação indisponível.'},404)
    const updated=await updateEvent(db,{id,device,state:next},now)
    return updated?json(updated):json({error:'O evento já terminou.'},409)
  }

  async function single(request,env,verification){
    const url=new URL(request.url)
    const suffix=url.pathname.slice(singlePath.length)
    if(suffix==='atual'&&request.method==='POST'){
      if(!env.EVENT_DB)return json({error:'unavailable'},503)
      const current=await currentEvents(env,clock())
      return json(current.results.length===1?{status:'event',event:current.results[0]}:{status:'paid'})
    }
    const [id,action,extra]=suffix.split('/')
    if(!uuid.test(id)||extra!==undefined||!env.EVENT_DB)return json({error:'not_found'},404)
    const body=await readBody(request)
    if(env.EVENT_OPEN_ENABLE_REGISTRATION==='true'){
      if(body?.flow!=='registration')return json({error:'registration_required'},403)
      return registration(request,env,true,body)
    }
    const db=env.EVENT_DB,now=clock(),device=env.EVENT_DEVICE_ID
    const event=await eventRow(env,id)
    if(!event)return json({error:'not_found'},404)
    const ready=singleEnabled(env)
    const simulated=env.FLASH_DEVICE_ID_SOURCE!=='routerboard'&&
      id===env.EVENT_SINGLE_SIM_EVENT&&keyPattern.test(env.EVENT_SINGLE_SIM_SECRET??'')
    const send=simulated||(env.EVENT_SINGLE_ENABLE_ZAPZAP==='true'&&zapConfigured(env))
    const scope='single-session'
    const session=ready?await checkToken(env,id,scope,request.headers.get('X-Event-Session'),now,browserSessionSeconds,2):null
    if(action==='session'){
      if(!available(event,now)||!ready){
        const state=event.ends_at<=now||event.state==='ended'?'closed':event.state==='paused'?'paused':
          event.starts_at>now?'scheduled':'disabled'
        return json({status:state})
      }
      const sid=session?.[1]??crypto.randomUUID()
      const token=await issueToken(env,id,scope,[Math.min(event.ends_at+300,now+browserSessionSeconds),sid])
      const binding=await browserBinding(env,{id,sid,epoch:event.epoch,endsAt:event.ends_at,now,ip:body?.ip??null})
      return json(binding.status==='bound'?{status:send?'register':'bound_no_send',token}:{...binding,token})
    }
    if(!session)return json({error:'invalid_session'},403)
    const sid=session[1]
    const window=[id,device,event.epoch,now,now]
    const record=()=>db.prepare('SELECT * FROM event_open_codes WHERE event=? AND sid=?').bind(id,sid).first()
    async function status(){
      const row=await record()
      if(row?.access_id){
        const access=await readEventSession(db,{id:row.access_id,event:id,device})
        if(access?.state==='active'&&access.expires_at>now&&event.state!=='ended')return {status:'active'}
        if(access&&openAccess.includes(access.state))return {status:access.state==='revoking'||event.ends_at<=now||event.state==='ended'?'closing':'waiting'}
        return {status:'closed'}
      }
      if(!available(event,now))return {status:event.state==='paused'?'paused':'closed'}
      if(!row)return {status:'register'}
      if(row.state==='invalid')return {status:'rebind'}
      if(row.state==='exhausted')return {status:'exhausted'}
      if(row.expires_at<=now)return {status:'expired'}
      if(row.state==='review')return {status:'review'}
      if(row.state==='sending')return {status:'sending'}
      return {status:'verify',expiresAt:row.expires_at,attempts:row.attempts,requestId:row.request_id}
    }
    if(!available(event,now))return json(await status())
    if(action!=='request'&&action!=='verify'&&action!=='state')return json({error:'not_found'},404)
    const current=action==='state'?await status():null
    if(current&&['waiting','active','closing','closed'].includes(current.status))return json(current)
    const binding=await browserBinding(env,{id,sid,epoch:event.epoch,now})
    if(binding.status!=='bound'){
      return action==='state'?json(binding):json({status:'rebind'},403)
    }
    if(action==='state')return json(send?current:{status:'bound_no_send'})
    const {ip,mac}=binding
    if(!send)return json({status:'bound_no_send'},action==='state'?200:503)
    const form=information(body)
    if(!form)return json({status:'invalid_form'},400)
    if(simulated&&!/^55919000000(?:37|61)$/.test(form.phone))return json({status:'invalid_form'},400)
    const phoneTag=await authenticator(env,id,'phone',[form.phone])
    const formTag=await authenticator(env,id,'form',[sid,form.phone,form.name,form.contact,termsVersion])
    if(action==='request'){
      const challenge=simulated
        ?String(parseInt((await sign(env.EVENT_SINGLE_SIM_SECRET,JSON.stringify(['single-simulation',id,form.phone]))).slice(0,12),16)%1000000).padStart(6,'0')
        :makeCode()
      const requestId=crypto.randomUUID()
      const digest=await authenticator(env,id,'otp',[requestId,sid,challenge])
      const reserved=await db.prepare(`INSERT INTO event_open_codes(event,mac,ip,phone_tag,sid,request_id,form_tag,digest,state,attempts,sends,sent_at,expires_at)
        SELECT ?,?,?,?,?,?,?,?,'sending',5,1,?,?
        WHERE EXISTS (${openWindow}) AND NOT EXISTS (
          SELECT 1 FROM event_open_codes WHERE event=? AND ((phone_tag=? AND mac<>?) OR (sid=? AND mac<>?))
        ) AND NOT EXISTS (SELECT 1 FROM event_cloud_sessions WHERE device=? AND (ip=? OR mac=?) AND state<>'closed')
        ON CONFLICT(event,mac) DO UPDATE SET ip=excluded.ip,sid=excluded.sid,request_id=excluded.request_id,form_tag=excluded.form_tag,
          digest=excluded.digest,state='sending',attempts=5,sends=sends+1,sent_at=excluded.sent_at,expires_at=excluded.expires_at
        WHERE event_open_codes.phone_tag=excluded.phone_tag AND access_id IS NULL AND sends<3 AND sent_at<=?
          AND (state IN ('invalid','exhausted','review') OR expires_at<=?) RETURNING request_id`)
        .bind(id,mac,ip,phoneTag,sid,requestId,formTag,digest,now,Math.min(event.ends_at,now+180),
          ...window,id,phoneTag,mac,sid,mac,device,ip,mac,now-60,now).first()
      if(!reserved){
        const current=await status()
        return ['sending','verify','waiting','active','review','expired','exhausted','rebind','closing','closed'].includes(current.status)?json(current):json({status:'limited'},409)
      }
      let result
      try{result=simulated?'sent':await sender(env,form.phone,challenge)}catch{result='queued'}
      const delivery=['sent','queued'].includes(result)?result:'review'
      await db.prepare(`UPDATE event_open_codes SET state=?,digest=CASE WHEN ?='review' THEN '' ELSE digest END
        WHERE event=? AND mac=? AND request_id=? AND state='sending'`).bind(delivery,delivery,id,mac,requestId).run()
      return json(await status())
    }
    const verifyResponse=async()=>{
      const current=await status()
      const attempted=current.status==='verify'&&(!verification||current.requestId===body.request_id)
      return json(attempted?{...current,invalid:true}:current)
    }
    if(typeof body?.code!=='string'||!/^\d{6}$/.test(body.code))return json({status:'invalid_code'},400)
    const before=await record()
    if(!before||before.ip!==ip||before.mac!==mac||!equal(before.form_tag,formTag))return json({status:'different_registration',attempts:before?.attempts,expiresAt:before?.expires_at,requestId:before?.request_id},403)
    if(verification&&body.request_id!==before.request_id)return json({status:'expired'},409)
    if(verification?.replay)return verifyResponse()
    const digest=await authenticator(env,id,'otp',[before.request_id,sid,body.code])
    const access=crypto.randomUUID()
    const inbox=verification?verifyInbox(db,verification.op):null
    const match=`event=? AND mac=? AND request_id=? AND sid=? AND expires_at>?
      AND state IN ('sent','queued') AND EXISTS (${openWindow})${inbox?.guard??''}`
    const codeRow=[id,mac,before.request_id,sid,now,...window,...(inbox?.args??[])]
    const results=await db.batch([
      ...(inbox?[inbox.begin]:[]),
      db.prepare(`UPDATE event_open_codes SET state='used',digest='',access_id=? WHERE ${match} AND digest=?
        AND NOT EXISTS (SELECT 1 FROM event_cloud_sessions WHERE device=? AND (ip=? OR mac=?) AND state<>'closed')`)
        .bind(access,...codeRow,digest,device,ip,mac),
      db.prepare(`INSERT INTO event_cloud_sessions (id,event,device,mac,ip,expires_at,state,due_at)
        SELECT ?,event,?,mac,ip,?,'pending',? FROM event_open_codes WHERE access_id=?`)
        .bind(access,device,event.ends_at,now,access),
      db.prepare(`INSERT INTO event_open_guests (event,name,access_id,verified_at,terms_version,contact_phone,contact_at)
        SELECT event,?,access_id,?,?,?,? FROM event_open_codes WHERE access_id=?`)
        .bind(form.name,now,termsVersion,form.contact?form.phone:null,form.contact?now:null,access),
      db.prepare(`UPDATE event_open_codes SET attempts=attempts-1,state=CASE WHEN attempts=1 THEN 'exhausted' ELSE state END,
        digest=CASE WHEN attempts=1 THEN '' ELSE digest END WHERE ${match} AND digest<>?`).bind(...codeRow,digest),
      ...(inbox?[inbox.read]:[])
    ])
    if(inbox){
      const saved=results.at(-1).results[0]
      if(!sameVerify(saved,verification.op))return json({error:'operation_conflict'},409)
      if(saved.outcome==='canceled')return json({error:'operation_canceled'},409)
    }
    return verifyResponse()
  }

  const guard=handler=>async (...args)=>{
    try{return await handler(...args)}catch(e){console.error(e);return json({error:'unavailable'},503)}
  }
  return {guest:guard(registration),single:guard(single),admin:guard(admin),router:guard(router)}
}
