import test from 'node:test'
import assert from 'node:assert/strict'
import {startLocalBench} from './bancada-local.mjs'

test('prova local liga OTP ao roteador, sem usar WhatsApp nem publicar na LAN',async t=>{
 const ip='10.88.80.99'
 let code,authorized=0,cuts=0
 const router={
  observe:async address=>{assert.equal(address,ip);return '02:00:00:00:00:01'},
  authorize:async options=>{assert.equal(options.ip,ip);authorized++;return {authorized:true}},
  cut:async()=>{cuts++}
 }
 const {app,server,url}=await startLocalBench({router,ip,showCode:c=>{code=c},log:()=>{}})
 t.after(async()=>{await app.close();server.close()})
 assert.equal(server.address().address,'127.0.0.1')
 const page=await (await fetch(url)).text()
 assert.match(page,/BANCADA VLAN 80/)
 assert.doesNotMatch(page,/<h1>Verifique seu WhatsApp/)
 assert.match(page,/Suspender entradas/)
 const origin=new URL(url).origin
 const post=(route,body={},h={})=>fetch(url+route,{method:'POST',headers:{
  origin,'sec-fetch-site':'same-origin','content-type':'application/json',...h},body:JSON.stringify(body)}).then(r=>r.json())
 const {sid,csrf}=await post('session'),h={'x-session':sid,'x-csrf':csrf}
 const sent=await post('request',{phone:'91990000001',deliberate:true},h)
 assert.equal(sent.status,'accepted')
 assert.match(code,/^\d{6}$/)
 assert.ok(!JSON.stringify(sent).includes(code))
 assert.equal((await post('verify',{code,received:true},h)).status,'networkActive')
 assert.equal(authorized,1)
 assert.equal((await post('bench-control',{action:'pause'},{...h,'x-csrf':'incorreto'})).status,'denied')
 assert.equal((await post('bench-control',{action:'pause'},h)).admissionsPaused,true)
 assert.equal((await post('state',{},h)).status,'networkActive')
 const newcomer=await post('session')
 const newcomerHeaders={'x-session':newcomer.sid,'x-csrf':newcomer.csrf}
 assert.equal((await post('request',{phone:'91990000001',deliberate:true},newcomerHeaders)).status,'paused')
 assert.equal(authorized,1)
 assert.equal(cuts,0)
 assert.equal((await post('bench-control',{action:'resume'},h)).admissionsPaused,false)
 assert.equal((await post('state',{},h)).status,'networkActive')
 assert.equal((await post('bench-control',{action:'end'},h)).status,'closed')
 assert.equal(cuts,1)
 assert.equal((await post('state',{},h)).status,'closed')
})
