const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
}

ws.on('open', () => {
  // Step 1: Click on flash/hotspot/login.html to open it and check content size/preview
  send(0, `(function(){
    window.location.hash = "#Files";
    return "navigated to Files";
  })()`);
});

let step = 0;
ws.on('message', d => {
  const m = JSON.parse(d);

  if (m.id === 0) {
    setTimeout(() => {
      // Find and click login.html row to open editor
      send(1, `(function(){
        var trs = document.querySelectorAll('table tbody tr, table tr');
        for (var i = 0; i < trs.length; i++) {
          var txt = trs[i].innerText || '';
          if (txt.includes('flash/hotspot/login.html') && !txt.includes('loginold') && !txt.includes('alogin') && !txt.includes('rlogin') && !txt.includes('xml/')) {
            var td = trs[i].querySelector('td') || trs[i];
            td.click();
            return 'clicked_login_html_row' + i;
          }
        }
        return 'login_html_not_found';
      })()`);
    }, 2500);
  }

  if (m.id === 1) {
    console.log('Click:', m.result?.result?.value);
    setTimeout(() => {
      // Check if an editor/dialog opened with the file content
      send(2, `(function(){
        var textareas = document.querySelectorAll('textarea');
        var editors = document.querySelectorAll('[contenteditable="true"], .CodeMirror, .monaco-editor, pre, code');
        var result = 'Textareas: ' + textareas.length + ', Editors: ' + editors.length + '\\n';
        textareas.forEach(function(t, i) {
          result += 'TA' + i + ': len=' + t.value.length + ' preview=' + t.value.substring(0, 200) + '\\n';
        });
        editors.forEach(function(e, i) {
          var txt = (e.innerText || e.textContent || '').substring(0, 200);
          result += 'Editor' + i + ': len=' + txt.length + ' preview=' + txt + '\\n';
        });
        // Also check for any modal/dialog
        var modals = document.querySelectorAll('.modal, .dialog, [role="dialog"], .popup');
        result += 'Modals: ' + modals.length + '\\n';
        return result;
      })()`);
    }, 2000);
  }

  if (m.id === 2) {
    console.log('Editor:', m.result?.result?.value);
    // Step 3: Navigate to Terminal and try broader DHCP query
    setTimeout(() => {
      send(3, 'window.location.hash="#Terminal";"ok"');
    }, 1000);
  }

  if (m.id === 3) {
    setTimeout(() => {
      send(4, `(function(){
        var term = document.getElementById('terminal');
        if (!term) return 'no_terminal';
        term.focus();
        return 'terminal_focused';
      })()`);
    }, 2000);
  }

  if (m.id === 4) {
    console.log('Focus:', m.result?.result?.value);
    // Read current terminal output to see if previous command executed
    setTimeout(() => {
      send(5, `(function(){
        var t = document.getElementById('terminal');
        return t ? t.innerText.substring(t.innerText.length - 1500) : 'no terminal';
      })()`);
    }, 1000);
  }

  if (m.id === 5) {
    console.log('Terminal:', m.result?.result?.value);
    ws.close();
  }
});

ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 25000);