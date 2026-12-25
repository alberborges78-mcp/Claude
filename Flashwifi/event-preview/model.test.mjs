import test from 'node:test'
import assert from 'node:assert/strict'
import {demo} from './model.mjs'
import {instant,formatted,mediaRule} from './rules.mjs'

test('meia-noite, fuso, limites e datas',()=>{
 const a=instant('2026-12-12','23:45','America/Belem')
 const b=instant('2026-12-13','01:00','America/Belem')
 assert.equal(b-a,4500)
 assert.equal(formatted(a),'12/12/2026 23:45')
 assert.equal(formatted(a,'UTC'),'13/12/2026 02:45')
 assert.throws(()=>instant('2026-02-31','00:00','UTC'))
 mediaRule('image/png',150000,960,320)
 mediaRule('video/mp4',500000,0,0,10)
 assert.throws(()=>mediaRule('video/mp4',500001,0,0,10))
 assert.throws(()=>mediaRule('image/png',150001,960,320))
 assert.throws(()=>mediaRule('image/png',100,961,320))
 assert.throws(()=>mediaRule('video/mp4',100,0,0,10.1))
})
test('conflitos, início manual, preservação, pausa, retomada e revogação isolada',()=>{
 let t=1800000000
 const m=demo(()=>t)
 const first=m.snapshot().events[0]
 const data={...first,starts:t+10,ends:t+600,auto:false}
 assert.throws(()=>m.command({action:'save',data}),/Conflito/)
 assert.throws(()=>m.command({action:'save',data:{...data,starts:t+700}}),/posterior/)
 assert.throws(()=>m.command({action:'save',data:{...data,client:''}}),/obrigatórios/)
 data.network='Outra rede'
 const id=m.command({action:'save',data})
 const e=m.find(id)
 t+=11;m.tick()
 assert.equal(e.state,'Agendado')
 m.command({action:'start',id})
 m.invite(e)
 const p=()=>m.snapshot().people.filter(x=>x.event===id)
 assert.equal(p().length,1)
 m.command({action:'pause',id})
 m.invite(e)
 assert.equal(p().length,1)
 assert.ok(m.lab.router.active(p()[0].session))
 m.command({action:'resume',id})
 m.invite(e)
 assert.equal(p().length,2)
 const others=m.snapshot().people.filter(x=>x.event===first.id&&x.online)
 assert.ok(others.length>0)
 m.command({action:'end',id})
 assert.ok(p().every(x=>!m.lab.router.active(x.session)&&!x.online))
 assert.ok(others.every(x=>m.lab.router.active(x.session)))
 const audit=m.snapshot().audit.filter(x=>x.event===id)
 for(const kind of ['sent','verified','authorized','connected','disconnected','revoked','revoke_ack'])
   assert.equal(audit.filter(x=>x.kind===kind).length,2)
 assert.ok(!JSON.stringify(m.snapshot()).includes('verifier'))
})
test('ativação e encerramento automáticos, duplicação e cancelamento',()=>{
 let t=1800000000
 const m=demo(()=>t)
 const data={...m.snapshot().events[0],starts:t+10,ends:t+30,network:'Temporária'}
 const id=m.command({action:'save',data})
 t+=10;m.tick()
 assert.equal(m.find(id).state,'Ativo')
 m.invite(m.find(id))
 t+=20;m.tick()
 assert.equal(m.find(id).state,'Encerrado')
 const copy=m.command({id,action:'copy'})
 assert.equal(m.find(copy).state,'Rascunho')
 m.command({action:'save',id:copy,data:{...data,starts:t+1,ends:t+100}})
 m.command({action:'cancel',id:copy})
 assert.equal(m.find(copy).state,'Cancelado')
})
