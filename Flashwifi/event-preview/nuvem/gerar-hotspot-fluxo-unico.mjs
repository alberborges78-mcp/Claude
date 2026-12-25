import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'

const [origin,output]=process.argv.slice(2)
if(!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(origin??'')||!output){
  throw Error('Uso: node gerar-hotspot-fluxo-unico.mjs https://nome-https-bancada pasta-de-saida')
}
const file=path=>readFile(new URL(path,import.meta.url),'utf8')
const [template,paid,script]=await Promise.all([
  file('./convidados-portal.html'),file('../../hotspot/login.html'),file('./tela-fluxo-unico.js')
])
const paidUrl=paid.match(/href="(https:\/\/[^"]+)"/)?.[1]
if(!paidUrl||!paidUrl.startsWith('https://flashwifi-api-homologacao.alberborges78.workers.dev/')){
  throw Error('Entrada paga de homologação divergente')
}
const api=new URL(paidUrl).origin
const page=template
  .replace('<!-- OPEN_EVENT -->','Wi-Fi do evento')
  .replace('<main>','<main data-ip="$(ip)" data-paid="'+paidUrl+'">')
  .replace('<button id="bind" hidden>Confirmar meu aparelho na rede</button>','')
  .replace('<footer>','<p id="paid" hidden><a href="'+paidUrl+'">Abrir acesso pago FlashWiFi</a></p><footer>')
  .replace('<button type="submit">Solicitar código</button>','<button type="submit" disabled>Solicitar código</button>')
  .replace(/<script nonce="OPEN_NONCE">[\s\S]*?<\/script>/,`<script>${script}</script>`)
  .replaceAll('OPEN_NONCE','')
  .replaceAll(' nonce=""','')
  .replaceAll('__HOTSPOT_ORIGIN__',origin)
  .replaceAll('__EVENTS_API__',api)
const redirect=`$(if http-status == 302)FlashWiFi$(endif)
$(if http-header == "Location")${origin}/login$(endif)
<!doctype html><meta charset="utf-8"><a href="${origin}/login">Abrir FlashWiFi</a>
`
const dir=resolve(output)
await mkdir(dir,{recursive:true})
await Promise.all([
  writeFile(resolve(dir,'login.html'),page),
  writeFile(resolve(dir,'rlogin.html'),redirect),
  writeFile(resolve(dir,'alogin.html'),'<!doctype html><meta charset="utf-8"><title>FlashWiFi</title>'),
])
