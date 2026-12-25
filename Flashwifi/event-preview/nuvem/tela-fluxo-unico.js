const el=id=>document.getElementById(id)
const main=document.querySelector('main')
const hotspotOrigin='__HOTSPOT_ORIGIN__'
const apiOrigin='__EVENTS_API__'
const prefix=apiOrigin+'/fluxo-evento/'
const statusText={
  binding:'Confirmando este aparelho na rede FlashWiFi…',
  reconnecting:'Reconectando ao Modo Evento. Aguarde nesta tela…',
  binding_busy:'A confirmação está ocupada. Aguarde alguns instantes e tente de novo.',
  outside:'Conecte-se à FlashWiFi-Bancada para continuar.',
  register:'Informe seu nome e WhatsApp para receber o código de acesso.',
  bound_no_send:'Aparelho confirmado no Wi-Fi. O envio de código está desativado.',
  invalid_form:'Confira os dados e o aceite de acesso.',
  verify:'Informe o código recebido no WhatsApp.',
  waiting:'Código aceito. Aguardando a liberação pelo MikroTik…',
  sending:'Aguardando o envio do código.',
  active:'Acesso liberado. Pode continuar navegando.',
  closing:'Aguardando a confirmação de encerramento.',
  closed:'O acesso foi encerrado.',
  paused:'As entradas estão suspensas.',
  expired:'O código expirou. Atualize para solicitar outro.',
  exhausted:'Limite de tentativas atingido. Atualize para solicitar outro código.',
  review:'O envio ficou indisponível. Atualize para tentar novamente.',
  limited:'Solicitação indisponível para este aparelho ou número. Aguarde antes de tentar novamente.',
  different_registration:'Use os dados da solicitação nesta mesma aba.',
  rebind:'O vínculo expirou. Atualize para confirmar este aparelho.',
  error:'Não foi possível consultar o acesso. Verifique a conexão com a FlashWiFi-Bancada.'
}
let eventId, saved={}, timer, pending=false, submittedLogin, failures=0, verifyProtocol, codeRequest

function store(){
  try{sessionStorage.setItem('fw:single:'+eventId,JSON.stringify(saved))}catch{}
}
async function api(action,body={},operationId){
  const headers={'Content-Type':'application/json','X-Event-Session':saved.token||''}
  if(operationId)headers['X-Operation-Id']=operationId
  const response=await fetch(prefix+(action==='atual'?action:eventId+'/'+action),{
    method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
    headers,
    body:JSON.stringify(body),signal:AbortSignal.timeout(10000)
  })
  const result=await response.json()
  if(result.error==='operation_canceled')return {status:'verify'}
  if(result.error==='invalid_session')return {status:'rebind'}
  if(!result.status)throw Error('Evento indisponível')
  return result
}

async function login(result){
  if(submittedLogin===result.username)return
  if(location.origin!==hotspotOrigin||!/^link80-[a-f0-9]{32}$/.test(result.username)||
    !/^[a-f0-9]{64}$/.test(result.password))throw Error('Entrada do Hotspot indisponível')
  submittedLogin=result.username
  try{
    await fetch('/login',{method:'POST',cache:'no-store',redirect:'manual',
      body:new URLSearchParams({username:result.username,password:result.password,popup:'false',dst:hotspotOrigin+'/login'}),
      signal:AbortSignal.timeout(5000)})
  }catch{
    // O Hotspot pode encerrar a resposta ao autenticar. Só a observação confirma.
  }
}
async function show(result){
  clearTimeout(timer)
  if(result.token){saved.token=result.token;store()}
  const state=result.status==='login'?'binding':result.status
  codeRequest=state==='verify'?(result.requestId??codeRequest):undefined
  if(saved.verification&&codeRequest&&saved.verification.requestId!==codeRequest){
    delete saved.verification
    store()
  }
  el('status').textContent=result.invalid?'Código incorreto. Tentativas restantes: '+result.attempts+'.':statusText[state]||statusText.error
  el('register').hidden=!['register','invalid_form'].includes(state)
  el('register').querySelector('button').disabled=el('register').hidden||pending
  el('verify').hidden=state!=='verify'||!saved.form
  if(state==='verify'&&!saved.form)el('status').textContent='Volte à aba em que solicitou o código.'
  el('retry').hidden=!['binding_busy','paused','expired','exhausted','review','limited','error','rebind','different_registration'].includes(state)
  el('paid').hidden=state!=='error'
  if(['waiting','active','closing','closed'].includes(state)&&saved.form){
    delete saved.form
    delete saved.verification
    store()
  }
  if(result.status==='login')await login(result)
  if(['binding','waiting','active','closing','sending','verify'].includes(state))timer=setTimeout(poll,2500)
}
async function recover(next){
  failures++
  if(failures>4){await show({status:'error'});return}
  await show({status:'reconnecting'})
  timer=setTimeout(next,Math.min(failures*2500,10000))
}
async function poll(){
  if(pending)return
  try{
    const result=await api('state')
    failures=0
    await show(result)
  }catch{await recover(poll)}
}
async function start(retry=false){
  clearTimeout(timer)
  if(location.protocol!=='https:'){
    location.replace(hotspotOrigin+'/login')
    return
  }
  if(location.origin!==hotspotOrigin){await show({status:'outside'});return}
  try{
    const result=await api('atual')
    if(result.status==='paid'){
      location.replace(main.dataset.paid)
      return
    }
    if(result.status==='paused'){await show(result);return}
    eventId=result.event.id
    verifyProtocol=result.verifyProtocol
    document.querySelector('h1').textContent=result.event.name
    try{saved=JSON.parse(sessionStorage.getItem('fw:single:'+eventId)||'{}')}catch{}
    if(saved.token){
      const current=await api('state')
      if(!['rebind','binding_busy'].includes(current.status)||!retry){
        failures=0
        await show(current)
        return
      }
    }
    const session=await api('session',{ip:main.dataset.ip})
    failures=0
    await show(session)
  }catch{await recover(()=>start(retry))}
}
async function submit(event,action,body,operationId){
  event.preventDefault()
  clearTimeout(timer)
  if(pending)return
  pending=true
  event.submitter.disabled=true
  let result
  try{result=await api(action,body,operationId)}catch{}
  finally{pending=false;event.submitter.disabled=false}
  if(result){
    if(operationId){delete saved.verification;store()}
    failures=0
    await show(result)
  }else{
    // A resposta pode ter se perdido depois do envio ou da validação.
    // Consultar a sessão sem repetir a operação.
    await recover(poll)
  }
}
el('register').onsubmit=event=>{
  event.preventDefault()
  const fields=event.currentTarget.elements
  saved.form={name:fields.name.value,phone:fields.phone.value,terms:fields.terms.checked,contact:fields.contact.checked}
  store()
  return submit(event,'request',saved.form)
}
el('verify').onsubmit=event=>{
  if(pending){event.preventDefault();return}
  const input=event.currentTarget.elements.code
  const body={...saved.form,code:input.value}
  input.value=''
  if((verifyProtocol==='v1'||saved.verification)&&codeRequest){
    if(!saved.verification)saved.verification={id:crypto.randomUUID(),requestId:codeRequest}
    store()
    return submit(event,'verify-v1',{...body,request_id:codeRequest},saved.verification.id)
  }
  return submit(event,'verify',body)
}
el('retry').onclick=()=>{
  failures=0
  show({status:'reconnecting'})
  start(true)
}
start()
