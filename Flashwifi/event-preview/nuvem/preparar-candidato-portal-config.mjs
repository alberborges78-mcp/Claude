import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const old=path.join(root,'hotspot-bancada-hml'),next=path.join(root,'hotspot-eventos-config-hml');
fs.mkdirSync(next,{recursive:true});
for(const file of ['login.html','rlogin.html','api.json']){
  const content=fs.readFileSync(path.join(old,file),'utf8');
  if(!content.includes('https://vai.sevenservicos-ap.com.br/'))throw Error('Origem inesperada: '+file);
  fs.writeFileSync(path.join(next,file),content.replaceAll('https://vai.sevenservicos-ap.com.br/','https://bancada-flashwifi.sevenservicos-ap.com.br/convidados/'));
}
const admin=path.join(root,'admin-eventos.html'),guest=path.join(root,'convidados-portal.html');
let a=fs.readFileSync(admin,'utf8'),g=fs.readFileSync(guest,'utf8');
const changes=[
['.portal-preview img{','.portal-editor input[type=color]{width:100%;height:42px;padding:5px;cursor:pointer}\n.portal-preview img{'],
["preview.style.background=dark?v.primary:'#ffffff';preview.style.color=dark?'#ffffff':'#142236'","preview.style.background=dark?'#0f2035':'#ffffff';preview.style.color=dark?'#ffffff':'#142236';preview.style.borderTop='4px solid '+v.primary;for(const input of preview.querySelectorAll('input')){input.style.background=dark?'#091a2e':'#f6f8fc';input.style.borderColor=dark?'#42627f':'#b9cad8'}"]
];
for(const [from,to] of changes){if(a.split(from).length!==2)throw Error('Editor não corresponde');a=a.replace(from,()=>to)}
const from='html[data-theme="light"] main{background:#fff;border-color:#b9cad8}';
if(g.split(from).length!==2)throw Error('Portal não corresponde');
g=g.replace(from,from+'\nmain{border-top:4px solid var(--primary)}');
fs.writeFileSync(admin,a);fs.writeFileSync(guest,g);console.log('Candidato local (3 arquivos) e editor ajustados; nenhum RouterOS alterado.');
