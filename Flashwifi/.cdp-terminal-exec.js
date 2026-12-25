const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
}

// Commands to execute in RouterOS terminal
const commands = [
  '/ip hotspot walled-garden ip-list remove [find comment="place hotspot rules here"]',
  '/ip hotspot walled-garden ip-list print'
];

let cmdIndex = 0;

ws.on('open', () => {
  // Navigate to Terminal
  send(0, 'window.location.hash="#Terminal";"ok"');
});

ws.on('message', d => {
  const m = JSON.parse(d);

  if (m.id === 0) {
    // Wait for terminal to be ready, then type first command
    setTimeout(() => {
      typeCommand(commands[0]);
    }, 2000);
  }

  if (m.id >= 1 && m.id <= 10) {
    console.log('Cmd' + (cmdIndex) + ':', m.result?.result?.value);
    cmdIndex++;
    if (cmdIndex < commands.length) {
      setTimeout(() => {
        typeCommand(commands[cmdIndex]);
      }, 1500);
    } else {
      // All commands sent, wait and read terminal output
      setTimeout(() => {
        send(99, `(function(){
          var term = document.getElementById('terminal');
          return term ? term.innerText.substring(term.innerText.length - 1500) : 'no terminal';
        })()`);
      }, 2000);
    }
  }

  if (m.id === 99) {
    console.log('OUTPUT:', m.result?.result?.value);
    ws.close();
  }
});

function typeCommand(cmd) {
  // Focus the terminal div, then use Input.dispatchKeyEvent to type each character
  const expr = `(function(){
    var term = document.getElementById('terminal');
    if (!term) return 'terminal_not_found';
    term.focus();
    // Use execCommand or direct text insertion
    var text = ${JSON.stringify(cmd)};
    // Simulate typing by inserting text and pressing Enter
    document.execCommand('insertText', false, text + '\\n');
    return 'typed: ' + text;
  })()`;
  send(cmdIndex + 1, expr);
}

ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 30000);