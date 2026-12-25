import {request} from 'node:https';import {readFileSync} from 'node:fs';import {routerIdentity} from '../event-preview/etapa07c2/routeros-https.mjs';
const origin='https://10.88.10.1';
if(new URL(process.env.FLASH_ROUTER_URL).hostname!=='10.88.10.1')throw Error('Router desconhecido');
const authorization='Basic '+Buffer.from(process.env.FLASH_ROUTER_USER+':'+process.env.FLASH_ROUTER_PASSWORD).toString('base64');
const ca=readFileSync(new URL('../event-preview/etapa07c2/routeros-bancada-ca.crt',import.meta.url));
async function get(path){
 const url=new URL(path,origin);
 const data=await new Promise((resolve,reject)=>{const req=request(url,{method:'GET',ca,rejectUnauthorized:true,checkServerIdentity:routerIdentity,headers:{Authorization:authorization},signal:AbortSignal.timeout(8000)},res=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>res.statusCode===200?resolve(JSON.parse(body)):reject(Error('Router HTTP '+res.statusCode+' '+path)));});req.on('error',reject);req.end()});return data
}
const board=await get('/rest/system/routerboard');const sys=await get('/rest/system/resource?.proplist=board-name,version,free-hdd-space,architecture-name');const hotspot=await get('/rest/ip/hotspot?.proplist=name,interface,profile,disabled');const profiles=await get('/rest/ip/hotspot/profile?.proplist=name,html-directory,login-by,dns-name,hotspot-address,ssl-certificate');
const files=await get('/rest/file?.proplist=name,type,size');
const firewall=await get('/rest/ip/firewall/filter?chain=forward&.proplist=.id,comment,action,disabled,in-interface,out-interface,src-address,dst-address,src-port,dst-port,protocol,connection-state');
console.log(JSON.stringify({board:board.map?.(x=>({model:x.model}))??{model:board.model},sys,hotspot,profiles:profiles.filter(p=>/bancada|vinculo|evento/i.test(p.name)),files:files.filter(f=>/hotspot-bancada|hotspot-eventos|hotspot-vinculo/.test(f.name)),firewall:firewall.filter(r=>r['in-interface']==='vlan80-bancada'||r['out-interface']==='vlan80-bancada')},null,2))
