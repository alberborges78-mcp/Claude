box.after(lab)
   const output=document.createElement('p')
   output.setAttribute('aria-live','polite')
   for(const [action,label] of [['stats','Atualizar contadores'],['release','Liberar resposta']]){
     const button=document.createElement('button')
     button.type='button'
     button.textContent=label
     button.onclick=async ev=>{
       ev.stopPropagation()
       if(action==='release')await api(action,e.id)
       const s=await api('stats',e.id)
       output.textContent='ZAPZAP simulado · '+Object.entries({health:'Consultas',posts:'Envios',pending:'Pendentes',sent:'Aceitos',failed:'Falhas',review:'Incertos',invalid:'Invalidados'}).map(([k,title])=>title+' '+(s[k]||0)).join(' · ')
     }
     lab.append(button)
   }
   lab.append(output)
   const devices=document.createElement('label')
   devices.textContent='Rede simulada · MikroTik e Grandstream'
   const mode=document.createElement('select')
   for(const [value,label] of [['','Escolher cenário'],['ap-off','Desconectar ponto de acesso'],['router-off','Roteador indisponível'],['ack','Perder próxima confirmação'],['normal','Restabelecer rede']]){
     mode.add(new Option(label,value))
   }
   mode.onchange=async ev=>{
     ev.stopPropagation()
     if(!mode.value)return
     try{await api('equipment',e.id,{mode:mode.value});notify('Cenário de rede atualizado.')}
     catch{notify('Não foi possível atualizar a simulação.')}
     mode.value=''
   }
   devices.append(mode)
   lab.append(devices)
