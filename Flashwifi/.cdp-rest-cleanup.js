const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
let step = 0;

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
}

ws.on('open', () => {
  // Use fetch() from within the authenticated WebFig session to call MikroTik REST API
  // First, list all walled garden rules to get their .id values
  send(0, `(async function(){
    try {
      var resp = await fetch('/rest/ip/hotspot/walled-garden/ip-list', { credentials: 'include' });
      var data = await resp.json();
      var rules = [];
      if (Array.isArray(data)) {
        data.forEach(function(r) {
          rules.push({ id: r['.id'], dst: r['dst-host'] || '', comment: r.comment || '', server: r.server || '' });
        });
      }
      return JSON.stringify(rules);
    } catch(e) {
      return 'ERROR:' + e.message;
    }
  })()`);
});

ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id === 0) {
    console.log('Rules:', m.result?.result?.value);
    try {
      var rules = JSON.parse(m.result?.result?.value || '[]');
      // Find duplicates and placeholder
      var toRemove = [];
      var seen = {};
      rules.forEach(function(r) {
        var key = r.dst + '|' + r.server;
        if (r.comment && r.comment.includes('place hotspot')) {
          toRemove.push(r.id);
        } else if (seen[key]) {
          toRemove.push(r.id); // duplicate
        } else {
          seen[key] = true;
        }
      });
      console.log('ToRemove:', JSON.stringify(toRemove));

      if (toRemove.length === 0) {
        console.log('Nothing to remove');
        ws.close();
        return;
      }

      // Delete each rule via REST DELETE
      var deleteExpr = `(async function(){
        var ids = ${JSON.stringify(toRemove)};
        var results = [];
        for (var i = 0; i < ids.length; i++) {
          try {
            var resp = await fetch('/rest/ip/hotspot/walled-garden/ip-list/' + encodeURIComponent(ids[i]), {
              method: 'DELETE', credentials: 'include'
            });
            results.push(ids[i] + ':' + resp.status);
          } catch(e) {
            results.push(ids[i] + ':ERROR:' + e.message);
          }
        }
        return results.join(',');
      })()`;
      send(1, deleteExpr);
    } catch(e) {
      console.log('Parse error:', e.message);
      ws.close();
    }
  }
  if (m.id === 1) {
    console.log('DeleteResult:', m.result?.result?.value);
    // Verify final state
    setTimeout(() => {
      send(2, `(async function(){
        try {
          var resp = await fetch('/rest/ip/hotspot/walled-garden/ip-list', { credentials: 'include' });
          var data = await resp.json();
          var summary = [];
          if (Array.isArray(data)) {
            data.forEach(function(r) {
              summary.push((r['.id']||'') + '|' + (r['dst-host']||'') + '|' + (r.comment||''));
            });
          }
          return 'remaining:' + summary.length + '|' + summary.join(';;');
        } catch(e) {
          return 'VERIFY_ERROR:' + e.message;
        }
      })()`);
    }, 1000);
  }
  if (m.id === 2) {
    console.log('FinalState:', m.result?.result?.value);
    ws.close();
  }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 20000);