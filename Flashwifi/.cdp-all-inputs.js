const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
 const expr = `(function(){
 var inputs = document.querySelectorAll('input, select, textarea');
 var result = [];
 inputs.forEach(function(el, i) {
 var type = el.type || el.tagName.toLowerCase();
 var name = el.name || '';
 var id = el.id || '';
 var value = el.value || '';
 var placeholder = el.placeholder || '';
 var parent = el.closest('.form-group, .field, tr, div');
 var labelText = '';
 if (parent) {
 var lbl = parent.querySelector('label, .label, td:first-child');
 if (lbl) labelText = (lbl.innerText || '').trim().substring(0, 50);
 }
 if (type === 'password') {
 result.push(i + ': type=' + type + ' name=' + name + ' id=' + id + ' label=' + labelText + ' len=' + value.length + ' placeholder=' + placeholder);
 } else if (name || labelText) {
 result.push(i + ': type=' + type + ' name=' + name + ' label=' + labelText + ' value=' + value.substring(0, 40));
 }
 });
 return 'Total inputs: ' + inputs.length + '\\n' + result.join('\\n');
 })()`;
 ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
});
ws.on('message', d => {
 const m = JSON.parse(d);
 if (m.id === 1) { console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2)); ws.close(); }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 8000);