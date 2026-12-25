const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
 const expr = `(function(){
 var inputs = document.querySelectorAll('input, select, textarea');
 var result = [];
 inputs.forEach(function(el) {
 var label = '';
 var prev = el.previousElementSibling;
 if (prev) label = (prev.innerText || '').trim();
 var parent = el.parentElement;
 if (!label && parent) {
 var lbl = parent.querySelector('label');
 if (lbl) label = (lbl.innerText || '').trim();
 }
 var name = el.name || el.id || '';
 var type = el.type || el.tagName.toLowerCase();
 var value = el.value || '';
 if (name.toLowerCase().includes('mac') || name.toLowerCase().includes('password') ||
 label.toLowerCase().includes('mac') || label.toLowerCase().includes('password') ||
 label.toLowerCase().includes('login')) {
 result.push(type + ' | name=' + name + ' | label=' + label.substring(0,40) + ' | value=' + (type === 'password' ? '[HIDDEN:' + value.length + 'chars]' : value.substring(0,60)));
 }
 });
 return result.length ? result.join('\\n') : 'No MAC/password inputs found';
 })()`;
 ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
});
ws.on('message', d => {
 const m = JSON.parse(d);
 if (m.id === 1) { console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2)); ws.close(); }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 8000);