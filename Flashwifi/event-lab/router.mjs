import {isIP} from 'node:net'
import {randomUUID} from 'node:crypto'

export class MockRouter {
  #hosts=new Map()
  #current=new Map()
  protected=new Map()
  grants=new Map()
  offline=false
  loseAck=false
  writes=0
  constructor(now) { this.now=now }
  observe(router,network,mac,ip) {
    if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)||!isIP(ip)) throw Error('host')
    const ticket=randomUUID()
    const key=JSON.stringify([router,network,mac])
    this.#hosts.delete(this.#current.get(key))
    this.#current.set(key,ticket)
    this.#hosts.set(ticket,Object.freeze({router,network,mac,ip}))
    return ticket
  }
  matches(event,s) {
    const key=JSON.stringify([event.router,event.network,s.mac])
    return this.#hosts.get(this.#current.get(key))?.ip===s.ip
  }
  host(event,ticket) {
    const h=this.#hosts.get(ticket)
    if (!h||h.router!==event.router||h.network!==event.network) throw Error('context')
    return h
  }
  conflict(h) { return this.protected.has(h.router+'/'+h.mac) }
  active(id) {
    const s=this.grants.get(id)
    return !!s && s.expires>this.now() && !this.conflict(s)
  }
  apply(s,action) {
    if (this.offline) throw Error('offline')
    if (action==='revoke') this.grants.delete(s.id)
    else {
      if (s.expires<=this.now()||this.conflict(s)) return false
      if (!this.grants.has(s.id)) {
        this.grants.set(s.id,s)
        this.writes++
      }
    }
    if (this.loseAck) {
      this.loseAck=false
      throw Error('ack')
    }
    return true
  }
}
