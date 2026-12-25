import test from 'node:test'
import assert from 'node:assert/strict'
import {hub} from '../integracao/hub.mjs'
function fixture(){
 let now=2000000000
 const h=hub(':memory:',()=>now)
 function create(name,terms,consent){
  const data={name,terms,consent,network:name,router:'Lab',ap:'Ponto',auto:true,starts:now-5,ends:now+7200,zone:'America/Belem',type:'Show',welcome:'Olá',client:'Teste',phone:'91990000000',place:'Belém',slides:[]}
  const {id}=h.admin({action:'save',data})
  const token=h.events.get(id).publicId
  function enter(marketing,phone='91990000001'){
   now+=61
   const {key,version}=h.guest(token,null,{action:'state'})
   const call=(action,args={})=>h.guest(token,key,{action,version,...args})
   const response=call('send',{phone,name:'Pessoa Exemplo',terms:true,marketing})
   assert.equal(response.status,'challenge')
   const {code}=call('inbox')
   return ()=>{const result=call('verify',{code});h.flush();return result}
  }
  return {id,data,enter}
 }
 return {h,create}
}
test('versão distingue a fronteira entre termos e consentimento',()=>{
 const {h,create}=fixture()
 const {id,data,enter}=create('Alfa','Uso','Legallocal')
 const verify=enter(true)
 h.admin({action:'save',id,data:{...data,terms:'UsoLegal',consent:'local'}})
 assert.equal(verify().status,'new')
 assert.equal(h.directory().list.length,0)
})
test('autorização em B não transforma recusa em A em contato exportável',()=>{
 const {h,create}=fixture()
 const a=create('Alfa','Uso','Ações A'),b=create('Beta','Uso','Ações B')
 a.enter(false)()
 b.enter(true,'+55 (91) 99000-0001')()
 const rows=event=>h.directory({event,exportCSV:true}).csv.split('\r\n').length
 assert.equal(h.directory().list.length,1)
 assert.equal(rows(a.id),1)
 assert.equal(rows(b.id),2)
 assert.ok(!h.directory({exportCSV:true}).csv.includes('Alfa'))
 const id=h.directory().list[0].id
 h.admin({action:'withdraw',id})
 assert.equal(rows(b.id),1)
 assert.ok(h.people.every(p=>p.online&&!p.marketing))
 a.enter(false)()
 assert.equal(h.directory().list[0].status,'Retirado')
 a.enter(true)()
 assert.equal(rows(a.id),2)
 assert.equal(rows(b.id),1)
 assert.ok(h.audit.some(x=>x.kind==='withdrawn'))
})

