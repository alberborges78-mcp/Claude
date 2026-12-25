import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {createHash} from 'node:crypto';import {DatabaseSync} from 'node:sqlite';
const root=process.cwd(),account='25d568322ce00fab6da4e52ba223f66f',token=process.env.CLOUDFLARE_API_TOKEN;
if(!token)throw Error('Token ausente');
const wr=path.join(process.env.LOCALAPPDATA,'npm-cache','_npx','32026684e21afda6','node_modules','wrangler','bin','wrangler.js');
const configs=[{name:'flashwifi-eventos-hml-1214',id:'4eb5d268-6309-44c4-ab25-0fa270b08623',binding:'EVENT_DB',dbName:'flashwifi-eventos-hml-1214',config:'previews-isolados/wrangler.eventos.toml',required:['EVENT_DEVICE_ID','EVENT_PORTAL_HMAC','EVENT_OPEN_BIND_KEY']},{name:'flashwifi-api-homologacao',id:'5ab15dac-6a0d-49a3-9d99-8b2d6e66167b',binding:'DB',dbName:'flashwifi-db-preview',config:'previews-isolados/wrangler.hml.toml',required:['EVENT_DEVICE_ID','FLASH_ADMIN_PASSWORD','FLASH_DEVICE_TOKEN','FLASH_EVENT_RECOVERY_TOKEN']}];
const expect=(condition,message)=>{if(!condition)throw Error(message)};
async function cf(endpoint,sql){const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+endpoint,{method:sql?'POST':'GET',headers:{Authorization:'Bearer '+token,...(sql?{'Content-Type':'application/json'}:{})},...(sql?{body:JSON.stringify({sql})}:{})});const body=await res.json();if(!res.ok||!body.success)throw Error('Cloudflare '+res.status+' '+endpoint+' '+JSON.stringify(body.errors?.map(e=>({code:e.code,message:e.message}))));return body.result}
const evidence=[];
for(const c of configs){
  const prefix='/workers/scripts/'+c.name;
  const deployments=await cf(prefix+'/deployments?per_page=1');
  const active=deployments.deployments[0];expect(active?.versions?.length,'Sem versão em tráfego '+c.name);
  for(const v of active.versions){
    const detail=await cf(prefix+'/versions/'+v.version_id);
    const bindings=detail.resources?.bindings??detail.bindings;
    const d1=bindings.filter(b=>b.type==='d1');
    expect(d1.length===1&&d1[0].name===c.binding&&(d1[0].id??d1[0].database_id)===c.id,'Binding D1 divergente '+c.name);
    if(c.binding==='DB')for(const [name,entrypoint] of Object.entries({EVENTS_ADMIN:'EventAdministration',EVENTS_EDGE:'EventEdge',EVENTS_GUEST:'EventGuest'})){
      const b=bindings.filter(x=>x.name===name&&x.type==='service');
      expect(b.length===1&&b[0].service===configs[0].name&&b[0].entrypoint===entrypoint,'Service binding divergente '+name);
    }
    evidence.push({worker:c.name,version:v.version_id,traffic:v.percentage,d1:c.id});
  }
  const db=await cf('/d1/database/'+c.id);expect(db.uuid===c.id&&db.name===c.dbName,'Identidade D1 divergente');
  const secrets=(await cf(prefix+'/secrets')).map(s=>s.name);
  expect(c.required.every(s=>secrets.includes(s)),'Faltam secrets obrigatórios '+c.name);
  const q=await cf('/d1/database/'+c.id+'/query',"SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
  expect(q[0].success,'Falha catálogo');c.tables=q[0].results.map(x=>x.name);
  console.log('Preflight remoto OK',c.name,JSON.stringify(evidence.filter(x=>x.worker===c.name)));
  if(c.binding==='EVENT_DB'){
    expect(['event_admin_records','event_cloud_events','event_cloud_sessions','event_open_registrations','event_open_email_confirmations'].every(t=>c.tables.includes(t)),'Schema Eventos incompleto');
    const r=await cf('/d1/database/'+c.id+'/query',"SELECT state,count(*) AS total FROM event_cloud_sessions GROUP BY state");
    console.log('Sessões eventos',JSON.stringify(r[0].results));
    expect(!r[0].results.some(x=>x.state!=='closed'&&x.total>0),'Sessões não encerradas; não publicar');
  }
}
const dir=path.join(process.env.USERPROFILE,'FlashWiFi-HML-Backups','portal-config-'+Date.now());fs.mkdirSync(dir,{recursive:true});
const env={...process.env,CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',WRANGLER_SEND_METRICS:'false'};
for(const c of configs){
  const out=path.join(dir,c.name+'.sql');const r=spawnSync(process.execPath,[wr,'d1','export',c.id,'--remote','--config',c.config,'--output',out],{env,encoding:'utf8'});
  expect(r.status===0&&fs.statSync(out).size>0,'Backup falhou '+c.name);
  const data=fs.readFileSync(out);const db=new DatabaseSync(':memory:');db.exec(data.toString('utf8'));const restored=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name);expect(c.tables.filter(x=>x!=='_cf_KV').every(x=>restored.includes(x)),'Backup incompleto '+c.name);db.close();
  evidence.push({backup:c.name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),restored:true});
}
fs.writeFileSync(path.join(dir,'preflight.json'),JSON.stringify(evidence,null,2));console.log('BACKUP_VALIDADO',dir);
