import {request} from 'node:https';import {readFileSync,writeFileSync} from 'node:fs';import {routerIdentity} from '../event-preview/etapa07c2/routeros-https.mjs';
const origin='https://10.88.10.1',ca=readFileSync(new URL('../event-preview/etapa07c2/routeros-bancada-ca.crt',import.meta.url)),profile='perfil-eventos-config-hml',folder='flash/hotspot-eventos-config-hml',marker='FlashWiFi HML portal configuravel';
if(new URL(process.env.FLASH_ROUTER_URL).hostname!=='10.88.10.1')throw Error('Router desconhecido');
const authorization='Basic '+Buffer.from(process.env.FLASH_ROUTER_USER+':'+process.env.FLASH_ROUTER_PASSWORD).toString('base64');
async function call(method,path,body){
 const url=new URL(path,origin),payload=body?JSON.stringify(body):null;if(url.origin!==origin)throw Error('Destino divergente');
 return new Promise((resolve,reject)=>{const req=request(url,{method,ca,rejectUnauthorized:true,checkServerIdentity:routerIdentity,headers:{Authorization:authorization,...(payload?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}:{})},signal:AbortSignal.timeout(8000)},res=>{let data='';res.on('data',c=>data+=c);res.on('end',()=>{if(res.statusCode>=200&&res.statusCode<300){try{resolve(data?JSON.parse(data):null)}catch{reject(Error('Resposta JSON inválida'))}}else{let e;try{e=JSON.parse(data).detail??JSON.parse(data).message}catch{}reject(Error('Router HTTP '+res.statusCode+' '+method+' '+path+' '+(e??'')))}})});req.on('error',reject);req.end(payload)})
}
const get=p=>call('GET',p),id=x=>encodeURIComponent(x['.id']),expect=(v,m)=>{if(!v)throw Error(m)};
const board=await get('/rest/system/routerboard');expect((Array.isArray(board)?board[0]:board).model==='RB750r2','RB não confirmada');
const hs=await get('/rest/ip/hotspot?.proplist=.id,name,interface,profile,disabled'),bench=hs.find(x=>x.name==='hotspot-bancada'&&x.interface==='vlan80-bancada');
expect(bench?.profile==='perfil-bancada'&&bench.disabled==='false','Hotspot divergente');
const active=await get('/rest/ip/hotspot/active?server=hotspot-bancada&.proplist=server');expect(!active.length,'Sessão ativa na VLAN80');
const profiles=await get('/rest/ip/hotspot/profile?.proplist=.id,name,hotspot-address,html-directory,login-by,dns-name,ssl-certificate');expect(!profiles.some(x=>x.name===profile),'Perfil candidato já existe');
const files=await get('/rest/file?.proplist=name,size');expect(['login.html','rlogin.html','api.json'].every(n=>files.some(x=>x.name===folder+'/'+n&&Number(x.size)>0)),'Arquivos faltando');
const fw=await get('/rest/ip/firewall/filter?chain=forward'),mg=await get('/rest/ip/firewall/mangle?chain=forward'),wg=await get('/rest/ip/hotspot/walled-garden/ip?server=hotspot-bancada');
const apiComments=['API SYN','API SYN-ACK','API ida','API retorno','borda sem SNI ida','borda sem SNI retorno'].map(x=>'FlashWiFi HML vinculo '+x);
const api=apiComments.map(c=>fw.filter(x=>x.comment===c));expect(api.every(x=>x.length===1&&x[0].disabled==='true'&&(x[0]['in-interface']==='vlan80-bancada'||x[0]['out-interface']==='vlan80-bancada')),'Regras API divergentes');
const m=mg.filter(x=>x.comment==='FlashWiFi HML vinculo SNI');expect(m.length===1&&m[0].disabled==='true'&&m[0]['tls-host']==='flashwifi-api-homologacao.alberborges78.workers.dev','SNI divergente');
const garden=wg.filter(x=>x.comment==='FlashWiFi HML vinculo API');expect(garden.length===1&&garden[0].disabled==='true'&&garden[0]['dst-host']==='flashwifi-api-homologacao.alberborges78.workers.dev','Jardim HML divergente');
const anchor=fw.find(x=>x.comment==='FlashWiFi prova nativa HML - bloqueio ip ida');expect(anchor&&api.flat().every(x=>fw.indexOf(x)<fw.indexOf(anchor)),'Ordem API divergente');
expect(![...fw,...wg].some(x=>x.comment?.startsWith(marker)),'Marcadores já existem');
const prefix=JSON.stringify(hs.filter(x=>x.name!=='hotspot-bancada'));
const backup='backups/portal-vlan80-antes-'+Date.now()+'.json';writeFileSync(backup,JSON.stringify({hs,profiles,fw:fw.filter(x=>x['in-interface']==='vlan80-bancada'||x['out-interface']==='vlan80-bancada'),mg:m,wg},null,2));
const created=[],enabled=[];let assigned=false;
const add=async(path,body)=>{const x=await call('PUT',path,body);expect(x?.['.id'],'ID ausente '+path);created.push({path,id:id(x)});return x};
const enable=async(path,x)=>{await call('PATCH',path+'/'+id(x),{disabled:'false'});enabled.push({path,id:id(x)})};
try{
 const p=await add('/rest/ip/hotspot/profile',{name:profile,'hotspot-address':'10.88.80.1','html-directory':folder,'login-by':'','dns-name':''});
 const resolved=await get('/rest/ip/hotspot/profile/'+id(p)+'?.proplist=name,html-directory,login-by,dns-name');
 expect(resolved.name===profile&&resolved['html-directory']===folder&&!resolved['login-by']&&!resolved['dns-name'],'Perfil não corresponde');
 const bridge=await add('/rest/ip/hotspot/walled-garden/ip',{server:'hotspot-bancada',action:'accept','src-address':'10.88.80.0/24','dst-address':'10.88.10.199',protocol:'tcp','dst-port':'443',comment:marker+' ponte',disabled:'true'});
 const common={chain:'forward',comment:'',disabled:'true','place-before':anchor['.id']};
 const forward=await add('/rest/ip/firewall/filter',{...common,action:'accept','in-interface':'vlan80-bancada','out-interface':'ether2','src-address':'10.88.80.0/24','dst-address':'10.88.10.199',protocol:'tcp','dst-port':'443',comment:marker+' ponte ida'});
 const back=await add('/rest/ip/firewall/filter',{...common,action:'accept','in-interface':'ether2','out-interface':'vlan80-bancada','src-address':'10.88.10.199','dst-address':'10.88.80.0/24',protocol:'tcp','src-port':'443','connection-state':'established',comment:marker+' ponte retorno'});
 const dropOut=await add('/rest/ip/firewall/filter',{...common,action:'drop','in-interface':'vlan80-bancada',comment:marker+' isolamento ida'});
 const dropIn=await add('/rest/ip/firewall/filter',{...common,action:'drop','out-interface':'vlan80-bancada',comment:marker+' isolamento retorno'});
 const reordered=await get('/rest/ip/firewall/filter?chain=forward&.proplist=.id,comment,disabled');
 const pos=x=>reordered.findIndex(y=>y['.id']===x['.id']);
 expect(pos(forward)<pos(dropOut)&&pos(back)<pos(dropIn)&&pos(dropOut)<pos(anchor)&&pos(dropIn)<pos(anchor),'Ordem isolamento incorreta');
 // First close both directions, then install only scoped prelogin exceptions.
 await enable('/rest/ip/firewall/filter',dropOut);await enable('/rest/ip/firewall/filter',dropIn);
 for(const item of [forward,back])await enable('/rest/ip/firewall/filter',item);
 await enable('/rest/ip/hotspot/walled-garden/ip',bridge);
 await enable('/rest/ip/firewall/mangle',m[0]);await enable('/rest/ip/hotspot/walled-garden/ip',garden[0]);
 for(const x of api.flat())await enable('/rest/ip/firewall/filter',x);
 await call('PATCH','/rest/ip/hotspot/'+id(bench),{profile});assigned=true;
 const after=await get('/rest/ip/hotspot?.proplist=.id,name,interface,profile,disabled');
 expect(after.find(x=>x.name===bench.name)?.profile===profile&&JSON.stringify(after.filter(x=>x.name!==bench.name))===prefix,'Hotspots divergentes');
 const check=await get('/rest/ip/firewall/filter?chain=forward&.proplist=.id,comment,disabled');
 expect(check.filter(x=>x.comment?.startsWith(marker)).length===4&&check.filter(x=>x.comment?.startsWith(marker)).every(x=>x.disabled!=='true'),'Regras novas não confirmadas');
 writeFileSync(backup.replace('-antes-','-rollback-'),JSON.stringify({backup,bench:{id:id(bench),profile:bench.profile},created,enabled},null,2));
 console.log('PORTAL_HML_ATIVO_SEM_WAN_FINAL',JSON.stringify({profile,backup,scope:'vlan80-bancada',exceptions:['bridge HTTPS','API HML SNI'],otherHotspotsUnchanged:true}));
}catch(e){
 // Restore the original profile before undoing only the exact changes just made.
 if(assigned)try{await call('PATCH','/rest/ip/hotspot/'+id(bench),{profile:bench.profile})}catch{}
 const errors=[];
 for(const x of enabled.reverse())try{await call('PATCH',x.path+'/'+x.id,{disabled:'true'})}catch(err){errors.push(err.message)}
 for(const x of created.reverse())try{await call('DELETE',x.path+'/'+x.id)}catch(err){errors.push(err.message)}
 console.log('ROLLBACK',JSON.stringify({errors,backup}));throw e;
}
