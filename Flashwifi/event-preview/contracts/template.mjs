export const heading='CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONECTIVIDADE E ACESSO À INTERNET PARA EVENTOS'
export const notice='A conexão via satélite é compartilhada. Chuvas intensas, tempestades, condições atmosféricas adversas, obstruções da antena, interferências, falta de energia e indisponibilidade da operadora podem afetar o serviço. O desempenho varia com a quantidade de usuários simultâneos, a distância dos pontos de acesso e as características dos dispositivos utilizados. Salvo contratação expressa em sentido contrário, não se garante alta velocidade, velocidade mínima individual ou desempenho constante. Permanecem assegurados os direitos legais aplicáveis.'
export const clauses=`01. Partes. As partes identificadas no quadro inicial ajustam a prestação descrita neste instrumento. Cada representante deve comprovar os poderes necessários antes da assinatura.
02. Objeto. A contratada disponibilizará conectividade temporária e acesso compartilhado à internet para o evento indicado.
03. Serviços. O escopo compreende os itens selecionados no quadro de fornecimento. Alterações serão documentadas e aprovadas por ambas as partes.
04. Equipamentos. A propriedade dos bens identificados como pertencentes à contratada permanece com ela, inclusive durante a montagem e a operação.
05. Local. A instalação ocorrerá no endereço indicado. Mudança de local depende de avaliação técnica e acordo prévio sobre prazos e custos.
06. Períodos. Montagem e desmontagem são etapas distintas. O tempo de internet contratado corresponde exclusivamente à janela de operação indicada.
07. Obrigações da contratada. Compete à contratada instalar, testar e operar os recursos contratados, orientar o responsável local e registrar e tratar falhas com diligência.
08. Obrigações do contratante. O contratante fornecerá informações corretas, autorizações necessárias, acesso ao espaço e contato de apoio durante toda a execução.
09. Energia. As partes verificarão previamente pontos de alimentação, aterramento e proteção compatíveis. O contratante disponibilizará a alimentação acordada e informará riscos ou interrupções.
10. Disponibilidade do local. O contratante garantirá entrada da equipe nos horários previstos e área segura de montagem. Impedimentos serão comunicados e registrados.
11. Visibilidade do céu. A antena via satélite exige campo de visão livre. A equipe avaliará obstáculos e proporá reposicionamento seguro sempre que possível.
12. Clima. Em tempestades ou outras condições adversas a equipe adotará medidas de segurança, comunicará impactos e retomará a operação assim que possível.
13. Operadora. Em caso de oscilação ou indisponibilidade da operadora, a contratada verificará a causa, buscará suporte e comunicará ao contratante as providências e a evolução.
14. Compartilhamento. Os usuários dividem os recursos da rede. Aplicações críticas devem ser informadas antes da contratação para avaliação específica.
15. Velocidade. As limitações técnicas destacadas integram esta minuta. Garantias específicas de desempenho exigem descrição expressa de parâmetros e forma de aferição.
16. Capacidade e cobertura. O dimensionamento considera as estimativas e áreas informadas. Mudanças de público ou disposição física poderão exigir nova avaliação.
17. Interferências. Paredes, estruturas metálicas e outras redes podem reduzir a cobertura. A equipe verificará ajustes viáveis e registrará limitações relevantes.
18. Uso lícito. As partes orientarão os usuários sobre o uso lícito e seguro da conexão. Medidas de contenção deverão ser proporcionais e respeitar os direitos aplicáveis.
19. Guarda. As partes combinarão local protegido para os equipamentos, controlarão o acesso de terceiros e registrarão a entrega e o recolhimento dos bens.
20. Danos e extravios. Avarias e perdas serão documentadas e apuradas com participação das partes, considerando desgaste normal, nexo causal e responsabilidade comprovada.
21. Pagamento. O preço, forma e vencimentos constam do quadro financeiro. O recebimento será registrado pelo valor efetivamente pago.
22. Inadimplência. A parte credora comunicará a pendência, permitindo conferência e regularização. Nenhum encargo adicional é fixado automaticamente por esta minuta.
23. Prorrogação. Horas adicionais dependem de disponibilidade e autorização documentada, com indicação do período, preço e responsável pela aprovação.
24. Cancelamento e reagendamento. A parte interessada comunicará a outra por escrito. Serão avaliados nova data, custos comprovados e restituições cabíveis, sem retenção automática e respeitando os direitos legais.
25. Caso fortuito e força maior. A parte afetada informará o ocorrido, registrará seus efeitos e buscará reduzir os prejuízos. As partes avaliarão continuidade, reagendamento ou solução proporcional.
26. Privacidade. As partes tratarão apenas dados necessários às finalidades informadas, com fundamento aplicável, segurança, acesso restrito e retenção justificada. O uso para marketing é separado e facultativo.
27. Rescisão. O descumprimento será comunicado com oportunidade de correção quando cabível. Se houver rescisão, serão apurados serviços realizados, pagamentos e restituições, preservados os direitos legais.
28. Comunicações. As partes usarão os contatos indicados e manterão evidência das comunicações relevantes, inclusive alterações e autorizações.
29. Comprovação. O termo de execução poderá registrar horários, ocorrências, métricas agregadas e ressalvas. Sua emissão ou o silêncio do contratante não implicam aceite.
30. Conflitos e foro. As partes buscarão solução consensual, sem impedir o acesso ao Judiciário. Aplica-se o foro competente segundo a legislação, resguardados os direitos do consumidor.
31. Assinaturas e testemunhas. As partes revisarão o documento e poderão assiná-lo fisicamente com as testemunhas identificadas nos campos próprios. A geração automática não comprova assinatura nem garante força executiva.`
const stock=['Antena Starlink','Roteador MikroTik','Access Point Grandstream GWN7660E','Switch','Switch PoE','Fonte de alimentação','Nobreak','Cabeamento de rede','Extensões elétricas','Suportes e estruturas','Infraestrutura de fixação','Sistema FlashWiFi Hotspot','Portal personalizado','Autenticação por WhatsApp','Monitoramento remoto','Suporte técnico presencial','Instalação e configuração','Deslocamento','Desmontagem']
const conditions=['Propriedade da contratada','Serviço','Locação de terceiro','Fornecimento ao contratante']
export const initial=()=>({rev:0,seq:{},contracts:[],catalog:stock.map((description,i)=>({description,brand:'',model:'',qty:1,unit:i<11?'un.':'serviço',note:'',condition:conditions[i<11?0:1],price:''})),
  provider:{name:'Conectividade Exemplo Ltda. (fictícia)',trade:'FlashWiFi Demonstração',cnpj:'11.222.333/0001-81',ie:'',im:'',address:'Rua de Demonstração, 100, Centro',cep:'66000-000',city:'Belém',uf:'PA',rep:'Representante de Exemplo',cpf:'123.456.789-09',role:'Administradora',phone:'(91) 99000-0000',email:'contato@example.invalid',pix:'PIX DE DEMONSTRAÇÃO • NÃO PAGAR',bank:'Banco fictício • sem movimentação',commercial:'Pagamento nas datas do quadro financeiro. Alterações dependem de aprovação escrita.',penalties:'',template:clauses}})
const example={kind:'Pessoa jurídica',name:'Produções Modelo Ltda. (fictícia)',trade:'Modelo Eventos',cnpj:'12.345.678/0001-95',address:'Alameda Fictícia, 20, Centro',cep:'66000-000',city:'Belém',uf:'PA',rep:'Pessoa de Exemplo',cpf:'111.444.777-35',role:'Diretora',phone:'(91) 99000-0000',email:'exemplo@example.invalid'}
function timeInput(n,zone){
  if(!n)return ''
  const t=fmt(n,zone)
  return iso(t)+'T'+t.slice(11)
}
function makeDraft(e,state){
  const p=state.provider
  return {event:e.id,name:e.name,type:e.type,place:e.place,address:e.place,local:e.client,phone:e.phone,zone:e.zone,
    setup:timeInput(e.starts?e.starts-3600:null,e.zone),start:timeInput(e.starts,e.zone),finish:timeInput(e.ends,e.zone),remove:timeInput(e.ends?e.ends+3600:null,e.zone),
    client:{kind:'Pessoa jurídica',name:e.client,phone:e.phone},guests:'',connections:'',extra:'',notes:'',
    items:[0,1,2,11,16,18].map(i=>state.catalog[i]).filter(Boolean).map(x=>({...x})),
    template:p.template,commercial:p.commercial,penalties:p.penalties,change:''}
}
function durationText(a,b){
  const mins=(Date.parse(b+'Z')-Date.parse(a+'Z'))/60000
  return mins>0?Math.floor(mins/60)+' h '+mins%60+' min':'Horário incompatível'
}
function validateParty(p,org){
  must(p.name?.trim()&&p.address?.trim()&&p.city?.trim()&&/^[A-Z]{2}$/.test(p.uf)&&/^\d{5}-\d{3}$/.test(p.cep),'Confira nome, endereço, CEP e UF.')
  must(taxId(p.cpf),'Confira o CPF informado.')
  if(org)must(taxId(p.cnpj,true)&&p.rep?.trim()&&p.role?.trim(),'Confira o CNPJ, representante e cargo.')
  else must(p.name.trim().includes(' '),'Informe o nome completo.')
  must(/^\d{10,11}$/.test(p.phone.replace(/\D/g,''))&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email),'Confira telefone e e-mail.')
}
function validateDraft(d){
  validateParty(d.provider,true)
  validateParty(d.client,d.client.kind==='Pessoa jurídica')
  must([d.name,d.type,d.place,d.local,d.address,d.setup,d.start,d.finish,d.remove,d.template].every(x=>x?.trim()),'Preencha os dados da prestação e da minuta.')
  must(d.setup<=d.start&&d.start<d.finish&&d.finish<=d.remove,'Confira a ordem de montagem, início, encerramento e desmontagem.')
  must(/^\d{10,11}$/.test(d.phone.replace(/\D/g,'')),'Confira o telefone do responsável.')
  must([d.guests,d.connections].every(x=>Number.isInteger(+x)&&+x>0),'Informe as estimativas de convidados e conexões.')
  must(d.items.length&&d.items.every(x=>x.description.trim()&&x.unit.trim()&&Number.isInteger(+x.qty)&&+x.qty>0),'Inclua itens com descrição, quantidade e unidade.')
  cents(d.extra)
  must(d.eventValue.total!=null,'Defina o valor no evento ou marque cortesia antes de emitir.')
  checkValue(d.eventValue)
}
