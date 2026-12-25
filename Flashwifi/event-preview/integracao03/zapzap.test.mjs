import {zapzap,asyncAuthentication,classify} from './zapzap.mjs'
import {createLab} from '../../event-lab/lab.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const form={name:'Pessoa Fictícia',phone:'(91) 99000-0001',terms:true,marketing:false}
const ok={http:200,data:{messageId:'demo',status:'sent'}}
function fixture(post=async()=>ok,connected=true){
 let t=1000,n=0,code
 const now=()=>t,lab=createLab({enabled:true,now})
 const event=lab.schedule({name:'Teste',client:'Fictício',starts:1,ends:9000,router:'Lab',network:'Lab'})
 const ticket=lab.router.observe('Lab','Lab','02:01:02:03:04:05','10.1.1.1')
 const provider=zapzap({enabled:true,timeout:75,transport:async req=>{
   if(req.method==='GET'&&req.path==='/instances/laboratorio')return {http:200,data:{id:'laboratorio',status:connected?'CONNECTED':'OFFLINE'}}
   n++
   if(req.method!=='POST'||req.path!=='/laboratorio/send/text'||req.body.digitando!==false||req.body.number!=='5591990000001')throw Error('protocolo')
   code=req.body.text.match(/\d{6}/)?.[0]
   return post()
 }})
 const bridge=asyncAuthentication(lab,provider,now)
 return {lab,request:key=>bridge.request(event,ticket,form,key),calls:()=>n,add:s=>t+=s,
 confirm:(c,v=code)=>lab.confirm(event,ticket,c,v),code:()=>code,event}
}
test('Desligado por padrão, finalidade exclusiva e destinatário de demonstração',async()=>{
 let calls=0
 const transport=()=>calls++
 for(const enabled of [false,true]){
   const p=zapzap({enabled,transport})
   await p.send({purpose:enabled?'marketing':'authentication',number:form.phone,id:'op',code:'000000'})
   await p.send({purpose:'authentication',number:'inválido',id:'op',code:'000000'})
 }
 assert.equal(calls,0)
})
test('Dois formatos de confirmação e respostas ambíguas',()=>{
 assert.equal(classify(201,{messageid:'demo',wasSentByApi:true,fromMe:true,status:'delivered'}).status,'SENT')
 for(const http of [200,202,408,503])assert.equal(classify(http,{}).status,'REVIEW')
 assert.equal(classify(403,{}).status,'FAILED')
})
test('Transporte pendente, deduplicação, consumo único e sem marketing',async()=>{
 let release
 const f=fixture(()=>new Promise(ok=>release=ok))
 const pending=Array.from({length:10},()=>f.request('one'))
 await new Promise(r=>setImmediate(r))
 const id=f.lab.db.prepare('SELECT id FROM event_challenges').get().id
 assert.equal(f.confirm(id).error,'invalid')
 assert.equal(f.lab.db.isTransaction,false)
 release(ok)
 const results=await Promise.all(pending)
 assert.equal(f.calls(),1)
 assert.ok(results.every(r=>r.challenge===id))
 assert.equal(f.lab.router.writes,0)
 const confirmations=await Promise.all(pending.map(async()=>f.confirm(id)))
 assert.equal(confirmations.filter(r=>r.session).length,1)
 assert.equal(f.lab.db.prepare('SELECT count(*) n FROM event_campaign').get().n,0)
})
for(const [label,fn,status,connected] of [
 ['desconectada',async()=>ok,'FAILED',false],['timeout',()=>new Promise(()=>{}),'REVIEW',true],
 ['incerta',async()=>({http:200,data:{}}),'REVIEW',true],['recusada',async()=>({http:400}),'FAILED',true]
])test(label+' sem repetição automática',async()=>{
 const f=fixture(fn,connected)
 for(let i=0;i<2;i++)assert.equal((await f.request('same')).error,status)
 assert.equal(f.calls(),connected?1:0)
 assert.equal(f.lab.router.writes,0)
})
test('Expiração, reenvio, limite e cinco erros',async()=>{
 const f=fixture(),a=await f.request('1'),old=f.code()
 assert.equal((await f.request('early')).error,'cooldown')
 f.add(60);const b=await f.request('2')
 assert.equal(f.confirm(a.challenge,old).error,'invalid')
 for(let i=0;i<5;i++)assert.equal(f.confirm(b.challenge,'').error,'wrong')
 assert.equal(f.confirm(b.challenge).error,'invalid')
 f.add(60);const c=await f.request('3');f.add(180)
 assert.equal(f.confirm(c.challenge).error,'invalid')
 for(const k of ['4','5']){await f.request(k);f.add(60)}
 assert.equal((await f.request('6')).error,'limit')
})
test('Entrega tardia não reativa desafio substituído',async()=>{
 let release
 const f=fixture(()=>release?ok:new Promise(ok=>release=ok))
 const first=f.request('a')
 await new Promise(r=>setImmediate(r))
 f.add(60)
 const next=await f.request('b')
 release(ok)
 assert.equal((await first).error,'invalid')
 assert.ok(f.confirm(next.challenge).session)
})
