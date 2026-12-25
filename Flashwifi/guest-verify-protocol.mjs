export const verifyKind='guest_verify_v1'
export const verifyRpc='/internal/guest-verify/v1/'
export const verifyId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
export const receiverId=/^[a-f0-9]{32}$/
const identityFields=['id','mode','revision','kind','device','entity','payload_hash','event_device','receiver']
export const verifyIdentity=row=>Object.fromEntries(identityFields.map(key=>[key,row[key]]))
export const verifyValues=row=>identityFields.map(key=>row[key])
export const sameVerify=(left,right)=>Boolean(left&&right)&&identityFields.every(key=>left[key]===right[key])
export const validVerify=op=>op&&verifyId.test(op.id)&&op.mode==='event'&&
  Number.isSafeInteger(op.revision)&&op.revision>=0&&op.kind===verifyKind&&
  typeof op.device==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(op.device)&&
  typeof op.event_device==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(op.event_device)&&receiverId.test(op.receiver)&&
  verifyId.test(op.entity)&&/^[a-f0-9]{64}$/.test(op.payload_hash)

export async function verifyBody(request){
  if(request.headers.get('Content-Type')!=='application/json'||!request.body)return null
  const reader=request.body.getReader()
  const decoder=new TextDecoder()
  let text='',size=0
  try{
    for(;;){
      const {done,value}=await reader.read()
      if(done)return text+decoder.decode()
      size+=value.length
      if(size>1024){
        await reader.cancel()
        return null
      }
      text+=decoder.decode(value,{stream:true})
    }
  }finally{reader.releaseLock()}
}

export async function verifyHash(request,body){
  const bytes=new TextEncoder().encode(JSON.stringify([
    request.headers.get('Origin'),request.headers.get('X-Event-Session'),body
  ]))
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    byte=>byte.toString(16).padStart(2,'0')).join('')
}
