// Exclusivo do laboratório. Só usa a caixa em memória da fundação.
export function adapter(lab,now){
  const zap=lab.zap,send=zap.send.bind(zap),seen=new Map()
  let mode='normal',duplicates=0
  zap.send=(id,recipient,code)=>{
    if(seen.has(id)){
      duplicates++
      return seen.get(id).status
    }
    const status=mode==='fail'?'FAILED':mode==='uncertain'?'REVIEW':send(id,recipient,code)
    seen.set(id,{status,ready:now()+(mode==='delay'?15:0)})
    if(mode==='duplicate')zap.send(id,recipient,code)
    return status
  }
  function open(id){
    const receipt=seen.get(id)
    if(!receipt||receipt.ready>now())return
    const row=lab.db.prepare("SELECT expires,status FROM event_challenges WHERE id=?").get(id)
    if(row?.status==='SENT'&&row.expires>now())return zap.inbox.get(id)
    zap.inbox.delete(id)
  }
  return {open,duplicates:()=>duplicates,set(value){
    if(!['fail','uncertain','delay','duplicate','normal'].includes(value))throw Error('modo')
    mode=value
  }}
}
