const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
}

let phase = 0;

ws.on('open', () => {
  // Ensure we are on Walled Garden page
  send(0, 'window.location.hash="#IP:Hotspot.Walled_Garden";"ok"');
});

ws.on('message', d => {
  const m = JSON.parse(d);

  if (m.id === 0) {
    // Wait for render, then click row3 (placeholder "place hotspot rules here")
    setTimeout(() => {
      send(1, `(function(){
        var trs = document.querySelectorAll('table tbody tr, table tr');
        for (var i = 0; i < trs.length; i++) {
          if ((trs[i].innerText || '').includes('place hotspot')) {
            var td = trs[i].querySelector('td') || trs[i];
            td.click();
            return 'selected_placeholder_row' + i;
          }
        }
        return 'placeholder_not_found';
      })()`);
    }, 2000);
  }

  if (m.id === 1) {
    console.log('Select placeholder:', m.result?.result?.value);
    // Click #remove-btn
    setTimeout(() => {
      send(2, `(function(){
        var btn = document.getElementById('remove-btn');
        if (btn) { btn.click(); return 'clicked_remove_btn'; }
        return 'remove_btn_not_found';
      })()`);
    }, 800);
  }

  if (m.id === 2) {
    console.log('Remove placeholder:', m.result?.result?.value);
    // Wait for confirm dialog and click OK
    setTimeout(() => {
      send(3, `(function(){
        var btns = document.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
          var t = (btns[i].innerText || '').trim();
          if (t === 'OK') { btns[i].click(); return 'confirmed_ok'; }
        }
        return 'ok_not_found';
      })()`);
    }, 1000);
  }

  if (m.id === 3) {
    console.log('Confirm placeholder:', m.result?.result?.value);
    // Now select the duplicate row (second flashwifi-api row)
    setTimeout(() => {
      send(4, `(function(){
        var trs = document.querySelectorAll('table tbody tr, table tr');
        var apiRows = [];
        for (var i = 0; i < trs.length; i++) {
          if ((trs[i].innerText || '').includes('flashwifi-api-homologacao')) {
            apiRows.push(trs[i]);
          }
        }
        if (apiRows.length > 1) {
          var td = apiRows[1].querySelector('td') || apiRows[1];
          td.click();
          return 'selected_duplicate_row';
        }
        return 'duplicate_not_found_count=' + apiRows.length;
      })()`);
    }, 1500);
  }

  if (m.id === 4) {
    console.log('Select duplicate:', m.result?.result?.value);
    // Click #remove-btn again
    setTimeout(() => {
      send(5, `(function(){
        var btn = document.getElementById('remove-btn');
        if (btn) { btn.click(); return 'clicked_remove_btn_2'; }
        return 'remove_btn_not_found';
      })()`);
    }, 800);
  }

  if (m.id === 5) {
    console.log('Remove duplicate:', m.result?.result?.value);
    // Confirm
    setTimeout(() => {
      send(6, `(function(){
        var btns = document.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
          var t = (btns[i].innerText || '').trim();
          if (t === 'OK') { btns[i].click(); return 'confirmed_ok_2'; }
        }
        return 'ok_not_found';
      })()`);
    }, 1000);
  }

  if (m.id === 6) {
    console.log('Confirm duplicate:', m.result?.result?.value);
    // Final verification
    setTimeout(() => {
      send(7, `(function(){
        var trs = document.querySelectorAll('table tbody tr, table tr');
        var items = [];
        trs.forEach(function(r){
          var txt = r.innerText || '';
          if (txt.includes('flashwifi') || txt.includes('place hotspot')) {
            items.push(txt.substring(0, 100));
          }
        });
        return 'FINAL_ROWS:' + items.length + '|' + items.join(';;');
      })()`);
    }, 1500);
  }

  if (m.id === 7) {
    console.log(m.result?.result?.value);
    ws.close();
  }
});

ws.on('error', e => { console.error(e.message); process.exit(1); });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 25000);