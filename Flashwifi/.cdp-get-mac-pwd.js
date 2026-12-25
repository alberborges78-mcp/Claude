const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
 const expr = `(function(){
 var el = document.getElementById('formfield-s89');
 if (!el) return 'NOT_FOUND';
 return 'MAC_AUTH_PASSWORD=' + el.value;
 })()`;
 ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
});
ws.on('message', d => {
 const m = JSON.parse(d);
 if (m.id === 1) { console.log(m.result?.result?.value || 'ERROR'); ws.close(); }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 8000);