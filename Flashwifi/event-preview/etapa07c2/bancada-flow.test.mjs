import test from 'node:test'
import assert from 'node:assert/strict'
import {bancadaFlow} from './bancada-flow.mjs'
import {listen} from './server.mjs'

const phone='91990000001',ip='10.88.80.99',mac='02:00:00:00:00:01'
function fixture(authorize=async()=>({authorized:true}),eventProbe=false){
 let code,grants=[],cuts=0,posts=0,now=1000
 const router={observe:async observed=>{assert.equal(observed,ip);return mac},
  authorize:async input=>{grants.push(input);return authorize(input)},cut:async()=>{cuts++}}
 const provider={instance:'fake',used:()=>false,allowed:number=>number==='55'+phone,
  async transport({method,body}){
    if(method==='GET')return {http:200,data:{id:'fake',status:'CONNECTED'}}
    posts++
    code=body.text.match(/\d{6}/)[0]
    return {http:200,data:{messageid:'fake',fromMe:true,status:'pending'}}
  }}
 const app=bancadaFlow(provider,{router,deviceIp:ip,endsAt:eventProbe?240000:100000,clock:()=>now,eventProbe})
 return {app,grants,code:()=>code,cuts:()=>cuts,posts:()=>posts,advance:t=>{now=t}}
}
test('HTTP local autoriza somente com código correto e mantém IP e MAC do servidor',async t=>{
 const f=fixture(),server=await listen(f.app)
 t.after(async()=>{await f.app.close();server.close()})
 const url='http://127.0.0.1:'+server.address().port
 const post=(route,body={},headers={})=>fetch(url+'/'+route,{method:'POST',headers:{
  origin:url,'sec-fetch-site':'same-origin','content-type':'application/json',...headers},body:JSON.stringify(body)}).then(r=>r.json())
 const {sid,csrf}=await post('session'),h={'x-session':sid,'x-csrf':csrf}
 assert.equal((await post('request',{phone,deliberate:true,ip:'10.88.50.1'},h)).status,'queued')
 const wrong=String((Number(f.code())+1)%1000000).padStart(6,'0')
 assert.equal((await post('verify',{code:wrong,received:true},h)).status,'queued')
 assert.equal(f.grants.length,0)
 assert.equal((await post('verify',{code:f.code(),received:true,ip:'10.88.50.1'},h)).status,'networkActive')
 assert.deepEqual(f.grants,[{ip,expectedMac:mac,verified:true,endsAt:61000}])
 assert.equal((await post('verify',{code:f.code(),received:true},h)).status,'invalid')
 await f.app.close()
 assert.equal(f.cuts(),1)
 assert.equal(f.app.state(sid).status,'closed')
})
test('painel inicia, suspende e encerra evento de bancada sem expor controle ao convidado',async t=>{
 const f=fixture(undefined,true)
 const operator=await listen(f.app,{localBench:true,operatorOnly:true})
 const guest=await listen(f.app)
 t.after(async()=>{await f.app.close();operator.close();guest.close()})
 function client(server){
  const origin='http://127.0.0.1:'+server.address().port
  return (path,body={},session={})=>fetch(origin+'/'+path,{method:'POST',headers:{
   origin,'sec-fetch-site':'same-origin','content-type':'application/json',
   'x-session':session.sid||'','x-csrf':session.csrf||''
  },body:JSON.stringify(body)}).then(r=>r.json())
 }
 const admin=client(operator),mobile=client(guest)
 const adminSession=await admin('session'),guestSession=await mobile('session')
 assert.equal((await mobile('state',{},guestSession)).status,'scheduled')
 assert.equal((await mobile('bench-control',{action:'start'},guestSession)).status,'denied')
 assert.equal((await admin('request',{phone,deliberate:true},adminSession)).status,'denied')
 assert.equal((await mobile('request',{phone,deliberate:true},guestSession)).status,'scheduled')
 assert.equal(f.posts(),0)
 assert.equal((await admin('bench-control',{action:'start'},adminSession)).status,'ready')
 assert.equal((await mobile('request',{phone,deliberate:true},guestSession)).status,'queued')
 assert.equal((await mobile('verify',{code:f.code(),received:true},guestSession)).status,'networkActive')
 assert.equal(f.grants[0].endsAt,181000)
 assert.equal((await admin('bench-control',{action:'pause'},adminSession)).admissionsPaused,true)
 assert.equal((await mobile('state',{},guestSession)).status,'networkActive')
 assert.equal((await mobile('request',{phone,deliberate:true},await mobile('session'))).status,'paused')
 assert.equal(f.cuts(),0)
 assert.equal((await admin('bench-control',{action:'end'},adminSession)).status,'closed')
 assert.equal((await mobile('state',{},guestSession)).status,'closed')
 assert.equal(f.cuts(),1)
})
test('confirmação ausente não anuncia sucesso e não repete autorização',async()=>{
 const f=fixture(async()=>({authorized:false}))
 await f.app.send('a',phone)
 assert.equal((await f.app.verify('a',f.code(),true)).status,'networkReview')
 assert.equal((await f.app.verify('a',f.code(),true)).status,'invalid')
 assert.equal(f.grants.length,1)
 assert.equal(f.posts(),1)
 await f.app.close()
})
test('o prazo absoluto encerra a autorização mesmo antes do temporizador',async t=>{
 const f=fixture()
 t.after(()=>f.app.close())
 await f.app.send('a',phone)
 assert.equal((await f.app.verify('a',f.code(),true)).status,'networkActive')
 f.advance(60999)
 assert.equal(f.app.state('a').status,'networkActive')
 f.advance(61000)
 assert.equal(f.app.state('a').status,'closed')
 await Promise.resolve()
 assert.equal(f.cuts(),1)
 await f.app.close()
 assert.equal(f.cuts(),1)
})
test('suspensão invalida código anterior e retomada não libera o acesso',async t=>{
 const f=fixture()
 t.after(()=>f.app.close())
 await f.app.send('a',phone)
 assert.equal((await f.app.control('a','pause')).status,'paused')
 assert.equal((await f.app.verify('a',f.code(),true)).status,'paused')
 assert.equal((await f.app.control('a','resume')).status,'invalid')
 assert.equal((await f.app.verify('a',f.code(),true)).status,'invalid')
 assert.equal(f.grants.length,0)
 assert.equal(f.posts(),1)
})
test('evento encerrado impede a autorização mesmo com OTP correto',async()=>{
 const f=fixture()
 await f.app.send('a',phone)
 f.advance(100000)
 assert.equal((await f.app.verify('a',f.code(),true)).status,'invalid')
 assert.equal(f.grants.length,0)
 await f.app.close()
})
