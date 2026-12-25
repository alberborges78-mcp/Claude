import {request} from 'node:https';import {readFileSync} from 'node:fs';import {routerIdentity} from '../event-preview/etapa07c2/routeros-https.mjs';
const origin='https://10.88.10.1',folder='flash/hotspot-eventos-config-hml',names=['login.html','rlogin.html','api.json'];
if(new URL(process.env.FLASH_ROUTER_URL).hostname!=='10.88.10.1')throw Error('Router desconhecido');
const authorization='Basic '+Buffer.from(process.env.FLASH_ROUTER_USER+':'+process.env.FLASH_ROUTER_PASSWORD).toString('base64');
const ca=readFileSync(new URL('../event-preview/etapa07c2/routeros-bancada-ca.crt',import.meta.url));
async function call(method,path,body){
 const url=new URL(path,origin),payload=body?JSON.stringify(body):null;
 if(url.origin!==origin)throw Error('Destino divergente');
 return new Promise((resolve,reject)=>{const req=request(url,{method,ca,rejectUnauthorized:true,checkServerIdentity:routerIdentity,headers:{Authorization:authorization,...(payload?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}:{})},signal:AbortSignal.timeout(8000)},res=>{let data='';res.on('data',c=>data+=c);res.on('end',()=>{if(res.statusCode>=200&&res.statusCode<300){try{resolve(data?JSON.parse(data):null)}catch{reject(Error('Resposta JSON inválida'))}}else{let error;try{error=JSON.parse(data).detail??JSON.parse(data).message}catch{}reject(Error('Router HTTP '+res.statusCode+' '+method+' '+path+' '+(error??'')))}})});req.on('error',reject);req.end(payload)});
}
const board=await call('GET','/rest/system/routerboard');if((Array.isArray(board)?board[0]:board).model!=='RB750r2')throw Error('RB não confirmada');
const hs=await call('GET','/rest/ip/hotspot?.proplist=name,interface,profile');if(!hs.some(x=>x.name==='hotspot-bancada'&&x.interface==='vlan80-bancada'&&x.profile==='perfil-bancada'))throw Error('Bancada divergente');
const original=JSON.stringify(hs);
let files=await call('GET','/rest/file?.proplist=.id,name,type,size');
if(files.some(f=>f.name===folder||f.name.startsWith(folder+'/')))throw Error('Pasta candidata já existe. Não sobrescrever.');
await call('PUT','/rest/file',{name:folder,type:'directory'});
console.log('Diretório candidato criado, não associado a perfil.');
for(const name of names){
 const content=readFileSync(new URL('../event-preview/nuvem/hotspot-eventos-config-hml/'+name,import.meta.url),'utf8');
 if(!content.includes('https://bancada-flashwifi.sevenservicos-ap.com.br/convidados/'))throw Error('Arquivo candidato inválido');
 const result=await call('PUT','/rest/file',{name:folder+'/'+name,type:'file'});
 if(!result?.['.id'])throw Error('ID do arquivo candidato ausente');
 await call('PATCH','/rest/file/'+encodeURIComponent(result['.id']),{contents:content});
 const verify=await call('GET','/rest/file/'+encodeURIComponent(result['.id'])+'?.proplist=name,size,contents');
 if(verify.name!==folder+'/'+name||verify.contents!==content)throw Error('Conteúdo não confirmado '+name);
 console.log('Arquivo conferido:',name,verify.size+' bytes');
}
const after=await call('GET','/rest/ip/hotspot?.proplist=name,interface,profile');
if(JSON.stringify(after)!==original)throw Error('Hotspots divergentes');
console.log('Hotspots e perfis atribuídos inalterados.');
