const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');

function send(id, method, params) {
  ws.send(JSON.stringify({ id, method, params: params || {} }));
}

// Commands to execute sequentially
const commands = [
  '/ip hotspot walled-garden ip-list remove [find comment="place hotspot rules here"]',
  '/ip hotspot walled-garden ip-list print'
];

let msgId = 0;
let cmdIndex = 0;
let charIndex = 0;
let pendingCallbacks = {};

function nextId() { return ++msgId; }

function typeString(str, callback) {
  let i = 0;
  function typeNext() {
    if (i >= str.length) {
      // Press Enter
      const enterDown = nextId();
      const enterUp = nextId();
      pendingCallbacks[enterUp] = () => { setTimeout(callback, 500); };
      send(enterDown, 'Input.dispatchKeyEvent', {
        type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r',
        windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13
      });
      send(enterUp, 'Input.dispatchKeyEvent', {
        type: 'keyUp', key: 'Enter', code: 'Enter',
        windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13
      });
      return;
    }
    const ch = str[i];
    const downId = nextId();
    const upId = nextId();
    pendingCallbacks[upId] = () => { i++; typeNext(); };
    send(downId, 'Input.dispatchKeyEvent', {
      type: 'keyDown', key: ch, text: ch
    });
    send(upId, 'Input.dispatchKeyEvent', {
      type: 'keyUp', key: ch
    });
  }
  typeNext();
}

ws.on('open', () => {
  // Focus the terminal first
  const focusId = nextId();
  pendingCallbacks[focusId] = () => {
    console.log('Terminal focused, typing command 1...');
    typeString(commands[0], () => {
      console.log('Command 1 sent, waiting for output...');
      setTimeout(() => {
        console.log('Typing command 2...');
        typeString(commands[1], () => {
          console.log('Command 2 sent, reading output...');
          setTimeout(() => {
            const readId = nextId();
            pendingCallbacks[readId] = null; // final
            send(readId, 'Runtime.evaluate', {
              expression: '(function(){ var t = document.getElementById("terminal"); return t ? t.innerText.substring(t.innerText.length - 2000) : "no terminal"; })()',
              returnByValue: true
            });
          }, 2000);
        });
      }, 1500);
    });
  };
  send(focusId, 'Runtime.evaluate', {
    expression: '(function(){ var t = document.getElementById("terminal"); if(t){t.focus();return "focused"} return "not found"})()',
    returnByValue: true
  });
});

ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id && pendingCallbacks[m.id]) {
    const cb = pendingCallbacks[m.id];
    delete pendingCallbacks[m.id];
    if (cb) cb();
  }
  // Capture Runtime.evaluate results for final output
  if (m.result && m.result.result && m.result.result.value && typeof m.result.result.value === 'string' && m.result.result.value.length > 100) {
    console.log('OUTPUT:', m.result.result.value);
    ws.close();
  }
});

ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 45000);