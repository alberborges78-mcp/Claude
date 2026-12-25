import {randomBytes, randomInt, createHmac, timingSafeEqual, createCipheriv} from 'node:crypto'

export function normalize(value) {
  if (typeof value !== 'string' || !/^\+?[\d ().-]+$/.test(value)) throw Error('phone')
  let n = value.replace(/\D/g,'')
  if (n.length===13 && n.startsWith('55')) n=n.slice(2)
  if (!/^[1-9]{2}9\d{8}$/.test(n)) throw Error('phone')
  return '55'+n
}

// Caixa de entrega exclusiva da simulação, acessível pelos testes.
export class MockZap {
  inbox = new Map()
  status = 'SENT'
  send(id, recipient, code) {
    if (normalize(recipient)!==recipient) throw Error('phone')
    if (this.status==='SENT') this.inbox.set(id,code)
    return this.status
  }
}

export function authentication(options={}) {
  const config={digits:6,ttl:180,max:5,cooldown:60,window:600,phoneLimit:5,deviceLimit:5,...options}
  if (Object.values(config).some(v=>!Number.isSafeInteger(v)||v<1)||config.digits>10) throw Error('config')
  const key=randomBytes(32), encryption=randomBytes(32)
  const digest=(...parts)=>createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex')
  return {
    ...config,
    index:phone=>digest('phone',phone),
    seal(name,phone) {
      const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',encryption,iv)
      const body=cipher.update(JSON.stringify({name,phone}))
      return Buffer.concat([iv,body,cipher.final(),cipher.getAuthTag()]).toString('base64')
    },
    issue(id) {
      const code=String(randomInt(10**config.digits)).padStart(config.digits,'0')
      return {code, verifier:digest('otp',id,code)}
    },
    valid(row,code) {
      return typeof code==='string' && code.length===config.digits &&
        timingSafeEqual(Buffer.from(row.verifier),Buffer.from(digest('otp',row.id,code)))
    }
  }
}
