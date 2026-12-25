const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
  // Find all links/menu items that mention "profile" or "perfil" to get the correct hash
  const expr = `(function(){
    var all = document.querySelectorAll('a[href*="Hotspot"], [onclick*="Hotspot"], .menu-item, li, span');
    var found = [];
    all.forEach(function(el) {
      var text = (el.innerText || el.textContent || '').trim();
      var href = el.href || el.getAttribute('onclick') || '';
      if ((text.toLowerCase().includes('profile') || text.toLowerCase().includes('perfil') || href.toLowerCase().includes('profile')) && href) {
        found.push(text.substring(0,60) + ' -> ' + href);
      }
    });
    // Also check current hash and try common variations
    var hash = window.location.hash;
    return 'Current hash: ' + hash + '\\nFound profile links:\\n' + (found.length ? found.join('\\n') : 'None found');
  })()`;
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
});
ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id === 1) { console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2)); ws.close(); }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => process.exit(1), 8000);