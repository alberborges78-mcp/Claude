import assert from 'node:assert/strict'
import {fixture} from './fixtures.mjs'

const clock=()=>performance.now()
const round=x=>Math.round(x*10)/10
function percentiles(samples) {
  samples.sort((a,b)=>a-b)
  return [50,95,99].map(p=>round(samples[Math.ceil(samples.length*p/100)-1]))
}
async function run(n,resends=0,size=10,lanes=2) {
  const l=fixture(),w=l.worker()
  const guests=Array.from({length:n},(_,i)=>l.guest(i+1))
  const burst=(list,fn)=>Promise.all(list.map((g,i)=>Promise.resolve().then(()=>fn(g,i))))
  const verified=new Map(),latency=[],delivery=[]
  let errors=0
  function send(g) {
    const result=g.send()
    if (!result.challenge) errors++
    delivery.push(clock()-start)
    return result.challenge
  }
  const start=clock()
  const codes=await burst(guests,send)
  if (resends) {
    l.advance(60)
    const replacements=await burst(guests.slice(0,resends),send)
    codes.splice(0,resends,...replacements)
  }
  await burst(guests,(g,i)=>{
    const {session}=g.verify(codes[i])
    if (!session) errors++
    verified.set(session,clock())
  })
  const ack=id=>latency.push(clock()-verified.get(id))
  while(await w.batch(size,lanes,ack)) {}
  const elapsed=clock()-start
  const duplicates=l.router.writes-l.router.grants.size
  assert.equal(l.zap.inbox.size,n+resends)
  assert.equal(verified.size,n)
  assert.equal(latency.length,n)
  assert.equal(l.router.grants.size,n)
  assert.equal(l.all("SELECT * FROM event_sessions WHERE state='authorized'").length,n)
  assert.equal(l.all("SELECT * FROM event_jobs WHERE state='done'").length,n)
  assert.equal(l.all("SELECT * FROM event_audit WHERE kind='failure'").length,0)
  assert.equal(l.all('SELECT * FROM event_campaign').length,0)
  assert.equal(errors+duplicates,0)
  l.advance(3600)
  assert.ok([...verified.keys()].every(id=>!l.router.active(id)))
  while(await w.batch(10,2)) {}
  assert.equal(l.router.grants.size,0)
  assert.equal(l.all('PRAGMA integrity_check')[0].integrity_check,'ok')
  assert.equal(l.all('PRAGMA foreign_key_check').length,0)
  console.log(JSON.stringify({n,resends,size,lanes,ms:round(elapsed),perSec:round(n*1000/elapsed),
    sent:percentiles(delivery),ack:percentiles(latency),errors,duplicates}))
  l.db.close()
}
for(const n of [50,100,250,500]) await run(n)
await run(500,100)
await run(500,0,1,1)
await run(500,0,10,1)
