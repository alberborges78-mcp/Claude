import {createLab} from '../event-lab/lab.mjs'
import {normalize} from '../event-lab/auth.mjs'
import {randomUUID} from 'node:crypto'
import {types,zones,actions,mediaRule} from './rules.mjs'

const names=['Ana Costa','Bruno Reis','Clara Alves','Diego Rocha','Elisa Nunes','Felipe Lima','Gabriela Melo','Hugo Lopes','Isabela Brito','João Dias','Karen Paiva','Lucas Freitas','Marina Castro','Nicolas Cruz','Olívia Silva','Paulo Maia']
const titles=['Festival das Águas','Encontro de Tecnologia','Feira do Empreendedor','Casamento de Lia e Caio','Mostra de Cinema','Noite de Formatura','Conexão Norte','Festa de Verão','Jornada Criativa','Fórum de Turismo','Feira do Livro','Festival de Inverno','Encontro Cultural','Semana de Design','Festa das Flores','Sarau na Praça','Palco Aberto','Feira de Artes','Baile de Gala','Circuito Gastronômico']
const clients=['Horizonte Produções','Instituto Arco','Grupo Mangue','Estúdio Sol']
const live=e=>actions.includes(e.state)
const running=e=>live(e)||e.state==='Agendado'
const assert=(ok,message)=>{if(!ok)throw Error(message)}
export function demo(clock=()=>Math.floor(Date.now()/1000),catalog=null,{synthetic=true}={}){
  const base=clock()
  let t=base,serial=0,last=base
  const lab=createLab({enabled:true,now:()=>t}), worker=lab.worker()
  const events=[],people=[],comments=[]
  const find=id=>events.find(e=>e.id===id)
  function note(e,kind){comments.push({event:e.id,at:t,kind,router:e.router})}
  function check(e){
    assert(e.name,'Informe o nome do evento.')
    assert(zones.includes(e.zone)&&types.includes(e.type),'Escolha um tipo e fuso válidos.')
    for(const k of ['starts','ends'])assert(e[k]==null||Number.isSafeInteger(e[k])&&e[k]>0&&e[k]<253402300800,'Data inválida.')
    if(e.starts&&e.ends)assert(e.starts<e.ends,'O encerramento deve ser posterior ao início.')
    if(e.phone){try{normalize(e.phone)}catch{throw Error('Confira o WhatsApp do contratante com DDD.')}}
    assert(Array.isArray(e.slides)&&e.slides.length<=3,'Use até três mídias.')
    for(const file of [...e.slides,...e.logo?[e.logo]:[]]){
      const m=/^data:(image\/(?:jpeg|webp|png)|video\/mp4);base64,([a-zA-Z0-9+/=]+)$/.exec(file.src)
      assert(m,'Mídia inválida.')
      mediaRule(m[1],Buffer.byteLength(m[2],'base64'),file.width,file.height,file.duration,file===e.logo)
    }
    if(e.state==='Rascunho')return
    assert(e.client&&e.phone&&e.place&&e.network&&e.router&&e.ap&&e.starts&&e.ends&&e.terms&&e.consent&&e.welcome,'Preencha todos os campos obrigatórios.')
    assert(e.ends>t,'O encerramento precisa estar no futuro.')
    const conflict=events.find(x=>x.id!==e.id&&running(x)&&x.network.toLowerCase()===e.network.toLowerCase()&&x.starts<e.ends&&x.ends>e.starts)
    assert(!conflict,'Conflito de horário na mesma rede com '+conflict?.name+'.')
  }
  function activate(e){
    lab.schedule(e)
    e.state='Ativo'
    note(e,'started')
  }
  function drain(){
    for(let tokens=worker.claim();tokens.length;tokens=worker.claim())for(const token of tokens)worker.execute(token)
  }
  function sample(e){
    const n=people.filter(p=>p.event===e.id&&p.online).length
    if(e.points.at(-1)?.[1]!==n)e.points.push([t,n])
  }
  function close(e){
    if(t<e.ends)e.ends=t
    lab.sweep(e.id)
    drain()
    for(const p of people.filter(p=>p.event===e.id&&p.online)){
      if(!lab.router.active(p.session)){
        lab.observe(p.session,p.ticket,false)
        p.online=false
        p.last=t
      }
    }
    e.state='Encerrado'
    sample(e)
    note(e,'ended')
  }
  function invite(e,mode='ok'){
    if(e.state!=='Ativo'||t>=e.ends)return
    const n=++serial,hex=v=>v.toString(16).padStart(2,'0').toUpperCase()
    const ticket=lab.router.observe(e.router,e.network,'02:00:00:'+ [n>>16,n>>8&255,n&255].map(hex).join(':'),'10.0.'+(n>>8)+'.'+(n%256))
    const name=names[(n-1)%names.length]+' '+['Luz','Paz','Neves','Prado','Sá','Vale'][Math.floor((n-1)/names.length)%6]
    const phone=String(91990000000+n),marketing=n%3!==0
    const {challenge}=lab.request(e.id,ticket,{name,phone,marketing,terms:true})
    if(!challenge)return
    const p={ticket,name,event:e.id,challenge,phone:'(91) 9••••-'+phone.slice(-4),entry:null,last:t,online:false,marketing:false}
    people.push(p)
    if(mode==='pending')return
    const code=lab.zap.inbox.get(challenge)
    lab.zap.inbox.delete(challenge)
    const r=lab.confirm(e.id,ticket,challenge,mode==='fail'?'':code)
    if(!r.session){p.failed=true;return}
    Object.assign(p,{session:r.session,marketing})
    drain()
    if(mode!=='wait'){
      lab.observe(r.session,ticket,true)
      Object.assign(p,{online:true,entry:t})
    }
    sample(e)
  }
  function disconnect(e){
    const p=people.find(p=>p.online&&p.event===e.id)
    if(!p)return
    lab.observe(p.session,p.ticket,false)
    p.last=t;p.online=false
    sample(e)
  }
  if(catalog){
    const seen=new Set()
    for(const e of catalog){
      assert(/^[a-f0-9-]{36}$/.test(e.id)&&!seen.has(e.id)&&zones.includes(e.zone)&&Array.isArray(e.points),'Catálogo de recuperação inválido.')
      seen.add(e.id)
      if(live(e)){
        if(e.ends<=base)e.state='Encerrado'
        else lab.schedule(e)
      }
      events.push(e)
    }
  }else for(let i=titles.length-1;i>=0;i--){
    const starts=base+(i===0?-8400:i<5?i*86400:-i*86400)
    const e={id:randomUUID(),name:titles[i],client:clients[i%4],phone:'(91) 99000-0000',place:'Estação das Docas · Belém',type:types[(5+i)%8],notes:'',
      starts,ends:starts+18000,zone:zones[0],auto:true,network:'FlashWiFi Eventos',router:'Hotspot Norte',ap:'Pavilhão 01',
      welcome:'Bem-vindo ao '+titles[i],message:'Conecte-se ao Wi-Fi do evento.',terms:'Aceito os termos de uso da rede.',consent:'Quero receber ofertas e novidades.',
      slides:[],points:[],state:i===4?'Rascunho':i===3?'Cancelado':'Agendado'}
    events.unshift(e)
    if(i>0&&i<5)continue
    t=starts
    activate(e)
    sample(e)
    const count=i?6+i%5:64
    for(let j=1;j<=count;j++){
      t=starts+j*(i?1200:130)
      invite(e,j===count&&!i?'pending':j%17===0?'fail':j%19===0?'wait':'ok')
      if(j%13===0){disconnect(e);disconnect(e);disconnect(e);disconnect(e)}
    }
    if(i){t=e.ends;close(e)}
  }
  t=base
  function tick(){
    t=clock()
    for(const e of events){
      if(e.state==='Agendado'&&e.ends<=t){e.state='Encerrado';note(e,'ended')}
      if(e.state==='Agendado'&&e.auto&&e.starts<=t)activate(e)
      if(live(e)&&e.ends<=t)close(e)
      if(synthetic&&e.id===events.find(x=>x.name===titles[0])?.id&&live(e)&&t-last>=15){
        last=t
        if(e.state==='Ativo'&&e.points.length<230){
          if(serial%5===0)disconnect(e)
          invite(e,serial%11===0?'fail':'ok')
        }
      }
    }
  }
  function command({action,id,data}){
    tick()
    const old=find(id)
    assert(!id||old,'Evento inexistente.')
    if(['draft','save'].includes(action)){
      assert(!old||running(old)||old.state==='Rascunho','Evento bloqueado.')
      const e={id:old?.id||randomUUID(),points:old?.points||[],state:old&&live(old)?old.state:action==='draft'?'Rascunho':'Agendado'}
      for(const key of ['name','client','place','phone','network','router','ap','zone','type','welcome','terms','message','notes','consent'])
        e[key]=String(data[key]??'').trim()
      Object.assign(e,{starts:data.starts,ends:data.ends,auto:data.auto===true,slides:data.slides||[],logo:data.logo})
      if(old&&live(old))for(const k of ['starts','ends','network','router','ap','zone','auto'])e[k]=old[k]
      check(e)
      if(old)Object.assign(old,e)
      else events.unshift(e)
      note(e,'saved')
      tick()
      return e.id
    }
    assert(old,'Selecione um evento.')
    if(action==='copy'){
      const e={...old,id:randomUUID(),name:old.name+' (cópia)',state:'Rascunho',points:[],starts:null,ends:null}
      events.unshift(e);note(e,'copied');return e.id
    }
    if(action==='start'&&old.state==='Agendado'){
      const candidate={...old,starts:t}
      check(candidate)
      old.starts=t
      activate(old)
    }else if(action==='pause'&&old.state==='Ativo'){old.state='Entradas suspensas';note(old,'paused')}
    else if(action==='resume'&&old.state==='Entradas suspensas'){old.state='Ativo';note(old,'resumed')}
    else if(action==='cancel'&&old.state==='Agendado'){old.state='Cancelado';note(old,'cancelled')}
    else if(action==='end'&&live(old))close(old)
    else throw Error('Ação indisponível para esta situação.')
    return id
  }
  function snapshot(){
    tick()
    const audit=lab.db.prepare('SELECT at,event,session,challenge,kind,reason,router FROM event_audit ORDER BY seq').all()
    const byCode=new Map(people.map(p=>[p.challenge,p.name]))
    return {now:t,events:events.map(({slides,logo,...e})=>({...e,media:slides.length})),
      people:people.map(({ticket,challenge,...p})=>({...p,status:p.online?'Conectado':p.entry?'Desconectado':p.session?'Autorizado':p.failed?'Falha':t-p.last>=180||!live(find(p.event))?'Expirado':'Pendente'})),
      audit:[...comments,...audit].sort((a,b)=>b.at-a.at).map(({challenge,...a})=>({...a,name:byCode.get(challenge)}))}
  }
  return {command,snapshot,tick,find,invite,lab}
}
