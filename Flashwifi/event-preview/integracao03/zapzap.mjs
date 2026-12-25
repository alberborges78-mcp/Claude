// Preparação de laboratório. Sem cliente HTTP, configuração externa ou credenciais.
import {normalize} from '../../event-lab/auth.mjs'
import {createHash} from 'node:crypto'
const result=(status,messageId=null)=>({status,messageId})
export function classify(http,data){
 const item=data&&typeof data==='object'?data:{}
 if(!Number.isInteger(http)||http<200||http>=600)return result('REVIEW')
 if(http>=300)return result(http===408||http>=500?'REVIEW':'FAILED')
 if(typeof item.messageid==='string'&&item.messageid.trim()&&item.fromMe===true&&item.wasSentByApi===true&&['sent','delivered','read'].includes(String(item.status).toLowerCase()))return result('SENT',item.messageid)
 const id=typeof item.messageId==='string'&&item.messageId.trim()?item.messageId:null
 return result(id&&item.status==='sent'?'SENT':'REVIEW',id)
}
async function limited(fn,ms){
 let timer
 const controller=new AbortController()
 try{
   return await Promise.race([Promise.resolve().then(()=>fn(controller.signal)),new Promise((_,no)=>{
     timer=setTimeout(()=>{controller.abort();no(Error('timeout'))},ms)
   })])
 }finally{clearTimeout(timer)}
}
// Entradas em andamento nunca são expulsas. Em saturação, recusar sem disparar.
function bounded(now,capacity){
 const map=new Map()
 return {size:()=>map.size,once(key,fn){
   const at=now()
   for(const [k,v] of map)if(v.until<=at)map.delete(k)
   if(map.has(key))return map.get(key).promise
   if(map.size>=capacity)return null
   const item={until:Infinity}
   map.set(key,item)
   item.promise=Promise.resolve(fn()).finally(()=>{item.until=now()+600})
   return item.promise
 }}
}
export function zapzap({enabled=false,transport,instance='laboratorio',preflight=10000,timeout=35000,capacity=2048,clock=()=>Date.now()/1000}={}){
 const receipts=bounded(clock,capacity)
 async function dispatch(number,code){
   let started=false
   try{
     const state=await limited(signal=>transport({method:'GET',path:'/instances/'+instance,signal}),preflight)
     if(!(state.http>=200&&state.http<300&&state.data?.id===instance&&state.data.status==='CONNECTED'))return result('FAILED')
     started=true
     const res=await limited(signal=>transport({method:'POST',path:'/'+instance+'/send/text',signal,
       body:{number,text:'FlashWiFi · Código de acesso ao evento '+code+'. Válido por até 3 minutos.',digitando:false}}),timeout)
     return classify(res.http,res.data)
   }catch{return result(started?'REVIEW':'FAILED')}
 }
 return {size:receipts.size,send({purpose,number,code,id}){
   if(!enabled||!transport||purpose!=='authentication'||!id||!/^\d{6}$/.test(code))return Promise.resolve(result('FAILED'))
   try{number=normalize(number)}catch{return Promise.resolve(result('FAILED'))}
   if(!/^559199000\d{4}$/.test(number))return Promise.resolve(result('FAILED'))
   return receipts.once(id,()=>dispatch(number,code))??Promise.resolve(result('FAILED'))
 }}
}

// Interface por evento. O contexto de cada reserva pertence exclusivamente àquela operação.
export function asyncAuthentication(lab,provider,now,capacity=2048){
 const requests=bounded(now,capacity),db=lab.db
 const find=db.prepare('SELECT *,rowid AS position FROM event_challenges WHERE id=?')
 function begin(event,ticket,form,{current=()=>true,deliver=()=>{}}={}){
   let message
   const reserved=lab.request(event,ticket,form,x=>{message=x})
   if(!message)return reserved
   const {id}=message
   async function finish(){
     let status='REVIEW'
     try{status=(await provider.send(message)).status}catch{}
     if(!db.isOpen)return {error:'invalid'}
     const row=find.get(id),e=lab.event(event)
     if(!row||row.status!=='REVIEW')return {error:'invalid'}
     const newer=db.prepare('SELECT 1 FROM event_challenges WHERE participant=? AND rowid>?').get(row.participant,row.position)
     const valid=lab.phase(e)==='active'&&row.expires>now()&&!newer&&row.attempts===0&&
       lab.router.matches(e,row)&&!lab.router.conflict({...row,router:e.router})&&current(id)
     const final=!valid?'invalid':['SENT','FAILED','REVIEW'].includes(status)?status:'REVIEW'
     const updated=db.prepare("UPDATE event_challenges SET status=? WHERE id=? AND status='REVIEW' AND attempts=0").run(final,id)
     if(!updated.changes)return {error:'invalid'}
     db.prepare('INSERT INTO event_audit VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?)').run(now(),event,row.participant,id,null,final==='SENT'?'sent':'failure',final==='SENT'?null:final,e.router,e.network,row.mac,row.ip)
     if(final!=='SENT')return {error:final}
     deliver(id,message.code)
     return {challenge:id,expires:row.expires}
   }
   return {...reserved,done:finish()}
 }
 return {begin,size:requests.size,request(event,ticket,form,operation){
   if(!operation)return Promise.resolve({error:'operation'})
   const key=createHash('sha256').update(JSON.stringify([event,ticket,operation])).digest('hex')
   return requests.once(key,()=>{
     const r=begin(event,ticket,form)
     return r.done??r
   })??Promise.resolve({error:'limit'})
 }}
}
