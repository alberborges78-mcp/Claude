const http = require('http');
const WebSocket = require('ws');
http.get('http://127.0.0.1:9222/json/list', res => {
 let raw=''; res.on('data', c=>raw+=c); res.on('end',()=>{
  const tabs=JSON.parse(raw);
  const tab=tabs.find(t=>t.type==='page' && t.url.startsWith('https://wifi.sevenservicos-ap.com.br/admin/'));
  if(!tab){console.error('Aba administrativa autenticada nao encontrada no Chrome CDP');process.exit(2);}
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  ws.on('open',()=>{
   const expression = `(async()=>{const date=new Date(Date.now()-10800000).toISOString().slice(0,10);const r=await fetch('/admin/api/starlink-costs?date='+date,{cache:'no-store',credentials:'same-origin'});const text=await r.text();return JSON.stringify({url:location.href,date,status:r.status,ok:r.ok,contentType:r.headers.get('content-type'),body:text.slice(0,5000),calendarCells:document.querySelectorAll('#sl-calendar .sl-day').length,statusMessage:document.querySelector('#sl-status')?.textContent,scriptCount:[...document.scripts].filter(s=>s.textContent.includes('slLoad')).length});})()`;
   ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
  });
  ws.on('message',d=>{const m=JSON.parse(d);if(m.id===1){console.log(JSON.stringify(m.result?.result?.value ?? m.result,null,2));ws.close();}});
  ws.on('error',e=>{console.error(e.message);process.exit(1)});
  setTimeout(()=>process.exit(3),10000);
 });
}).on('error',e=>{console.error(e.message);process.exit(1)});
