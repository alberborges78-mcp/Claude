import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'

const args=process.argv.slice(2)
if(args.length>1||args.length===1&&!['--bancada','--iphone'].includes(args[0])){
  console.error('Use sem argumento para teste local, --bancada para o aparelho de teste ou --iphone para o aparelho autorizado.')
  process.exit(1)
}

const iphone=args[0]==='--iphone'
const bench=iphone||args[0]==='--bancada'
const host=bench?'10.88.10.199':'127.0.0.1'
const client=iphone?'10.88.80.98':bench?'10.88.80.99':'127.0.0.1'
const port=48880
const origin='http://'+host+':'+port
const download=randomBytes((iphone?16:8)*1024*1024)
const uploadBytes=(iphone?4:2)*1024*1024
let measuring=false

const page=`<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>FlashWiFi · Medição de banda</title>
<style>body{font:16px system-ui;background:#091526;color:#f4f8ff;margin:0;padding:32px}main{max-width:520px;margin:auto}button{background:#5eead4;color:#052727;padding:12px 18px;border:0;border-radius:8px;font-weight:700}output{display:block;margin-top:20px;white-space:pre-line}</style>
<main><h1>Medição de banda</h1><p>FlashWiFi · VLAN 80</p>
<button id="run">Medir download e upload</button><output id="result" aria-live="polite"></output></main>
<script>
const button=document.getElementById('run'),result=document.getElementById('result');
const speed=(bytes,ms)=>(bytes*8/ms/1000).toFixed(2).replace('.',',');
button.onclick=async()=>{
 button.disabled=true;
 try{
  result.textContent='Medindo download…';
  let start=performance.now();
  const response=await fetch('/download',{cache:'no-store'});
  if(!response.ok)throw Error();
  const data=await response.arrayBuffer();
  const down=speed(data.byteLength,performance.now()-start);
  result.textContent='Medindo upload…';
  const payload=new Uint8Array(${uploadBytes});
  start=performance.now();
  const uploaded=await fetch('/upload',{method:'POST',body:payload,headers:{'Content-Type':'application/octet-stream'}});
  if(!uploaded.ok)throw Error();
  const report=await uploaded.json();
  result.textContent='Download: '+down+' Mbps\\nUpload: '+speed(report.bytes,performance.now()-start)+' Mbps';
 }catch{result.textContent='Medição interrompida. Confira a conexão à bancada.';}
 finally{button.disabled=false;}
};
</script></html>`;

function reply(res,status,body='',type='text/plain; charset=utf-8'){
  res.writeHead(status,{
    'Content-Type':type,'Content-Length':Buffer.byteLength(body),
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer','Connection':'close',
    'Content-Security-Policy':"default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'"
  })
  res.end(body)
}

const server=createServer({requestTimeout:iphone?90000:30000,headersTimeout:8000},(req,res)=>{
  if(req.socket.remoteAddress!==client||req.headers.host!==host+':'+port)return reply(res,403)
  if(req.method==='GET'&&req.url==='/')return reply(res,200,page,'text/html; charset=utf-8')
  if(req.method==='GET'&&req.url==='/download'){
    if(measuring)return reply(res,429)
    measuring=true
    res.once('close',()=>{measuring=false})
    return reply(res,200,download,'application/octet-stream')
  }
  if(req.method!=='POST'||req.url!=='/upload')return reply(res,404)
  if(req.headers.origin!==origin||req.headers['content-length']!==String(uploadBytes)||
     req.headers['content-type']!=='application/octet-stream')return reply(res,400)
  if(measuring)return reply(res,429)
  measuring=true
  let bytes=0
  res.once('close',()=>{measuring=false})
  req.setTimeout(25000,()=>req.destroy())
  req.on('data',chunk=>{bytes+=chunk.length;if(bytes>uploadBytes)req.destroy()})
  req.on('end',()=>{
    if(bytes!==uploadBytes)return reply(res,400)
    reply(res,200,JSON.stringify({bytes}),'application/json')
  })
})

server.on('error',error=>{console.error('Não foi possível iniciar o medidor: '+error.code);process.exitCode=1})
server.listen(port,host,()=>console.log('Medidor local disponível por 10 minutos em '+origin+'/'))
const stop=()=>{server.close();server.closeAllConnections()}
setTimeout(stop,600000).unref()
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
