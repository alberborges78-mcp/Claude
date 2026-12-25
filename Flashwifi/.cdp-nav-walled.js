const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
 // Find and click the Walled Garden menu item in the sidebar
 const expr = `(function(){
 var all = document.querySelectorAll('*');
 var candidates = [];
 for (var i = 0; i < all.length; i++) {
 var el = all[i];
 var text = (el.innerText || el.textContent || '').trim();
 if (text && text.length < 80 && (text.toLowerCase().includes('walled') || text.toLowerCase().includes('garden'))) {
 candidates.push({tag: el.tagName, text: text.substring(0,60), class: el.className, id: el.id});
 }
 }
 // Also list all sidebar/menu items to understand navigation structure
 var menuItems = document.querySelectorAll('.menu-item, .nav-link, [class*="menu"], [class*="nav"] a, li a');
 var menuTexts = [];
 menuItems.forEach(function(m) {
 var t = (m.innerText || '').trim();
 if (t && t.length < 60) menuTexts.push(t);
 });
 return 'Walled/Garden elements found: ' + JSON.stringify(candidates) + '\\nMenu items (' + menuTexts.length + '): ' + menuTexts.slice(0, 30).join(' | ');
 })()`;
 ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
});
ws.on('message', d => {
 const m = JSON.parse(d);
 if (m.id === 1) { console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2)); ws.close(); }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 8000);