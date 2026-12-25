import {hub} from './hub.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
function fixture(){
 let now=2000000000
 const h=hub(':memory:',()=>now)
 const data={name:'Exemplo',type:'Show',zone:'America/Belem',client:'Fictício',phone:'91990000001',place:'Local',welcome:'Olá',terms:'Termos',consent:'Marketing',router:'Lab',network:'Lab',ap:'Lab',slides:[],auto:true,starts:now-1,ends:now+3600}
 const {id}=h.admin({action:'save',data}),token=h.events.get(id).publicId
 const client=(publicId=token)=>{
   const {key,version}=h.guest(publicId,null,{action:'state'})
   return (action,fields={})=>h.guest(publicId,key,{action,version,...fields})
 }
 const form={name:'Teste Integrado',phone:'91990000001',terms:true,marketing:true}
 const register=(phone=form.phone,marketing=true)=>{
  const call=client()
  assert.equal(call('send',{...form,phone,marketing}).status,'challenge')
  const {code}=call('inbox')
  assert.ok(code)
  call('verify',{code});h.flush()
  return call
 }
 return {h,data,id,token,client,register,form,advance:n=>{now+=n;h.tick()}}
}
test('Cópia independente, cancelamento e bloqueio de acesso',()=>{
 const {h,id,token,data}=fixture()
 const copy=h.admin({action:'copy',id}).id
 const second=h.events.get(copy).publicId
 assert.notEqual(second,token)
 assert.equal(h.issued.get(token).id,id)
 h.admin({action:'save',id:copy,data:{...data,starts:data.starts+100,network:'Lab B'}})
 h.admin({action:'cancel',id:copy})
 assert.equal(h.guest(second,null,{action:'send'}).status,'cancelled')
})
test('Suspensão e encerramento de A preservam o acesso e as entradas de B',t=>{
 const {h,id,data,form,client,register,advance}=fixture()
 t.after(()=>h.db.close())
 const second=h.admin({action:'save',data:{...data,name:'Evento B',network:'Lab B'}}).id
 const activeA=register()
 const waitingA=client()
 assert.equal(waitingA('send',{...form,phone:'91990000002'}).status,'challenge')
 const {code:codeA}=waitingA('inbox')
 assert.ok(codeA)
 h.admin({action:'pause',id})
 assert.equal(activeA('state').status,'online')
 assert.equal(waitingA('verify',{code:codeA}).error,'inactive')
 assert.equal(client()('send',{...form,phone:'91990000004'}).error,'inactive')
 const activeB=client(h.events.get(second).publicId)
 assert.equal(activeB('send',{...form,phone:'91990000003'}).status,'challenge')
 const {code:codeB}=activeB('inbox')
 assert.ok(codeB)
 activeB('verify',{code:codeB})
 h.flush()
 assert.equal(activeB('state').status,'online')
 h.admin({action:'resume',id})
 assert.equal(waitingA('verify',{code:codeA}).error,'invalid')
 assert.equal(waitingA('inbox').code,undefined)
 assert.equal(waitingA('resend').error,'cooldown')
 advance(60)
 assert.equal(waitingA('resend').status,'challenge')
 const {code:newCode}=waitingA('inbox')
 assert.ok(newCode)
 waitingA('verify',{code:newCode})
 h.flush()
 assert.equal(waitingA('state').status,'online')
 assert.equal(activeA('state').status,'online')
 h.admin({action:'end',id})
 assert.equal(activeA('state').status,'closed')
 assert.equal(activeB('state').status,'online')
 assert.ok(h.audit.some(entry=>entry.event===id&&entry.kind==='revoke_ack'))
 assert.ok(!h.audit.some(entry=>entry.event===second&&entry.kind==='revoke_ack'))
})
test('Correção, deduplicação, expiração e reenvio',()=>{
 const {h,client,form,advance}=fixture()
 const call=client()
 assert.equal(call('send',form).status,'challenge')
 call('send',form)
 assert.equal(h.people.length,1)
 call('correct')
 assert.equal(call('inbox').error,'invalid')
 assert.equal(call('send',{...form,phone:'91990000002'}).status,'challenge')
 const {code}=call('inbox')
 advance(180)
 assert.equal(call('verify',{code}).error,'invalid')
 assert.equal(call('resend').attempts,5)
 const next=call('inbox').code
 assert.ok(next)
 call('verify',{code:next})
 assert.equal(call('verify',{code:next}).error,'inactive')
 h.flush()
 assert.equal(h.people.filter(p=>p.online).length,1)
})
test('Filtros, DDI, todas as páginas, retirada e novo aceite',()=>{
 const {h,id,register,advance}=fixture()
 const first=register()
 for(let i=2;i<=18;i++)register(String(91990000000+i))
 assert.equal(h.directory({event:id,status:'Autorizado',exportCSV:true}).csv.split('\r\n').length,19)
 assert.equal(h.directory({from:'2099-01-01'}).list.length,0)
 assert.equal(h.directory({to:'2000-01-01'}).list.length,0)
 const found=h.directory({q:'+55 (91) 99000-0001'}).list
 assert.equal(found.length,1)
 h.admin({action:'withdraw',id:found[0].id})
 assert.equal(first('state').status,'online')
 advance(60)
 register('+55 (91) 99000-0001',false)
 assert.equal(h.directory({status:'Retirado'}).list.length,1)
 advance(60)
 register()
 assert.equal(h.directory({status:'Autorizado'}).list.length,18)
 assert.equal(h.directory({q:'Teste Integrado'}).list.length,18)
})
test('ACK perdido na revogação exige segunda confirmação',()=>{
 const {h,id,register,advance}=fixture()
 register()
 h.runtimes.get(id).app.lab.router.loseAck=true
 h.admin({action:'end',id})
 assert.equal(h.audit.filter(a=>a.kind==='revoke_ack').length,0)
 advance(2)
 assert.equal(h.audit.filter(a=>a.kind==='revoke_ack').length,1)
 assert.equal(h.runtimes.size,0)
})
test('Falha e entrega incerta ficam sem acesso',()=>{
 const {h,id,form,client,advance}=fixture()
 for(const mode of ['fail','uncertain']){
   h.admin({action:'transport',id,data:{mode}})
   const call=client()
   assert.ok(call('send',form).error)
   assert.ok(!call('inbox').code)
   assert.equal(h.people.length,0)
   advance(60)
 }
})
test('Alteração do texto exige novo aceite',()=>{
 const {h,id,data,form,client}=fixture()
 const call=client()
 call('send',form)
 const {code}=call('inbox')
 h.admin({action:'save',id,data:{...data,consent:'Outra finalidade'}})
 assert.equal(call('verify',{code}).status,'new')
 assert.ok(!h.directory().list.length)
})
