import test from 'node:test'
import assert from 'node:assert/strict'
import {aggregate,checkValue,eventLine} from '../contracts/core.mjs'
test('reconciliação em centavos, cancelado e adiantamento',()=>{
 const row=(state,total,received)=>eventLine({state},checkValue({total,received,free:total===0}))
 const entries=[row('Ativo',600000,100000),row('Cancelado',30000,10000),row('Agendado',0,0)]
 assert.deepEqual(aggregate(entries),{total:600000,received:110000,balance:500000})
 entries.push(row('Rascunho',150000,70000))
 assert.deepEqual(aggregate(entries),{total:600000,received:180000,balance:500000})
})
test('todos os saldos entre zero e 100 centavos sem arredondamento',()=>{
 for(let total=1;total<=100;total++)for(let received=0;received<=total;received++){
  const r=eventLine({state:'Encerrado'},checkValue({total,received,due:'2026-12-12'}),'2026-12-13')
  assert.equal(r.status,received===total?'Quitado':'Vencido')
  assert.equal(r.balance+received,total)
 }
})
