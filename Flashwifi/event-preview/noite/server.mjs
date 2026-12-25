import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {scenario} from './scenario.mjs'

const host='127.0.0.1'
import {directory} from './contacts.mjs'
import {adapter} from './adapter.mjs'
import {network} from './network.mjs'
const contacts=directory(),app=scenario({contacts,adapter,network})
contacts.seed(app.now())
const guestFiles={'/':'guest.html','/guest.js':'guest.js','/guest.css':'guest.css'}
const adminFiles={'/':'admin.html','/admin.css':'admin.css','/admin.js':'admin.js'}
const sid='fwguest'+randomUUID().replaceAll('-','')
function respond(res,status,body,type='application/json'){
  res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'})
  res.end(type==='application/json'?JSON.stringify(body):body)
}
function panel(body){
  if(body.action==='withdraw')contacts.withdraw(body.id,app.now())
  else if(!['state','csv'].includes(body.action))app.control(body.action)
  return {...contacts.query(body),paused:app.paused(),now:app.now(),phase:app.lab.phase(app.lab.event(app.id))}
}
function serve(admin,first){
  const files=admin?adminFiles:guestFiles
  const server=createServer(async(req,res)=>{
    const authority=host+':'+server.address().port
    const url=req.url
    if(req.headers.host!==authority||req.headers.origin&&req.headers.origin!=='http://'+authority)return respond(res,403,{})
    if(req.method==='GET'&&Object.hasOwn(files,url)){
      const type=url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':'text/html'
      return respond(res,200,readFileSync(new URL(files[url],import.meta.url)),type)
    }
    if(req.method!=='POST'||url!==(admin?'/control':'/demo'))return respond(res,404,{})
    if(req.headers.origin!=='http://'+authority||req.headers['content-type']!=='application/json')return respond(res,403,{})
    try{
      const chunks=[]
      let size=0
      for await(const chunk of req){
        if((size+=chunk.length)>4096)return respond(res,413,{})
        chunks.push(chunk)
      }
      const body=JSON.parse(Buffer.concat(chunks))
      if(admin)return respond(res,200,panel(body))
      let key=req.headers.cookie?.split('; ').find(s=>s.startsWith(sid+'='))?.slice(sid.length+1)
      if(!app.devices.has(key)){
        key=app.open()
        res.setHeader('Set-Cookie',sid+'='+key+'; Path=/demo; HttpOnly; SameSite=Strict; Max-Age=18000')
      }
      return respond(res,200,app.act(key,body))
    }catch{return respond(res,400,{error:'action'})}
  })
  return new Promise((resolve,reject)=>{
    let port=first
    server.on('error',e=>{if(e.code==='EADDRINUSE'&&port&&port<4900)server.listen(++port,host);else reject(e)})
    server.listen(port,host,()=>resolve('http://'+host+':'+server.address().port))
  })
}
const test=process.argv.includes('--test')
const guest=await serve(false,test?0:4310),admin=await serve(true,test?0:4311)
console.log(JSON.stringify({guest,admin,pid:process.pid}))
setInterval(()=>app.tick(),1000)



