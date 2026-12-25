import test from 'node:test'
import assert from 'node:assert/strict'
import {paymentState,eventLine,aggregate,paymentDelta,checkValue} from './core.mjs'
const v={total:150000,received:0,due:'2026-12-20',free:false}
test('estados, inclusive o último dia do vencimento em Belém',()=>{
 const day=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Belem'}).format(new Date(t))
 const end=day('2026-12-21T02:59:59Z'),after=day('2026-12-21T03:00:00Z')
 assert.equal(paymentState(v,end),'Pendente')
 assert.equal(paymentState({...v,received:50000},end),'Parcial')
 assert.equal(paymentState(v,after),'Vencido')
 assert.equal(paymentState({...v,received:50000},after),'Vencido')
 assert.equal(paymentState({...v,received:150000},after),'Quitado')
 assert.equal(paymentState({...v,total:null},after),'A definir')
 assert.equal(paymentState({...v,free:true,total:0},after),'Cortesia')
})
test('diferença, correção e proteção de valores',()=>{
 const first={...v,received:50000}
 assert.equal(paymentDelta(first,{...v,received:150000}),100000)
 assert.equal(paymentDelta(first,first),0)
 assert.equal(paymentDelta(first,v),-50000)
 assert.throws(()=>paymentDelta(first,{...v,total:0,free:true}))
 for(const received of [-1,150001,0.5])assert.throws(()=>checkValue({...v,received}))
})
test('cancelados preservam recebido e não aumentam a dívida',()=>{
 const mixed=[eventLine({},v),eventLine({state:'Cancelado'},{...v,received:50000}),eventLine({},{...v,total:null})]
 assert.deepEqual(aggregate(mixed),{total:150000,received:50000,balance:150000})
})
test('rascunho com adiantamento só entra no contratado e na dívida após agendar',()=>{
 const terms={...v,received:70000},day='2026-12-21'
 const line=state=>eventLine({state},terms,day)
 const free=eventLine({state:'Ativo'},{...v,total:0,free:true},day)
 assert.deepEqual(aggregate([line('Rascunho'),free]),{total:0,received:70000,balance:0})
 assert.equal(line('Rascunho').status,'Rascunho')
 assert.deepEqual(aggregate([line('Agendado'),free]),{total:150000,received:70000,balance:80000})
 assert.equal(line('Agendado').status,'Vencido')
 assert.deepEqual(aggregate([line('Cancelado'),free]),{total:0,received:70000,balance:0})
 assert.deepEqual(aggregate([line('Rascunho'),line('Cancelado'),line('Ativo')]),{total:150000,received:210000,balance:80000})
 for(const received of [0,150000]){
   const draft=eventLine({state:'Rascunho'},{...v,received},day)
   assert.equal(draft.status,'Rascunho')
   assert.deepEqual(aggregate([draft]),{total:0,received,balance:0})
 }
})
