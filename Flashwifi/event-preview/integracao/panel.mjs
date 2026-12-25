import {esc as h} from './icons.mjs'
const $=s=>document.querySelector(s)
const unlock=location.hash.match(/^#acesso=([a-f0-9]{64})$/)
if(unlock){
 sessionStorage.setItem('fw.admin',unlock[1])
 history.replaceState(null,'','/#inicio')
}
const key=sessionStorage.getItem('fw.admin')
export async function request(url,options={}){
 if(!['/','/state','/action'].includes(url))throw Error('Rota indisponível')
 const res=await window.fetch(url,{...options,headers:{...options.headers,'X-Demo-Admin':key||''}})
 if(res.status===403){
   $('#page').innerHTML='<section class="panel"><h2>Acesso local restrito</h2><p>Abra o atalho privado gerado ao iniciar a demonstração.</p></section>'
   throw Error('Acesso restrito')
 }
 return res
}
export function portalTools(f,e,getData,{api,portal,notify}){
 const box=document.createElement('div')
 box.className='tools'
 box.innerHTML='<button type="button" id="previewPortal">Pré-visualizar portal</button><button type="button" id="copyPortal">Copiar link do portal</button>'
 f.querySelector('.mini').closest('fieldset').append(box)
 box.onclick=async ev=>{
  ev.stopPropagation()
  const copy=ev.target.id==='copyPortal'
  if(copy){
    if(!e.publicId)return notify('Salve o evento antes de copiar o link.')
    const link=portal+'/e/'+e.publicId
    try{await navigator.clipboard.writeText(link);notify('Link do portal copiado.')}catch{prompt('Link do portal',link)}
    return
  }
  if(ev.target.id!=='previewPortal')return
  const tab=window.open('about:blank','_blank')
  if(tab)tab.opener=null
  try{
    const r=await api('preview',null,getData())
    if(tab)tab.location.replace(r.link)
    else prompt('Prévia por dez minutos',r.link)
  }catch(err){tab?.close();notify(err.message)}
 }
 if(['Ativo','Entradas suspensas'].includes(e.state)){
   const lab=document.createElement('details')
   lab.innerHTML='<summary>Laboratório · Entrega simulada</summary><p>Aplica-se apenas a este evento até reiniciar o servidor.</p><select aria-label="Resposta simulada"><option value="">Selecionar cenário</option><option value="normal">Normal</option><option value="delay">Atraso de 15 s</option><option value="fail">Indisponível</option><option value="uncertain">Incerta</option><option value="duplicate">Duplicada</option></select>'
   lab.onchange=async ev=>{if(ev.target.value){await api('transport',e.id,{mode:ev.target.value});notify('Cenário atualizado.')}}
   box.after(lab)
 }
}
export function contactPage(b,db,api,notify,strip){
 b.innerHTML='<div id="totals"></div><form class="panel" id="contactFilters"><div class="fields"><label>Nome ou WhatsApp<input type="search" name="q"></label><label>Evento<select name="event"><option value="">Todos</option>'+db.events.map(e=>'<option value="'+e.id+'">'+h(e.name)+'</option>').join('')+'</select></label><label>De<input type="date" name="from"></label><label>Até<input type="date" name="to"></label><label>Marketing<select name="status"><option value="">Todos</option><option>Autorizado</option><option>Recusado</option><option>Retirado</option></select></label></div><div class="tools"><button class="primary">Pesquisar</button><button type="reset">Mostrar todos</button><button type="button" id="exportContacts">Exportar CSV de autorizados</button></div></form><section class="panel" id="contactRows"></section>'
 const f=$('#contactFilters'),root=$('#contactRows')
 let page=0,filters={},last='',seq=0
 async function draw(force=true){
   const request=++seq
   const {list}=await api('contacts',null,filters)
   if(request!==seq||!root.isConnected)return
   if(!force&&JSON.stringify(list)===last)return
   last=JSON.stringify(list)
   const count=s=>list.filter(c=>c.status===s).length
   $('#totals').innerHTML=strip([['Contatos únicos',list.length,'pessoas','blue'],['Autorizados',count('Autorizado'),'heart','green'],['Sem autorização',count('Recusado'),'cancel','orange'],['Autorização retirada',count('Retirado'),'auditoria','cyan']])
   const pages=Math.max(1,Math.ceil(list.length/15))
   page=Math.min(page,pages-1)
   const heads=['Nome','WhatsApp','Eventos','Marketing','Ações']
   root.innerHTML='<table><thead><tr>'+heads.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+list.slice(page*15,page*15+15).map(c=>'<tr>'+[h(c.name),h(c.phone),h(c.titles),h(c.status),'<div class="tools"><button data-history="'+c.id+'">Histórico</button>'+(c.status==='Autorizado'?'<button data-withdraw="'+c.id+'">Retirar</button>':'')+'</div>'].map((v,i)=>'<td data-label="'+heads[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table><div class="tools"><button id="backPage" '+(!page?'disabled':'')+'>Anterior</button>Página '+(page+1)+' de '+pages+'<button id="nextPage" '+(page+1===pages?'disabled':'')+'>Próxima</button></div>'
   root.onclick=async ev=>{
     const {history,withdraw}=ev.target.dataset
     if(history){
       const c=list.find(x=>x.id===history),d=document.createElement('dialog')
       d.innerHTML='<button>Fechar</button><h2>'+h(c.name)+'</h2>'+c.history.map(x=>'<p>'+h(new Date(x.at*1000).toLocaleString('pt-BR',{timeZone:'America/Belem'}))+' · '+h(x.title)+' · '+h(x.status)+' · v'+h(x.version)+'<br>'+h(x.purpose)+'</p>').join('')
       document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();d.showModal()
     }else if(withdraw&&confirm('Retirar a autorização de marketing sem desconectar o participante?')){
       await api('withdraw',withdraw);draw()
     }else if(['nextPage','backPage'].includes(ev.target.id)){page+=ev.target.id==='nextPage'?1:-1;draw()}
   }
 }
 f.onsubmit=ev=>{ev.preventDefault();filters=Object.fromEntries(new FormData(f));page=0;draw()}
 f.onreset=()=>{filters={};page=0;draw()}
 $('#exportContacts').onclick=async()=>{
   const {csv}=await api('contacts',null,{...filters,exportCSV:true})
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='autorizados.csv';a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 draw()
 const timer=setInterval(()=>{if(root.isConnected)draw(false).catch(()=>notify('Atualização indisponível.'));else clearInterval(timer)},2000)
}
