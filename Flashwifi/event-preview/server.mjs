import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {demo} from './model.mjs'

const assets=new Map(Object.entries({'/':'index.html','/ui.mjs':'ui.mjs','/rules.mjs':'rules.mjs','/style.css':'style.css','/form.mjs':'form.mjs','/icons.mjs':'icons.mjs'}))
let model
const boot=crypto.randomUUID()
const host='127.0.0.1'
const server=createServer(async(req,res)=>{
  const authority=host+':'+server.address().port
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
  function send(status,body,type='application/json'){
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
    res.end(type==='application/json'?JSON.stringify(body):body)
  }
  if(req.headers.host!==authority||req.headers.origin&&req.headers.origin!=='http://'+authority)return send(403,{})
  if(req.url==='/'&&!model)res.setHeader('X-Event-Preview',boot)
  const asset=assets.get(req.url)
  if(req.method==='GET'&&asset){
    return send(200,readFileSync(new URL(asset,import.meta.url)),asset.endsWith('mjs')?'text/javascript':asset.endsWith('css')?'text/css':'text/html')
  }
  if(req.method==='GET'&&req.url==='/state'){
    if(!model&&req.headers['x-event-catalog'])return send(200,{needsCatalog:true})
    return send(200,(model??=demo()).snapshot())
  }
  if(req.method==='POST'&&req.url==='/action'&&req.headers.origin==='http://'+authority&&req.headers['content-type']==='application/json'){
    try{
      const chunks=[]
      let length=0
      for await(const buf of req){
        if((length+=buf.length)>(!model?64000000:2400000))return send(413,{error:'Envio grande demais.'})
        chunks.push(buf)
      }
      const body=JSON.parse(Buffer.concat(chunks).toString())
      // Só inicializa um processo novo. Nunca substitui um catálogo em uso.
      if(body.action==='initEvents'){
        if(!model)model=demo(undefined,body.data?.length?body.data:null)
        return send(200,{boot})
      }
      model??=demo()
      if(body.action==='read')return send(200,model.find(body.id)||{})
      return send(200,{id:model.command(body)})
    }catch(err){return send(400,{error:err.message})}
  }
  send(404,{})
})
let port=process.env.FW_NIGHT_TEST==='1'?4250:4190
server.on('error',err=>{
  if(err.code==='EADDRINUSE'&&port<4290)server.listen(++port,host)
  else throw err
})
server.on('listening',()=>console.log('http://'+host+':'+port+' PID '+process.pid))
server.listen(port,host)
setInterval(()=>model?.tick(),1000)
