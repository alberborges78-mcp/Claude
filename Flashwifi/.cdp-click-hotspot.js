const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
 // Click the Hotspot menu item and then inspect what tabs/sections appear
 const expr = `(function(){
 var items = document.querySelectorAll('*');
 var clicked = false;
 for (var i = 0; i < items.length; i++) {
 var el = items[i];
 var text = (el.innerText || '').trim();
 if (text === 'Hotspot' && (el.tagName === 'A' || el.tagName === 'SPAN' || el.tagName === 'DIV' || el.tagName === 'LI')) {
 el.click();
 clicked = true;
 break;
 }
 }
 return 'Clicked Hotspot: ' + clicked + ' | Hash now: ' + window.location.hash;
 })()`;
 ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
});
let step = 1;
ws.on('message', d => {
 const m = JSON.parse(d);
 if (m.id === 1) {
 console.log('Step 1:', m.result?.result?.value);
 // Wait for SPA to render sub-tabs, then find them
 setTimeout(() => {
 const expr2 = `(function(){
 var hash = window.location.hash;
 // Look for tab buttons or sub-navigation within the Hotspot section
 var tabs = document.querySelectorAll('[class*="tab"], [role="tab"], .sub-menu a, .nav-tabs a, button');
 var tabTexts = [];
 tabs.forEach(function(t) {
 var txt = (t.innerText || '').trim();
 if (txt && txt.length < 50) tabTexts.push(txt);
 });
 // Also get all visible text in the main content area
 var main = document.querySelector('#app') || document.querySelector('.main-content') || document.body;
 var bodyText = main ? main.innerText.substring(0, 1500) : 'no main';
 return 'Hash: ' + hash + '\\nTabs/buttons found: ' + tabTexts.join(' | ') + '\\nBody preview:\\n' + bodyText;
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