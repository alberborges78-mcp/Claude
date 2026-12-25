let working,current,detail,openFile
const uuid=()=>crypto.randomUUID()
function download(bytes,name,type){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([bytes],{type}))
  a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function showFile(file,data){
  openFile={bytes:file.bytes,name:pdfFilename(file,data)}
  return '<div class="tools paperbar">'+btn('printDoc','Imprimir')+btn('pdf','Salvar PDF','primary')+'<small>'+file.pages.length+' página(s) A4</small></div><small class="hash">SHA-256 do PDF · '+file.hash+' · Não equivale a assinatura digital.</small><div class="papers">'+pageSVG(file)+'</div>'
}
function track(c,msg){
  c.log.push(fmt(Date.now()/1000)+' · '+msg)
}
function fresh(d){
  return {id:uuid(),draft:d,status:'Rascunho',number:'',versions:[],payments:[],terms:[],log:[],voided:false,signatureProvider:null}
}
function showError(err){
  const el=$('#problem')
  if(el){el.textContent=err.message;el.scrollIntoView({block:'center'})}
  else notify(err.message)
}
function termForm(c){
  const d=dataOf(c),e=event(d.event)
  const m=e?metrics(e):null
  working={confirmation:'Pendente de manifestação',unique:m?.unique??'Indisponível',peak:m?.peak??'Indisponível',hours:0,extra:'R$ 0,00'}
  return formBox('<p>Contrato '+c.number+' · '+h(d.name)+' · '+h(d.place)+' · '+d.zone+'</p><p>Itens previstos para conferência: '+h(d.items.map(x=>x.qty+' '+x.description).join(', '))+'</p>'+
    group('Registro efetivo',fields(working,[['start','Início efetivo','datetime-local'],['finish','Encerramento efetivo','datetime-local'],['hours','Horas adicionais autorizadas','number'],['extra','Valor adicional autorizado','money'],['installed','Equipamentos instalados','area'],['collected','Equipamentos recolhidos','area'],['incidents','Intercorrências','area'],['breaks','Interrupções','area'],['actions','Providências','area'],['supplier','Observações da contratada','area'],['buyer','Observações do contratante','area'],['disputes','Ressalvas e divergências','area'],['confirmation','Confirmação da prestação',['Pendente de manifestação','Confirmada pelas partes','Confirmada com ressalvas','Contestada']]])+photo(working,'photo','Foto opcional sem dados de convidados'))+
    '<p>Participantes únicos: '+working.unique+' · Pico: '+working.peak+' · Consumo indisponível. Valores adicionais exigem revisão do contrato.</p>'+btn('term','Gerar termo','primary'))
}
function configure(){
  const o=working=structuredClone(store.provider)
  return formBox(group('Contratada fictícia',identity(o,true)+fields(o,[['ie','Inscrição estadual (opcional)'],['im','Inscrição municipal (opcional)'],['pix','Chave Pix fictícia'],['bank','Dados bancários fictícios','area']])+photo(o,'logo','Logomarca da empresa')+photo(o,'flash','Logomarca FlashWiFi'))+
    group('Padrões para novas minutas',fields(o,[['commercial','Condições comerciais','area'],['penalties','Encargos e condições após aprovação','area'],['template','Modelo padrão editável','large']])+btn('default','Restaurar modelo inicial'))+btn('settings','Salvar configurações','primary'))
}
function draw(){
  const b=$('#body'),c=record(id)
  current=c
  detail=location.hash.split('/')[2]
  working=null
  b.className='contractUI'
  const money=['caixa','comprovante'].includes(route)
  for(const a of document.querySelectorAll('nav a'))a.setAttribute('aria-current',a.hash===(money?'#caixa':'#contratos')?'page':'false')
  if(!['contratos','caixa'].includes(route))$('#page header').insertAdjacentHTML('beforeend','<div class="tools">'+(c&&route!=='ficha'?link('ficha/'+id,'Voltar ao contrato'):'')+link('contratos','Contratos')+link('caixa','Relatório de recebimentos')+'</div>')
  if(['contratos','caixa'].includes(route))listView(route==='caixa')
  else if(route==='configurar')b.innerHTML=configure()
  else if(route==='catalogo')b.innerHTML=formBox('<div class="tools">'+btn('blankItem','+ Novo item')+btn('catalog','Salvar catálogo','primary')+'</div><div id="items">'+itemCards(store.catalog)+'</div>')
  else if(route==='gerar'||route==='minuta'){
    if(route==='gerar'&&!event(id)||route==='minuta'&&!c){location.hash='contratos';return}
    if(c&&['Cancelado','Encerrado'].includes(c.status)){location.hash='ficha/'+id;return}
    working=c?structuredClone(c.draft):makeDraft(event(id),store)
    b.innerHTML=(c?warning(c):'')+formDraft(working,c)
    calculate(true)
  }else if(route==='comprovante'){
    const change=store.eventChanges?.find(x=>x.id===id)
    if(!change?.file){location.hash='caixa';return}
    b.innerHTML=showFile(change.file,change.party)
  }else if(!c){location.hash='contratos';return}
  else if(route==='ficha')b.innerHTML=summary(c)
  else if(route==='termo'&&latest(c))b.innerHTML=termForm(c)
  else if(route==='documento'){
    const source={v:c.versions,t:c.terms,r:c.payments}[detail?.[0]]?.[Number(detail?.slice(1))]
    if(!source?.file){location.hash='ficha/'+id;return}
    const snapshot=detail[0]==='r'?c.versions[source.version-1]?.data:source.data
    b.innerHTML=showFile(source.file,snapshot??dataOf(c))
  }
  else location.hash='contratos'
  b.onclick=handle
  b.oninput=ev=>{
    const x=ev.target
    mask(x)
    if($('#service')){
      if(x.name==='description'||x.name==='qty'||x.name==='unit'){
        const item=x.closest('.item')
        if(item){
          const v=readFields(item)
          item.querySelector('summary').textContent=(v.description||'Novo item')+' · '+v.qty+' '+v.unit
        }
      }
      calculate()
    }
  }
  b.onfocusout=ev=>{
    const x=ev.target
    if(x.dataset.mask==='money'&&x.value){
      try{x.value=reais(cents(x.value))}catch{notify('Valor monetário inválido. Use 1.000,00.')}
    }
  }
  b.onchange=async ev=>{
    const x=ev.target
    if(x.name==='kind'){
      const client=readFields($('#party'))
      client.cpf=''
      $('#partyData').innerHTML=identity(client)
    }
    if(x.dataset.photo&&x.files.length){
      const k=x.dataset.photo
      try{
        const image=await picture(x.files[0])
        if(!x.isConnected)return
        working[k]=image
        $('#pic-'+k).innerHTML='<img alt="Prévia" src="'+image.src+'">'
      }catch(err){showError(err)}
    }
  }
  if($('#contractForm'))$('#contractForm').onsubmit=ev=>ev.preventDefault()
}
async function handle(ev){
  const el=ev.target.closest('[data-job]')
  if(!el||el.disabled)return
  const [job,key]=el.dataset.job.split(':')
  el.disabled=true
  try{await perform(job,key)}
  catch(err){showError(err)}
  finally{el.disabled=false}
}
async function perform(job,key){
  const f=$('#contractForm')
  if(job==='example'){
    if(!confirm('Completar campos vazios com exemplos fictícios? Confira os dados antes da emissão.'))return
    const draft=collectDraft()
    for(const [k,v] of Object.entries(example)){
      const x=$('#party [name="'+k+'"]')
      if(x&&!x.value)x.value=v
    }
    for(const [k,v] of Object.entries({guests:'200',connections:'120',extra:'R$ 150,00'})){
      if(!draft[k])f.elements[k].value=v
    }
    calculate(true)
    return
  }
  if(job==='newContract'){location.hash='gerar/'+$('#pick').value;return}
  if(['prev','next'].includes(job)){
    pageNo+=job==='prev'?-1:1;listing(route==='caixa');$('#results').scrollIntoView();return
  }
  if(job==='pdfReport'){
    const file=await paper({provider:store.provider},'Relatório','Recebimentos',today(),'Eventos',reportData)
    $('#body').innerHTML='<div class="tools">'+btn('returnReport','Voltar ao relatório')+'</div>'+showFile(file)
    return
  }
  if(job==='returnReport'){listView(true);return}
  if(job==='export')return download(csv(exportRows),'recebimentos-eventos-'+today()+'.csv','text/csv;charset=utf-8')
  if(job==='pdf')return download(openFile.bytes,openFile.name,'application/pdf')
  if(job==='printDoc'){
    const title=document.title
    try{
      document.title=openFile.name.slice(0,-4)
      window.print()
    }finally{document.title=title}
    return
  }
  if(job==='clearPic'){delete working[key];$('#pic-'+key).innerHTML='';return}
  if(job==='default'||job==='restore'){
    if(confirm('Restaurar as cláusulas do modelo padrão?'))f.elements.template.value=job==='default'?clauses:store.provider.template
    return
  }
  if(job==='closePreview'){$('#paperPreview').remove();f.hidden=false;return}
  if(['addItem','blankItem','delItem'].includes(job)){
    if(job==='delItem')document.querySelectorAll('.item')[key].remove()
    else{
      const x=job==='blankItem'?{qty:1,unit:'un.'}:store.catalog[$('#stock').value]
      must(x,'Cadastre um item primeiro.')
      const items=$('#items')
      items.insertAdjacentHTML('beforeend',itemCards([x]))
      items.lastElementChild.open=true
      items.lastElementChild.scrollIntoView({block:'center'})
    }
    document.querySelectorAll('.item').forEach((x,i)=>x.querySelector('button').dataset.job='delItem:'+i)
    if($('#service'))calculate(true)
    return
  }
  const next=structuredClone(store)
  let c=next.contracts.find(x=>x.id===current?.id),dest='contratos',msg=''
  if(job==='settings'){
    const p={...working,...readFields(f)}
    validateParty(p,true)
    must(p.template,'Informe o modelo de contrato.')
    next.provider=p
  }else if(job==='catalog'){
    next.catalog=[...document.querySelectorAll('.item')].map(readFields)
    for(const x of next.catalog){
      must(x.description&&x.unit&&+x.qty>0&&Number.isInteger(+x.qty),'Confira descrição, unidade e quantidade.')
      cents(x.price)
    }
  }else if(['saveDraft','preview','issue','addendum'].includes(job)){
    const d=collectDraft()
    if(!c){
      if(contractsFor(d.event).length&&job!=='preview')throw Error('Já existe contrato vinculado. Use Duplicar para uma nova contratação.')
      c=fresh(d);next.contracts.unshift(c)
    }
    c.draft=d
    dest='ficha/'+c.id
    msg='Minuta salva'
    if(job!=='saveDraft'){
      const snapshot=structuredClone({...d,provider:next.provider})
      must(event(d.event),'Vínculo pendente. Confira o evento original.')
      snapshot.eventValue=structuredClone(valueFor(d.event))
      snapshot.total=snapshot.eventValue.total
      validateDraft(snapshot)
      if(job==='addendum')must(c.number&&d.change,'Descreva as alterações do aditivo.')
      const version='V'+(c.versions.length+1)
      const no=c.number||(job==='preview'?'RASCUNHO':serial(next,'FW'))
      const kind=job==='addendum'?'Aditivo':'Contrato'
      const file=await paper(snapshot,kind,no,today(),version)
      if(job==='preview'){
        f.hidden=true
        f.insertAdjacentHTML('afterend','<section id="paperPreview">'+btn('closePreview','Voltar à minuta')+showFile(file,snapshot)+'</section>')
        window.scrollTo(0,0);return
      }
      must(!latest(c)||latest(c).file.hash!==file.hash&&JSON.stringify(latest(c).data)!==JSON.stringify(snapshot),'Esta versão já foi emitida.')
      c.number=no
      ;(next.eventValues??={})[d.event]=snapshot.eventValue
      c.versions.push({data:snapshot,file})
      c.status='Emitido'
      msg=kind+' '+version+' emitido'
      dest='documento/'+c.id+'/v'+(c.versions.length-1)
    }
  }else{
    must(c,'Contrato indisponível.')
    dest='ficha/'+c.id
    if(job==='duplicate'){
      c=fresh(structuredClone(c.draft));next.contracts.unshift(c)
      msg='Cópia independente criada';dest='minuta/'+c.id
    }else if(job==='status'){
      const status=$('[name=status]').value
      if(!confirm('Registrar situação documental “'+status+'”? O financeiro não será alterado.'))return
      c.status=status;msg='Situação documental: '+status
    }else if(job==='receipt'){
      const p=c.payments[key]
      must(p&&!p.file,'Pagamento inexistente ou recibo já emitido.')
      p.no=serial(next,'REC')
      p.file=await paper(c.versions[p.version-1].data,'Recibo',c.number,today(),p.no,p)
      msg='Recibo '+p.no+' emitido';dest='documento/'+c.id+'/r'+key
    }else if(job==='term'){
      const z={...working,...readFields(f)}
      must(z.start&&z.finish>z.start&&z.installed&&z.collected&&z.hours!==''&&+z.hours>=0,'Confira horários, equipamentos e horas adicionais.')
      const file=await paper(latest(c).data,'Termo',c.number,today(),'Termo '+(c.terms.length+1),z)
      must(!c.terms.some(t=>JSON.stringify(t.data)===JSON.stringify(z)),'Termo já registrado.')
      c.terms.push({data:z,file,version:c.versions.length})
      msg='Termo de execução registrado';dest='documento/'+c.id+'/t'+(c.terms.length-1)
    }else return
  }
  if(c&&msg)track(c,msg)
  await saveState(next)
  notify(msg||'Configuração salva na demonstração.')
  if(location.hash==='#'+dest)go()
  else location.hash=dest
}
const contractAPI={titleMap,actionLink,draw,readCash,cashFields,bindCash,valueFor,payTools,columns,commitEvent,bootEvents,async load(){
  store=await readStore()
  await syncEvents()
  localAudit()
}}
