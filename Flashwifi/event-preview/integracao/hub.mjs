import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {demo} from '../model.mjs'
import {scenario} from '../noite/scenario.mjs'
import {adapter} from '../noite/adapter.mjs'
import {equipment} from '../madrugada/equipment.mjs'
import {network} from '../noite/network.mjs'
import {inspect,hash} from './media.mjs'
import {normalize} from '../../event-lab/auth.mjs'

const active=e=>['Ativo','Entradas suspensas'].includes(e.state)
const day=n=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Belem'}).format(n*1000)
const mask=p=>'(91) •••••-'+p.slice(-4)
const csv=x=>'"'+String(x).replace(/^[\s]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"'
export function hub(path,clock=()=>Math.floor(Date.now()/1000),simulation){
 const db=new DatabaseSync(path)
 db.exec('CREATE TABLE IF NOT EXISTS demo(kind TEXT,id TEXT,value TEXT,PRIMARY KEY(kind,id))')
 const save=db.prepare('INSERT OR REPLACE INTO demo VALUES(?,?,?)')
 const read=k=>db.prepare('SELECT value FROM demo WHERE kind=? ORDER BY rowid').all(k).map(r=>JSON.parse(r.value))
 const put=(k,v)=>save.run(k,v.id,JSON.stringify(v))
 const rows=read('events'),wasLive=new Set(rows.filter(active).map(e=>e.id))
 let model=demo(clock,rows,{synthetic:false})
 const events=new Map(rows.map(e=>[e.id,e])),runtimes=new Map(),people=read('people'),audit=read('audit')
 const contacts=new Map(read('contacts').map(c=>[c.phone,c]))
 const issued=new Map(),pending=new Set(),changedContacts=new Set()
 function note(e,kind,other={}){
   const row={id:randomUUID(),event:e.id,at:clock(),router:e.router,kind,...other}
   audit.push(row);put('audit',row)
 }
 function transaction(fn){
   db.exec('BEGIN IMMEDIATE')
   try{const v=fn();db.exec('COMMIT');return v}
   catch(err){db.exec('ROLLBACK');throw err}
 }
 function store(e){
   e.publicId??=randomUUID()
   issued.set(e.publicId,e)
   put('events',e)
 }
 for(const e of rows)issued.set(e.publicId,e)
 transaction(()=>{
   for(const p of people){
     if(p.online||p.status==='Pendente'||p.status==='Autorizado'){
       p.online=false;p.status=p.session?'Desconectado':'Expirado'
       put('people',p);note(events.get(p.event),'restart',{name:p.name,session:p.session})
     }
   }
 })
 function record(e,form,title,at,participant,lab){
   const phone=normalize(form.phone)
   const c=contacts.get(phone)??{id:randomUUID(),phone,history:[]}
   contacts.set(phone,c)
   c.name=form.name
   const status=form.marketing?'Autorizado':'Recusado'
   if(c.status!=='Retirado'||form.marketing)c.status=status
   c.history.unshift({event:e.id,title:e.name,at,status,purpose:e.consent,version:hash(e.consent).slice(0,10)})
   if(!form.marketing){
     for(const p of people)if(p.contact===c.id&&p.marketing){p.marketing=false;put('people',p)}
   }
   changedContacts.add(c)
   runtimes.get(e.id).links.set(c.id,participant)
 }
 function withdraw(id){
   const c=[...contacts.values()].find(c=>c.id===id)
   if(c?.status!=='Autorizado')return
   c.status='Retirado'
   c.history.unshift({...c.history[0],status:c.status,at:clock()})
   for(const r of runtimes.values())if(r.links.has(id))r.app.lab.withdraw(r.links.get(id))
   for(const p of people)if(p.contact===id&&p.marketing){p.marketing=false;put('people',p)}
   note(events.get(c.history[0].event),'withdrawn',{name:c.name})
   put('contacts',c)
 }
 function directory({q='',event='',from='',to='',status='',exportCSV=false}={}){
   const list=[]
   for(const c of contacts.values()){
     if(exportCSV&&c.status!=='Autorizado')continue
     if(q&&!c.name.toLowerCase().includes(q.toLowerCase())&&(!/^[+0-9 ().-]+$/.test(q)||!c.phone.includes(q.replace(/\D/g,''))))continue
     const matches=v=>(!event||v.event===event)&&(!from||day(v.at)>=from)&&(!to||day(v.at)<=to)
     const visits=c.history.filter(v=>v.status!=='Retirado'&&matches(v))
     if(!visits.length)continue
     // Histórico mais recente primeiro. Uma retirada global encerra os aceites anteriores.
     const latest=new Map()
     for(const v of c.history){
       if(v.status==='Retirado')break
       if(!latest.has(v.event))latest.set(v.event,v)
     }
     const grants=[...latest.values()].filter(v=>v.status==='Autorizado'&&matches(v))
     const scoped=c.status==='Autorizado'&&!grants.length?'Recusado':c.status
     if((status&&scoped!==status)||(exportCSV&&!grants.length))continue
     const titles=[...new Set((exportCSV?grants:visits).map(v=>v.title))].join(', ')
     list.push({...c,status:scoped,history:exportCSV?grants:c.history,phone:exportCSV?c.phone:mask(c.phone),titles})
   }
   return exportCSV?{csv:'\uFEFF'+[['Nome','WhatsApp','Eventos','Autorização UTC','Finalidade','Versão'],...list.map(c=>[c.name,c.phone,c.titles,c.history.map(v=>new Date(v.at*1000).toISOString()).join(' | '),c.history.map(v=>v.purpose).join(' | '),c.history.map(v=>v.version).join(' | ')])].map(row=>row.map(csv).join(';')).join('\r\n')}:{list}
 }
 function runtime(e){
   if(!runtimes.has(e.id)){
     const app=scenario({event:{...e},clock,adapter:simulation?simulation.connect(e.id,()=>{if(runtimes.has(e.id))pending.add(events.get(e.id))}):adapter,network:simulation?equipment({simulate:true,ap:e.ap}):network,defer:true,contacts:{record:(...args)=>record(events.get(e.id),...args)}})
     if(e.state==='Entradas suspensas')app.control('pause')
     runtimes.set(e.id,{app,links:new Map(),members:new Map(),seq:0,
       query:app.lab.db.prepare('SELECT seq,at,session,challenge,kind,reason FROM event_audit WHERE seq>? ORDER BY seq')})
   }
   return runtimes.get(e.id)
 }
 function collect(e,r){
   for(const a of r.query.all(r.seq)){
     r.seq=a.seq
     const {at,session,reason}=a
     const p=r.members.get(a.challenge)||r.members.get(session)
     if(a.kind!=='withdrawn')note(e,a.kind,{at,session,reason,name:p?.name})
   }
 }
 function sample(e){
   const n=people.filter(p=>p.online&&p.event===e.id).length
   if(e.points.at(-1)?.[1]!==n){e.points.push([clock(),n]);store(e)}
 }
 function flush(){
   if(!pending.size)return
   transaction(()=>{
     for(const c of changedContacts)put('contacts',c)
     changedContacts.clear()
     for(const e of pending){
       const r=runtimes.get(e.id),{app}=r
       if(!active(e))app.control('close')
       else{
         if(app.net.mikrotik)for(const d of app.devices.values())app.net.mikrotik.reconcile(app.id,d)
         app.net.drain()
       }
       const {lab}=app
       for(const d of app.devices.values()){
         const p=d.person
         if(!p)continue
         const connected=d.session&&active(e)&&(app.net.connected?app.net.connected(app.id,d):
           lab.router.active(d.session)&&lab.session(d.session).state==='authorized')
         if(connected&&!d.connected){
           lab.observe(d.session,d.ticket,true);d.connected=true
           Object.assign(p,{online:true,status:'Conectado',entry:p.entry??clock(),last:clock(),dirty:true})
         }else if(p.online&&!connected&&(active(e)||!lab.router.active(d.session))){
           if(d.connected){
             if(app.net.mikrotik?.current(app.id,d)??true)lab.observe(d.session,d.ticket,false)
             d.connected=false
           }
           Object.assign(p,{online:false,status:'Desconectado',last:clock(),dirty:true})
         }else if(d.session&&!p.online&&p.status==='Autorizado'&&['denied','revoked','expired'].includes(lab.session(d.session).state)){
           Object.assign(p,{status:active(e)?'Falha':'Expirado',failed:active(e),last:clock(),dirty:true})
         }else if(p.status==='Pendente'&&(!active(e)||clock()>=d.expires)){
           lab.zap.inbox.delete(d.challenge)
           Object.assign(p,{status:'Expirado',dirty:true})
         }else if(p.status==='Pendente'&&['invalid','FAILED','REVIEW'].includes(d.delivery)){
           Object.assign(p,{status:'Falha',failed:true,last:clock(),dirty:true})
         }
         if(p.dirty){delete p.dirty;put('people',p)}
       }
       collect(e,r);sample(e)
       const retry=lab.db.prepare("SELECT min(due) due FROM event_jobs WHERE state IN ('ready','leased')").get().due
       r.retry=retry??Infinity
       if(!active(e)&&retry==null){lab.db.close();runtimes.delete(e.id)}
     }
     pending.clear()
   })
 }
 function sync(e){
   const r=runtimes.get(e.id)
   if(r){
     if(!active(e))pending.add(e)
     else{
       r.app.control(e.state==='Ativo'?'resume':'pause')
       Object.assign(r.app.config,e)
     }
   }
   store(e)
 }
 function tick(){
   const before=new Map([...events].map(([k,e])=>[k,e.state]))
   model.tick()
   for(const e of events.values()){
     if(before.get(e.id)!==e.state){
       sync(e);note(e,e.state==='Ativo'?'started':'ended')
     }
     const r=runtimes.get(e.id)
     if(r?.retry<=clock())pending.add(e)
     if(!r||pending.has(e))continue
     const {app}=r
     for(const d of app.devices.values()){
       const state=d.person?.status
       const tracking=d.session&&(d.connected||state==='Desconectado'&&app.lab.router.active(d.session))
       const invalid=tracking&&(app.lab.router.conflict({router:e.router,mac:d.mac})||
         app.net.mikrotik&&!app.net.mikrotik.current(app.id,d))
       if(invalid||state==='Autorizado'||state==='Pendente'&&d.expires<=clock()){
         pending.add(e)
         break
       }
     }
   }
   flush()
 }
 function admin({action,id,data},books,fail=false){
   tick()
   if(action==='read')return model.find(id)
   if(action==='contacts')return directory(data)
   if(action==='withdraw'){transaction(()=>withdraw(id));return {}}
   if(simulation&&action==='equipment'){
     const e=events.get(id)
     if(!e||!active(e))throw Error('Inicie o evento.')
     runtime(e).app.net.simulate(data.mode)
     note(e,'simulation',{reason:data.mode})
     pending.add(e)
     flush()
     return {}
   }
   if(simulation&&action==='stats')return simulation.stats(id)
   if(simulation&&action==='release'){runtimes.get(id)?.app.transport.release();return {}}
   if(action==='transport'){
     const e=events.get(id)
     if(!active(e))throw Error('Inicie o evento.')
     runtime(e).app.transport.set(data.mode);note(e,'simulation');return {}
   }
   if(!['save','draft','copy','pause','resume','end','start','cancel'].includes(action))throw Error('Operação indisponível.')
   if(['save','draft'].includes(action)){
     for(const key of ['name','client','place','phone','network','router','ap','zone','type','welcome','terms','message','notes','consent']){
       if(data[key]!=null&&(typeof data[key]!=='string'||data[key].length>2000))throw Error('Campo inválido.')
     }
     inspect(data)
     if(books){
       // Valida numa cópia e publica no processo somente após o COMMIT do SQLite.
       const staged=demo(clock,[...events.values()].map(x=>x.id===id?structuredClone(x):x),{synthetic:false})
       const key=staged.command({action,id,data}),e=staged.find(key)
       e.publicId??=randomUUID()
       const change={id:randomUUID(),event:key,at:clock(),router:e.router,kind:'saved'}
       transaction(()=>{
         put('events',e)
         put('audit',change)
         books.save(data.shared.next,e,data.shared.placeholder)
         if(fail)throw Error('Falha simulada. Cadastro e valores preservados.')
       })
       model=staged
       events.set(key,e);issued.set(e.publicId,e);audit.push(change)
       if(runtimes.has(key))Object.assign(runtimes.get(key).app.config,e)
       return {id:key,books:data.shared.next}
     }
   }
   const key=model.command({action,id,data}),e=model.find(key)
   if(action==='copy')delete e.publicId
   events.set(key,e)
   sync(e)
   note(e,({save:'saved',draft:'saved',copy:'copied',pause:'paused',resume:'resumed',end:'ended',start:'started',cancel:'cancelled'})[action])
   flush()
   return {id:key}
 }
 function snapshot(){
   tick()
   const list=model.snapshot().events
   return {now:clock(),events:list,people:people.map(({contact,...p})=>({...p,contactId:contact})),audit:audit.slice().reverse()}
 }
 function project(e){
   const {name,welcome,message,terms,consent,zone,ends,state,publicId}=e
   const url=m=>'/media/'+publicId+'/'+m.key
   return {name,welcome,message,terms,consent,zone,ends,state,logo:e.logo?url(e.logo):null,slides:e.slides.map(m=>({src:url(m),video:m.src.startsWith('data:video')}))}
 }
 function guest(token,key,body){
   const e=issued.get(token)
   if(!e)throw Error('Indisponível')
   const event=project(e)
   const version=hash(JSON.stringify([e.terms,e.consent]))
   if(!active(e)||clock()>=e.ends)return {event,now:clock(),until:e.ends,status:e.state==='Cancelado'?'cancelled':e.state==='Encerrado'||e.ends&&clock()>=e.ends?'closed':'scheduled'}
   const r=runtime(e),{app}=r
   if(!key||!app.devices.has(key))key=app.open()
   const d=app.devices.get(key)
   const form=d.form
   if(body.action==='send'&&d.challenge)body={action:'state'}
   if(['send','resend'].includes(body.action)&&body.action==='send'&&body.version!==version)return {event,now:clock(),until:e.ends,status:'new',error:'changed',key,version}
   if(d.form&&d.version!==version)body={action:'correct'}
   const result=app.act(key,body)
   if(['send','resend'].includes(body.action)&&!result.error){
     d.version=version
     if(!d.person){
       d.person={id:randomUUID(),event:e.id,name:d.form.name,phone:mask(d.form.phone),online:false,marketing:false,entry:null,status:'Pendente'}
       people.push(d.person)
     }
     Object.assign(d.person,{failed:false,last:clock(),status:'Pendente',dirty:true})
     r.members.set(d.challenge,d.person)
   }
   if(d.person&&!result.error&&body.action==='correct'){
     Object.assign(d.person,{status:'Expirado',last:clock()});put('people',d.person);delete d.person
   }
   if(body.action==='verify'&&form&&d.session){
     Object.assign(d.person,{contact:contacts.get(form.phone).id,session:d.session,status:'Autorizado',marketing:form.marketing,dirty:true})
     r.members.set(d.session,d.person)
   }else if(d.person&&result.error==='wrong'&&!d.tries)Object.assign(d.person,{failed:true,status:'Falha',dirty:true})
   if(!['state','inbox'].includes(body.action))pending.add(e)
   return {...result,event,key,version}
 }
 for(const e of rows){
   if(e.state==='Encerrado'&&wasLive.has(e.id)){store(e);note(e,'ended')}
 }
 tick()
 return {project,admin,snapshot,guest,tick,flush,issued,directory,db,people,audit,events,runtimes}
}




