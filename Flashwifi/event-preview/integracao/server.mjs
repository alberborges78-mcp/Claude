import {createServer} from 'node:http'
import {randomBytes,randomUUID} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {hub} from './hub.mjs'
import {inspect} from './media.mjs'
import {assets} from './assets.mjs'

const lab07=process.argv.includes('--lab07a')
const host='127.0.0.1',test=lab07||process.argv.includes('--test')
const shared=lab07||process.argv.includes('--shared')
const args=process.argv.slice(2).filter(x=>!['--shared','--test','--lab07a'].includes(x))
const base=lab07?join(homedir(),'Backups','Flashwifi','Etapa07A_Lab'):shared?join(homedir(),'Backups','Flashwifi',test?'Integracao03_Testes':'Integracao03_Demo'):test?resolve('event-preview/evidencias02'):join(homedir(),'Backups','Flashwifi','Integracao02_Demo')
mkdirSync(base,{recursive:true})
const dir=test?(args[0]?resolve(args[0]):mkdtempSync(join(base,'web-'))):base
if(lab07&&!/^web-[a-zA-Z0-9]{6}$/.test(dir.slice(base.length+1)))throw Error('Somente laboratório')
if(test&&!dir.startsWith(join(base,'web-')))throw Error('Diretório de teste inválido')
const key=randomBytes(32).toString('hex')
let app,files,books,offset=0,failNext=false
const previews=new Map()
function reply(res,status,body,type='application/json'){
 res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"})
 res.end(type==='application/json'?JSON.stringify(body):body)
}
const err=(res,status=403)=>reply(res,status,{error:'Operação indisponível.'})
function listen(admin,port){
 const server=createServer(async(req,res)=>{
  const authority=host+':'+server.address().port,origin='http://'+authority
  const url=req.url
  if(!app||req.headers.host!==authority||req.headers.origin&&req.headers.origin!==origin)return err(res)
  const get=req.method==='GET'
  const path=!admin&&/^\/e\/[a-f0-9-]{36}$/.test(url)?'/':url
  const file=(admin?files.admin:files.guest).get(path)
  if(get&&file!==undefined)return reply(res,200,file,(path==='/'?'text/html':path.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8')
  if(admin&&req.headers['x-demo-admin']!==key)return err(res)
  if(admin&&get&&url==='/state')return reply(res,200,{...app.snapshot(),portal:guest})
  if(!admin&&get&&url.startsWith('/media/')){
    const [,prefix,token,digest]=url.split('/')
    const e=app.issued.get(token)||previews.get(token)
    const media=e&&[...e.slides,e.logo].find(m=>m&&m.key===digest)
    if(!media)return err(res,404)
    const [head,raw]=media.src.split(',')
    const b=Buffer.from(raw,'base64'),type=head.slice(5,-7)
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range)
    if(range){
      const start=+range[1],end=Math.min(range[2]?+range[2]:b.length-1,b.length-1)
      if(start>end)return err(res,416)
      res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+b.length)
      return reply(res,206,b.subarray(start,end+1),type)
    }
    return reply(res,200,b,type)
  }
  if(req.method!=='POST'||url!==(admin?'/action':'/demo'))return err(res,404)
  if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return err(res)
  try{
    const chunks=[]
    let size=0
    for await(const chunk of req){
      if((size+=chunk.length)>(admin?(shared?64000000:2400000):4096))return err(res,413)
      chunks.push(chunk)
    }
    const body=JSON.parse(Buffer.concat(chunks))
    if(admin){
      if(books){
        if(body.action==='books')return reply(res,200,body.data?.rev===books.revision()?{unchanged:true}:books.read())
        if(test&&body.action==='failNext'){failNext=true;return reply(res,200,{})}
        if(['commitBooks','draft','save'].includes(body.action)){
          const fail=failNext
          failNext=false
          return reply(res,200,body.action==='commitBooks'?books.commit(body.data,fail):app.admin(body,books,fail))
        }
      }
      if(body.action==='preview'){
        const data=body.data
        inspect(data)
        const publicId=randomUUID()
        const e={...data,publicId,state:'Prévia',expire:Date.now()+600000}
        previews.set(publicId,e)
        return reply(res,200,{link:guest+'/e/'+publicId})
      }
      if(test&&body.action==='advance'){offset+=Number(body.data);app.tick();return reply(res,200,{})}
      return reply(res,200,app.admin(body))
    }
    const preview=previews.get(body.token)
    if(preview)return reply(res,200,{event:app.project(preview),status:'preview',now:Math.floor(Date.now()/1000),until:preview.ends})
    if(!app.issued.has(body.token))return err(res,404)
    const result=app.guest(body.token,body.key,body)
    if(body.action==='verify'||body.action==='send'||body.action==='resend'||body.action==='correct'){
      await new Promise(resolve=>setImmediate(resolve))
      app.flush()
      if(result.status==='waiting')return reply(res,200,app.guest(body.token,result.key,{action:'state'}))
    }
    return reply(res,200,result)
  }catch(e){return reply(res,400,{error:admin&&!e.code?e.message:'Dados inválidos.'})}
 })
 return new Promise((ok,no)=>{
   server.on('error',no)
   server.listen(port,host,()=>ok('http://'+host+':'+server.address().port))
 })
}
const admin=await listen(true,test?Number(args[1]||0):shared?Number(args[0]||4360):4350)
const guest=await listen(false,test?Number(args[2]||0):shared?Number(args[1]||4361):4351)
const path=join(dir,shared?'integracao03.sqlite':'integracao.sqlite')
const fresh=shared&&!(await import('node:fs')).existsSync(path)
app=hub(path,()=>Math.floor(Date.now()/1000)+offset,lab07?(await import('../etapa07a/simulation.mjs')).simulation():undefined)
if(shared)books=(await import('../integracao03/ledger.mjs')).ledger(app.db,app.events,fresh)
files=assets(shared,lab07)
const privateDir=shared||test?dir:join(homedir(),'Backups','Flashwifi','Integracao02_Demo')
mkdirSync(privateDir,{recursive:true})
const launcher=join(privateDir,'abrir-'+randomUUID()+'.html')
writeFileSync(launcher,'<!doctype html><meta charset="utf-8"><title>FlashWiFi · Laboratório</title><body style="background:#091525;color:white;font:20px system-ui;padding:10%"><p>FlashWiFi · Simulação local</p><a style="color:cyan" rel="noreferrer" href="'+admin+'/#acesso='+key+'">Abrir painel de eventos</a>',{flag:'wx'})
console.log(JSON.stringify({admin,guest,launcher,dir,pid:process.pid}))
setInterval(()=>{
 app.tick()
 for(const [id,e] of previews)if(e.expire<=Date.now())previews.delete(id)
},1000)
