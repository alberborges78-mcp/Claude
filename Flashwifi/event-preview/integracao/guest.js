const $=id=>document.getElementById(id)
const txt=(id,s)=>$(id).textContent=s
const secs=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
let data,received,slide=0,working=false
import {carousel} from './carousel.js'
const token=location.pathname.split('/')[2],storage='device-'+token
let key=localStorage.getItem(storage)
$('correct').onclick=()=>act('correct')
$('join').elements.phone.oninput=ev=>{
 let p=ev.target.value.replace(/\D/g,'')
 if(p.length===13&&p.startsWith('55'))p=p.slice(2)
 ev.target.value=p.slice(0,11).replace(/^(\d{2})(\d)/,'($1) $2').replace(/(\d{5})(\d)/,'$1-$2')
}
function elapsed(){
  if(!data)return
  const t=data.now+Math.floor((performance.now()-received)/1000)
  const left=Math.max(0,data.expires-t),retry=Math.max(0,data.retry-t)
  txt('remaining',data.status==='online'?'Tempo restante · '+Math.floor(Math.max(0,data.until-t)/3600)+'h '+secs(Math.max(0,data.until-t)%3600):'')
  if(data.status==='challenge'){
    txt('ttl',left?'Válido por '+secs(left):'Código expirado')
    txt('tries',data.attempts+' tentativa(s)')
    txt('resend',retry?'Reenviar em '+secs(retry):'Reenviar código')
    $('resend').disabled=retry>0
    $('inbox').disabled=document.querySelector('#verify .primary').disabled=!left||!data.attempts||!!data.delivery&&data.delivery!=='SENT'
    if(!left||!data.attempts)clearMessage()
  }
}
function clearMessage(){
  txt('msg','');$('msg').hidden=true
}
const issues={changed:'Os termos foram atualizados. Confira novamente.',context:'A conexão mudou. Abra novamente o portal.',fixture:'Use um exemplo de (91) 99000-0000 a 9999.',registration:'Informe nome completo e aceite os termos.',wrong:'Código incorreto. Confira e tente novamente.',invalid:'Código indisponível. Solicite outro.',limit:'Limite de solicitações atingido. Tente mais tarde.',cooldown:'Aguarde antes de solicitar outro código.',waiting:'A entrega simulada está pendente.',FAILED:'Falha na entrega simulada.',REVIEW:'Entrega incerta. Aguarde antes de tentar novamente.'}
async function act(action,fields={}){
  if(working)return
  working=true
  try{
    const r=await fetch('/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields,token,key,version:data?.version})})
    if(!r.ok){txt('title','Evento indisponível');throw Error()}
    const next=await r.json()
    const {event:e,status:s}=next
    if(next.key){key=next.key;localStorage.setItem(storage,key)}
    txt('name',e.name);txt('terms',e.terms);txt('consent',e.consent)
    if(data&&data.version!==next.version){$('join').elements.terms.checked=false;$('join').elements.marketing.checked=false}
    if(s!==data?.status||action==='resend'||action==='send'){
      clearMessage()
      $('verify').reset()
      txt('error','')
    }
    const code=next.code
    delete next.code
    data=next;received=performance.now()
    carousel(e)
    const end=!next.until?"a definir":new Date(next.until*1000).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:e.zone,hour12:false}).replace(',','')
    txt('time',(s==='closed'?'Encerramento · ':'Wi-Fi gratuito até ')+end+' · '+e.zone)
    const [title,info]={
      preview:[e.welcome,e.message+' · Prévia administrativa sem acesso.'],
      scheduled:['Evento não iniciado','Aguarde o início do evento.'],
      cancelled:['Evento cancelado','Não há acesso disponível.'],
      new:[e.welcome,e.message],challenge:['Confirme seu WhatsApp','Abra a mensagem fictícia abaixo. Você pode voltar a esta página durante a verificação.'],
      paused:['Entradas suspensas','Aguarde a retomada das entradas. Quem já se conectou mantém o acesso.'],
      closed:['Evento encerrado','O período de acesso gratuito terminou.'],
      online:['Conexão simulada ativa','Acesso autorizado e conexão observada no roteador simulado. Você já pode continuar navegando na simulação.'],
      denied:['Acesso ao evento interrompido','O vínculo com o dispositivo mudou ou existe um acesso protegido. Consulte o operador.'],
      waiting:['Acesso em processamento','Aguardando confirmação do equipamento simulado.']
    }[s]
    txt('title',title);txt('info',s==='challenge'&&({PENDING:'Aguardando entrega simulada…',FAILED:'Simulação indisponível. Aguarde para reenviar.',REVIEW:'Entrega incerta. Não haverá reenvio automático.',invalid:'Envio invalidado. Solicite outro código.'})[next.delivery]||info)
    $('join').hidden=!['new','preview'].includes(s);for(const el of $('join').elements)el.disabled=s==='preview';$('verify').hidden=s!=='challenge'
    if(s==='online'||s==='closed')$('join').reset()
    if(action!=='state')txt('error',next.error&&s!=='closed'&&s!=='paused'?issues[next.error]||'Não foi possível concluir esta solicitação.':'')
    if(code){$('msg').hidden=false;txt('msg',code)}
    if(action==='verify')$('verify').reset()
    elapsed()
  }catch{txt('error','Prévia indisponível. Verifique o servidor local.')}
  finally{working=false}
}
$('fill').onclick=()=>{
  $('join').elements.name.value='Convidado Exemplo'
  $('join').elements.phone.value='(91) 99000-'+String(crypto.getRandomValues(new Uint32Array(1))[0]%10000).padStart(4,'0')
}
$('join').onsubmit=ev=>{
  ev.preventDefault()
  const x=ev.target.elements
  act('send',{name:x.name.value,phone:x.phone.value,terms:x.terms.checked,marketing:x.marketing.checked})
}
$('verify').onsubmit=ev=>{ev.preventDefault();act('verify',{code:ev.target.elements.code.value})}
$('resend').onclick=()=>act('resend')
$('inbox').onclick=()=>act('inbox')
window.addEventListener('pagehide',clearMessage)
document.onvisibilitychange=()=>{if(!document.hidden)act('state');else clearMessage()}
await act('state')
setInterval(()=>{elapsed();if(!document.hidden&&data?.delivery==='PENDING')act('state')},500)
setInterval(()=>{if(!document.hidden)act('state')},3000)


