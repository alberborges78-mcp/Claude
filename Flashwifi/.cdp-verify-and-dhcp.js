const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
}

ws.on('open', () => {
  // Step 1: Navigate to Files and check login.html
  send(0, 'window.location.hash="#Files";"ok"');
});

let step = 0;
ws.on('message', d => {
  const m = JSON.parse(d);

  if (m.id === 0) {
    setTimeout(() => {
      send(1, `(function(){
        var trs = document.querySelectorAll('table tbody tr, table tr');
        var items = [];
        trs.forEach(function(r){
          var txt = (r.innerText || '').replace(/\\n/g, ' | ').substring(0, 150);
          if (txt.includes('login.html') && !txt.includes('loginold')) {
            items.push(txt);
          }
        });
        return 'login.html rows: ' + items.length + '\\n' + items.join('\\n');
      })()`);
    }, 2500);
  }

  if (m.id === 1) {
    console.log('Files:', m.result?.result?.value);
    // Step 2: Navigate to Terminal and run DHCP lease query for Grandstream
    setTimeout(() => {
      send(2, 'window.location.hash="#Terminal";"ok"');
    }, 1000);
  }

  if (m.id === 2) {
    setTimeout(() => {
      send(3, `(async function(){
        var term = document.getElementById('terminal');
        if (!term) return 'no terminal';
        term.focus();
        // Type DHCP lease print command
        var cmd = '/ip dhcp-server lease print where host-name~"GWN"';
        document.execCommand('insertText', false, cmd + '\\n');
        return 'typed: ' + cmd;
      })()`);
    }, 2000);
  }

  if (m.id === 3) {
    console.log('DHCP cmd:', m.result?.result?.value);
    setTimeout(() => {
      send(4, `(function(){
        var t = document.getElementById('terminal');
        return t ? t.innerText.substring(t.innerText.length - 1000) : 'no terminal';
      })()`);
    }, 3000);
  }

  if (m.id === 4) {
    console.log('DHCP output:', m.result?.result?.value);
    ws.close();
  }
});

ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 25000);