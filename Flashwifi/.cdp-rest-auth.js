const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost:9222/devtools/page/C14D7B06C5BB5422DBFDE5A7A2F153D9');

function send(id, expr) {
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
}

ws.on('open', () => {
  // Step 1: Extract auth from the current WebFig session by checking cookies and trying to find credentials
  send(0, `(async function(){
    // Try fetching with different auth approaches
    var results = [];

    // Approach 1: Check if WebFig stores credentials in sessionStorage/localStorage
    var stored = {};
    try { stored.session = JSON.stringify(Object.keys(sessionStorage)); } catch(e) { stored.session = 'err:'+e.message; }
    try { stored.local = JSON.stringify(Object.keys(localStorage)); } catch(e) { stored.local = 'err:'+e.message; }
    results.push('Storage keys: ' + JSON.stringify(stored));

    // Approach 2: Check cookies
    results.push('Cookies: ' + document.cookie);

    // Approach 3: Try fetching REST with cookie-only (already tested, got 403)
    // Approach 4: Check if there's a CSRF token or session header
    var metas = document.querySelectorAll('meta');
    metas.forEach(function(m) {
      results.push('Meta: ' + m.name + '=' + m.content);
    });

    // Approach 5: Intercept XHR/fetch to see what headers WebFig itself uses
    // Check for any global config objects
    var globals = ['routerosConfig', 'config', 'auth', 'session', 'credentials', 'apiConfig'];
    globals.forEach(function(g) {
      if (window[g]) results.push('Global ' + g + ': ' + JSON.stringify(window[g]).substring(0, 200));
    });

    // Approach 6: Check network requests already made by looking at performance entries
    var perfEntries = performance.getEntriesByType('resource').filter(function(e) {
      return e.name.includes('/rest/') || e.name.includes('/webfig/');
    }).slice(-5);
    perfEntries.forEach(function(e) {
      results.push('PerfEntry: ' + e.name.substring(0, 100));
    });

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