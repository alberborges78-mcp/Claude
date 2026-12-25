import {br,cents,checkValue,pdfFilename,reais,simpleMethods,today,words} from '../contracts/core.mjs'
import {encodePDF} from '../contracts/pdf.mjs'
import {eventNavigation,eventSidebar,eventStyles} from './admin-layout.mjs'
import {contractPages} from './contrato-revisado.mjs'
import {readPortal,savePortal,validatePortal,logoOrigin} from './portal-settings.mjs'
import {eventMediaApi} from './media-api.mjs'

export const adminEventsPath='/admin/events/cadastro/'
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const json=(body,status=200)=>Response.json(body,{status,headers})
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const media=eventMediaApi()
const dateTime=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)&&
  Number.isFinite(Date.parse(value+'Z'))&&new Date(value+'Z').toISOString().slice(0,16)===value

function field(input){
  if(typeof input!=='string'||!input.trim()||input.length>160||/[\u0000-\u001f\u007f]/.test(input))throw Error('Confira os dados do evento.')
  return input.trim()
}

async function bodyOf(request){
  if(request.headers.get('Content-Type')!=='application/json'||!request.body)return null
  const reader=request.body.getReader()
  const decoder=new TextDecoder()
  let text='',size=0
  try{
    for(;;){
      const {value,done}=await reader.read()
      if(done)return JSON.parse(text+decoder.decode())
      size+=value.length
      if(size>16384){await reader.cancel();return null}
      text+=decoder.decode(value,{stream:true})
    }
  }catch{return null}
  finally{reader.releaseLock()}
}

function contractDetails(body,event){
  if(!dateTime(body?.setup)||!dateTime(body.remove)||body.setup>event.starts||body.remove<event.ends){
    throw Error('Confira a ordem de montagem, operaÃ§Ã£o e desmontagem.')
  }
  const details=Object.fromEntries(['provider','providerDoc','providerAddress','providerRep','clientDoc','clientAddress']
    .map(key=>[key,field(body[key])]))
  details.clientRep=body.clientRep?field(body.clientRep):''
  details.setup=body.setup
  details.remove=body.remove
  const lines=typeof body.equipment==='string'?body.equipment.trim().split(/\r?\n/).map(line=>line.trim()).filter(Boolean):[]
  if(!lines.length||lines.length>20)throw Error('Informe atÃ© 20 linhas de equipamentos e serviÃ§os.')
  details.equipment=lines.map(field).join('\n')
  if(!event.total)return details
  if(body.due&&(!/^\d{4}-\d{2}-\d{2}$/.test(body.due)||!dateTime(body.due+'T00:00'))){
    throw Error('Confira a data de vencimento.')
  }
  details.due=body.due||''
  details.paymentTerms=body.paymentTerms?field(body.paymentTerms):''
  return details
}

function pdfResponse(event,pages,receipt){
  const filename=pdfFilename({kind:receipt?'Recibo':'Contrato'},{name:event.name,client:{name:event.client}})
  const ascii=filename.normalize('NFD').replace(/[^ -~]/g,'')
  const encoded=encodeURIComponent(filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))
  return new Response(encodePDF(pages,[]),{headers:{
    ...headers,'Content-Type':'application/pdf',
    'Content-Disposition':`attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`
  }})
}

function originalPdf(event,doc,receipt){
  const title=receipt?'RECIBO DE PAGAMENTO':'CONTRATO DE PRESTAÃ‡ÃƒO DE SERVIÃ‡O'
  const date=receipt?doc.received:doc.issued
  const lines=[
    'EmissÃ£o em '+br(date)+' â€¢ HOMOLOGAÃ‡ÃƒO',
    'Evento: '+event.name,
    'Contratante: '+event.client,
    'Prestadora: SEVEN SERVIÃ‡OS TECNOLOGIA Â· Flash WiFi',
    'Local da prestaÃ§Ã£o: '+event.place,
    'InÃ­cio: '+br(event.starts)+' â€¢ Fim: '+br(event.ends)+' (horÃ¡rio de BelÃ©m)',
    ...(receipt?[
      'Recebido de '+event.client+': '+reais(doc.amount)+' ('+words(doc.amount)+').',
      'Forma de pagamento: '+doc.method,
      'Saldo apÃ³s este recebimento: '+reais(doc.balance),
      'Documento de homologaÃ§Ã£o. NÃ£o substitui documento fiscal.'
    ]:[
      'Objeto: prestaÃ§Ã£o do serviÃ§o de conectividade Wi-Fi para o evento, no local e perÃ­odo indicados.',
      event.total?'Valor contratado: '+reais(event.total)+'. Forma de pagamento: '+event.method+'.':'Cortesia â€¢ sem cobranÃ§a.',
      'Minuta de homologaÃ§Ã£o para revisÃ£o das partes.',
      'Contratante ________________________________________'
    ]),
    'Prestadora _________________________________________'
  ]
  const ops=[
    {text:'FLASH WIFI',x:44,y:48,size:15,bold:true,accent:true},
    {line:true,x:44,y:65},
    {text:title,x:44,y:94,size:15,bold:true}
  ]
  let y=124
  for(const line of lines){
    const wrapped=line.match(/.{1,68}(?:\s|$)|.{1,68}/gu)||[]
    for(const text of wrapped){
      ops.push({text:text.trim(),x:44,y,size:10})
      y+=15
    }
    y+=10
  }
  return pdfResponse(event,[ops],receipt)
}

export function eventAdministration({template}){
  return async function handle(request,env){
    const db=env.EVENT_DB||env
    const mediaEnv=env.EVENT_DB?env:{EVENT_DB:db,EVENT_MEDIA:env.EVENT_MEDIA}
    const url=new URL(request.url)
    const path=url.pathname.slice(adminEventsPath.length)
    const get=request.method==='GET'
    if(get&&path===''){
      const nonce=crypto.randomUUID()
      return new Response(template.replaceAll('ADMIN_EVENT_NONCE',nonce)
        .replace('/* ADMIN_EVENT_STYLE */',()=>eventStyles)
        .replace('<!-- ADMIN_SIDEBAR -->',()=>eventSidebar())
        .replace('<!-- EVENT_NAVIGATION -->',()=>eventNavigation('cadastro/#eventos'))
        .replaceAll('<!-- PAYMENT_OPTIONS -->',()=>simpleMethods.map(method=>'<option>'+method+'</option>').join('')),{
        headers:{...headers,'Content-Type':'text/html; charset=utf-8',
          'Content-Security-Policy':`default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'self'; img-src 'self' ${logoOrigin}; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'`}
      })
    }
    if(!get&&(request.method!=='POST'||request.headers.get('Origin')!==url.origin||request.headers.get('Sec-Fetch-Site')!=='same-origin')){
      return json({error:'Origem invÃ¡lida.'},403)
    }
    if(!db)return json({error:'Banco de eventos indisponÃ­vel.'},503)
    const byId=id=>db.prepare('SELECT * FROM event_admin_records WHERE id=?').bind(id).first()
    try{
      if(get&&path==='dados'){
        const [events,receipts]=await db.batch([
          db.prepare(`SELECT e.*, c.issued AS legacyIssued, v.issued, COALESCE(SUM(r.amount),0) received
            FROM event_admin_records e LEFT JOIN event_admin_contracts c ON c.event=e.id
            LEFT JOIN event_admin_revised_contracts v ON v.event=e.id
            LEFT JOIN event_admin_receipts r ON r.event=e.id GROUP BY e.id ORDER BY e.starts DESC,e.id`),
          db.prepare('SELECT * FROM event_admin_receipts ORDER BY received DESC,rowid DESC')
        ])
        return json({events:events.results,receipts:receipts.results})
      }

      if(!get&&path==='dados'){
        const body=await bodyOf(request)
        let values
        try{
          if(!uuid.test(body?.id??'')||typeof body.free!=='boolean'||!dateTime(body.starts)||!dateTime(body.ends)||body.ends<=body.starts){
            throw Error('Confira os dados e informe o fim do serviÃ§o apÃ³s o inÃ­cio.')
          }
          const total=body.free?0:cents(body.price)
          const method=body.free?'':body.method
          checkValue({total,free:body.free,received:0})
          if(!body.free&&!simpleMethods.includes(method))throw Error('Selecione a forma de pagamento.')
          values=[body.id,field(body.name),field(body.client),field(body.place),body.starts,body.ends,method,total]
        }catch(err){return json({error:err.message},400)}
        const inserted=await db.prepare('INSERT INTO event_admin_records VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING').bind(...values).run()
        if(!inserted.meta.changes){
          const previous=await byId(body.id)
          if(!previous||!['id','name','client','place','starts','ends','method','total'].every((key,i)=>previous[key]===values[i])){
            return json({error:'Identificador jÃ¡ usado em outro cadastro. Recarregue a pÃ¡gina.'},409)
          }
        }
        return json({id:body.id},inserted.meta.changes?201:200)
      }

      const [id,operation,receiptId,extra]=path.split('/')
      if(!uuid.test(id))return json({error:'P??gina n??o encontrada.'},404)
      if(operation==='midias')return media.admin(request,mediaEnv,id)
      if(extra!==undefined)return json({error:'P??gina n??o encontrada.'},404)
      const event=await byId(id)
      if(!event)return json({error:'Evento n??o encontrado.'},404)
      if(operation==='portal'&&receiptId===undefined){
        if(get)return json({settings:await readPortal(db,id)})
        let settings
        try{settings=validatePortal(await bodyOf(request))}catch(err){return json({error:err.message},400)}
        return json({settings:await savePortal(db,id,settings)})
      }
      if(operation==='contrato'&&receiptId===undefined){
        if(!get){
          let details
          try{details=JSON.stringify(contractDetails(await bodyOf(request),event))}
          catch(err){return json({error:err.message},400)}
          const result=await db.prepare(`INSERT INTO event_admin_revised_contracts
            (event,issued,details,received)
            SELECT ?,?,?,COALESCE(SUM(amount),0) FROM event_admin_receipts WHERE event=?
            ON CONFLICT DO NOTHING`).bind(id,today(),details,id).run()
          if(result.meta.changes)return json({id},201)
          const previous=await db.prepare('SELECT details FROM event_admin_revised_contracts WHERE event=?').bind(id).first()
          return previous?.details===details?json({id}):json({error:'O contrato jÃ¡ foi emitido com outros dados.'},409)
        }
        if(url.searchParams.get('versao')!=='anterior'){
          const revised=await db.prepare('SELECT * FROM event_admin_revised_contracts WHERE event=?').bind(id).first()
          if(revised)return pdfResponse(event,contractPages(event,revised),false)
        }
        const doc=await db.prepare('SELECT * FROM event_admin_contracts WHERE event=?').bind(id).first()
        return doc?originalPdf(event,doc,false):json({error:'Contrato ainda nÃ£o emitido.'},404)
      }
      if(operation==='recibo'&&get&&uuid.test(receiptId??'')){
        const doc=await db.prepare('SELECT * FROM event_admin_receipts WHERE id=? AND event=?').bind(receiptId,id).first()
        return doc?originalPdf(event,doc,true):json({error:'Recibo nÃ£o encontrado.'},404)
      }
      if(operation==='recibo'&&!get&&receiptId===undefined){
        const body=await bodyOf(request)
        let amount
        try{amount=cents(body?.amount)}catch(err){return json({error:err.message},400)}
        if(!amount||!uuid.test(body?.id??'')||!simpleMethods.includes(body.method)){
          return json({error:'Informe um valor positivo e a forma do recebimento.'},400)
        }
        const receipt=await db.prepare(`INSERT INTO event_admin_receipts
          SELECT ?,?,?,?, ?,remaining-? FROM (
            SELECT ?-COALESCE(SUM(amount),0) remaining FROM event_admin_receipts WHERE event=?
          ) WHERE remaining>=? ON CONFLICT DO NOTHING RETURNING id`)
          .bind(body.id,id,amount,body.method,today(),amount,event.total,id,amount).first()
        if(receipt)return json(receipt,201)
        const previous=await db.prepare('SELECT * FROM event_admin_receipts WHERE id=?').bind(body.id).first()
        if(previous?.event===id&&previous.amount===amount&&previous.method===body.method)return json({id:previous.id})
        return json({error:'Recebimento superior ao saldo ou jÃ¡ registrado com outros dados.'},409)
      }
      return json({error:'PÃ¡gina nÃ£o encontrada.'},404)
    }catch{return json({error:'NÃ£o foi possÃ­vel acessar o banco de eventos. Tente novamente.'},503)}
  }
}

