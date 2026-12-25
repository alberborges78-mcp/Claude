import {ADMIN_STYLES,adminSidebar} from '../../dashboard-page.mjs'

export const eventStyles=ADMIN_STYLES+`
.event-shell{grid-template-columns:230px minmax(0,1fr)}
.event-shell main{margin:0 auto}
.event-shell nav a{border-radius:9px;white-space:nowrap}
.event-shell nav a[aria-current="page"]{background:#18343e;color:var(--cyan)}
.event-nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 20px}
.event-nav a{padding:8px 10px}
.event-shell [role=alert]{color:#ffb1b1}
.event-shell a{color:var(--cyan)}
.event-shell [hidden]{display:none!important}
@media(max-width:1100px){.event-shell{grid-template-columns:180px minmax(0,1fr)}}
@media(max-width:700px){.event-shell aside a{font-size:14px;padding:9px 12px}}
`

export function eventSidebar(){
  return adminSidebar('events').replace('<!--EVENTS_ADMIN_LINK-->',
    '<a class="admin-link" href="/admin/events/" aria-current="page">Modo Evento</a>')
}

export function eventNavigation(current){
  const base='/admin/events/'
  const tabs=[
    ['', 'Controles do evento'],
    ['cadastro/#eventos','Meus eventos'],
    ['convidados/','Cadastro de convidados'],
    ['cadastro/#contratos','Contratos e recibos'],
    ['cadastro/#caixa','Relatório de recebimentos']
  ]
  return '<nav class="event-nav" aria-label="Modo Evento">'+tabs.map(([path,label])=>
    '<a href="'+base+path+'"'+(path===current?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>'
}
