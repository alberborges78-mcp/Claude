function pageSVG(file){
  return file.pages.map(ops=>'<svg class="sheet" role="img" aria-label="Página do documento" viewBox="0 0 595 842" xmlns="http://www.w3.org/2000/svg">'+ops.map(o=>{
    const xy=' x="'+o.x+'" y="'+o.y+'"'
    if(o.image!==undefined)return '<image'+xy+' width="'+o.w+'" height="'+o.h+'" href="'+h(file.images[o.image].src)+'"/>'
    if(o.line)return '<path d="M44 '+o.y+'H551" stroke="#c5d2de"/>'
    return '<text'+xy+' font-family="Arial" font-weight="'+(o.bold?700:400)+'" font-size="'+o.size+'" fill="'+(o.accent?'#035766':'#142438')+'">'+h(o.text)+'</text>'
  }).join('')+'</svg>').join('')
}
async function paper(d,kind,number,date,version,other={}){
  const pages=[],images=[],ctx=document.createElement('canvas').getContext('2d')
  const p=d.provider,c=d.client
  let ops,y
  const text=(s,x,y,size=10,bold=false,accent=false)=>ops.push({text:s,x,y,size,bold,accent})
  const line=y=>ops.push({line:true,x:44,y})
  function image(img,x,y,w,height){
    const ratio=Math.min(w/img.w,height/img.h)
    ops.push({image:images.push(img)-1,x,y,w:Math.round(img.w*ratio),h:Math.round(img.h*ratio)})
  }
  function next(){
    ops=[];pages.push(ops)
    if(p.flash)image(p.flash,44,23,94,32)
    else text('FLASH WIFI',44,45,15,true,true)
    if(p.logo)image(p.logo,157,23,76,32)
    text(number+'   /   '+version,302,37,10,true)
    text('Emissão em '+br(date)+'   •   DEMONSTRAÇÃO',302,52,9,false,true)
    line(65);y=87
  }
  const room=height=>{if(y+height>777)next()}
  function para(s,bold=false,accent=false,size=10){
    if(!s)return
    ctx.font=(bold?'bold ':'')+size+'px Arial'
    const rows=[]
    for(const block of String(s).split('\n')){
      let row=''
      for(let word of block.trim().split(/\s+/)){
        if(ctx.measureText(row+' '+word).width>494&&row){rows.push(row);row=''}
        while(ctx.measureText(word).width>494){
          let n=1
          while(ctx.measureText(word.slice(0,n+1)).width<=494)n++
          rows.push(word.slice(0,n));word=word.slice(n)
        }
        row+=(row?' ':'')+word
      }
      rows.push(row)
    }
    const step=size+4
    if(rows.length<25)room(rows.length*step+5)
    for(const row of rows){room(step);text(row,44,y,size,bold,accent);y+=step}
    y+=5
  }
  function section(label){
    room(74);y+=6;para(label,true,true,12)
  }
  function signatures(witness=false,only=false){
    room(witness?236:155)
    section('Assinaturas físicas • '+number)
    para('Local e data: ______________________________________      _____ / _____ / ________')
    const sign=(x,k,name,cpf)=>{
      text(k,x,y,9,true,true)
      text('Nome: '+(name||'____________________________').slice(0,34),x,y+15,9)
      text('CPF: '+(cpf||'________________________'),x,y+29,9)
      text('Assinatura: __________________________',x,y+55,9)
    }
    y+=9
    sign(44,'CONTRATADA',p.rep,p.cpf)
    if(!only)sign(310,'CONTRATANTE',c.kind==='Pessoa física'?c.name:c.rep,c.cpf)
    y+=79
    if(witness){sign(44,'TESTEMUNHA 01');sign(310,'TESTEMUNHA 02');y+=72}
  }
  function identify(a){
    const org=a.kind!=='Pessoa física'
    para([a.name,org&&a.trade,org?'CNPJ '+a.cnpj:'CPF '+a.cpf,a.ie&&'IE '+a.ie,a.im&&'IM '+a.im].filter(Boolean).join(' • '),true)
    para(a.address+' • CEP '+a.cep+' • '+a.city+' / '+a.uf+' • '+a.phone+' • '+a.email)
    if(org)para('Representação: '+a.rep+' • CPF '+a.cpf+' • '+a.role)
  }
  next()
  const receipt=kind==='Recibo',term=kind==='Termo'
  if(kind==='Relatório'){
    const r=other
    function tableHead(){
      para('RELATÓRIO DE RECEBIMENTOS',true,false,15)
      para(r.period+' • '+r.lines.length+' eventos • '+r.filter,true,true,9)
      const sums=r.sums
      para('Contratado '+reais(sums.total)+'     Recebido '+reais(sums.received)+'     A receber '+reais(sums.balance),true)
      const advances=r.advances??0
      para('Recebido de eventos válidos: '+reais(sums.received-r.cancelled-advances)+' • Cancelados: '+reais(r.cancelled)+' • Rascunhos: '+reais(advances)+'. Rascunhos e cancelados ficam fora do contratado e do saldo.',false,false,8)
      ;['Evento / Data','Contratante','Vencimento','Contratado','Recebido','Saldo','Situação'].forEach((v,i)=>text(v,pos[i],y,8,true,true))
      line(y+6);y+=19
    }
    const pos=[44,145,238,295,367,435,500]
    tableHead()
    for(const row of r.lines){
      const cells=row.map((cell,i)=>{
        const parts=[]
        let value=''
        ctx.font='8px Arial'
        const width=(pos[i+1]||552)-pos[i]-4
        for(const word of cell.split(' ')){
          if(value&&ctx.measureText(value+' '+word).width>width){parts.push(value);value=''}
          if(value)value+=' '
          for(const char of word){
            if(ctx.measureText(value+char).width>width){parts.push(value);value=''}
            value+=char
          }
        }
        return i===0?[...parts,value,row.date]:[...parts,value]
      })
      const height=Math.max(...cells.map(x=>x.length))*11+16
      if(y+height>777){next();tableHead()}
      cells.forEach((col,i)=>col.forEach((v,j)=>text(v,pos[i],y+j*11,8)))
      y+=height;line(y-11)
    }
  }else{
  para(receipt?'RECIBO DE PAGAMENTO':term?'TERMO DE EXECUÇÃO E ENCERRAMENTO DOS SERVIÇOS':kind==='Aditivo'?'ADITIVO AO '+heading:heading,true,false,15)
  para('Contrato '+number+'   •   '+d.name+'   •   '+d.type,true,true)
  if(receipt){
    const r=other
    para('Recibo '+r.no+'   •   '+(r.balance?'RECEBIMENTO PARCIAL':'QUITAÇÃO INTEGRAL DO VALOR CONTRATADO'),true)
    section('Recebedora');identify(p)
    section('Pagador')
    para(r.payer+' • '+r.document)
    section('Recebimento registrado em '+br(r.date))
    para('Valor recebido: '+reais(r.amount)+' ('+words(r.amount)+').',true)
    para('Forma: '+r.method+' • '+r.description+' • Referência: '+r.reference)
    para('Saldo após este recebimento: '+reais(r.balance))
    para('Demonstração com dados fictícios. Este recibo não substitui documento fiscal.',true,true)
    signatures(false,true)
  }else if(term){
    const z=other
    para('Contratada: '+p.name+' • Contratante: '+c.name)
    para('Local: '+d.place+' • '+d.address)
    section('Execução registrada • '+d.zone)
    para('Início efetivo: '+br(z.start)+' • Encerramento efetivo: '+br(z.finish))
    para('Instalados: '+z.installed+'\nRecolhidos: '+z.collected)
    para('Intercorrências: '+z.incidents+'\nInterrupções: '+z.breaks+'\nProvidências: '+z.actions)
    para('Horas adicionais autorizadas: '+z.hours+' • Valor adicional: '+reais(cents(z.extra)))
    para('Participantes únicos: '+z.unique+' • Pico simultâneo: '+z.peak+' • Consumo agregado: indisponível')
    section('Manifestação das partes')
    para('Contratada: '+z.supplier+'\nContratante: '+z.buyer+'\nRessalvas e divergências: '+z.disputes)
    para('Confirmação da prestação: '+z.confirmation+'. Este registro não presume aceite.',true,true)
    if(z.photo){room(158);image(z.photo,44,y,500,140);y+=152}
    signatures()
  }else{
    para('MINUTA SUJEITA À REVISÃO JURÍDICA • Dados fictícios • Sem assinatura digital',true,true)
    if(d.change){section('Alterações acordadas para revisão');para(d.change)}
    section('Contratada');identify(p);section('Contratante');identify(c)
    section('Local e execução • '+d.zone)
    para(d.place+' • '+d.address+'\nResponsável local: '+d.local+' • '+d.phone)
    para('Montagem: '+br(d.setup)+' • Desmontagem prevista: '+br(d.remove))
    para('Internet: '+br(d.start)+' a '+br(d.finish)+' • Duração: '+durationText(d.start,d.finish),true)
    para('Estimativas: '+d.guests+' convidados e '+d.connections+' conexões simultâneas.')
    para(d.notes)
    section('Condições técnicas de conectividade')
    para(notice,true,true)
    section('Equipamentos e serviços')
    d.items.forEach((x,i)=>para((i+1)+'. '+[x.description,x.brand,x.model,x.qty+' '+x.unit,x.condition,x.note].filter(Boolean).join(' • ')))
    section('Condições financeiras')
    const v=d.eventValue
    para(v.free?'Cortesia • sem cobrança.':'Valor contratado '+reais(v.total)+' • Recebido na emissão '+reais(v.received)+' • Saldo '+reais(v.total-v.received),true)
    if(!v.free)para('Forma de pagamento: '+v.method+' • Vencimento: '+(v.due?br(v.due):'a definir'))
    para('Hora adicional: '+(d.extra?reais(cents(d.extra)):'a combinar previamente'))
    if(v.method==='Pix')para('Chave Pix: '+(p.pix||'a informar'))
    if(v.method==='Transferência')para('Dados bancários: '+(p.bank||'a informar'))
    para(d.commercial);para(d.penalties)
    section('Cláusulas contratuais')
    for(const clause of d.template.split('\n'))para(clause)
    signatures(true)
  }
  }
  pages.forEach((page,i)=>{
    ops=page;line(791)
    text('FLASH WIFI    /    DOCUMENTO FICTÍCIO    /    '+number,44,811,8,true,true)
    text('Página '+(i+1)+' de '+pages.length,468,811,9)
  })
  const bytes=encodePDF(pages,images)
  return {pages,images,bytes,hash:await digest(bytes),kind,date,version}
}
