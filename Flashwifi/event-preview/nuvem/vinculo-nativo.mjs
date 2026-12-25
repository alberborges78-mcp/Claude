const prefix='/prova-nativa/'
const challengePattern=/^vn80-[a-f0-9]{32}$/
const secretPattern=/^[a-f0-9]{64}$/
const hex=bytes=>Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('')
const random=size=>hex(crypto.getRandomValues(new Uint8Array(size)))
const digest=async value=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))
const reply=(body,status=200,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}})

export async function nativeProbe(request,env,now=Math.floor(Date.now()/1000)){
  const url=new URL(request.url)
  if(env.EVENT_NATIVE_PROBE!=='true')return reply({error:'disabled'},404)
  if(url.pathname!==prefix+'observe'){
    const password=env.EVENT_OPERATOR_PASSWORD
    const supplied=request.headers.get('Authorization')??''
    if(!password||supplied.length>256||await digest(supplied)!==await digest('Basic '+btoa('operador:'+password))){
      return reply({error:'unauthorized'},401,{'WWW-Authenticate':'Basic realm="FlashWiFi homologacao"'})
    }
  }
  if(request.method==='GET'&&url.pathname===prefix){
    const nonce=random(16)
    return new Response(`<!doctype html><meta charset="utf-8"><title>Prova VLAN 80</title>
<button id="start">Criar desafio</button> <button id="consume">Conferir vínculo</button><pre id="result"></pre>
<script nonce="${nonce}">
const result=document.querySelector('#result')
let challenge=sessionStorage.getItem('native-probe')
result.textContent=challenge||''
for(const action of ['start','consume'])document.querySelector('#'+action).onclick=async()=>{
  try{
    const response=await fetch(action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({challenge})})
    const data=await response.json()
    if(data.challenge){challenge=data.challenge;sessionStorage.setItem('native-probe',challenge)}
    result.textContent=data.challenge||(data.confirmed?'Vínculo confirmado':'Vínculo ainda indisponível ou já consumido')
  }catch{result.textContent='Conexão indisponível. Mantenha esta aba.'}
}
</script>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':`default-src 'none'; connect-src 'self'; script-src 'nonce-${nonce}'; frame-ancestors 'none'`}})
  }
  if(request.method!=='POST')return reply({error:'method'},405)
  const db=env.EVENT_DB
  if(url.pathname===prefix+'observe'){
    const key=env.EVENT_DEVICE_KEY
    const auth=request.headers.get('Authorization')??''
    if(!key||key.length<32||auth.length>256||await digest(auth)!==await digest('Bearer '+key))return reply({error:'unauthorized'},401)
    const {challenge}=await request.json().catch(()=>({}))??{}
    if(!challengePattern.test(challenge??''))return reply({error:'challenge'},400)
    const result=await db.prepare('UPDATE event_native_probe SET observed=1 WHERE challenge=? AND expires>? AND observed=0 AND consumed=0 RETURNING challenge').bind(challenge,now).first()
    return result?reply({observed:true}):reply({error:'unavailable'},409)
  }
  if(request.headers.get('Origin')!==url.origin)return reply({error:'origin'},403)
  if(url.pathname===prefix+'start'){
    const secret=random(32),challenge='vn80-'+random(16)
    await db.prepare('DELETE FROM event_native_probe WHERE expires<=?').bind(now).run()
    await db.prepare('INSERT INTO event_native_probe(challenge,browser_hash,expires) VALUES (?,?,?)').bind(challenge,await digest(secret),now+300).run()
    return reply({challenge},201,{'Set-Cookie':`__Secure-fw-native=${secret}; Secure; HttpOnly; SameSite=Strict; Path=${prefix}; Max-Age=300`})
  }
  if(url.pathname!==prefix+'consume')return reply({error:'route'},404)
  const {challenge}=await request.json().catch(()=>({}))??{}
  const secret=(request.headers.get('Cookie')??'').match(/(?:^|;\s*)__Secure-fw-native=([a-f0-9]{64})(?:;|$)/)?.[1]
  if(!challengePattern.test(challenge??'')||!secretPattern.test(secret??''))return reply({error:'browser'},403)
  const result=await db.prepare('UPDATE event_native_probe SET consumed=1 WHERE challenge=? AND browser_hash=? AND expires>? AND observed=1 AND consumed=0 RETURNING challenge').bind(challenge,await digest(secret),now).first()
  return result?reply({confirmed:true}):reply({error:'unavailable'},409)
}

