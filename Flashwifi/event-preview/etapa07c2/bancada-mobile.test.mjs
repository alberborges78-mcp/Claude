import test from 'node:test'
import assert from 'node:assert/strict'
import {listen,mobileGuestConfig,mobileGuestEndpoint} from './server.mjs'
import {startMobileGuest} from './bancada-mobile.mjs'

test('modo móvel exige IP da VLAN, certificado e chave antes de abrir uma porta',async()=>{
  assert.equal(mobileGuestEndpoint.host,'bancada-flashwifi.sevenservicos-ap.com.br')
  await assert.rejects(listen({}, {mobile:{clientIp:'10.88.10.99'}}),/Configure o certificado/)
  await assert.rejects(listen({}, {mobile:{clientIp:'10.88.80.99'}}),/Configure o certificado/)
  assert.throws(()=>mobileGuestConfig({clientIp:'10.88.80.99',cert:'inválido',key:'inválida'}))
})
test('modo móvel recusa adaptadores ausentes e não inicia envio',async()=>{
  await assert.rejects(startMobileGuest(),/Configure os adaptadores/)
  let cut=0
  await assert.rejects(startMobileGuest({
    provider:{transport(){assert.fail('Não deve consultar o provedor')}},
    router:{cut:async()=>{cut++}},
    clientIp:'10.88.80.99',endsAt:Date.now()+60000
  }),/Configure o certificado/)
  assert.equal(cut,1)
})
