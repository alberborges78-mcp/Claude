import {createLab} from './lab.mjs'
export function fixture(options) {
  let t=1800000000
  const lab=createLab({enabled:true,now:()=>t,options})
  const config={name:'Festa Teste',client:'Empresa Fictícia',starts:t,ends:t+3600,router:'sim',network:'isolada'}
  const id=lab.schedule(config)
  const all=q=>lab.db.prepare(q).all()
  function guest(i=1,extra={}) {
    const hex=n=>n.toString(16).toUpperCase().padStart(2,'0')
    const mac='02:00:00:00:'+hex(i>>8)+':'+hex(i%256)
    const ticket=lab.router.observe('sim','isolada',mac,'10.0.'+(i>>8)+'.'+(i%256))
    const form={name:'Pessoa Teste',phone:String(91990000000+i),terms:true,...extra}
    const send=()=>lab.request(id,ticket,form)
    const verify=(c,code=lab.zap.inbox.get(c))=>lab.confirm(id,ticket,c,code)
    return {ticket,form,send,verify,key:'sim/'+mac,enter:()=>verify(send().challenge)}
  }
  return {...lab,guest,id,all,config,advance:n=>{t+=n}}
}
