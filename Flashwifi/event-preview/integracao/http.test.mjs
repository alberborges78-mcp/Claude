import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Origem, painel restrito, projeção e suspensão',async()=>{
 const proc=spawn(process.execPath,['event-preview/integracao/server.mjs','--test'],{windowsHide:true})
 try{
  const {admin,guest,launcher}=JSON.parse(String((await once(proc.stdout,'data'))[0]))
  const auth={'x-demo-admin':readFileSync(launcher,'utf8').match(/acesso=([a-f0-9]+)/)[1]}
  const call=(url,body,headers={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json',Origin:new URL(url).origin,...headers},body:JSON.stringify(body)})
  assert.equal((await fetch(admin+'/state')).status,403)
  assert.equal((await fetch(guest+'/state')).status,404)
  assert.equal((await call(admin+'/action',{}, {...auth,Origin:guest})).status,403)
  const data={name:'Evento Local',type:'Show',zone:'America/Belem',client:'Privado',notes:'Interno',slides:[]}
  const r=await call(admin+'/action',{action:'draft',data},auth)
  assert.equal(r.status,200)
  const e=(await (await fetch(admin+'/state',{headers:auth})).json()).events[0]
  for(const action of ['start','send','verify','state']){
   const res=await call(guest+'/demo',{token:e.publicId,action,state:'Ativo'})
   const x=await res.json()
   assert.equal(x.status,'scheduled')
   assert.ok(!('client' in x.event)&&!('notes'in x.event)&&!('id'in x.event))
  }
 }finally{proc.kill()}
})
