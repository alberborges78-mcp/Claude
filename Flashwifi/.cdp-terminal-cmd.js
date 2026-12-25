const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
}

let phase = 0;

ws.on('open', () => {
  // Navigate to Terminal section in WebFig
  send(0, 'window.location.hash="#Terminal";document.title');
});

ws.on('message', d => {
  const m = JSON.parse(d);

  if (m.id === 0) {
    console.log('Nav:', m.result?.result?.value);
    // Wait for terminal to load, then inspect its structure
    setTimeout(() => {
      send(1, `(function(){
        var hash = window.location.hash;
        var main = document.querySelector('#app') || document.body;
        var bodyText = main ? main.innerText.substring(0, 2000) : 'no main';
        // Also find textarea/input elements for command entry
        var inputs = document.querySelectorAll('textarea, input[type="text"], [contenteditable]');
        var inputInfo = [];
        inputs.forEach(function(el, i) {
          inputInfo.push(i + ': tag=' + el.tagName + ' type=' + (el.type||'') + ' id=' + (el.id||'') + ' class=' + (el.className||'').substring(0,60) + ' editable=' + el.contentEditable);
        });
        return 'Hash: ' + hash + '\\nInputs: ' + inputInfo.length + '\\n' + inputInfo.join('\\n') + '\\n\\nBody preview:\\n' + bodyText.substring(0, 1500);
      })()`);
    }, 3000);
  }

  if (m.id === 1) {
    console.log(m.result?.result?.value);
    ws.close();
  }
});

ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 15000);