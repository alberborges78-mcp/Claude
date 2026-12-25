import {network} from './network.mjs'
import {adapter} from './adapter.mjs'
import {scenario} from './scenario.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
function setup(){
 let t=100000,i=0
 const a=scenario({adapter,network,clock:()=>t})
 const {lab,id,net}=a
 function join(event=id,mac='02:11:22:33:44:55'){
  const ticket=net.issue(event,mac,'10.0.0.1')
  const c=lab.request(event,ticket,{name:'Pessoa Exemplo',terms:true,phone:String(91990000020+i++)})
  assert.ok(c.challenge)
  const {session}=lab.confirm(event,ticket,c.challenge,a.transport.open(c.challenge))
  assert.ok(session)
  return {ticket,session}
 }
 const log=s=>lab.db.prepare('select kind from event_audit where session=? order by seq').all(s).map(r=>r.kind)
 return {...a,join,log,r:lab.router,add:n=>t+=n}
}
test('Ticket curto renovado apenas com contexto atual do simulador',()=>{
 const a=setup(),d=a.devices.get(a.open())
 assert.ok(a.net.valid(a.id,d.ticket))
 assert.ok(!a.net.valid(a.lab.schedule(a.config),d.ticket))
 a.add(20)
 assert.ok(!a.net.valid(a.id,d.ticket))
 assert.ok(a.net.refresh(a.id,d))
 a.r.observe(a.config.router,a.config.network,d.mac,'10.1.1.1')
 assert.ok(!a.net.refresh(a.id,d))
})
test('Eventos simultâneos por rede e equipamento, reconexão e revogação individual',()=>{
 const a=setup(),{lab,net,config,r}=a
 const b=lab.schedule({...config,network:'Outra'})
 const c=lab.schedule({...config,router:'SIM-02'})
 const {ticket,session:s}=a.join(),x=a.join(b,'02:11:22:33:44:56'),y=a.join(c)
 assert.throws(()=>r.host(lab.event(b),ticket))
 assert.throws(()=>r.host(lab.event(c),ticket))
 net.drain()
 assert.equal(r.writes,3)
 assert.deepEqual(a.log(s),['verified','requested','authorized'])
 for(const on of [true,false,true])lab.observe(s,ticket,on)
 assert.deepEqual(a.log(s).slice(-3),['connected','disconnected','reconnected'])
 lab.sweep(a.id)
 assert.equal(a.log(s).at(-1),'revoked')
 assert.ok(r.active(s))
 r.loseAck=true
 net.drain()
 assert.ok(!r.active(s)&&!a.log(s).includes('revoke_ack'))
 a.add(2);net.drain()
 assert.equal(a.log(s).at(-1),'revoke_ack')
 assert.ok(r.active(x.session)&&r.active(y.session))
})
for(const type of ['pago','manual'])test('Prioridade '+type,()=>{
 const a=setup(),{session}=a.join()
 const key=a.config.router+'/02:11:22:33:44:55'
 a.r.protected.set(key,type)
 a.net.drain()
 assert.equal(a.r.writes,0)
 assert.ok(!a.r.active(session))
 assert.equal(a.r.protected.get(key),type)
})
test('Fila atrasada e troca de contexto antes da concessão',()=>{
 const a=setup(),s=a.join(),x=a.join(a.id,'02:11:22:33:44:57')
 a.r.observe(a.config.router,a.config.network,'02:11:22:33:44:55','10.0.0.2')
 a.net.link.agent=false
 a.net.drain()
 assert.equal(a.r.writes,0)
 a.net.link.agent=true
 a.net.drain()
 assert.equal(a.lab.session(s.session).state,'denied')
 assert.ok(a.r.active(x.session))
})
test('Perda de ACK e vencimento local com agente e nuvem fora',()=>{
 const a=setup(),s=a.join().session
 a.r.loseAck=true
 a.net.drain()
 assert.ok(!a.log(s).includes('authorized'))
 a.add(2);a.net.drain()
 assert.equal(a.r.writes,1)
 assert.ok(a.r.active(s))
 a.net.link.cloud=false
 const x=a.join(a.id,'02:11:22:33:44:58')
 a.net.drain()
 assert.equal(a.r.writes,1)
 a.net.link.agent=false
 a.add(14400)
 assert.ok(!a.r.active(s))
 a.net.link.cloud=a.net.link.agent=true
 a.net.drain()
 assert.equal(a.r.writes,1)
 assert.ok(!a.r.active(x.session))
 assert.equal(a.r.grants.size,0)
})
test('Suspensão preserva sessão e impede nova entrada',()=>{
 const a=setup(),key=a.open(),send={action:'send',terms:true,name:'Pessoa Exemplo',phone:'91990000001'}
 a.act(key,send)
 a.add(35)
 const code=a.act(key,{action:'inbox'}).code
 assert.equal(a.act(key,{action:'verify',code}).status,'online')
 a.control('pause')
 assert.equal(a.act(a.open(),send).error,'inactive')
 assert.equal(a.state(key).status,'online')
 a.control('close')
 assert.equal(a.state(key).status,'closed')
 assert.equal(a.r.grants.size,0)
})
