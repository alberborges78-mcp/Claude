import {updateEvent,readEventSession} from './fila.mjs'
import {sendPilotCode,zapConfigured} from './zapzap-nuvem.mjs'
import {eventNavigation,eventSidebar,eventStyles} from './admin-layout.mjs'

const encoder=new TextEncoder()
const modes=['pending','granting','active','revoking']
const mac=/^(?:[A-Fa-f\d]{2}:){5}[A-Fa-f\d]{2}$/
const token=/^[A-Za-z0-9_-]{32,128}$/
const name=/^[A-Za-z0-9_-]{1,80}$/
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store',...headers}})

export function equal(a,b){
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false
  let delta=0
  for(let i=0;i<a.length;i++)delta|=a.charCodeAt(i)^b.charCodeAt(i)
  return delta===0
}

export async function sign(secret,value){
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  return hex(await crypto.subtle.sign('HMAC',key,encoder.encode(value)))
}

export function code(){
  const sample=new Uint32Array(1)
  do{crypto.getRandomValues(sample)}while(sample[0]>=4294000000)
  return String(sample[0]%1000000).padStart(6,'0')
}

export async function readBody(request){
  if(request.headers.get('content-type')!=='application/json')return null
  const reader=request.body?.getReader()
  if(!reader)return null
  const decoder=new TextDecoder()
  let text='',size=0
  try{
    for(;;){
      const chunk=await reader.read()
      if(chunk.done)break
      size+=chunk.value.length
      if(size>1024){await reader.cancel();return null}
      text+=decoder.decode(chunk.value,{stream:true})
    }
    const body=JSON.parse(text+decoder.decode())
    return body&&typeof body==='object'&&!Array.isArray(body)?body:null
  }catch{return null}
  finally{reader.releaseLock()}
}

function configuredGuests(env){
  let guests
  try{
    guests=env.EVENT_PILOT_GUESTS?JSON.parse(env.EVENT_PILOT_GUESTS):[
      {hash:env.EVENT_PILOT_PHONE_SHA256,ip:env.EVENT_PILOT_IP,mac:env.EVENT_PILOT_MAC,invite:env.EVENT_PILOT_INVITE}
    ]
  }catch{return null}
  if(!Array.isArray(guests)||guests.length<1||guests.length>2)return null
  if(!guests.every(guest=>guest&&/^[a-f0-9]{64}$/.test(guest.hash??'')&&
    /^10\.88\.80\.[2-9]\d$/.test(guest.ip??'')&&mac.test(guest.mac??'')&&token.test(guest.invite??'')&&
    (guests.length===1||/^\d{4}$/.test(guest.suffix??''))))return null
  if(['hash','ip','mac','invite'].some(key=>new Set(guests.map(guest=>guest[key].toUpperCase())).size!==guests.length))return null
  return guests
}

function page(template,guests,operator,adminBase,guestOrigin){
  const nonce=crypto.randomUUID()
  let html=template.replaceAll('\r\n','\n')
    .replace("fetch('/'+path", "fetch((operatorOnly?"+"\x27"+adminBase+"/\x27"+":'/')+path")
    .replace("let session=JSON.parse", "const fragment=new URLSearchParams(location.hash.slice(1)); if(fragment.has('convite')){sessionStorage.setItem('fwInvite',fragment.get('convite'));history.replaceState(null,'',location.pathname)}\nlet session=JSON.parse")
    .replace("'X-Session':session.sid||''","'X-Invite':sessionStorage.getItem('fwInvite')||'','X-Session':session.sid||''")
    .replace(/^ if\(!confirm\(localBench\?.*\)return\r?\n/m,'')
    .replace('Envio em processamento. ','Abra seu WhatsApp e cole o código recebido aqui. ')
    .replace('Resultado incerto. Solicite revisão antes de prosseguir. Envio bloqueado.','Não foi possível solicitar o código. Avise o responsável pelo evento.')
    .replace('PILOTO 07C.2','HOMOLOGAÇÃO')
    .replace('Evento de teste local · Somente o operador autorizado pode solicitar uma mensagem para o número final 1173.','Portal de homologação do FlashWiFi para o aparelho convidado.')
    .replace('Uma única tentativa de envio. A validação libera apenas uma sessão simulada, sem conexão real à internet.','SEVEN SERVIÇOS TECNOLOGIA')
    .replace('</style>','#pilot-note{margin-top:16px;color:#a4bdd6;letter-spacing:.08em;font-weight:600}</style>')
    .replace('el(\'pilot-note\').hidden=!!resultHeading','el(\'pilot-note\').hidden=false')
  if(operator){
    const links=guests.map(guest=>'<p><a href="'+guestOrigin+'/evento#convite='+guest.invite+'">Abrir portal do convidado'+
      (guest.suffix?' · final '+guest.suffix:'')+'</a></p>').join('')
    const controls='<section id="bench-controls" aria-label="Controles do evento de bancada"><h2>Controles do evento</h2><p id="bench-state" role="status">Consultando entradas…</p><p id="event-participant-count" aria-live="polite"></p><button id="start-event" disabled>Iniciar evento</button><button id="pause-entry" disabled>Suspender entradas</button><button id="resume-entry" disabled>Retomar entradas</button><button id="end-event" disabled>Encerrar evento</button>'+links+'</section>'
    html=html.replace('</style>','main>nav a,#bench-controls a,#bench-controls a:visited{color:#8ff4df;font-weight:700;text-underline-offset:.18em}</style>')
    html=html.replace('<main>','<main data-local-bench="true" data-operator-only="true">')
      .replace('Verifique seu WhatsApp','Evento FlashWiFi')
      .replace('Portal de homologação do FlashWiFi para o aparelho convidado.','Inicie o evento e acompanhe a confirmação da sessão pelo MikroTik.')
      .replace("  const scheduled=s.status==='scheduled'",
        "  const counts=el('event-participant-count')\n  counts.textContent=(s.participants??0)+' participante(s) · '+(s.activeSessions??0)+' sessão(ões) ativa(s)'\n  const scheduled=s.status==='scheduled'")
      .replace('<!-- Controles da bancada -->',controls)
    if(guestOrigin)html=html
      .replace(/<style nonce="NONCE">[\s\S]*?<\/style>/,()=>'<style nonce="NONCE">'+eventStyles+
        '#start,#challenge{display:none}#bench-controls p{margin:8px 0}#bench-controls button{margin:4px 8px 4px 0}</style>')
      .replace('<main data-', '<body><div class="shell event-shell">'+eventSidebar()+'<main data-')
      .replace(/<header>.*?<\/header>/,()=>eventNavigation(''))
      .replace('<section id="bench-controls"', '<section class="panel" id="bench-controls"')
      .replace('</main>', '</main></div>')
      .replace('</script></html>', '</script></body></html>')
  }else{
    html=html.replace('<main>','<main data-event-probe="true">')
      .replace("networkActive:'Acesso autorizado!'","networkActive:'Código validado!'")
      .replace("states.networkActive='Bem-vindo à FlashWiFi! Seu acesso à internet está ativo.'","states.networkActive='Feche esta tela para continuar navegando.'")
      .replace('Código validado. Aguardando o MikroTik.','Código validado. Você pode fechar esta tela. A liberação da internet está em andamento.')
      .replace("el('close-note').hidden=!resultHeading","el('close-note').hidden=!resultHeading||s.status==='networkActive'")
      .replace("clearTimeout(timer)\n const ready=","clearTimeout(timer)\n portal.dataset.status=s.status\n const ready=")
      .replace("const r=await fetch((operatorOnly?", "const controller=path==='state'?new AbortController():null\n const stateDeadline=controller?setTimeout(()=>controller.abort(),4500):null\n try{\n const r=await fetch((operatorOnly?")
      .replace("method:'POST',headers:{","method:'POST',signal:controller?.signal,headers:{")
      .replace("return r.json()\n}","return await r.json()\n }finally{clearTimeout(stateDeadline)}\n}")
      .replace("async function refresh(){\n const current","async function refresh(){\n clearTimeout(timer)\n const current")
      .replace("catch{if(current===revision)show({status:'error'})}\n}\nel('send')",
        "catch{if(current===revision){\n  if(portal.dataset.status==='networkPending')timer=setTimeout(refresh,2000)\n  else show({status:'error'})\n }}\n}\nfunction refreshPendingAccess(){\n if(!document.hidden&&portal.dataset.status==='networkPending')refresh()\n}\nwindow.addEventListener('pageshow',refreshPendingAccess)\ndocument.addEventListener('visibilitychange',refreshPendingAccess)\nel('send')")
  }
  return new Response(html.replaceAll('NONCE',nonce),{headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'self'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'"
  }})
}

export function eventPortal({template,clock=()=>Math.floor(Date.now()/1000),sender=sendPilotCode}){
  async function handle(request,env,integrated=false){
    const url=new URL(request.url)
    const {origin}=url
    const adminBase=integrated?'/admin/events':'/painel'
    if(integrated&&!url.pathname.startsWith(adminBase+'/'))return json({error:'not_found'},404)
    const pathname=integrated?'/painel'+url.pathname.slice(adminBase.length):url.pathname
    const guestOrigin=integrated?env.EVENT_GUEST_ORIGIN:''
    if(integrated&&guestOrigin!=='https://flashwifi-eventos-hml-1214.alberborges78.workers.dev'){
      return json({error:'pilot_unconfigured'},503)
    }
    if(!['/evento','/painel','/painel/','/painel/session','/painel/state','/painel/bench-control','/session','/state','/request','/verify'].includes(pathname)){
      return json({error:'not_found'},404)
    }
    const db=env.EVENT_DB,id=env.EVENT_PILOT_ID,device=env.EVENT_DEVICE_ID,guests=configuredGuests(env)
    if(!db||!name.test(id||'')||!name.test(device||'')||!token.test(env.EVENT_OPERATOR_PASSWORD||'')||
       !token.test(env.EVENT_PORTAL_HMAC||'')||!guests){
      return json({error:'pilot_unconfigured'},503)
    }
    const operator=pathname==='/painel'||pathname.startsWith('/painel/')
    const basic='Basic '+btoa('operador:'+env.EVENT_OPERATOR_PASSWORD)
    if(operator&&!integrated&&!equal(request.headers.get('authorization'),basic)){
      return json({error:'unauthorized'},401,{'WWW-Authenticate':'Basic realm="FlashWiFi homologacao", charset="UTF-8"'})
    }
    if(request.method==='GET'&&['/evento','/painel','/painel/'].includes(pathname))return page(template,guests,operator,adminBase,guestOrigin)
    if(request.method!=='POST'||request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')!=='same-origin'){
      return json({error:'denied'},403)
    }
    const guest=operator?null:guests.find(item=>equal(request.headers.get('x-invite'),item.invite))
    if(!operator&&!guest)return json({error:'invalid_invite'},403)
    const now=clock()
    const signSession=sid=>sign(env.EVENT_PORTAL_HMAC,[id,operator?'admin':guest.hash,sid].join('|'))
    const sid=request.headers.get('x-session')||''
    const validSession=/^\d{1,12}\.[0-9a-f-]{36}$/.test(sid)&&Number(sid.split('.')[0])>now&&
      equal(request.headers.get('x-csrf'),await signSession(sid))
    if(pathname.endsWith('/session')){
      if(validSession)return json({sid,csrf:request.headers.get('x-csrf')})
      const fresh=(now+900)+'.'+crypto.randomUUID()
      return json({sid:fresh,csrf:await signSession(fresh)})
    }
    if(!validSession)return json({error:'invalid_session'},403)

    const event=()=>db.prepare(`SELECT state,ends_at FROM event_cloud_events WHERE id=? AND device=?`).bind(id,device).first()
    const otp=()=>db.prepare(
      'SELECT session,state,expires_at,attempts,access_id FROM event_cloud_guest_codes WHERE event=? AND guest=?'
    ).bind(id,guest.hash).first()
    async function state(){
      const e=await event()
      if(!e)return {status:'scheduled'}
      const ended=e.state==='ended'||e.ends_at<=now
      const admissionsPaused=e.state==='paused'
      if(operator){
        const counts=await db.prepare(
          "SELECT COUNT(*) participants, COUNT(CASE WHEN state='active' AND expires_at>? THEN 1 END) activeSessions, "+
          "COUNT(CASE WHEN state IN ('pending','granting','active','revoking') THEN 1 END) openSessions "+
          "FROM event_cloud_sessions WHERE event=? AND device=?"
        ).bind(now,id,device).first()
        let status='ready'
        if(ended)status=counts.openSessions?'networkClosing':'closed'
        else if(counts.activeSessions)status='networkActive'
        else if(admissionsPaused)status='paused'
        else if(counts.openSessions)status='networkPending'
        else if(!zapConfigured(env))status='disabled'
        return {status,admissionsPaused,participants:counts.participants,activeSessions:counts.activeSessions}
      }
      const c=await otp()
      const status=label=>({status:label,admissionsPaused})
      const own=c?.session===sid
      if(c?.access_id&&own){
        const access=await readEventSession(db,{id:c.access_id,event:id,device})
        if(ended&&access&&modes.includes(access.state))return status('networkClosing')
        if(access?.state==='active'&&access.expires_at>now)return status('networkActive')
        if(!ended&&access&&['pending','granting'].includes(access.state))return status('networkPending')
        if(!ended&&access?.state==='revoking')return status('networkClosing')
        if(!ended&&access?.state==='closed')return status('networkReview')
      }
      if(ended)return status('closed')
      if(admissionsPaused)return status('paused')
      if(!c)return status(zapConfigured(env)?'ready':'disabled')
      if(!own)return status('locked')
      if(c.state==='sending')return status(c.expires_at<=now?'review':'pending')
      if(['sent','queued'].includes(c.state)){
        if(c.expires_at<=now)return status('expired')
        return {...status(c.state==='sent'?'accepted':'queued'),seconds:c.expires_at-now,attempts:c.attempts,received:c.attempts<5}
      }
      return status(c.state==='used'?'networkReview':c.state)
    }

    try{
      if(pathname.endsWith('/state'))return json(await state())
      const body=await readBody(request)
      if(!body)return json({error:'bad_request'},400)

      if(operator&&pathname==='/painel/bench-control'){
        if(body.action==='start'){
          try{
            await db.prepare(`INSERT INTO event_cloud_events VALUES (?,?,'active',?,?,?) ON CONFLICT DO NOTHING`)
              .bind(id,device,now,now+600,now).run()
          }catch(error){
            if(!String(error.message).includes('event_open_overlap'))throw error
            return json({error:'event_open_overlap'},409)
          }
        }else if(['pause','resume','end'].includes(body.action)){
          const next={pause:'paused',resume:'active',end:'ended'}[body.action]
          await updateEvent(db,{id,device,state:next},now)
        }else return json({error:'bad_action'},400)
        return json(await state())
      }

      const digest=value=>sign(env.EVENT_PORTAL_HMAC,[id,sid,value].join('|'))
      if(pathname==='/request'){
        if(!zapConfigured(env)||body.deliberate!==true)return json(await state())
        const clean=typeof body.phone==='string'&&/^[\d+().\s-]{1,22}$/.test(body.phone)?body.phone.replace(/\D/g,''):''
        const number=clean.length===11?'55'+clean:clean
        if(!/^55\d{11}$/.test(number)||!equal(hex(await crypto.subtle.digest('SHA-256',encoder.encode(number))),guest.hash)){
          return json({status:'denied'})
        }
        const otpCode=code()
        const claimed=await db.prepare(`INSERT INTO event_cloud_guest_codes(event,guest,session,digest,state,expires_at)
          SELECT id,?,?,?,'sending',MIN(ends_at,?) FROM event_cloud_events
          WHERE id=? AND device=? AND state='active' AND starts_at<=? AND ends_at>?
          ON CONFLICT DO NOTHING RETURNING event`)
          .bind(guest.hash,sid,await digest(otpCode),now+180,id,device,now,now).first()
        if(claimed){
          const delivered=await sender(env,number,otpCode)
          const delivery=['sent','queued'].includes(delivered)?delivered:'review'
          await db.prepare(`UPDATE event_cloud_guest_codes SET state=?,digest=CASE WHEN ?='review' THEN '' ELSE digest END
            WHERE event=? AND guest=? AND session=? AND state='sending'`).bind(delivery,delivery,id,guest.hash,sid).run()
        }
        return json(await state())
      }

      if(pathname==='/verify'){
        if(body.received!==true||typeof body.code!=='string'||!/^\d{6}$/.test(body.code))return json({status:'invalid'})
        const hash=await digest(body.code),accessId=crypto.randomUUID()
        await db.batch([
          db.prepare(`UPDATE event_cloud_guest_codes SET state='used',digest='',access_id=?
            WHERE event=? AND guest=? AND session=? AND digest=? AND state IN ('sent','queued') AND expires_at>?
              AND EXISTS(SELECT 1 FROM event_cloud_events WHERE id=? AND device=? AND state='active' AND ends_at>?)`)
            .bind(accessId,id,guest.hash,sid,hash,now,id,device,now),
          db.prepare(`INSERT INTO event_cloud_sessions (id,event,device,mac,ip,expires_at,state,due_at)
            SELECT ?,e.id,e.device,?,?,MIN(e.ends_at,?),'pending',? FROM event_cloud_events e
            JOIN event_cloud_guest_codes o ON o.event=e.id WHERE e.id=? AND e.device=? AND o.guest=? AND o.access_id=?
            ON CONFLICT DO NOTHING`)
            .bind(accessId,guest.mac.toUpperCase(),guest.ip,now+240,now,id,device,guest.hash,accessId),
          db.prepare(`UPDATE event_cloud_guest_codes SET attempts=attempts-1,
            state=CASE WHEN attempts<=1 THEN 'exhausted' ELSE state END,
            digest=CASE WHEN attempts<=1 THEN '' ELSE digest END
            WHERE event=? AND guest=? AND session=? AND state IN ('sent','queued') AND digest<>? AND expires_at>?
              AND EXISTS(SELECT 1 FROM event_cloud_events WHERE id=? AND device=? AND state='active' AND ends_at>?)`)
            .bind(id,guest.hash,sid,hash,now,id,device,now)
        ])
        return json(await state())
      }
      return json({error:'not_found'},404)
    }catch{return json({error:'unavailable'},503)}
  }
  return {
    fetch:(request,env)=>handle(request,env),
    fetchAdmin:(request,env)=>handle(request,env,true)
  }
}
