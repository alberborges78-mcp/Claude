const $=id=>document.getElementById(id)
const txt=(id,s)=>$(id).textContent=s
const secs=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
let data,received,slide=0,working=false
function slides(){
  $('land').dataset.slide=slide
  txt('slide',data.event.slides[slide])
  for(const [i,button] of document.querySelectorAll('nav button').entries())button.setAttribute('aria-pressed',i===slide)
}
function elapsed(){
  if(!data)return
  const t=data.now+Math.floor((performance.now()-received)/1000)
  const left=Math.max(0,data.expires-t),retry=Math.max(0,data.retry-t)
  if(data.status==='challenge'){
    txt('ttl',left?'Válido por '+secs(left):'Código expirado')
    txt('tries',data.attempts+' tentativa(s)')
    txt('resend',retry?'Reenviar em '+secs(retry):'Reenviar código')
    $('resend').disabled=retry>0
    $('inbox').disabled=document.querySelector('#verify .primary').disabled=!left||!data.attempts
    if(!left||!data.attempts)clearMessage()
  }
}
function clearMessage(){
  txt('msg','');$('msg').hidden=true
}
const issues={fixture:'Use um exemplo de (91) 99000-0000 a 9999.',registration:'Informe nome completo e aceite os termos.',wrong:'Código incorreto. Confira e tente novamente.',invalid:'Código indisponível. Solicite outro.',limit:'Limite de solicitações atingido. Tente mais tarde.',cooldown:'Aguarde antes de solicitar outro código.',waiting:'A entrega simulada está pendente.',FAILED:'Falha na entrega simulada.',REVIEW:'Entrega incerta. Aguarde antes de tentar novamente.'}
async function act(action,fields={}){
  if(working)return
  working=true
  try{
    const r=await fetch('/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})})
    if(!r.ok)throw Error()
    const next=await r.json()
    const {event:e,status:s}=next
    if(!data){
      txt('name',e.name);txt('terms',e.terms);txt('consent',e.consent)
      e.slides.forEach((name,i)=>{
        const b=document.createElement('button')
        b.setAttribute('aria-label',name)
        b.onclick=()=>{slide=i;slides()}
        document.querySelector('nav').append(b)
      })
    }
    if(s!==data?.status||action==='resend'||action==='send'){
      clearMessage()
      $('verify').reset()
      txt('error','')
    }
    const code=next.code
    delete next.code
    data=next;received=performance.now()
    slides()
    const end=new Date(next.until*1000).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:e.zone,hour12:false}).replace(',','')
    txt('time',(s==='closed'?'Encerramento · ':'Wi-Fi gratuito até ')+end+' · Belém')
    const [title,info]={
      new:[e.welcome,e.message],challenge:['Confirme seu WhatsApp','Abra a mensagem fictícia abaixo. Você pode voltar a esta página durante a verificação.'],
      paused:['Entradas suspensas','Aguarde a retomada das entradas. Quem já se conectou mantém o acesso.'],
      closed:['Evento encerrado','O período de acesso gratuito terminou.'],
      online:['Conexão simulada ativa','Acesso autorizado e conexão observada no roteador simulado. Aproveite o evento!'],
      waiting:['Acesso em processamento','Aguardando confirmação do equipamento simulado.']
    }[s]
    txt('title',title);txt('info',info)
    $('join').hidden=s!=='new';$('verify').hidden=s!=='challenge'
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
setInterval(elapsed,500)
setInterval(()=>{if(!document.hidden)act('state')},3000)
