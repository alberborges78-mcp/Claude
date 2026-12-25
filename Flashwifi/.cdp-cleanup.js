const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
ws.on('open', () => {
  // Go to Walled Garden, then inspect and remove duplicate/placeholder rules
  ws.send(JSON.stringify({id:1, method:'Runtime.evaluate', params:{expression:'window.location.hash="#IP:Hotspot.Walled_Garden";document.title',returnByValue:true}}));
});
let step = 1;
ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id === 1) {
    setTimeout(() => {
      // Find rows with "place hotspot rules here" or duplicate entries, click their Remove/Delete button
      const expr = `(function(){
        var rows = document.querySelectorAll('tr, .grid-row');
        var removed = 0;
        rows.forEach(function(r){
          var text = r.innerText || '';
          if (text.includes('place hotspot rules here')) {
            var btn = r.querySelector('button[title*="Remove"], button[title*="Delete"], a[title*="Remove"], input[value="Remove"]') || r.querySelector('button, a');
            if (btn && (btn.innerText || '').trim() !== 'Remove') {
              // find the remove icon/button within the row
              var allBtns = r.querySelectorAll('button, a, span[role="button"]');
              allBtns.forEach(function(b){
                if ((b.title||'').toLowerCase().includes('remove') || (b.getAttribute('aria-label')||'').toLowerCase().includes('remove')) {
                  b.click(); removed++;
                }
              });
            }
          }
        });
        // Also collect the current rules for reporting
        var main = document.querySelector('#app') || document.body;
        return 'Removed placeholders: ' + removed + '\\nPage preview:\\n' + (main ? main.innerText.substring(0, 2500) : '');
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