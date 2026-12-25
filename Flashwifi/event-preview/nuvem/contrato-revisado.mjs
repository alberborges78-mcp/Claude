import {br,reais} from '../contracts/core.mjs'
import {clauses,heading,notice} from '../contracts/template.mjs'

export function contractPages(event,{issued,details,received}){
  const d=JSON.parse(details)
  const pages=[]
  let ops,y
  function page(){
    ops=[
      {text:'FLASH WIFI',x:44,y:45,size:15,bold:true,accent:true},
      {text:'Emissão em '+br(issued)+' • HOMOLOGAÇÃO',x:315,y:45,size:9,accent:true},
      {line:true,x:44,y:65}
    ]
    pages.push(ops)
    y=89
  }
  function paragraph(value,{size=10,bold=false,accent=false}={}){
    const limit=Math.floor(490/size)
    // Conservative widths for the Helvetica fonts used by encodePDF.
    const width=char=>{
      const base=char.normalize('NFD')[0]
      if(/[MW@%&]/.test(base))return 1.05
      if(/[A-Z]/.test(base))return .83
      if(/[mw]/.test(base))return .93
      if(/[fijlrtI .,:;]/.test(base))return .42
      return .66
    }
    const measure=word=>Array.from(word).reduce((sum,char)=>sum+width(char),0)
    const lines=[]
    for(const block of value.split('\n')){
      let row=''
      let used=0
      for(const word of block.split(/\s+/)){
        if(row&&used+measure(word)+.42>limit){lines.push(row);row='';used=0}
        if(row){row+=' ';used+=.42}
        for(const char of word){
          const step=width(char)
          if(used+step>limit){lines.push(row);row='';used=0}
          row+=char
          used+=step
        }
      }
      lines.push(row)
    }
    const step=size+4
    if(y+step*lines.length>772&&lines.length<20)page()
    for(const text of lines){
      if(y>772)page()
      ops.push({text,x:44,y,size,bold,accent})
      y+=step
    }
    y+=6
  }
  function section(title,content){
    if(y>685)page()
    paragraph(title,{size:12,bold:true,accent:true})
    paragraph(content)
  }
  page()
  paragraph(heading,{size:14,bold:true})
  paragraph(event.name,{size:12,bold:true,accent:true})
  paragraph('Minuta sujeita à revisão jurídica • Documento de homologação • Assinaturas físicas')
  section('Contratada',d.provider+' • CNPJ '+d.providerDoc+'\n'+d.providerAddress+'\nRepresentante: '+d.providerRep)
  section('Contratante',event.client+' • CPF/CNPJ '+d.clientDoc+'\n'+d.clientAddress+
    (d.clientRep?'\nRepresentante: '+d.clientRep:''))
  section('Local e execução • horário de Belém',event.place+'\nMontagem: '+br(d.setup)+
    '\nInternet: '+br(event.starts)+' a '+br(event.ends)+'\nDesmontagem: '+br(d.remove))
  section('Condições técnicas de conectividade',notice)
  section('Equipamentos e serviços',d.equipment)
  section('Condições financeiras',event.total?
    'Valor contratado: '+reais(event.total)+' • Recebido na emissão: '+reais(received)+' • Saldo: '+reais(event.total-received)+
    '\nForma de pagamento: '+event.method+' • Vencimento: '+(d.due?br(d.due):'a definir')+
    (d.paymentTerms?'\n'+d.paymentTerms:''):
    'Cortesia • sem cobrança.')
  if(y>685)page()
  paragraph('Cláusulas contratuais',{size:12,bold:true,accent:true})
  for(const clause of clauses.split('\n'))paragraph(clause)
  if(y>520)page()
  section('Assinaturas físicas','Local e data: _____________________  ____ / ____ / ______')
  for(const party of ['Contratada','Contratante','Testemunha 1','Testemunha 2']){
    paragraph(party+': __________________________________\nNome e CPF: ________________________________')
  }
  pages.forEach((items,index)=>items.push(
    {line:true,x:44,y:791},
    {text:'FLASH WIFI • MINUTA DE HOMOLOGAÇÃO',x:44,y:812,size:8,accent:true},
    {text:'Página '+(index+1)+' de '+pages.length,x:475,y:812,size:8}
  ))
  return pages
}
