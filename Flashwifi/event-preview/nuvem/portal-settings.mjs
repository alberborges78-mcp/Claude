export const portalDefaults=Object.freeze({
  title:'',brand:'FlashWiFi',welcome:'',theme:'dark',primary:'#103252',accent:'#57e2cb',
  logo:'',button:'Solicitar acesso',privacy:'',contact:'',carouselSeconds:5
})
export const logoOrigin='https://wifi.sevenservicos-ap.com.br'
const limits={title:160,brand:80,welcome:300,button:48,privacy:500,contact:160}
export function validatePortal(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(portalDefaults,k)))throw Error('Configuração inválida.')
  const value={...portalDefaults,...input}
  if(!Number.isInteger(value.carouselSeconds)||value.carouselSeconds<2||value.carouselSeconds>30)throw Error('O intervalo do carrossel deve ser de 2 a 30 segundos.')
  for(const [key,max] of Object.entries(limits)){
    if(typeof value[key]!=='string'||value[key].length>max||/[\u0000-\u001f\u007f]/.test(value[key]))throw Error('Confira '+key+'.')
    value[key]=value[key].trim()
  }
  if(!value.brand||!value.button||!['dark','light'].includes(value.theme))throw Error('Confira marca, botão e tema.')
  for(const key of ['primary','accent'])if(typeof value[key]!=='string'||!/^#[0-9a-f]{6}$/i.test(value[key]))throw Error('Cor inválida.')
  if(typeof value.logo!=='string'||value.logo.length>512)throw Error('Logo inválida.')
  if(value.logo){
    let url
    try{url=new URL(value.logo)}catch{throw Error('URL da logo inválida.')}
    if(url.origin!==logoOrigin||url.username||url.password||url.hash||! /\.(png|webp|jpe?g)$/i.test(url.pathname))throw Error('Use uma imagem PNG, JPG ou WebP hospedada em '+logoOrigin+'.')
    value.logo=url.href
  }
  return value
}
export async function readPortal(db,id){
  try{
    const row=await db.prepare('SELECT settings FROM event_portal_settings WHERE event_id=?').bind(id).first()
    return row?validatePortal(JSON.parse(row.settings)):{...portalDefaults}
  }catch(error){
    // Compatibility with a pre-migration HML database only.
    if(/no such table: event_portal_settings/i.test(String(error)))return {...portalDefaults}
    throw error
  }
}
export async function savePortal(db,id,input){
  const value=validatePortal(input)
  await db.prepare(`INSERT INTO event_portal_settings(event_id,settings,updated_at) VALUES(?,?,?)
    ON CONFLICT(event_id) DO UPDATE SET settings=excluded.settings,updated_at=excluded.updated_at`)
    .bind(id,JSON.stringify(value),new Date().toISOString()).run()
  return value
}
export function accentText(hex){
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4)
  return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722>0.179?'#000000':'#ffffff'
}
