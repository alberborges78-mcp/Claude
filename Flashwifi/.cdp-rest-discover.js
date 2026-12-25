const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
let step = 0;

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
}

ws.on('open', () => {
  // Test multiple possible REST paths and check what each returns
  send(0, `(async function(){
    var paths = [
      '/rest/ip/hotspot/walled-garden/ip-list',
      '/rest/ip/hotspot/walled-garden',
      '/rest/ip/hotspot/walled-garden/ip-list/.proplist=.id,dst-host,comment,server',
      '/webfig/rest/ip/hotspot/walled-garden/ip-list'
    ];
    var results = [];
    for (var i = 0; i < paths.length; i++) {
      try {
        var resp = await fetch(paths[i], { credentials: 'include' });
        var ct = resp.headers.get('content-type') || '';
        var body = await resp.text();
        var preview = body.substring(0, 200);
        results.push(paths[i] + ' -> status=' + resp.status + ' ct=' + ct + ' body=' + preview);
      } catch(e) {
        results.push(paths[i] + ' -> ERROR:' + e.message);
      }
    }
    return results.join('\\n---\\n');
  })()`);
});

ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id === 0) {
    console.log(m.result?.result?.value || JSON.stringify(m.result, null, 2));
    ws.close();
  }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 15000);