const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
  // Navigate to Hotspot Profiles section
  ws.send(JSON.stringify({id:1, method:'Runtime.evaluate', params:{expression:'window.location.hash="#IP:Hotspot:Profiles";document.title',returnByValue:true}}));
});
let step = 1;
ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id === 1) {
    // Wait for SPA render then inspect profiles table
    setTimeout(() => {
      const expr = `(function(){
        var hash = window.location.hash;
        var tables = document.querySelectorAll('table');
        var result = 'Hash: ' + hash + '\\nTables: ' + tables.length + '\\n';
        tables.forEach(function(t, i) {
          var rows = t.querySelectorAll('tr');
          if (rows.length > 0 && rows.length < 30) {
            var texts = [];
            rows.forEach(function(r) { texts.push(r.innerText.trim().replace(/\\n/g, ' | ')); });
            result += 'Table' + i + '(' + rows.length + '):\\n' + texts.join('\\n') + '\\n---\\n';
          }
        });
        return result;
      })()`;
      ws.send(JSON.stringify({id:2, method:'Runtime.evaluate', params:{expression:expr, returnByValue:true}}));
    }, 2000);
  }
  if (m.id === 2) {
    console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2));
    ws.close();
  }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 12000);