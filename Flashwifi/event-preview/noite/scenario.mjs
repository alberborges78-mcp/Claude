import {createLab} from '../../event-lab/lab.mjs'
import {randomUUID} from 'node:crypto'
import {normalize} from '../../event-lab/auth.mjs'

function sample(start) {
  return {name:'Festival das Águas',type:'Show',client:'Horizonte Produções',place:'Belém • PA',
    starts:start-600,ends:start+14400,zone:'America/Belem',router:'SIM-01',network:'Festival Visitantes',
    welcome:'Boas-vindas ao festival',message:'Confirme seu WhatsApp para usar o Wi-Fi gratuito até o fim do evento.',
    terms:'Aceito os termos de uso da rede. O acesso é pessoal e termina com o evento.',
    consent:'Quero receber novidades e ofertas pelo WhatsApp. Posso retirar minha autorização depois.',
    slides:['Orla ao pôr do sol','Palco das Águas','Noite no rio']}
}
export function publicEvent({name,welcome,message,terms,consent,zone,ends,slides}) {
  return {name,welcome,message,terms,consent,zone,ends,slides}
}
export function scenario({clock=()=>Math.floor(Date.now()/1000),contacts,adapter,network,event,defer=false}={}){
  let offset=0,serial=0,paused=false
  const now=()=>clock()+offset
  const lab=createLab({enabled:true,now})
  const config=event??sample(now()),id=lab.schedule(config)
  const devices=new Map(),worker=lab.worker()
  const transport=adapter?.(lab,now)
  const net=network?.(lab,now)
  function open(){
    const key=randomUUID(),n=++serial
    const mac='02:05:00:'+ [n>>16,n>>8&255,n&255].map(v=>v.toString(16).padStart(2,'0').toUpperCase()).join(':')
    const ip='10.5.'+((n/250)|0)+'.'+(1+n%250)
    const ticket=net?net.issue(id,mac,ip):lab.router.observe(config.router,config.network,mac,ip)
    devices.set(key,{ticket,mac,ip})
    return key
  }
  const phase=()=>lab.phase(lab.event(id))
  function drain(){
    if(net)return net.drain()
    for(let jobs=worker.claim(20);jobs.length;jobs=worker.claim(20))for(const job of jobs)worker.execute(job)
  }
  function tick(){
    if(phase()==='closed'){
      lab.sweep()
      drain()
      for(const d of devices.values())if(d.connected&&!lab.router.active(d.session)){
        if(net?.mikrotik?.current(id,d)??true)lab.observe(d.session,d.ticket,false)
        d.connected=false
      }
    }
  }
  function state(key){
    tick()
    const d=devices.get(key)
    const until=lab.event(id).closed??config.ends
    const active=d?.session&&lab.router.active(d.session)
    const denied=d?.session&&net?.mikrotik&&['denied','revoked'].includes(lab.session(d.session).state)
    const status=phase()==='closed'?'closed':denied?'denied':active&&d.connected?'online':paused?'paused':
      d?.session?'waiting':d?.challenge?'challenge':'new'
    return {event:publicEvent(config),status,now:now(),until,expires:d?.expires,retry:d?.retry,attempts:d?.tries,...(d?.delivery?{delivery:d.delivery}:{})}
  }
  function act(key,body){
    const d=devices.get(key)
    const fail=error=>({...state(key),error})
    if(!d)return fail('device')
    const {action}=body
    if(action==='state')return state(key)
    if(phase()!=='active'||paused||d.session)return fail('inactive')
    if(net&&action!=='inbox'&&!net.refresh(id,d))return fail('context')
    if(d.delivery&&d.delivery!=='SENT'&&['inbox','verify'].includes(action)){
      return fail(d.delivery==='invalid'?'invalid':'waiting')
    }
    if(action==='correct'){
      transport?.cancel?.(d)
      delete d.delivery
      lab.db.prepare("UPDATE event_challenges SET status='invalid' WHERE id=? AND status='SENT'").run(d.challenge??null)
      lab.zap.inbox.delete(d.challenge)
      delete d.challenge
      delete d.form
      return state(key)
    }
    if(action==='send'||action==='resend'){
      let form=d.form
      if(action==='send'){
        try{
          const phone=normalize(body.phone)
          if(!/^559199000\d{4}$/.test(phone))return fail('fixture')
          if(typeof body.name!=='string'||body.name.length>80)return fail('registration')
          form={name:body.name.trim(),phone,terms:body.terms,marketing:body.marketing===true}
        }catch{return fail('fixture')}
      }
      if(!form)return fail('device')
      const {terms,consent}=config
      const result=transport?.request?transport.request(d,form,()=>!paused&&phase()==='active'&&devices.get(key)===d&&
        config.terms===terms&&config.consent===consent&&net.refresh(id,d)):lab.request(id,d.ticket,form)
      if(result.error)return fail(result.error)
      lab.zap.inbox.delete(d.challenge)
      Object.assign(d,{form,delivery:undefined,...result,retry:now()+60,tries:5})
    }else if(action==='inbox'){
      if(!d.challenge||d.expires<=now()||!d.tries)return fail('invalid')
      const code=transport?transport.open(d.challenge):lab.zap.inbox.get(d.challenge)
      return code?{...state(key),code}:fail('waiting')
    }else if(action==='verify'){
      if(!d.challenge||!d.tries||now()>=d.expires)return fail('invalid')
      const result=lab.confirm(id,d.ticket,d.challenge,body.code)
      if(result.error){
        if(result.error==='wrong'&&!--d.tries)lab.zap.inbox.delete(d.challenge)
        return fail(result.error)
      }
      d.session=result.session
      lab.zap.inbox.delete(d.challenge)
      contacts?.record(d.form,config.name,now(),result.participant,lab)
      delete d.form
      if(defer)return state(key)
      drain()
      if(lab.router.active(d.session)){
        lab.observe(d.session,d.ticket,true)
        d.connected=true
      }
    }else return fail('action')
    return state(key)
  }
  function control(action){
    if(action==='pause'||action==='close')transport?.suspend?.(action)
    if(action==='pause'){
      paused=true
      const invalidate=lab.db.prepare("UPDATE event_challenges SET status='invalid' WHERE id=? AND status='SENT'")
      for(const d of devices.values()){
        if(!d.challenge||d.session)continue
        if(invalidate.run(d.challenge).changes){
          lab.zap.inbox.delete(d.challenge)
          d.delivery='invalid'
        }
      }
    }else if(action==='resume')paused=false
    else if(action==='close')lab.sweep(id)
    else if(action==='minute')offset+=60
    else if(action==='expire')offset+=180
    else if(action==='deadline')offset+=Math.max(0,config.ends-now())
    else throw Error('Ação indisponível')
    tick()
  }
  return {state,act,control,open,devices,lab,id,config,now,tick,transport,net,paused:()=>paused}
}

