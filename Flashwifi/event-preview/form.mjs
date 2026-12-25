import {formatted,iso,instant,zones,types,actions,mediaRule} from './rules.mjs'
import {esc as h} from './icons.mjs'
const $=s=>document.querySelector(s)
export const previewMedia=m=>m.src.startsWith('data:video')?'<video controls muted playsinline src="'+h(m.src)+'"></video>':'<img alt="Mídia personalizada" src="'+h(m.src)+'">'
async function read(file,logo){
  if(file.size>500000)throw Error('Arquivo acima do limite de 500 KB.')
  const src=await new Promise((ok,no)=>{
    const r=new FileReader()
    r.onload=()=>ok(r.result)
    r.onerror=()=>no(Error('Erro na leitura do arquivo.'))
    r.readAsDataURL(file)
  })
  const video=file.type==='video/mp4'
  const el=video?document.createElement('video'):new Image()
  await new Promise((ok,no)=>{
    el[video?'onloadedmetadata':'onload']=ok
    el.onerror=()=>no(Error('Mídia inválida ou incompatível com o navegador.'))
    el.src=src
  })
  mediaRule(file.type,file.size,el.width,el.height,el.duration,logo)
  return {src,width:el.width,height:el.height,duration:el.duration}
}
export function editor(e,post,payment){
  const locked=actions.includes(e.state)
  const slides=e.slides||[]
  let logo=e.logo,loading=false
  const field=(key,label,kind='',required=true,val=e[key])=>{
    const attr=' name="'+key+'" '+(required?'required':'')
    const control=Array.isArray(kind)?'<select'+attr+'>'+kind.map(x=>'<option '+(val===x?'selected':'')+'>'+x+'</option>').join('')+'</select>':
      kind==='area'?'<textarea rows="3" maxlength="2000"'+attr+'>'+h(val)+'</textarea>':
      '<input type="'+(kind||'text')+'" maxlength="120" value="'+h(val)+'"'+attr+'>'
    return '<label>'+label+(required?' *':'')+control+'</label>'
  }
  function dates(k,label){
    const s=formatted(e[k],e.zone)
    return field(k+'D','Data de '+label,'date',true,iso(s))+field(k+'T','Horário de '+label,'time',true,s.slice(11))
  }
  $('#body').innerHTML='<form id="editor"><p>* Campos obrigatórios para agendar. Use somente dados fictícios.</p>'+
    '<fieldset><legend>Dados do evento</legend><div class="fields">'+field('name','Nome do evento')+field('client','Nome do contratante')+field('phone','WhatsApp do contratante','tel')+field('place','Local do evento')+field('type','Tipo de evento',types)+field('notes','Observações internas','area',false)+'</div></fieldset>'+
    '<fieldset '+(locked?'disabled':'')+'><legend>Programação</legend><div class="fields">'+dates('starts','início')+dates('ends','encerramento')+field('zone','Fuso horário',zones)+
    '<div><label><input type="checkbox" name="auto" '+(e.auto!==false?'checked':'')+'> Início automático</label><label><input type="checkbox" checked disabled> Encerramento automático</label><small>O limite final de acesso é obrigatório.</small></div></div></fieldset>'+
    payment.cashFields(payment.valueFor(e.id))+
    '<fieldset '+(locked?'disabled':'')+'><legend>Rede</legend><div class="fields">'+field('network','Rede Wi-Fi associada')+field('router','Equipamento associado')+field('ap','Ponto de acesso')+'</div></fieldset>'+
    '<fieldset><legend>Portal personalizado</legend><div class="fields">'+field('welcome','Título de boas-vindas','',true,e.welcome??'Boas-vindas ao evento')+field('message','Mensagem personalizada','area',false)+field('terms','Termos de uso','area',true,e.terms??'Aceito os termos de uso da rede.')+field('consent','Consentimento comercial','area',true,e.consent??'Quero receber ofertas e novidades.')+
    '<label>Logomarca do contratante · até 150 KB<input id="logo" type="file" accept="image/png,image/jpeg,image/webp"></label><div id="logoView"></div></div>'+
    '<h3>Carrossel do evento</h3><p>Até 3 mídias. Imagens JPG, PNG ou WebP de 960 × 320 até 150 KB. Vídeos MP4 até 500 KB e 10 segundos.</p>'+
    '<label class="drop">Solte as mídias aqui ou selecione os arquivos<input multiple type="file" id="files" accept="image/png,image/jpeg,image/webp,video/mp4"></label><p id="mediaError" role="alert"></p><div id="slides"></div>'+
    '<details open><summary>Prévia resumida do portal</summary><div class="mini"></div></details></fieldset>'+
    '<p id="error" role="alert"></p><div class="tools"><a class="btn" href="#eventos">Cancelar</a>'+
    (!locked?'<button formnovalidate value="draft">Salvar rascunho</button>':'')+'<button class="primary" value="save">'+(locked?'Salvar alterações':'Agendar evento')+'</button></div></form>'
  const f=$('#editor')
  payment.bindCash(f,payment.valueFor(e.id))
  function preview(){
    $('.mini').innerHTML=(logo?previewMedia(logo):'')+'<h2>'+h(f.elements.welcome.value)+'</h2><p>'+h(f.elements.message.value)+'</p>'+(slides.length?previewMedia(slides[0]):'')
  }
  function render(){
    $('#slides').innerHTML=slides.map((m,i)=>'<article>'+previewMedia(m)+'<div class="tools">'+
      (i?'<button type="button" data-move="'+i+'" aria-label="Mover mídia '+(i+1)+' para a esquerda">←</button>':'')+
      (i<slides.length-1?'<button type="button" data-right="'+i+'" aria-label="Mover mídia '+(i+1)+' para a direita">→</button>':'')+
      '<button type="button" class="red" data-remove="'+i+'">Remover</button></div></article>').join('')
    $('#logoView').innerHTML=logo?previewMedia(logo)+'<button type="button" id="removeLogo">Remover logomarca</button>':''
    preview()
  }
  render()
  f.oninput=preview
  f.onclick=ev=>{
    const b=ev.target.closest('button[type=button]')
    if(!b)return
    if(b.id==='removeLogo')logo=null
    else if(b.dataset.remove!=null)slides.splice(+b.dataset.remove,1)
    else{
      const i=+(b.dataset.move??b.dataset.right),j=i+(b.dataset.move?-1:1)
      ;[slides[i],slides[j]]=[slides[j],slides[i]]
    }
    render()
  }
  async function upload(files,isLogo=false){
    if(loading||!files.length)return
    loading=true
    $('#mediaError').textContent='Validando…'
    try{
      if(!isLogo&&files.length+slides.length>3)throw Error('Selecione até três mídias.')
      const items=await Promise.all([...files].map(file=>read(file,isLogo)))
      if(isLogo)logo=items[0]
      else slides.push(...items)
      render()
      $('#mediaError').textContent=''
    }catch(err){$('#mediaError').textContent=err.message}
    finally{loading=false}
  }
  for(const el of [$('#logo'),$('#files')])el.onchange=()=>{upload([...el.files],el.id==='logo');el.value=''}
  $('.drop').ondragover=ev=>ev.preventDefault()
  $('.drop').ondrop=ev=>{ev.preventDefault();upload(ev.dataTransfer.files)}
  f.onsubmit=async ev=>{
    ev.preventDefault()
    if(loading)return
    const action=ev.submitter?.value||'save'
    const data=Object.fromEntries(new FormData(f))
    try{
      if(!locked)for(const k of ['starts','ends'])data[k]=instant(data[k+'D'],data[k+'T'],data.zone)
      Object.assign(data,{auto:!!data.auto,slides,logo})
      ev.submitter.disabled=true
      data.eventValue=payment.readCash(f)
      await post(action,e.id,data)
    }catch(err){$('#error').textContent=err.message}
    finally{ev.submitter.disabled=false}
  }
}
