import {hub} from './hub.mjs'
import {mkdtempSync,appendFileSync} from 'node:fs'
import {setImmediate as turn} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {simulation} from '../etapa07a/simulation.mjs'
import {join} from 'node:path'
import {userInfo} from 'node:os'
const integrated=process.argv.includes('--madrugada')
const dir=mkdtempSync(integrated?'event-preview/evidencias-madrugada/carga-':'event-preview/evidencias02/carga-')
const base=integrated?mkdtempSync(join(userInfo().homedir,'Backups','Flashwifi','Carga09-')):dir
console.log(dir)
async function run(round,n,resends,group){
 let now=2000000000
 const path=base+'/'+[round,n,resends,group].join('-')+'.sqlite'
 const h=hub(path,()=>now,integrated?simulation():undefined)
 const data={name:'Festa',type:'Show',zone:'America/Belem',client:'Privado',phone:'91990000001',place:'Local',welcome:'Olá',terms:'Termos',consent:'Marketing',router:'Lab',network:'Lab',ap:'Lab',slides:[],auto:true,starts:now-1,ends:now+3600}
 const {id}=h.admin({action:'save',data}),token=h.events.get(id).publicId
 const sales=new Map(),latency=[]
 let rss=0
 const start=performance.now(),cpu=process.cpuUsage()
 const guests=await Promise.all(Array.from({length:n},async(_,i)=>{
   await turn()
   const {key,version}=h.guest(token,null,{action:'state'})
   const send=(action,fields)=>h.guest(token,key,{action,version,...fields})
   assert.equal(send('send',{phone:String(91990000000+i),name:'Pessoa Teste',terms:true,marketing:i%2===0}).status,'challenge')
   if(i%5===0)sales.set(i,500)
   if((i+1)%group===0)h.flush()
   return send
 }))
 h.flush()
 if(resends)now+=60
 if(integrated){
   await turn()
   for(const send of guests.slice(0,resends))assert.equal(send('resend').attempts,5)
   await turn()
   h.flush()
   const stats=h.admin({action:'stats',id})
   assert.equal(stats.posts,n+resends)
   assert.equal(stats.sent,n+resends)
   assert.equal(stats.transactions,0)
 }
 const results=await Promise.allSettled(guests.map(async(send,i)=>{
   await turn()
   if(!integrated&&i<resends)assert.equal(send('resend').attempts,5)
   const {code}=send('inbox')
   assert.equal(send('verify',{code}).status,'waiting')
   if((i+1)%group===0||i===n-1){
     h.flush()
     rss=Math.max(rss,process.memoryUsage.rss())
     if(integrated)assert.equal(send('state').status,'online')
     const end=performance.now()-start
     while(latency.length<=i)latency.push(end)
   }
 }))
 const elapsed=performance.now()-start,used=process.cpuUsage(cpu)
 const errors=results.filter(x=>x.status==='rejected').length
 const panel=performance.now()
 const view=JSON.parse(JSON.stringify(h.snapshot()))
 const update=performance.now()-panel
 const dup=view.people.length-new Set(view.people.map(p=>p.session)).size
 assert.equal(errors,0);assert.equal(dup,0)
 assert.equal(view.people.filter(p=>p.online).length,n)
 assert.equal(sales.size,n/5)
 assert.equal(h.runtimes.get(id).app.lab.router.writes,n)
 assert.equal(h.audit.filter(x=>x.kind==='sent').length,n+resends)
 assert.equal(h.directory().list.length,n)
 assert.equal(h.db.prepare("SELECT count(*) n FROM demo WHERE kind NOT IN ('events','people','contacts','audit')").get().n,0)
 now+=3600;h.tick()
 for(const kind of ['connected','revoke_ack','disconnected'])assert.equal(h.audit.filter(x=>x.kind===kind).length,n)
 const count=h.audit.length
 h.db.close()
 const reopened=hub(path,()=>now)
 assert.equal(reopened.audit.length,count)
 assert.equal(reopened.people.length,n)
 assert.equal(reopened.events.get(id).state,'Encerrado')
 assert.ok(!reopened.people.some(p=>p.online))
 reopened.db.close()
 const pct=v=>Math.round(latency[Math.ceil(n*v/100)-1])
 const record={round,n,resends,group,ms:Math.round(elapsed),perSec:+(n*1000/elapsed).toFixed(1),p50:pct(50),p95:pct(95),p99:pct(99),errors,dup,cpuMs:Math.round((used.user+used.system)/1000),rssMB:Math.round(rss/1048576),panelMs:+update.toFixed(1),sales:sales.size,audit:count}
 console.log(JSON.stringify(record))
 appendFileSync(dir+'/dados.jsonl',JSON.stringify(record)+'\n')
}
if(process.argv.includes('--compare'))for(const size of [1,50])await run(0,100,0,size)
else for(let round=1;round<=3;round++)for(const n of [50,100,250,500,600])await run(round,Math.min(n,500),Math.max(0,n-500),50)
