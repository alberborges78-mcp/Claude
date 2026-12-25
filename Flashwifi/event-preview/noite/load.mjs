import {scenario} from './scenario.mjs'
import {network} from './network.mjs'
import {adapter} from './adapter.mjs'
import {directory} from './contacts.mjs'
import {setImmediate as turn} from 'node:timers/promises'
import assert from 'node:assert/strict'

for(const [users,resends] of [[50,0],[100,0],[250,0],[500,0],[500,100]]){
 const contacts=directory(),a=scenario({network,adapter,contacts,clock:()=>20000})
 const {lab,devices}=a
 const sales=new Map(),errors=[],latency=[]
 const count=table=>lab.db.prepare('SELECT count(*) n FROM '+table).get().n
 const begin=performance.now()
 // Vendas somente em mapa independente, intercaladas no mesmo loop.
 const tasks=Array.from({length:users},async(_,i)=>{
   const key=a.open()
   await turn()
   const r=a.act(key,{action:'send',name:'Pessoa Simulada',phone:String(91990000000+i),terms:true,marketing:i%2===0})
   assert.equal(r.status,'challenge')
   return key
 })
 const keys=await Promise.all(tasks)
 if(resends)a.control('minute')
 await Promise.allSettled(keys.map(async(key,i)=>{
   await turn()
   if(i<resends)assert.equal(a.act(key,{action:'resend'}).attempts,5)
   if(i%5===0)sales.set('venda-'+i,500)
   const code=a.act(key,{action:'inbox'}).code
   assert.ok(code)
   await turn()
   const result=a.act(key,{action:'verify',code})
   if(result.status!=='online')throw Error('acesso')
   latency.push(performance.now()-begin)
 })).then(all=>errors.push(...all.filter(x=>x.status==='rejected')))
 const ms=performance.now()-begin
 const dup=lab.router.writes-new Set([...devices.values()].map(d=>d.session)).size
 assert.equal(errors.length,0)
 assert.equal(dup,0)
 assert.equal(count('event_challenges'),users+resends)
 assert.equal(count('event_sessions'),users)
 assert.equal(lab.router.grants.size,users)
 assert.equal(contacts.query().rows.length,users)
 assert.equal(sales.size,users/5)
 assert.equal([...sales.values()].reduce((a,b)=>a+b),users*100)
 const tables=lab.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()
 assert.ok(tables.every(t=>t.name.startsWith('event')||t.name==='sqlite_sequence'))
 a.control('deadline')
 assert.equal(lab.router.grants.size,0)
 assert.equal(count('event_sessions'),users)
 assert.equal(count('event_participants'),users)
 assert.equal(contacts.query().rows.length,users)
 for(const kind of ['connected','revoke_ack','disconnected'])
   assert.equal(lab.db.prepare('select count(distinct session) n from event_audit where kind=?').get(kind).n,users)
 const p=n=>Math.round(latency[Math.ceil(users*n/100)-1])
 console.log(JSON.stringify({users,resends,ms:Math.round(ms),perSecond:+(users*1000/ms).toFixed(2),p50:p(50),p95:p(95),p99:p(99),errors:errors.length,dup,sales:sales.size,pix:0}))
 lab.db.close()
}
