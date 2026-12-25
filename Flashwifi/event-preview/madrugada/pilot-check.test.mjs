import test from 'node:test'
import assert from 'node:assert/strict'
import {readiness} from './pilot-check.mjs'
test('assistente não lê valores e bloqueia falta de configuração ou reserva',()=>{
 const names=new Set()
 const absent=readiness(k=>{names.add(k);return false},false)
 assert.equal(absent.missing.length,3)
 assert.equal(absent.canStart,false)
 for(const skip of names)assert.equal(readiness(k=>k!==skip,false).canStart,false)
 assert.equal(readiness(()=>true,true).canStart,false)
 assert.equal(readiness(()=>true,false,true).canStart,false)
 assert.equal(readiness(()=>true,false).canStart,true)
})
