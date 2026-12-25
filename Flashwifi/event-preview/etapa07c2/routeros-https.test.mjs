import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {routerIdentity,routerosHttps} from './routeros-https.mjs'

test('rejeita certificados com nome ou impressão digital incorretos',()=>{
 const cert={subjectaltname:'IP Address:10.88.10.1',fingerprint256:'11:22'}
 assert.ok(routerIdentity('10.88.10.1',cert))
 assert.ok(routerIdentity('10.88.10.5',cert))
})
test('consulta HTTPS somente ao MikroTik, sem desabilitar validação TLS',async()=>{
 let calls=0
 const read=routerosHttps({username:'mock',password:'fake',requestImpl(url,options,reply){
  calls++
  assert.equal(url.origin,'https://10.88.10.1')
  assert.equal(options.rejectUnauthorized,true)
  assert.equal(options.checkServerIdentity,routerIdentity)
  assert.equal(options.method,'GET')
  const req=new EventEmitter()
  req.end=()=>{const res=new EventEmitter();res.statusCode=200;res.setEncoding=()=>{};reply(res);res.emit('data','[]');res.emit('end')}
  return req
 }})
 await assert.rejects(read('POST','/rest/ip/hotspot/active/login'),/somente leitura/)
 await assert.rejects(read('GET','https://other.invalid/rest/ip/hotspot'),/fora da bancada/)
 await assert.rejects(read('GET','/rest/system/resource'),/fora da bancada/)
 assert.deepEqual(await read('GET','/rest/ip/hotspot?server=hotspot-bancada'),[])
 assert.equal(calls,1)
})
test('escrita só aceita usuário e sessão que pertencem à prova de bancada',async()=>{
 const ip='10.88.80.99',mac='02:00:00:00:00:01',name='bench80-1234567890abcdef',server='hotspot-bancada'
 const userPath='/rest/ip/hotspot/user',activePath='/rest/ip/hotspot/active'
 const calls=[]
 const send=routerosHttps({username:'mock',password:'fake',benchIp:ip,requestImpl(url,options,reply){
   const req=new EventEmitter()
   req.end=body=>{
     calls.push({method:options.method,path:url.pathname,body})
     const res=new EventEmitter()
     res.statusCode=200
     res.setEncoding=()=>{}
     reply(res)
     const rows=url.pathname===userPath?[{'.id':'*1',name,server,'mac-address':mac}]:
       [{'.id':'*2',user:name,server,address:ip,'mac-address':mac}]
     if(options.method==='GET')res.emit('data',JSON.stringify(rows))
     res.emit('end')
   }
   return req
 }})
 const user={name,password:'mock',server,address:ip,'mac-address':mac,'limit-uptime':'30s'}
 await assert.rejects(send('PUT',userPath,{...user,server:'hotspot-flash'}),/fora da bancada/)
 await assert.rejects(send('DELETE',activePath+'/*2'),/fora da bancada/)
 await send('PUT',userPath,user)
 await assert.rejects(send('PUT',userPath,user),/fora da bancada/)
 await assert.rejects(send('POST',activePath+'/login',{ip:'10.88.50.99',user:name,password:'mock','mac-address':mac}),/fora da bancada/)
 await send('POST',activePath+'/login',{ip,user:name,password:'mock','mac-address':mac})
 await assert.rejects(send('POST',activePath+'/login',{ip,user:name,password:'mock','mac-address':mac}),/fora da bancada/)
 await send('GET',userPath+'?server='+server+'&name='+name)
 await send('PATCH',userPath+'/*1',{disabled:'true'})
 await send('GET',activePath+'?server='+server+'&user='+name)
 await assert.rejects(send('DELETE',activePath+'/*3'),/fora da bancada/)
 await send('DELETE',activePath+'/*2')
 assert.equal(calls.length,6)
})
