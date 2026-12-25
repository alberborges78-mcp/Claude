const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
let step = 0;

function send(id, expr) {
 ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
}

ws.on('open', () => {
 // Step 0: Navigate to Walled Garden to verify cleanup
 send(0, 'window.location.hash="#IP:Hotspot.Walled_Garden";"navigated"');
});

ws.on('message', d => {
 const m = JSON.parse(d);
 if (m.id === 0) {
 setTimeout(() => {
 send(1, `(function(){
 var rows = document.querySelectorAll('tr');
 var items = [];
 rows.forEach(function(r){
 var txt = r.innerText || '';
 if (txt.includes('flashwifi') || txt.includes('place hotspot')) items.push(txt.substring(0,100));
 });
 return 'walled_garden_rows:' + items.length + '|' + items.join(';;');
 })()`);
 }, 2000);
 }
 if (m.id === 1) {
 console.log('WalledGarden:', m.result?.result?.value);
 // Step 2: Navigate to Files section to upload login.html
 setTimeout(() => {
 send(2, 'window.location.hash="#Files";document.title');
 }, 1000);
 }
 if (m.id === 2) {
 console.log('FilesNav:', m.result?.result?.value);
 setTimeout(() => {
 send(3, `(function(){
 var hash = window.location.hash;
 var main = document.querySelector('#app') || document.body;
 var bodyText = main ? main.innerText.substring(0, 2000) : 'no main';
 return 'Hash: ' + hash + '\\nBody:\\n' + bodyText;
 })()`);
 }, 2000);
 }
 if (m.id === 3) {
 console.log('FilesPage:', m.result?.result?.value);
 ws.close();
 }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 20000);