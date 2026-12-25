// Inteiros em centavos. A segunda casa do percentual representa pontos-base.
export const methods=['Pix','Dinheiro','Transferência','Cartão','Boleto','Outro']
export const statusDoc=['Rascunho','Emitido','Aguardando assinatura','Assinado','Cancelado','Encerrado']
export const statusPay=['Pendente','Parcialmente pago','Quitado','Vencido','Cancelado']
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Belem'}).format(new Date())
export const br=d=>d?d.slice(0,10).split('-').reverse().join('/')+(d.length>10?' '+d.slice(11,16):''):'—'
export const reais=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replaceAll('\u00a0',' ')
export const must=(v,msg)=>{if(!v)throw Error(msg)}
export function cents(v){
  const s=String(v||'0').replace(/^R\$\s*/,'').trim()
  must(/^(?:\d+|\d{1,3}(?:\.\d{3})+)(,\d{1,2})?$/.test(s),'Use valores positivos no formato 1.000,00.')
  const [a,b='']=s.replaceAll('.','').split(',')
  const n=Number(a+b.padEnd(2,'0'))
  must(Number.isSafeInteger(n)&&n<=99999999999,'Limite de R$ 999.999.999,99.')
  return n
}
export function taxId(value,company=false){
  const digits=value.replace(/[.\/-]/g,'')
  if(!/^\d+$/.test(digits)||digits.length!==(company?14:11)||/^(.)\1+$/.test(digits))return false
  for(const i of [digits.length-2,digits.length-1]){
    let s=0
    for(let j=0;j<i;j++)s+=Number(digits[j])*(company?(i-j-1)%8+2:i-j+1)
    const r=s%11
    if((r<2?0:11-r)!==Number(digits[i]))return false
  }
  return true
}
export function totals(d){
  const gross=d.mode==='Pacote fechado'?cents(d.gross):d.items.reduce((sum,x)=>sum+cents(x.price)*Number(x.qty),0)
  must(Number.isSafeInteger(gross)&&gross<=99999999999,'Confira os valores e as quantidades.')
  let discount=cents(d.discount)
  if(d.discountType==='%'){
    must(discount<=10000,'Desconto acima de 100%.')
    discount=Math.floor((gross*discount+5000)/10000)
  }
  const total=gross-discount+cents(d.plus)+cents(d.travel)
  const entry=cents(d.entry)
  must(discount<=gross&&total<=99999999999&&entry<=total,'Confira desconto, entrada e valor líquido.')
  return {gross,discount,total,entry}
}
export function plan(d){
  const {total,entry}=totals(d)
  const n=Number(d.parts)
  must(total>0&&Number.isInteger(n)&&n>=1&&n<=60,'Informe um valor positivo e de 1 a 60 parcelas.')
  const left=total-entry,base=Math.floor(left/n)
  must(!left||base>0,'Cada parcela precisa ter pelo menos um centavo.')
  const rows=entry?[{label:'Entrada',amount:entry,due:d.entryDate}]:[]
  if(left)for(let i=0;i<n;i++){
    const first=new Date(d.due+'T12:00:00Z')
    must(Number.isFinite(+first),'Informe o primeiro vencimento.')
    const date=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+i+1,0))
    date.setUTCDate(Math.min(first.getUTCDate(),date.getUTCDate()))
    rows.push({label:'Parcela '+(i+1)+'/'+n,amount:base+(i<left%n?1:0),due:d.dates?.[i]||date.toISOString().slice(0,10)})
  }
  must(rows.every((x,i)=>x.due&&(!i||x.due>=rows[i-1].due)),'Informe os vencimentos em ordem cronológica.')
  return rows
}
export const latest=c=>c.versions.at(-1)
export const paid=(c,i)=>c.payments.filter(x=>i===undefined||x.index===i).reduce((sum,x)=>sum+x.amount,0)
export function bills(c,day=today()){
  if(!latest(c))return []
  return latest(c).data.plan.map((r,i)=>{
    const received=paid(c,i),balance=r.amount-received
    const status=c.voided?'Cancelado':!balance?'Quitado':r.due<day?'Vencido':received?'Parcialmente pago':'Pendente'
    return {...r,received,balance,status,i}
  })
}
export function financial(c){
  const rows=bills(c)
  return c.voided?'Cancelado':!rows.length?'Pendente':rows.every(x=>!x.balance)?'Quitado':rows.some(x=>x.status==='Vencido')?'Vencido':paid(c)?'Parcialmente pago':'Pendente'
}
export function receive(c,index,amount,date,method,reference){
  const bill=bills(c)[index]
  must(bill&&!c.voided&&amount>0&&amount<=bill.balance,'Valor inválido ou superior ao saldo.')
  must(date&&date<=today()&&methods.includes(method),'Verifique a data e a forma de recebimento.')
  must(reference.trim()&&!c.payments.some(x=>x.reference===reference.trim()),'Referência já registrada ou vazia.')
  const p={index,amount,date,method,reference:reference.trim(),version:c.versions.length,balance:latest(c).data.total-paid(c)-amount}
  c.payments.push(p)
  return p
}
export function words(value){
  const units='zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' ')
  function group(n){
    if(n<20)return units[n]
    if(n===100)return 'cem'
    const base=n<100?10:100
    const names=(base===10?'_ _ vinte trinta quarenta cinquenta sessenta setenta oitenta noventa':'_ cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos').split(' ')
    return names[Math.floor(n/base)]+(n%base?' e '+group(n%base):'')
  }
  let n=Math.floor(value/100),parts=[]
  const tail=value%100
  for(const [scale,label] of [[1000000,' milhões'],[1000,' mil'],[1,'']]){
    const q=Math.floor(n/scale)%1000
    if(q)parts.push((parts.length?(q<100||q%100===0?' e ':' '):'')+(scale===1000&&q===1?'mil':group(q)+(scale===1000000&&q===1?' milhão':label)))
  }
  return (n?parts.join('')+(n===1?' real':n%1000000?' reais':' de reais'):'')+(tail?(n?' e ':'')+group(tail)+(tail===1?' centavo':' centavos'):'')||'zero reais'
}
export async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
export function serial(state,prefix){
  const key=prefix+'-'+today().slice(0,4)
  state.seq[key]=(state.seq[key]||0)+1
  return key+'-'+String(state.seq[key]).padStart(4,'0')
}
export function csv(rows){
  return '\uFEFF'+rows.map(r=>r.map(value=>{
    let s=String(value??'')
    if(/^\s*[=+@-]|^[\r\n\t]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }).join(';')).join('\r\n')
}
export const simpleMethods=['Pix','Dinheiro','Transferência','Cartão de crédito','Cartão de débito','Boleto','Outro']
export function checkValue(v){
  must(v.total===null||Number.isSafeInteger(v.total)&&v.total>=0,'Valor contratado inválido.')
  must(Number.isSafeInteger(v.received)&&v.received>=0&&v.received<=(v.total??0),'Recebimento superior ao contratado ou inválido.')
  must(!v.free||v.total===0&&!v.received,'Cortesia exige valores zerados.')
  must(v.free||v.total!==0,'Informe valor positivo, deixe a definir ou marque cortesia.')
  return v
}
export function paymentState(v,date=today()){
  if(v.free)return 'Cortesia'
  if(v.total==null)return 'A definir'
  if(v.total===v.received)return 'Quitado'
  if(v.due&&v.due<date)return 'Vencido'
  return v.received?'Parcial':'Pendente'
}
export function eventLine(e,v,date=today()){
  const cancelled=e.state==='Cancelado'
  const draft=e.state==='Rascunho'
  const status=draft&&!v.free&&v.total!=null?'Rascunho':paymentState(v,date)
  return {e,...v,cancelled,draft,status,balance:cancelled||draft||v.total==null?0:v.total-v.received}
}
export function aggregate(lines){
  const totals={total:0,received:0,balance:0}
  for(const r of lines){
    if(!r.cancelled&&!r.draft)totals.total+=r.total??0
    totals.received+=r.received
    totals.balance+=r.balance
  }
  return totals
}
export function paymentDelta(old,v){
  checkValue(v)
  must(!(v.free&&old.received),'Corrija o recebimento anterior antes de marcar cortesia.')
  return v.received-old.received
}

// O nome pertence ao download, nunca ao documento persistido ou à entrada do hash.
export function pdfFilename(file,data){
  const receipt=file.kind==='Recibo'
  if(!receipt&&file.kind!=='Contrato')return file.kind+'-'+file.hash.slice(0,12)+'.pdf'
  const prefix=receipt?'RECIBO-':'CONTRATO-'
  const raw=receipt?data?.name:data?.client?.name
  const clean=String(raw??'').normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,'')
    .trim()
  // Limite em unidades UTF-16, sem cortar pares substitutos.
  let name=''
  for(const ch of clean){
    if(prefix.length+name.length+ch.length+4>255)break
    name+=ch
  }
  name=name.replace(/[. ]+$/u,'')||(receipt?'Evento':'Contratante')
  return prefix+name+'.pdf'
}
