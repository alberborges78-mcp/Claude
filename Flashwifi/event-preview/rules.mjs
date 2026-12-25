export const zones=['America/Belem','America/Sao_Paulo','America/Manaus','America/Rio_Branco','America/Noronha','UTC']
export const types=['Aniversário','Casamento','Formatura','Evento corporativo','Feira','Show','Confraternização','Outro']
export const states=['Rascunho','Agendado','Ativo','Entradas suspensas','Encerrado','Cancelado']
export function formatted(t,zone=zones[0]){
  if(!Number.isFinite(t)) return '—'
  return new Date(t*1000).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short',hour12:false,timeZone:zone}).replace(',','')
}
export function instant(date,time,zone){
  if(!date||!time)return null
  const local=Date.parse(date+'T'+time+':00Z')/1000
  if(!Number.isFinite(local)||!zones.includes(zone))throw Error('Data ou fuso inválido.')
  const offset=new Intl.DateTimeFormat('en',{timeZone:zone,timeZoneName:'longOffset'}).formatToParts(local*1000).find(p=>p.type==='timeZoneName').value
  const t=local-Number(offset.slice(3,6))*3600
  if(formatted(t,zone)!==date.split('-').reverse().join('/')+' '+time)throw Error('Confira a data e o horário.')
  return t
}
export const iso=t=>t.slice(0,10).split('/').reverse().join('-')
export const actions=['Ativo','Entradas suspensas']
export function mediaRule(type,size,width,height,duration,logo=false){
  const video=type==='video/mp4'
  if(!['image/jpeg','image/png','image/webp',...logo?[]:['video/mp4']].includes(type))throw Error('Formato não aceito.')
  if(size>(video?500000:150000))throw Error('Arquivo acima do limite de '+(video?500:150)+' KB.')
  if(video&&(!(duration>0)||duration>10))throw Error('O vídeo deve ter até 10 segundos.')
  if(!logo&&!video&&(width!==960||height!==320))throw Error('A imagem deve medir 960 × 320 pixels.')
}
