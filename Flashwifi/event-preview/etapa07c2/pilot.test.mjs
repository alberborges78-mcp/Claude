import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {request} from 'node:http'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {userInfo} from 'node:os'
import {randomUUID} from 'node:crypto'
import {pilot07,reservation,SECOND_TRIAL,FINAL_TRIAL,MOBILE_TRIAL,MOBILE_IP98_TRIAL} from '../integracao03/pilot07.mjs'
import {zapzap} from '../integracao03/zapzap.mjs'
import {flow} from './flow.mjs'
import {listen} from './server.mjs'

const phone='91990000001'
const root=join(userInfo().homedir,'Backups','Flashwifi','Testes07C2')
mkdirSync(root,{recursive:true})
const dir=()=>mkdtempSync(join(root,'fake-'))
function fake(mode='ok',lock=reservation(dir())){
 let now=0,code,posts=0,gets=0
 const app=flow({instance:'fixture',allowed:n=>n==='55'+phone,used:lock.used,
  async transport({method,body,signal}){
   if(method==='GET')gets++
   else{
    if(!lock.claim())return {http:409}
    posts++
    code=body.text.match(/\d{6}/)[0]
   }
   if(mode===method)return new Promise((_,fail)=>signal.addEventListener('abort',()=>fail(Error())))
   if(method==='GET'){
    if(mode==='late')now=300000
    return {http:200,data:{id:mode==='wrong'?'other':'fixture',status:'CONNECTED'}}
   }
   if(mode==='error')throw Error()
   if(mode==='uncertain')return {http:200,data:{}}
   if(mode==='queued'||mode==='queuedInvalid'){
    return {http:200,data:{messageid:'mock',status:'Pending',fromMe:mode==='queued',wasSentByApi:false}}
   }
   if(mode==='provider'||mode==='providerInvalid'){
    return {http:200,data:{messageid:'mock',status:'Delivered',fromMe:true,wasSentByApi:mode==='provider'}}
   }
   return {http:200,data:{messageId:'mock',status:'sent'}}
  }
 },{now:()=>now,ends:300000,getMs:30,postMs:30})
 return {app,code:()=>code,posts:()=>posts,gets:()=>gets,advance:t=>now=t}
}
test('desligado por padrão, sem transporte',async()=>{
 assert.throws(()=>pilot07(),/PILOT_DISABLED/)
 assert.equal((await flow().send('a',phone)).status,'disabled')
})
test('adaptador existente recusa instância errada e telefone sintético, sem POST',async()=>{
 const id=randomUUID()
 for(const name of ['outra','VENDAS-PRINCIPAL']){
  let posts=0
  const p=pilot07({privateDir:dir(),env:{FLASHWIFI_07C2_ENABLED:'ONE_SHOT',ZAPZAP_INSTANCE_ID:id,ZAPZAP_API_KEY:'mock',ZAPZAP_API_SECRET:'mock'},
   request:async(_,opts)=>{
    if(opts.method==='POST')posts++
    return {ok:true,json:async()=>({id,name,status:'CONNECTED'})}
   }})
  assert.equal((await p.transport({method:'GET',path:'/instances/'+id})).http,name==='outra'?403:200)
  assert.ok(!p.allowed('55'+phone))
  assert.equal((await p.transport({method:'POST',path:'/'+id+'/send/text',body:{number:'55'+phone,text:'inválido'}})).http,403)
  assert.equal(posts,0)
  assert.ok(!p.used())
 }
})
test('simulador mantém sua própria faixa',async()=>{
 let calls=0
 const z=zapzap({enabled:true,transport:()=>{calls++}})
 await z.send({id:'a',purpose:'authentication',number:'11990000001',code:String(10**5)})
 assert.equal(calls,0)
})
test('número diferente, concorrência, confirmação separada e consumo atômico',async()=>{
 const f=fake(),a=f.app
 assert.equal((await a.send('a','91990000002')).status,'denied')
 assert.equal(f.gets(),0)
 await Promise.all([a.send('a',phone),a.send('a',phone),a.send('b',phone)])
 assert.equal(f.posts(),1)
 assert.equal(f.gets(),1)
 const c=f.code(),s=a.state('a')
 assert.equal(s.status,'accepted')
 assert.equal(s.seconds,180)
 assert.ok(!JSON.stringify(s).includes(c)&&!JSON.stringify(s).includes(phone))
 assert.equal(a.verify('b',c,true).status,'invalid')
 assert.equal(a.verify('a',c,false).status,'accepted')
 const result=await Promise.all([1,2].map(()=>Promise.resolve().then(()=>a.verify('a',c,true))))
 assert.deepEqual(result.map(x=>x.status),['validated','invalid'])
 assert.equal(a.state('a').received,true)
 f.advance(300000)
 assert.equal(a.state('a').status,'closed')
})
test('resposta alternativa do provedor permite validar o código apenas uma vez',async()=>{
 const f=fake('provider')
 assert.equal((await f.app.send('a',phone)).status,'accepted')
 assert.equal(f.app.verify('a',f.code(),true).status,'validated')
 assert.equal(f.app.verify('a',f.code(),true).status,'invalid')
 assert.equal(f.posts(),1)
})
test('HTTP 200 sem confirmação do provedor continua em revisão',async()=>{
 const f=fake('providerInvalid')
 assert.equal((await f.app.send('a',phone)).status,'review')
 assert.equal(f.app.verify('a',f.code(),true).status,'invalid')
 await f.app.send('a',phone)
 assert.equal(f.posts(),1)
})
test('HTTP 200 com resposta pendente do ZAPZAP permite comprovar o recebimento',async()=>{
 const f=fake('queued')
 assert.equal((await f.app.send('a',phone)).status,'queued')
 assert.equal(f.app.verify('b',f.code(),true).status,'invalid')
 assert.equal(f.app.verify('a',f.code(),false).status,'queued')
 const wrong=String((Number(f.code())+1)%1000000).padStart(6,'0')
 assert.equal(f.app.verify('a',wrong,true).attempts,4)
 assert.equal(f.app.verify('a',f.code(),true).status,'validated')
 assert.equal(f.app.verify('a',f.code(),true).status,'invalid')
 await f.app.send('a',phone)
 assert.equal(f.posts(),1)
})
test('resposta pendente expira e dados inconsistentes seguem em revisão',async()=>{
 const f=fake('queued')
 await f.app.send('a',phone)
 f.advance(180000)
 assert.equal(f.app.state('a').status,'expired')
 assert.equal(f.app.verify('a',f.code(),true).status,'invalid')
 const g=fake('queuedInvalid')
 assert.equal((await g.app.send('a',phone)).status,'review')
 assert.equal(g.app.verify('a',g.code(),true).status,'invalid')
})
test('cinco erros e bloqueio',async()=>{
 const f=fake()
 await f.app.send('a',phone)
 const wrong=String((Number(f.code())+1)%1000000).padStart(6,'0')
 for(let i=4;i>=0;i--)assert.equal(f.app.verify('a',wrong,true).attempts,i)
 assert.equal(f.app.state('a').status,'exhausted')
 assert.equal(f.app.verify('a',f.code(),true).status,'invalid')
})
test('expiração exata e encerramento antes e durante a consulta',async()=>{
 const f=fake()
 await f.app.send('a',phone)
 f.advance(180000)
 assert.equal(f.app.state('a').status,'expired')
 assert.equal(f.app.verify('a',f.code(),true).status,'invalid')
 const g=fake('late')
 assert.equal((await g.app.send('a',phone)).status,'closed')
 assert.equal((await g.app.send('a',phone)).status,'closed')
 assert.equal(g.posts(),0)
})
for(const mode of ['wrong','GET','POST','uncertain','error'])test('falha segura · '+mode,async()=>{
 const lock=reservation(dir()),f=fake(mode,lock)
 const posted=['POST','uncertain','error'].includes(mode)
 assert.equal((await f.app.send('a',phone)).status,posted?'review':'failed')
 await f.app.send('a',phone)
 assert.equal(f.posts(),Number(posted))
 assert.equal(f.gets(),1)
 assert.equal(lock.used(),posted)
 if(posted)assert.equal((await fake('ok',lock).app.send('a',phone)).status,'locked')
})
test('reserva única entre processos e após reinício',async()=>{
 const path=dir(),url=new URL('../integracao03/pilot07.mjs',import.meta.url).href
 function attempt(){
  const src="import {reservation} from '"+url+"';process.exit(reservation(process.argv[1]).claim()?0:2)"
  return new Promise((ok,no)=>spawn(process.execPath,['--input-type=module','-e',src,path],{stdio:'ignore',windowsHide:true}).on('error',no).on('exit',ok))
 }
 assert.deepEqual((await Promise.all([attempt(),attempt(),attempt()])).sort(),[0,2,2])
 assert.equal(await attempt(),2)
})
test('segunda tentativa só abre após a primeira e mantém dois bloqueios persistentes',async()=>{
 const privateDir=dir(),id=randomUUID()
 const env={FLASHWIFI_07C2_ENABLED:SECOND_TRIAL,ZAPZAP_INSTANCE_ID:id,ZAPZAP_API_KEY:'mock',ZAPZAP_API_SECRET:'mock'}
 const second=reservation(privateDir,SECOND_TRIAL)
 assert.equal(second.claim(),false)
 assert.throws(()=>pilot07({privateDir,env}),/EARLIER_TRIAL_REQUIRED/)
 const first=reservation(privateDir)
 assert.equal(first.claim(),true)
 const adapted=pilot07({privateDir,env,request:()=>assert.fail('Não deve consultar a API')})
 assert.equal(adapted.used(),false)
 assert.equal(second.claim(),true)
 assert.equal(adapted.used(),true)
 assert.equal(first.used(),true)
 assert.equal(first.claim(),false)
 assert.equal(reservation(privateDir,SECOND_TRIAL).claim(),false)
 assert.throws(()=>reservation(privateDir,'FOURTH'))
})
test('validação final exige as duas reservas e bloqueia repetição',()=>{
 const privateDir=dir()
 const first=reservation(privateDir),second=reservation(privateDir,SECOND_TRIAL),final=reservation(privateDir,FINAL_TRIAL)
 assert.equal(final.claim(),false)
 assert.equal(first.claim(),true)
 assert.equal(final.claim(),false)
 assert.equal(second.claim(),true)
 assert.equal(final.claim(),true)
 assert.equal(reservation(privateDir,FINAL_TRIAL).claim(),false)
 assert.ok(first.used()&&second.used()&&final.used())
})
test('WhatsApp móvel requer as três reservas anteriores e só pode reservar uma vez',()=>{
 const privateDir=dir()
 const mobile=reservation(privateDir,MOBILE_TRIAL)
 assert.equal(mobile.claim(),false)
 assert.equal(reservation(privateDir).claim(),true)
 assert.equal(reservation(privateDir,SECOND_TRIAL).claim(),true)
 assert.equal(mobile.claim(),false)
 assert.equal(reservation(privateDir,FINAL_TRIAL).claim(),true)
 assert.equal(mobile.claim(),true)
 assert.equal(reservation(privateDir,MOBILE_TRIAL).claim(),false)
 assert.ok(reservation(privateDir).used()&&reservation(privateDir,SECOND_TRIAL).used()&&reservation(privateDir,FINAL_TRIAL).used())
})
test('reteste móvel exige as quatro reservas e mantém a tentativa anterior',()=>{
 const privateDir=dir(),retry=reservation(privateDir,MOBILE_IP98_TRIAL)
 for(const mode of ['ONE_SHOT',SECOND_TRIAL,FINAL_TRIAL,MOBILE_TRIAL]){
  assert.equal(retry.claim(),false)
  assert.equal(reservation(privateDir,mode).claim(),true)
 }
 assert.equal(retry.claim(),true)
 assert.equal(reservation(privateDir,MOBILE_IP98_TRIAL).claim(),false)
 assert.ok(reservation(privateDir,MOBILE_TRIAL).used())
})
test('HTTP local simulado, sessão, origem, CSRF, rotas e ausência de vazamentos',async t=>{
 const f=fake('queued'),server=await listen(f.app)
 t.after(()=>server.close())
 const url='http://127.0.0.1:'+server.address().port
 const denied=await new Promise((ok,no)=>request(url,{headers:{Host:'localhost:'+server.address().port}},res=>{
  res.resume();ok(res.statusCode)
 }).on('error',no).end())
 assert.equal(denied,403)
 const post=(route,data={},headers={})=>fetch(url+'/'+route,{method:'POST',body:JSON.stringify(data),headers:{origin:url,'sec-fetch-site':'same-origin','content-type':'application/json',...headers}})
 for(const path of ['/pilot07.mjs','/server.mjs','/inbox','/debug','/request'])assert.equal((await fetch(url+path)).status,403)
 const {sid,csrf}=await (await post('session')).json(),h={'x-session':sid,'x-csrf':csrf}
 for(const headers of [{},{...h,origin:'null'},{...h,'x-csrf':'x'},{...h,'sec-fetch-site':'same-site'}])
  assert.equal((await post('request',{phone,deliberate:true},headers)).status,403)
 assert.equal((await post('request',{phone},h)).status,403)
 assert.equal(f.gets(),0)
 const data=await (await post('request',{phone,deliberate:true},h)).json()
 assert.equal(data.status,'queued')
 assert.ok([phone,sid,csrf,f.code(),'FlashWiFi'].every(v=>!JSON.stringify(data).includes(v)))
 const results=await Promise.all([1,2].map(async()=> (await (await post('verify',{code:f.code(),received:true},h)).json()).status))
 assert.deepEqual(results.sort(),['invalid','validated'])
})
