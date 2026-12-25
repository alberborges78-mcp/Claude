const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
 // Click on the "perfil-flash" row to open its edit form
 const expr = `(function(){
 var all = document.querySelectorAll('*');
 for (var i = 0; i < all.length; i++) {
 var el = all[i];
 var text = (el.innerText || '').trim();
 if (text === 'perfil-flash' && (el.tagName === 'TD' || el.tagName === 'SPAN' || el.tagName === 'A' || el.tagName === 'DIV')) {
 el.click();
 return 'Clicked perfil-flash';
 }
 }
 return 'perfil-flash not found';
 })()`;
 ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
});
let step = 1;
ws.on('message', d => {
 const m = JSON.parse(d);
 if (m.id === 1) {
 console.log('Step 1:', m.result?.result?.value);
 setTimeout(() => {
 const expr2 = `(function(){
 var hash = window.location.hash;
 var main = document.querySelector('#app') || document.body;
 var bodyText = main ? main.innerText.substring(0, 3000) : 'no main';
 return 'Hash: ' + hash + '\\nBody:\\n' + bodyText;
 })()`;
 ws.send(JSON.stringify({ id: 2, method: 'Runtime.evaluate', params: { expression: expr2, returnByValue: true } }));
 }, 2000);
 }
 if (m.id === 2) {
 console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2));
 ws.close();
 }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 12000);