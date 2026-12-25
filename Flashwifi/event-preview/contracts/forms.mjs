const localDB=new Promise((resolve,reject)=>{
  const req=indexedDB.open('flashwifi-eventos-demonstracao-04',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('demo')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>resolve(req.result)
})
async function readStore(){
  const database=await localDB
  return new Promise((ok,no)=>{
    const req=database.transaction('demo').objectStore('demo').get(1)
    req.onsuccess=()=>ok(req.result||initial())
    req.onerror=()=>no(req.error)
  })
}
let store=initial()
async function saveState(next){
  const database=await localDB
  await new Promise((ok,no)=>{
    const tx=database.transaction('demo','readwrite')
    const obj=tx.objectStore('demo')
    const req=obj.get(1)
    tx.oncomplete=()=>{store=next;ok()}
    tx.onabort=()=>no(Error('Dados alterados em outra aba ou armazenamento indisponível. Recarregue antes de tentar novamente.'))
    req.onsuccess=()=>{
      if((req.result?.rev||0)!==next.rev){tx.abort();return}
      next.rev++
      obj.put(next,1)
    }
  })
}
const selectOpts=(list,value)=>list.map(x=>{
  const [key,label]=Array.isArray(x)?x:[x,x]
  return '<option value="'+h(key)+'" '+(key===value?'selected':'')+'>'+h(label)+'</option>'
}).join('')
function field(obj,key,label,type='text'){
  const v=obj[key]??''
  const name=' name="'+key+'"'
  const ctrl=Array.isArray(type)?'<select'+name+'>'+selectOpts(type,v)+'</select>':
    ['area','large'].includes(type)?'<textarea rows="'+(type==='large'?16:3)+'"'+name+'>'+h(v)+'</textarea>':
    '<input'+name+' type="'+(['number','email','date','datetime-local'].includes(type)?type:'text')+'" data-mask="'+type+'" value="'+h(v)+'" '+(type==='money'?'inputmode="decimal"':'')+'>'
  return '<label class="'+(['large','area'].includes(type)?'wide':'')+'">'+label+ctrl+'</label>'
}
const fields=(o,defs)=>defs.map(x=>field(o,...x)).join('')
const group=(label,content)=>'<fieldset><legend>'+label+'</legend><div class="fields">'+content+'</div></fieldset>'
const link=(dest,label,cl='')=>'<a class="btn '+cl+'" href="#'+dest+'">'+label+'</a>'
const btn=(action,label,cl='')=>'<button type="button" class="'+cl+'" data-job="'+action+'">'+label+'</button>'
const formBox=body=>'<form id="contractForm" novalidate>'+body+'<p role="alert" class="red" id="problem"></p></form>'
const locationFields=[['address','Endereço completo'],['cep','CEP','cep'],['city','Município'],['uf','Estado (UF)','uf'],['phone','WhatsApp / telefone','tel'],['email','E-mail','email']]
function identity(o,provider=false){
  const org=provider||o.kind!=='Pessoa física'
  return fields(o,org?[['name','Razão social'],['trade','Nome fantasia'],['cnpj','CNPJ','cnpj'],['rep','Representante legal'],['cpf','CPF do representante','cpf'],['role','Cargo ou função']]:[['name','Nome completo'],['cpf','CPF','cpf']])+fields(o,locationFields)
}
function readFields(el){return Object.fromEntries([...el.querySelectorAll('[name]')].map(x=>[x.name,x.value.trim()]))}
function mask(el){
  const type=el.dataset.mask
  const v=el.value
  let s=v.replace(/\D/g,'')
  if(type==='uf')el.value=v.toUpperCase().slice(0,2)
  if(type==='cpf')el.value=s.slice(0,11).replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3}\.\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,(a,b,c)=>s.length>9?b+'-'+c:a)
  if(type==='cnpj')el.value=s.slice(0,14).replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2}\.\d{3})(\d)/,'$1.$2').replace(/(\.\d{3}\.\d{3})(\d)/,'$1/$2').replace(/(\/\d{4})(\d)/,'$1-$2')
  if(type==='cep')el.value=s.slice(0,8).replace(/^(\d{5})(\d)/,'$1-$2')
  if(type==='tel')el.value=s.slice(0,11).replace(/^(\d\d)(\d)/,'($1) $2').replace(/(\d{4,5})(\d{4})$/,'$1-$2')
}
async function picture(file){
  must(['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<=2000000,'Use imagem PNG, JPG ou WebP de até 2 MB.')
  const img=await createImageBitmap(file)
  const ratio=Math.min(1,1000/img.width,800/img.height)
  const cv=document.createElement('canvas')
  cv.width=Math.max(1,Math.floor(img.width*ratio));cv.height=Math.max(1,Math.floor(img.height*ratio))
  const ctx=cv.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(img,0,0,cv.width,cv.height)
  img.close()
  return {src:cv.toDataURL('image/jpeg',.88),w:cv.width,h:cv.height}
}
function photo(o,k,l){
  return '<label>'+l+'<input type="file" data-photo="'+k+'" accept="image/jpeg,image/png,image/webp"><span id="pic-'+k+'">'+(o[k]?'<img alt="Prévia" src="'+o[k].src+'">':'')+'</span></label>'+btn('clearPic:'+k,'Remover imagem')
}
function serviceFields(d){
  return fields(d,[['name','Nome do evento'],['type','Tipo de evento'],['place','Local'],['address','Endereço completo da instalação'],['local','Responsável no local'],['phone','Telefone do responsável','tel'],['guests','Convidados estimados','number'],['connections','Conexões simultâneas estimadas','number'],['extra','Hora adicional','money'],['setup','Montagem','datetime-local'],['start','Início da internet','datetime-local'],['finish','Encerramento da internet','datetime-local'],['remove','Desmontagem','datetime-local'],['notes','Observações específicas','area']])+'<p class="wide" id="duration"></p>'
}
const itemDefs=[['description','Descrição'],['brand','Marca'],['model','Modelo'],['qty','Quantidade','number'],['unit','Unidade'],['condition','Condição de fornecimento',conditions],['note','Observações']]
function itemCards(items){
  return items.map((x,i)=>'<details class="item"><summary>'+h(x.description||'Novo item')+' · '+h(x.qty)+' '+h(x.unit)+'</summary><div class="fields">'+fields(x,itemDefs)+''+btn('delItem:'+i,'Remover item','red')+'</div></details>').join('')
}
function collectDraft(){
  const d=readFields($('#contractForm'))
  d.client=readFields($('#party'))
  d.items=[...document.querySelectorAll('.item')].map(readFields)
  for(const el of document.querySelectorAll('#contractForm .item [name],#party [name]'))delete d[el.name]
  Object.assign(d,readFields($('#service')))
  d.event=working.event;d.zone=working.zone
  return d
}
function calculate(rebuild=false){
  const d=collectDraft()
  $('#duration').textContent='Internet contratada • '+durationText(d.start,d.finish)+' • '+d.zone
}
function formDraft(d,c){
  return formBox('<p>Use dados fictícios. A validação matemática não comprova identidade nem poderes de representação.</p>'+btn('example','Completar com dados fictícios')+
    group('Contratante','<div class="wide" id="party">'+field(d.client,'kind','Tipo de pessoa',['Pessoa jurídica','Pessoa física'])+'<div class="fields" id="partyData">'+identity(d.client)+'</div></div>')+
    '<div id="service">'+group('Prestação do serviço',serviceFields(d))+'</div>'+
    group('Equipamentos e serviços','<label class="wide">Catálogo<select id="stock">'+selectOpts(store.catalog.map((x,i)=>[i,x.description]))+'</select></label>'+btn('addItem','+ Adicionar item')+btn('blankItem','+ Item livre')+'<div class="wide" id="items">'+itemCards(d.items)+'</div>')+
    group('Valores do evento',valuePreview(d.event))+
    group('Minuta editável',fields(d,[['commercial','Condições comerciais','area'],['penalties','Condições adicionais sujeitas a aprovação','area'],['change','Alterações do aditivo ou da versão','area'],['template','Cláusulas contratuais','large']])+btn('restore','Restaurar modelo padrão'))+
    '<div class="tools">'+link('contratos','Voltar')+btn('saveDraft','Salvar rascunho')+btn('preview','Pré-visualizar PDF')+btn('issue','Gerar versão','primary')+(c?.versions.length?btn('addendum','Emitir aditivo'):'')+'</div>')
}
