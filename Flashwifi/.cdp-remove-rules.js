const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
 // Ensure we are on Walled Garden page
 ws.send(JSON.stringify({id:1, method:'Runtime.evaluate', params:{expression:'window.location.hash="#IP:Hotspot.Walled_Garden";document.title',returnByValue:true}}));
});
let step = 1;
ws.on('message', d => {
 const m = JSON.parse(d);
 if (m.id === 1) {
 setTimeout(() => {
 // Strategy: find table rows, click row #2 (placeholder) first to select it, then click Remove button
 const expr = `(function(){
 var result = '';
 // Find all data rows in the walled garden table
 var rows = document.querySelectorAll('table tr, .grid-row, [class*="row"]');
 var dataRows = [];
 rows.forEach(function(r) {
 var text = r.innerText || '';
 if (text.includes('flashwifi-api') || text.includes('place hotspot')) {
 dataRows.push({el: r, text: text.substring(0, 80)});
 }
 });
 result += 'Found ' + dataRows.length + ' data rows\\n';

 // Try clicking the placeholder row (#2) to select it
 var placeholderRow = null;
 var duplicateRow = null;
 dataRows.forEach(function(dr) {
 if (dr.text.includes('place hotspot')) placeholderRow = dr.el;
 });

 // Count how many flashwifi-api rows exist
 var apiRows = dataRows.filter(function(dr) { return dr.text.includes('flashwifi-api'); });
 if (apiRows.length > 1) duplicateRow = apiRows[1].el;

 result += 'Placeholder row found: ' + !!placeholderRow + '\\n';
 result += 'Duplicate API row found: ' + !!duplicateRow + '\\n';

 // Click placeholder row to select it
 if (placeholderRow) {
 var clickable = placeholderRow.querySelector('td, span, div') || placeholderRow;
 clickable.click();
 result += 'Clicked placeholder row\\n';
 }

 // Now find and click the Remove button in the toolbar
 setTimeout(function() {
 var buttons = document.querySelectorAll('button, a, input[type="button"]');
 var removeBtn = null;
 buttons.forEach(function(b) {
 var text = (b.innerText || b.value || '').trim();
 var title = (b.title || '').toLowerCase();
 if (text === 'Remove' || title === 'remove') {
 removeBtn = b;
 }
 });
 if (removeBtn) {
 removeBtn.click();
 result += 'Clicked Remove button\\n';
 } else {
 result += 'Remove button NOT found\\n';
 // List all buttons for debugging
 var btnList = [];
 buttons.forEach(function(b) {
 var t = (b.innerText || b.value || '').trim();
 if (t && t.length < 30) btnList.push(t);
 });
 result += 'Available buttons: ' + btnList.join(', ');
 }
 }, 500);

 return result;
 })()`;
 ws.send(JSON.stringify({id:2, method:'Runtime.evaluate', params:{expression:expr, returnByValue:true}}));
 }, 2500);
 }
 if (m.id === 2) {
 console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2));
 ws.close();
 }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 15000);