import {normalize} from '../../event-lab/auth.mjs'
import {randomUUID} from 'node:crypto'

const cell=value=>'"'+String(value).replace(/^[\s\uFEFF]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"'
const purpose='Novidades e ofertas pelo WhatsApp'
export function directory(){
  const contacts=new Map()
  function choice(row,status,at){
    row.history.unshift({status,at,purpose,version:'v1'})
    row.status=status==='Recusado'&&row.status==='Retirado'?'Retirado':status
  }
  function record({phone,name,marketing},event,at,participant,lab){
    const key=normalize(phone)
    const row=contacts.get(key)??{id:randomUUID(),events:new Set(),history:[],links:new Map()}
    row.name=name
    row.events.add(event)
    if(participant)row.links.set(participant,lab)
    choice(row,marketing===true?'Autorizado':'Recusado',at)
    contacts.set(key,row)
  }
  function withdraw(id,at){
    const row=[...contacts.values()].find(r=>r.id===id)
    if(row?.status!=='Autorizado')return
    for(const [p,lab] of row.links)lab.withdraw(p)
    choice(row,'Retirado',at)
  }
  function query({q='',event='',status='',action}={}){
    const events=new Set(),rows=[],csv=[['Nome','WhatsApp','Eventos','Data UTC','Versão','Finalidade']]
    for(const [phone,r] of contacts){
      const {id,name,history}=r
      for(const e of r.events)events.add(e)
      if(event&&!r.events.has(event)||status&&r.status!==status)continue
      if(q&&!name.toLowerCase().includes(q.trim().toLowerCase())&&
        (!/^[\d ()+.-]+$/.test(q)||!phone.includes(q.replace(/\D/g,''))))continue
      rows.push({id,name,history,status:r.status,events:[...r.events],masked:'(91) •••••-'+phone.slice(-4)})
      if(r.status==='Autorizado')csv.push([name,phone,[...r.events].join(', '),new Date(history[0].at*1000).toISOString(),'v1',purpose])
    }
    if(action==='csv')return {csv:'\uFEFF'+csv.map(line=>line.map(cell).join(';')).join('\r\n')}
    return {rows:rows.reverse(),events:[...events]}
  }
  function seed(now){
    for(let i=0;i<36;i++)record({name:i?'Visitante Demo '+i:'=Exemplo',phone:String(91990008000+i),marketing:i%4!==3},
      i%2?'Feira do Sol':'Mostra do Rio',now-90000+i)
    record({name:'Visitante Demo 2',phone:'(91) 99000-8002',marketing:true},'Feira do Sol',now-500)
  }
  return {record,withdraw,query,seed}
}
