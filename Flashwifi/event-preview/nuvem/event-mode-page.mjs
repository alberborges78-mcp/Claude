import {eventNavigation,eventSidebar,eventStyles} from './admin-layout.mjs'
export function eventModePage(request){
  const nonce=crypto.randomUUID()
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
  if(request.method!=='GET')return Response.json({error:'method_not_allowed'},{status:405,headers})
  return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Modo Evento · FlashWiFi</title><style nonce="${nonce}">${eventStyles}
.mode-panel{max-width:710px}.mode-panel h2{margin-top:0}.mode-actions{display:flex;gap:10px;flex-wrap:wrap}.mode-panel [role=status]{min-height:1.5em}.mode-panel [role=alert]{min-height:1.5em}
</style><body><div class="shell event-shell">${eventSidebar()}<main><div class="contractUI">${eventNavigation('')}
<h1>Controles do evento</h1><article class="panel mode-panel">
<h2>Modalidade de operação · Homologação</h2><p id="mode" role="status">Consultando modalidade…</p>
<p id="error" role="alert"></p><div class="mode-actions"><button id="change" type="button" class="primary" hidden></button>
<button id="cancel" type="button" hidden>Cancelar transição</button><button id="refresh" type="button">Atualizar</button></div>
<p>Os modos Pago e Eventos são exclusivos. A transição respeita as sessões e operações pendentes.</p>
</article><article class="panel mode-panel"><h2>Eventos</h2><p><a href="/admin/events/cadastro/#eventos">Configurar portal e eventos</a></p><p><a href="/admin/events/convidados/">Gerenciar convidados e encerrar eventos</a></p></article></div></main></div>
<script nonce="${nonce}">
const el=id=>document.getElementById(id)
let state,pending=false
const labels={paid:'Modo Pago ativo',event:'Modo Eventos ativo','drain-paid':'Transição: encerrando operações do modo Pago','drain-event':'Transição: encerrando operações do modo Eventos'}
const targets={paid:'event',event:'paid','drain-paid':'event','drain-event':'paid'}
const buttonLabels={paid:'Iniciar ativação do modo Eventos',event:'Iniciar retorno ao modo Pago','drain-paid':'Concluir ativação do modo Eventos','drain-event':'Concluir retorno ao modo Pago'}
const errors={in_flight:'Existem operações em andamento. Aguarde e atualize.',paid_ack_pending:'Aguardando confirmação do roteador para acesso pago.',manual_access_open:'Aguardando encerramento de acesso manual.',event_sessions_open:'Ainda existem sessões ou operações do evento.',event_unavailable:'O serviço de eventos ou a configuração técnica não está disponível.',stale_revision:'O estado mudou. Atualize e tente novamente.',stale_or_busy:'O estado mudou ou há operações pendentes.'}
function render(){
  const known=Object.hasOwn(labels,state?.mode)
  el('mode').textContent=known?labels[state.mode]:'Modalidade indisponível.'
  el('change').hidden=!known;el('change').textContent=known?buttonLabels[state.mode]:''
  el('cancel').hidden=!(known&&state.mode.startsWith('drain-'))
  for(const id of ['change','cancel','refresh'])el(id).disabled=pending
}
async function api(body){
  const response=await fetch('/admin/api/mode',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
  const data=await response.json()
  if(!response.ok)throw Error(errors[data.error]||'Não foi possível concluir a operação.')
  return data
}
async function run(mode){
  if(pending)return;pending=true;render();el('error').textContent=''
  try{state=await api(mode?{mode,revision:state.revision}:null)}
  catch(err){el('error').textContent=err.message;try{state=await api(null)}catch{state=null}}
  finally{pending=false;render()}
}
el('refresh').onclick=()=>run(null)
el('change').onclick=()=>run(targets[state.mode])
el('cancel').onclick=()=>run(state.mode.replace('drain-',''))
run(null)
</script></body></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':`default-src 'none';base-uri 'none';frame-ancestors 'none';form-action 'none';connect-src 'self';script-src 'nonce-${nonce}';style-src 'nonce-${nonce}'`}})
}
