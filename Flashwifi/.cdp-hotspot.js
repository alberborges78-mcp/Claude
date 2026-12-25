const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
  // Wait for SPA to render after hash change, then inspect
  setTimeout(() => {
    const expr = `(function(){
      var body = document.body.innerText || '';
      var hash = window.location.hash;
      var tables = document.querySelectorAll('table');
      var tableInfo = [];
      tables.forEach(function(t, i) {
        var rows = t.querySelectorAll('tr');
        if (rows.length > 0 && rows.length < 50) {
          var texts = [];
          rows.forEach(function(r) { texts.push(r.innerText.trim().replace(/\\n/g, ' | ')); });
          tableInfo.push('Table' + i + '(' + rows.length + ' rows): ' + texts.slice(0, 10).join('\\n'));
        }
      });
      return 'Hash: ' + hash + '\\nTables found: ' + tables.length + '\\n' + tableInfo.join('\\n---\\n');
    })()`;
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
  }, 2000);
});
ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id === 1) { console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2)); ws.close(); }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 10000);