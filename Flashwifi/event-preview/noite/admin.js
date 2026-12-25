const $=s=>document.querySelector(s),form=$('form'),el=(tag,text,cls='')=>{
  const e=document.createElement(tag);e.textContent=text;e.className=cls;return e
}
let page=0,filters={}
const date=t=>new Date(t*1000).toLocaleString('pt-BR',{timeZone:'America/Belem'})
async function load(action='state',id){
  try{
    const res=await fetch('/control',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...filters,action,id})})
    if(!res.ok)throw Error()
    const {rows,phase,paused,events,csv,now}=await res.json()
    if(csv){
      const a=el('a','');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
      a.download='autorizados-demo.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return
    }
    $('#phase').textContent=(phase==='closed'?'Encerrado':paused?'Suspenso':'Ativo')+' · '+date(now)+' Belém'
    const select=form.elements.event
    select.replaceChildren(new Option('Todos',''),...events.map(e=>new Option(e,e)))
    select.value=filters.event||''
    const last=Math.max(0,Math.ceil(rows.length/15)-1)
    page=Math.min(page,last)
    $('#prev').disabled=!page;$('#next').disabled=page===last
    $('#count').textContent=rows.length+' contatos · '+(page+1)+' / '+(last+1)
    $('#rows').replaceChildren()
    for(const r of rows.slice(page*15,page*15+15)){
      const line=el('article',''),actions=el('div','','actions'),history=el('button','Histórico')
      line.append(el('b',r.name),el('span',r.masked),el('span',r.events.join(' · ')),el('span',r.status,r.status==='Autorizado'?'ok':'warn'),actions)
      history.onclick=()=>{
        $('#history').replaceChildren(el('b',r.name+' · '+r.events.join(' / ')),...r.history.map(h=>el('p',date(h.at)+' · '+h.status+' · '+h.purpose+' · '+h.version)))
        $('dialog').showModal()
      }
      actions.append(history)
      if(r.status==='Autorizado'){
        const remove=el('button','Retirar','warn')
        remove.onclick=()=>{if(confirm('Retirar autorização de marketing deste contato?'))load('withdraw',r.id)}
        actions.append(remove)
      }
      $('#rows').append(line)
    }
    $('[role=alert]').textContent=''
  }catch{$('[role=alert]').textContent='Falha ao consultar a simulação local.'}
}
form.onsubmit=e=>{e.preventDefault();filters=Object.fromEntries(new FormData(form));page=0;load()}
form.onreset=()=>{page=0;filters={};load()}
$('#exit').onclick=()=>$('dialog').close()
$('#prev').onclick=()=>{page--;load()}
$('#next').onclick=()=>{page++;load()}
$('#csv').onclick=()=>load('csv')
$('#controls').onclick=e=>{if(e.target.value&&(!['close','deadline'].includes(e.target.value)||confirm('Finalizar o festival simulado?')))load(e.target.value)}
load()
