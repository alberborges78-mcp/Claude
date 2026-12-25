import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
// Adaptar apenas a cópia em memória. Interromper se um ponto de integração desaparecer.
function adapt(src,changes){
 for(const [target,replacement] of changes){
   if(!src.includes(target))throw Error('Rever integração de '+target)
   src=src.replace(target,()=>replacement)
 }
 return src
}
export function assets(shared=false,lab07=false){
 const guest=new Map([['/',read('guest.html')],['/guest.js',read('guest.js')],['/carousel.js',read('carousel.js')],['/guest.css',read('../noite/guest.css')+'\n'+read('portal.css')]])
 const admin=new Map()
 for(const f of ['rules.mjs','icons.mjs'])admin.set('/'+f,read('../'+f))
 admin.set('/panel.mjs',read('panel.mjs'))
 admin.set('/',adapt(read('../index.html'),[['<a href="#auditoria">','<a href="#contatos">Contatos</a><a href="#auditoria">']]))
 admin.set('/style.css',read('../style.css')+'\n'+read('panel.css'))
 const ui=adapt(read(shared?'../integracao03/ui.mjs':'../ui.mjs'),[
  ['const titles={',"const titles={contatos:'Contatos',"],
  ["p.filter(x=>x.marketing).length,'heart'","new Set(p.filter(x=>x.marketing).map(x=>x.contactId)).size,'heart'"],
  ["unique:p.length","unique:new Set(p.map(x=>x.contactId||x.id)).size"],
  ['const labels={',"const labels={withdrawn:'Autorização retirada',simulation:'Laboratório atualizado',restart:'Sessão interrompida no reinício',"],
  ["'auditoria','pessoas','auditoria','sales'","'auditoria','pessoas','pessoas','auditoria','sales'"],
  ['+contracts.payTools(e)',`+contracts.payTools(e)+'<a class="btn small cyan" target="_blank" rel="noopener noreferrer" href="'+db.portal+'/e/'+e.publicId+'" title="Visualizar portal" aria-label="Visualizar portal">'+icon('wifi')+'</a>'`],
  ['if(contracts.titleMap[route])contracts.draw()',`if(route==='contatos')contactPage(b,db,api,notify,strip)
  else if(contracts.titleMap[route])contracts.draw()`],
  ['editor(e||{},post,contracts)','editor(e||{},post,contracts,{api,notify,portal:db.portal})'],
  ["['Entrada',fmt(p.entry,ev.zone)]","['Encerramento',fmt(ev.ends,ev.zone)],['Entrada',fmt(p.entry,ev.zone)]"],
  ["route!=='inicio'||!$('#body')","!['inicio','pessoas','eventos','auditoria','report'].includes(route)||!$('#body')"],
  ["if(rev===revision&&route==='inicio')",`if(rev===revision&&['pessoas','eventos','auditoria'].includes(route)){await contracts.load();if(rev===revision&&$('#filters'))table()}
    if(rev===revision&&route==='report')$('#body').innerHTML=details(event(id),true)
    if(rev===revision&&route==='inicio')`],
  ['},5000)','},2000)']
 ])
 let client=shared?adapt(ui,[
   ["'inicio','pessoas','eventos','auditoria','report'","'inicio','pessoas','eventos','auditoria','report','caixa'"],
   ["if(document.hidden||!", "if(document.querySelector('dialog[open]')||document.hidden||!"],
   ["if(rev===revision&&route==='report')","if(rev===revision&&route==='caixa')await contracts.refreshCash()\n    if(rev===revision&&route==='report')"],
   ["const contractAPI={titleMap", "const contractAPI={refreshCash,titleMap"]
 ]):ui
 if(lab07){
   client=adapt(client,[
     ["sent:'Código solicitado'","dispatch_pending:'Código solicitado',sent:'Envio aceito pelo simulador'"],
     ['const reasons={',"const reasons={context:'Vínculo do dispositivo alterado',FAILED:'Envio recusado',REVIEW:'Entrega incerta',invalid:'Desafio inválido',pause:'Suspensão',close:'Encerramento',corrected:'Correção do telefone',superseded:'Substituição',"]
   ])
   admin.set('/panel.mjs',adapt(read('panel.mjs'),[
     ['Atraso de 15 s','Atraso de 1,8 s'],
     ['<option value="normal">','<option value="hold">Reter resposta</option><option value="offline">Instância desconectada</option><option value="timeout">Tempo esgotado (35 s)</option><option value="normal">'],
     ['box.after(lab)',read('../etapa07a/controls.js')]
   ]))
 }
 admin.set('/ui.mjs',"import {request as fetch,contactPage} from './panel.mjs'\n"+client)
 const form=adapt(read('../form.mjs'),[
  ['editor(e,post,payment)','editor(e,post,payment,context)'],
  ['el.width,el.height','el.videoWidth||el.width,el.videoHeight||el.height'],
  ['width:el.width,height:el.height','width:el.videoWidth||el.width,height:el.videoHeight||el.height'],
  ['MP4 até 500 KB e 10 segundos.','MP4 H.264 de 960 × 320, sem áudio, Fast Start, até 500 KB e 10 s. Referência de 24 fps e 500 kbps.'],
  ['payment.bindCash(f,payment.valueFor(e.id))',`payment.bindCash(f,payment.valueFor(e.id))
  portalTools(f,e,()=>{
    const data={...e,...Object.fromEntries(new FormData(f)),slides,logo}
    if(!locked)data.ends=instant(data.endsD,data.endsT,data.zone)
    return data
  },context)`],
  ['<button type="button" class="red" data-remove=',`<button type="button" data-replace="'+i+'">Substituir</button><button type="button" class="red" data-remove=`],
  ["if(b.id==='removeLogo')",`if(b.dataset.replace!=null){
      const el=document.createElement('input')
      el.type='file';el.accept=$('#files').accept
      el.onchange=()=>upload([...el.files],false,+b.dataset.replace)
      el.click()
      return
    }
    if(b.id==='removeLogo')`],
  ['upload(files,isLogo=false)','upload(files,isLogo=false,replace=null)'],
  ['if(!isLogo&&files.length','if(replace===null&&!isLogo&&files.length'],
  ['else slides.push(...items)','else if(replace!=null)slides[replace]=items[0]\n      else slides.push(...items)']
 ])
 admin.set('/form.mjs',"import {portalTools} from './panel.mjs'\n"+form)
 return {admin,guest}
}
