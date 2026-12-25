import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {bancadaRouter} from './routeros-bancada.mjs'

const ip='10.88.80.99',mac='02:00:00:00:00:01',server='hotspot-bancada'
function fixture({mismatch=false,failAfterLogin=false,foreign=false}={}){
  const calls=[]
  let user,active=[]
  async function request(verb,path,body) {
    const route=path.split('?')[0]
    calls.push([verb,route])
    if(route.endsWith('/host'))return [{server,address:ip,'mac-address':mac}]
    if(route.endsWith('/lease'))return [{server:'dhcp-bancada',address:ip,status:'bound','active-mac-address':mismatch?'02:00:00:00:00:20':mac}]
    if(verb==='PUT'){user={...body,'.id':'*1'};return {}}
    if(verb==='POST'){
      active=[{server:foreign?'hotspot-flash':server,user:body.user,address:ip,'mac-address':mac,'.id':'*2'}]
      if(failAfterLogin)throw Error('timeout')
      return {}
    }
    if(verb==='PATCH'){user.disabled=body.disabled;return {}}
    if(verb==='DELETE'){active=[];return {}}
    if(route.endsWith('/active'))return active
    if(route.endsWith('/user'))return user?[user]:[]
    assert.fail('Rota inesperada')
  }
  return {app:bancadaRouter({enabled:true,request,clock:()=>0}),calls,user:()=>user,active:()=>active}
}
test('desativado por padrão e restrito ao pool da VLAN',async()=>{
  assert.throws(()=>bancadaRouter(),/desativado/)
  const f=fixture()
  await assert.rejects(f.app.observe('10.88.50.99'),/fora do pool/)
  await assert.rejects(f.app.authorize({ip,verified:false,endsAt:100000}),/Login/)
  assert.deepEqual(f.calls,[])
})
test('vínculo divergente impede gravação no roteador',async()=>{
  const f=fixture({mismatch:true})
  await assert.rejects(f.app.authorize({ip,verified:true,endsAt:100000}),/Vínculo/)
  assert.ok(f.calls.every(([verb])=>verb==='GET'))
})
test('autoriza uma vez, impõe prazo e confirma o corte',async()=>{
  const f=fixture()
  assert.deepEqual(await f.app.authorize({ip,verified:true,endsAt:100000}),{authorized:true})
  assert.equal(f.user()['limit-uptime'],'60s')
  assert.equal(f.user().server,server)
  await assert.rejects(f.app.authorize({ip,verified:true,endsAt:100000}),/já iniciada/)
  await f.app.cut()
  assert.equal(f.active().length,0)
  assert.equal(f.user().disabled,'true')
})
test('perda de resposta tenta revogar sem repetir a autorização',async()=>{
  const f=fixture({failAfterLogin:true})
  await assert.rejects(f.app.authorize({ip,verified:true,endsAt:2000}),/não confirmada/)
  assert.equal(f.user()['limit-uptime'],'2s')
  assert.equal(f.active().length,0)
  assert.equal(f.calls.filter(([v])=>v==='POST').length,1)
})
test('sessão fora do Hotspot de bancada nunca é removida',async()=>{
  const f=fixture({foreign:true})
  await assert.rejects(f.app.authorize({ip,verified:true,endsAt:2000}),/precisa ser conferida/)
  assert.ok(f.calls.every(([verb])=>verb!=='DELETE'))
})
test('encerramento concorrente impede autorização tardia',async()=>{
  const f=fixture()
  const authorization=f.app.authorize({ip,verified:true,endsAt:100000})
  const ended=f.app.cut()
  await assert.rejects(authorization,/encerrado/)
  await ended
  assert.ok(f.calls.every(([verb])=>verb==='GET'))
})
