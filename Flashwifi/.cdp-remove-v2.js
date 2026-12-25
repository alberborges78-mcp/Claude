const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');
let step = 0;

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
}

ws.on('open', () => {
  // Step 0: Navigate to Walled Garden
  send(0, 'window.location.hash="#IP:Hotspot.Walled_Garden";"navigated"');
});

ws.on('message', d => {
  const m = JSON.parse(d);
  if (m.id === 0) {
    // Wait for page render then select placeholder row (#2)
    setTimeout(() => {
      send(1, `(function(){
        var rows = document.querySelectorAll('tr');
        for (var i = 0; i < rows.length; i++) {
          if ((rows[i].innerText || '').includes('place hotspot')) {
            var td = rows[i].querySelector('td') || rows[i];
            td.click();
            return 'selected_placeholder_row_' + i;
          }
        }
        return 'placeholder_not_found';
      })()`);
    }, 2000);
  }
  if (m.id === 1) {
    console.log('Select:', m.result?.result?.value);
    // Wait then click Remove button
    setTimeout(() => {
      send(2, `(function(){
        var btns = document.querySelectorAll('button, a, span, div');
        for (var i = 0; i < btns.length; i++) {
          var t = (btns[i].innerText || btns[i].textContent || '').trim();
          if (t === 'Remove') {
            btns[i].click();
            return 'clicked_remove_for_placeholder';
          }
        }
        var allBtns = [];
        btns.forEach(function(b){ var t=(b.innerText||'').trim(); if(t&&t.length<25) allBtns.push(t); });
        return 'remove_not_found_buttons:' + allBtns.slice(0,20).join(',');
      })()`);
    }, 1000);
  }
  if (m.id === 2) {
    console.log('Remove1:', m.result?.result?.value);
    // Wait for dialog/confirm or direct removal, then check state
    setTimeout(() => {
      send(3, `(function(){
        // Check if a confirmation dialog appeared and click OK/Yes
        var okBtns = document.querySelectorAll('button, a, input[type="button"]');
        for (var i = 0; i < okBtns.length; i++) {
          var t = (okBtns[i].innerText || okBtns[i].value || '').trim();
          if (t === 'OK' || t === 'Yes' || t === 'Confirm') {
            okBtns[i].click();
            return 'confirmed_removal';
          }
        }
        // Otherwise just report current table state
        var rows = document.querySelectorAll('tr');
        var items = [];
        rows.forEach(function(r){
          var txt = r.innerText || '';
          if (txt.includes('flashwifi') || txt.includes('place hotspot')) items.push(txt.substring(0,80));
        });
        return 'no_confirm_dialog_remaining_rows:' + items.length + '|' + items.join(';;');
      })()`);
    }, 1500);
  }
  if (m.id === 3) {
    console.log('AfterRemove1:', m.result?.result?.value);
    // Now remove the duplicate flashwifi-api row (#1)
    setTimeout(() => {
      send(4, `(function(){
        var rows = document.querySelectorAll('tr');
        var apiRows = [];
        for (var i = 0; i < rows.length; i++) {
          if ((rows[i].innerText || '').includes('flashwifi-api-homologacao')) {
            apiRows.push(rows[i]);
          }
        }
        if (apiRows.length > 1) {
          var td = apiRows[1].querySelector('td') || apiRows[1];
          td.click();
          return 'selected_duplicate_row';
        }
        return 'no_duplicate_found_count=' + apiRows.length;
      })()`);
    }, 1500);
  }
  if (m.id === 4) {
    console.log('SelectDup:', m.result?.result?.value);
    setTimeout(() => {
      send(5, `(function(){
        var btns = document.querySelectorAll('button, a, span, div');
        for (var i = 0; i < btns.length; i++) {
          var t = (btns[i].innerText || btns[i].textContent || '').trim();
          if (t === 'Remove') {
            btns[i].click();
            return 'clicked_remove_for_duplicate';
          }
        }
        return 'remove_not_found';
      })()`);
    }, 1000);
  }
  if (m.id === 5) {
    console.log('Remove2:', m.result?.result?.value);
    setTimeout(() => {
      send(6, `(function(){
        var okBtns = document.querySelectorAll('button, a, input[type="button"]');
        for (var i = 0; i < okBtns.length; i++) {
          var t = (okBtns[i].innerText || okBtns[i].value || '').trim();
          if (t === 'OK' || t === 'Yes' || t === 'Confirm') {
            okBtns[i].click();
            return 'confirmed_removal_2';
          }
        }
        var rows = document.querySelectorAll('tr');
        var items = [];
        rows.forEach(function(r){
          var txt = r.innerText || '';
          if (txt.includes('flashwifi') || txt.includes('place hotspot')) items.push(txt.substring(0,80));
        });
        return 'final_state_rows:' + items.length + '|' + items.join(';;');
      })()`);
    }, 1500);
  }
  if (m.id === 6) {
    console.log('Final:', m.result?.result?.value);
    ws.close();
  }
});
ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 25000);