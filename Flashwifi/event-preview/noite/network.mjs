// Credencial curta para entrada. A observação do roteador tem ciclo próprio.
export function network(lab,now){
  const tickets=new Map(),worker=lab.worker(),router=lab.router
  const link={agent:true,cloud:true}
  function issue(id,mac,ip){
    const e=lab.event(id)
    const ticket=router.observe(e.router,e.network,mac,ip)
    tickets.set(ticket,{id,until:Math.min(now()+20,e.ends)})
    return ticket
  }
  function proof(id,ticket){
    const stamp=tickets.get(ticket)
    if(!link.agent||!link.cloud||router.offline||stamp?.id!==id||lab.phase(lab.event(id))!=='active')return
    try{return router.host(lab.event(id),ticket)}catch{return}
  }
  function valid(id,ticket){
    return Boolean(proof(id,ticket)&&tickets.get(ticket).until>now())
  }
  function refresh(id,d){
    const host=proof(id,d.ticket)
    if(!host||host.mac!==d.mac||host.ip!==d.ip)return false
    if(!valid(id,d.ticket)){
      tickets.delete(d.ticket)
      d.ticket=issue(id,host.mac,host.ip)
    }
    return true
  }
  function drain(){
    if(!link.agent||!link.cloud)return
    for(let batch=worker.claim(50);batch.length;batch=worker.claim(50))
      for(const token of batch)worker.execute(token)
  }
  return {link,issue,valid,refresh,drain}
}
