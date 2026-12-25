const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
  const expr = `(function(){
    var links = document.querySelectorAll('a[href], [onclick], .menu-item, .nav-item');
    var items = [];
    links.forEach(function(l) {
      var t = (l.innerText || l.textContent || '').trim();
      if (t && (t.toLowerCase().includes('hotspot') || t.toLowerCase().includes('walled') || t.toLowerCase().includes('ip '))) {
        items.push(t + ' -> ' + (l.href || l.getAttribute('onclick') || l.className || ''));
      }
    });
    return items.length ? items.join('\\n') : 'Nenhum elemento Hotspot/Walled Garden encontrado na pagina atual';
  })()`;
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
});
ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id === 1) { console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2)); ws.close(); }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 8000);