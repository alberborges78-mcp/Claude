const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');

function send(id, expr) {
 ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
}

ws.on('open', () => {
 // Navigate to Walled Garden and wait for render
 send(0, 'window.location.hash="#IP:Hotspot.Walled_Garden";"ok"');
});

let msgCount = 0;
ws.on('message', d => {
 const m = JSON.parse(d);
 msgCount++;

 if (m.id === 0) {
 // Wait for SPA render, then get detailed DOM structure of the table and toolbar
 setTimeout(() => {
 send(1, `(function(){
 // Get all buttons/links in the toolbar area with their exact selectors
 var btns = document.querySelectorAll('button, a[href], span[role="button"], div[role="button"], input[type="button"]');
 var btnInfo = [];
 btns.forEach(function(b, i){
 var text = (b.innerText || b.value || '').trim();
 if (text && text.length < 30) {
 btnInfo.push(i + ': tag=' + b.tagName + ' text="' + text + '" class="' + (b.className||'').substring(0,50) + '" id="' + (b.id||'') + '" title="' + (b.title||'') + '"');
 }
 });

 // Get table rows with index and content
 var trs = document.querySelectorAll('table tbody tr, table tr');
 var rowInfo = [];
 trs.forEach(function(tr, i){
 var txt = (tr.innerText || '').replace(/\\n/g, ' | ').substring(0, 120);
 if (txt.includes('flashwifi') || txt.includes('place hotspot')) {
 rowInfo.push('row' + i + ': ' + txt);
 }
 });

 return 'Buttons:\\n' + btnInfo.join('\\n') + '\\n\\nRelevant rows:\\n' + rowInfo.join('\\n');
 })()`);
 }, 2500);
 }

 if (m.id === 1) {
 console.log(m.result?.result?.value);
 ws.close();
 }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 15000);