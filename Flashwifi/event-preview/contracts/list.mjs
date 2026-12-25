const record=k=>store.contracts.find(x=>x.id===k)
const dataOf=c=>latest(c)?.data||c.draft
const contractsFor=k=>store.contracts.filter(x=>x.draft.event===k)
const docName=c=>c.number||'Rascunho'
const titleMap={contratos:'Contratos',caixa:'Relatório de recebimentos',comprovante:'Recibo de pagamento',configurar:'Configurações contratuais',catalogo:'Catálogo de equipamentos e serviços',gerar:'Gerar contrato',minuta:'Editar minuta',ficha:'Contrato',termo:'Execução e encerramento',documento:'Prévia do documento'}
function actionLink(e){
  const c=contractsFor(e.id)[0]
  const dest=c?'ficha/'+c.id:'gerar/'+e.id
  const label=c?'Visualizar contrato':'Gerar contrato'
  return '<a class="btn small cyan" href="#'+dest+'" title="'+label+'" aria-label="'+label+'">'+icon('auditoria')+'</a>'
}
const displayStatus=s=>'<span class="badge '+(s==='Vencido'?'red':s==='Quitado'||s==='Assinado'?'green':s==='Cancelado'?'':'orange')+'">'+s+'</span>'
const tool=(dest,label,key,color)=>'<a class="btn small '+color+'" title="'+label+'" aria-label="'+label+'" href="#'+dest+'">'+icon(key)+'</a>'
const tHead=(names,rows)=>'<table><thead><tr>'+names.map(n=>'<th>'+n+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-label="'+names[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
let pageNo=1,exportRows=[],reportData
function listing(report){
  const f=readFields($('#filters'))
  let list=[],columns
  if(report){
    const lines=db.events.map(lineFor).filter(r=>{
      const date=iso(fmt(r.e.starts,r.e.zone))
      return (!f.event||r.e.id===f.event)&&norm(r.e.client).includes(norm(f.client))&&
       (!f.from||r.e.starts&&date>=f.from)&&(!f.to||r.e.starts&&date<=f.to)&&
       (!f.status||(f.status==='dev'?r.balance>0:r.status===f.status&&!r.cancelled))
    })
    const sums=aggregate(lines)
    const cards=[['Total contratado',sums.total],['Total recebido',sums.received],['Total a receber',sums.balance]]
    const cancelled=aggregate(lines.filter(r=>r.cancelled)).received
    const advances=aggregate(lines.filter(r=>r.draft)).received
    const breakdown=cancelled||advances?'<small class="receivedParts">Eventos válidos · '+reais(sums.received-cancelled-advances)+'<br>Adiantamentos de rascunhos · '+reais(advances)+'<br>Cancelados · '+reais(cancelled)+'</small>':''
    $('#summary').innerHTML='<div class="moneyCards">'+cards.map(([k,v],i)=>'<article class="panel"><small>'+k+'</small><b>'+reais(v)+'</b>'+(i===1?breakdown:'')+'</article>').join('')+'</div><small>Rascunhos e cancelados ficam fora do contratado e do saldo.</small>'
    columns=['Data','Evento','Contratante','Vencimento','Valor contratado','Recebido','Saldo a receber','Situação','Ações']
    const data=lines.map(r=>[fmt(r.e.starts,r.e.zone).slice(0,10),r.e.name,r.e.client,r.draft?'—':br(r.due),r.draft?'—':displayValue(r),reais(r.received),r.draft||r.total===null?'—':reais(r.balance),r.draft?r.status:r.cancelled?'Cancelado'+(r.received?' • conferir':''):r.status])
    exportRows=[columns.slice(0,-1),...data]
    const period=f.from&&f.to?br(f.from)+' a '+br(f.to):f.from?'A partir de '+br(f.from):f.to?'Até '+br(f.to):'Todos os períodos'
    reportData={period,filter:$('#filters [name=status] option:checked').textContent,sums,cancelled,advances,lines:data.map(([date,name,...rest])=>Object.assign([name,...rest],{date}))}
    list=lines.map((r,i)=>[...data[i].slice(0,7).map(h),r.cancelled?h(data[i][7]):mark(r.status),'<div class="actions">'+payTools(r.e)+actionLink(r.e)+'</div>'])
  }else{
    columns=['Contrato','Evento','Contratante','Documento','Pagamento','Valor atual','Ações']
    for(const c of store.contracts){
      const d=dataOf(c)
      if(f.event&&d.event!==f.event||!norm(d.client.name).includes(norm(f.client))||f.status&&c.status!==f.status)continue
      const e=event(d.event)
      list.push([h(docName(c)),h(d.name),h(d.client.name),displayStatus(c.status),e?mark(lineFor(e).status):'Vínculo pendente',e?displayValue(valueFor(e.id)):'—',link('ficha/'+c.id,'Visualizar')])
    }
  }
  const pages=Math.max(1,Math.ceil(list.length/15))
  pageNo=Math.min(pages,Math.max(1,pageNo))
  $('#results').innerHTML=(list.length?tHead(columns,list.slice((pageNo-1)*15,pageNo*15)):'<p>Nenhum registro encontrado. '+link('eventos','Ir a Meus eventos')+'</p>')+
    '<div class="row foot"><span>'+list.length+' registros · Página '+pageNo+' de '+pages+'</span><div class="tools">'+btn('prev','Anterior')+btn('next','Próxima')+'</div></div>'
}
function listView(report){
  pageNo=1
  const events=new Map(db.events.map(x=>[x.id,x.name]))
  const statuses=[['','Todos'],['Quitado','Somente quitados'],['dev','Somente devedores'],['Pendente','Pendentes'],['Parcial','Parciais'],['Vencido','Vencidos'],'Cortesia','A definir']
  const f=fields({},[...report?[['from','Data inicial do evento','date'],['to','Data final do evento','date']]:[],['event','Evento',[['','Todos'],...events]],['client','Contratante'],['status','Situação',report?statuses:[['','Todas'],...statusDoc]]])
  $('#body').innerHTML=(report?'<div id="summary"></div>':'<div class="tools">'+link('eventos','Gerar por evento','primary')+link('configurar','Configurações')+link('catalogo','Catálogo')+'</div><div class="tools"><label>Evento para novo contrato<select id="pick">'+selectOpts([...events])+'</select></label>'+btn('newContract','+ Gerar contrato')+'</div>')+
    '<form class="panel" id="filters">'+f+'<div class="tools wide">'+(report?'<button class="primary">PESQUISAR</button>':'')+'<button type="reset">MOSTRAR TODOS</button>'+(report?btn('export','EXPORTAR CSV')+btn('pdfReport','IMPRIMIR PDF'):'')+'</div></form><div class="panel" id="results"></div>'
  const fEl=$('#filters')
  fEl.oninput=()=>{pageNo=1;listing(report)}
  fEl.onreset=()=>setTimeout(()=>fEl.oninput(),0)
  fEl.onsubmit=e=>{e.preventDefault();fEl.oninput()}
  listing(report)
}
function valuePreview(k){
  if(!event(k))return '<p class="red">Vínculo pendente. Nenhum evento com o identificador original.</p>'
  const r=lineFor(event(k))
  return '<div class="wide">'+mark(r.status)+rows([['Contratado',displayValue(r)],['Recebido',reais(r.received)],['Saldo',reais(r.balance)],['Forma de pagamento',r.method],['Vencimento',br(r.due)]])+payTools(r.e)+(r.review?'<p class="orange">Confira os valores anteriores antes de emitir.</p>':'')+'</div>'
}
function warning(c){
  if(!latest(c)||!event(c.draft.event))return ''
  return latest(c).data.total!==valueFor(c.draft.event).total?'<p class="orange">Valor contratado alterado após a emissão. Revise a minuta ou emita aditivo. A versão anterior foi preservada.</p>':''
}
function summary(c){
  const d=dataOf(c),linked=event(d.event)
  const locked=['Cancelado','Encerrado'].includes(c.status)
  const documents=[...c.versions.map((v,i)=>['v'+i,v.file]),...c.terms.map((v,i)=>['t'+i,v.file]),...c.payments.flatMap((p,i)=>p.file?[['r'+i,p.file]]:[])]
  const receipts=moves(d.event).filter(m=>m.delta>0&&(!m.contract||m.contract===c.id))
  return '<section class="panel"><div class="row"><h2>'+h(docName(c))+' · '+h(d.name)+'</h2>'+displayStatus(c.status)+'</div>'+
    rows([['Contratante',d.client.name],['Operação',br(d.start)+' a '+br(d.finish)],['Valor na emissão',c.number?reais(d.total):'—']])+warning(c)+valuePreview(d.event)+
    '<div class="tools">'+(!locked&&linked?link('minuta/'+c.id,'Editar minuta','primary'):'')+btn('duplicate','Duplicar')+
    (c.number?link('termo/'+c.id,'Termo de execução')+link('documento/'+c.id+'/v'+(c.versions.length-1),'Visualizar contrato'):'')+'</div>'+
    (!locked?'<div class="tools">'+field(c,'status','Situação documental',c.number?statusDoc.slice(1):['Rascunho','Cancelado'])+btn('status','Atualizar situação')+'</div><p>Controle documental manual. Não cria assinatura nem altera valores do evento.</p>':'')+'</section>'+
    '<section class="panel"><h2>Documentos preservados</h2>'+documents.map(([key,v])=>'<div class="docline">'+link('documento/'+c.id+'/'+key,v.kind+' · '+v.version)+'<small>'+br(v.date)+' · SHA-256 '+v.hash+'</small></div>').join('')+
    receipts.map(m=>'<div class="docline">'+receiptLink(m)+'</div>').join('')+
    c.payments.map((p,i)=>'<p>Registro anterior · '+br(p.date)+' · '+reais(p.amount)+' '+(!p.file?btn('receipt:'+i,'Emitir recibo'):'')+'</p>').join('')+'</section>'+
    '<section class="panel"><h2>Histórico de alterações</h2>'+c.log.slice().reverse().map(x=>'<p>'+h(x)+'</p>').join('')+'</section>'
}
