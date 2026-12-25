import { spawn } from 'node:child_process';
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
async function run(force) {
  const port = force ? 9224 : 9223;
  const profile = 'C:\\Temp\\flashwifi-motion-' + port;
  const args = ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=' + port,'--user-data-dir=' + profile];
  if (force) args.push('--force-prefers-reduced-motion=no-preference');
  args.push('https://flashwifi.sevenservicos-ap.com.br/?runtime-diagnostic=1');
  const child = spawn(edge,args,{stdio:'ignore',windowsHide:true});
  try {
    let targets=[];
    for(let i=0;i<40;i++){try{const r=await fetch('http://127.0.0.1:' + port + '/json/list');targets=await r.json();if(targets.some(x=>x.type==='page'&&x.webSocketDebuggerUrl))break;}catch{}await new Promise(r=>setTimeout(r,250));}
    const target=targets.find(x=>x.type==='page'&&x.webSocketDebuggerUrl);
    if(!target) throw new Error('CDP target unavailable');
    const ws=new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    let id=0; const pending=new Map();
    ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
    const send=(method,params={})=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);ws.send(JSON.stringify({id:n,method,params}));});
    await send('Runtime.enable');
    const expression="(async()=>{await new Promise(r=>setTimeout(r,1800));const sels=['.hero-copy','.hero-visual','.hero-glow','.ring-one','.ring-two','.hero-signal','.hero-chip','.trust-item','.audience-card','.equipment-card'];const styles=Object.fromEntries(sels.map(s=>{const e=document.querySelector(s);if(!e)return[s,null];const c=getComputedStyle(e);return[s,{animationName:c.animationName,animationDuration:c.animationDuration,opacity:c.opacity,transform:c.transform}]}));return {url:location.href,readyState:document.readyState,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,motionReady:document.documentElement.classList.contains('motion-ready'),revealCount:document.querySelectorAll('[data-reveal]').length,visibleRevealCount:document.querySelectorAll('[data-reveal].is-visible').length,styles,resources:[...performance.getEntriesByType('resource')].filter(x=>/styles.css|script.js/.test(x.name)).map(x=>({name:x.name,duration:x.duration,transferSize:x.transferSize}))}})()";
    const response=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    ws.close(); child.kill();
    return response.result?.result?.value ?? response.result;
  } finally {try{child.kill();}catch{}}
}
(async()=>{for(const force of [false,true]){try{console.log(JSON.stringify({forceNoPreference:force,result:await run(force)},null,2));}catch(e){console.log(JSON.stringify({forceNoPreference:force,error:String(e)}));}}})().catch(e=>{console.error(e);process.exit(1)});