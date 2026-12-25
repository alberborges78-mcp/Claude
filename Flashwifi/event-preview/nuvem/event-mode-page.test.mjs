import test from 'node:test'
import assert from 'node:assert/strict'
import {eventModePage} from './event-mode-page.mjs'
test('novo controle HML usa API autenticada e revisão, sem fluxo legado OTP',async ()=>{
 const resp=eventModePage(new Request('https://hml.invalid/admin/events/'))
 assert.equal(resp.status,200)
 const html=await resp.text()
 assert.match(html,/\/admin\/api\/mode/)
 assert.match(html,/revision:state.revision/)
 assert.match(html,/Concluir ativação do modo Eventos/)
 assert.doesNotMatch(html,/WhatsApp|OTP|operator.password/)
 assert.match(resp.headers.get('Content-Security-Policy'),/connect-src 'self'/)
 assert.equal(eventModePage(new Request('https://hml.invalid/admin/events/',{method:'POST'})).status,405)
})
