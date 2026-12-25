import {zapzap,asyncAuthentication} from '../integracao03/zapzap.mjs'
import {randomUUID} from 'node:crypto'

// Somente simulação. Não há URL, cliente externo ou aceitação de transporte do navegador.
export function simulation(){
 const counters=new Map()
 function connect(event,mark){
   const counts={health:0,posts:0,pending:0,sent:0,failed:0,review:0,invalid:0,transactions:0}
   counters.set(event,counts)
   return (lab,now)=>{
     const jobs=new Map(),holds=new Set()
     let mode='normal'
     async function fake({method,path,body,signal}){
       if(lab.db.isTransaction)counts.transactions++
       if(method==='GET'&&path==='/instances/laboratorio'){
         counts.health++
         return {http:200,data:{id:'laboratorio',status:mode==='offline'?'OFFLINE':'CONNECTED'}}
       }
       if(method!=='POST'||path!=='/laboratorio/send/text'||!/^559199000\d{4}$/.test(body.number)||
          body.digitando!==false||!/^FlashWiFi · Código de acesso ao evento \d{6}\./.test(body.text))return {http:400}
       counts.posts++
       const response=mode
       if(response==='fail')return {http:400}
       if(response==='uncertain')return {http:202,data:{}}
       if(response==='delay')await new Promise(ok=>setTimeout(ok,1800))
       if(response==='hold'||response==='timeout')await new Promise((ok,no)=>{
         const done=()=>{holds.delete(done);ok()}
         if(response==='hold')holds.add(done)
         signal.addEventListener('abort',()=>{holds.delete(done);no(Error('prazo'))},{once:true})
       })
       return {http:200,data:{messageId:randomUUID(),status:'sent'}}
     }
     const provider=zapzap({enabled:true,transport:fake,clock:now})
     const bridge=asyncAuthentication(lab,{send(message){
       const first=provider.send(message)
       if(mode==='duplicate')provider.send(message)
       return first
     }},now)
     function release(){for(const done of holds)done()}
     function cancel(d,reason='corrected'){
       const id=d.challenge
       lab.zap.inbox.delete(id)
       if(!jobs.delete(id))return
       counts.pending--;counts.invalid++
       d.delivery='invalid'
       lab.db.prepare("UPDATE event_challenges SET status='invalid' WHERE id=? AND status='REVIEW'").run(id)
       lab.db.prepare(`INSERT INTO event_audit SELECT NULL,?,event,participant,challenge,NULL,'failure',?,router,network,mac,ip
          FROM event_audit WHERE challenge=? AND kind='dispatch_pending'`).run(now(),reason,id)
       mark()
     }
     function request(d,form,valid){
       if(jobs.has(d.challenge)&&d.expires>now())return {error:'waiting'}
       const ticket=d.ticket
       const r=bridge.begin(event,ticket,form,{
         current:id=>jobs.get(id)===d&&d.challenge===id&&d.tries===5&&!d.session&&valid(),
         deliver:(id,code)=>lab.zap.inbox.set(id,code)
       })
       if(r.error)return r
       cancel(d,'superseded')
       const {challenge,expires,done}=r
       counts.pending++
       jobs.set(challenge,d)
       done.then(result=>{
         if(!jobs.delete(challenge))return
         counts.pending--
         d.delivery=result.error||'SENT'
         counts[d.delivery.toLowerCase()]++
         mark()
       })
       return {challenge,expires,delivery:'PENDING'}
     }
     return {request,cancel,release,
       suspend(reason){for(const d of jobs.values())cancel(d,reason);release()},
       open(id){
         const row=lab.db.prepare('SELECT status,attempts,expires FROM event_challenges WHERE id=?').get(id)
         if(row?.status==='SENT'&&row.expires>now()&&row.attempts<5)return lab.zap.inbox.get(id)
         lab.zap.inbox.delete(id)
       },
       set(value){
         if(!['normal','delay','hold','offline','fail','uncertain','timeout','duplicate'].includes(value))throw Error('Cenário inválido')
         mode=value
       }
     }
   }
 }
 return {connect,stats:id=>counters.get(id)||{}}
}
