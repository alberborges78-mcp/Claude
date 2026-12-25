const cost=28000;
for(const target of [1000,500]){
 const count=Math.ceil(cost/target);
 console.log('Valor por acesso R$ '+(target/100).toFixed(2)+' => '+count+' acessos');
}
import fs from 'node:fs';
const s=fs.readFileSync('starlink-ui.mjs','utf8');
if(!s.includes('const targetCents=Number.isInteger(enteredTarget)&&enteredTarget>0?enteredTarget:s.target_cents;')) throw Error('target input not used');
if(!s.includes('const accessesFor=cents=>targetCents>0?Math.ceil(Math.max(0,cents)/targetCents):0;')) throw Error('access calculation missing');
if(!s.includes('byId("sl-target").addEventListener("input",()=>{clearTimeout(slTargetTimer);slTargetTimer=setTimeout(slLoad,400);});')) throw Error('live update missing');
if(!s.includes('const cents=(iso===byId("sl-date").value&&cost!==null?cost:proratedCents+s.standby_cents)+other;')) throw Error('calendar uses payable cost');
if(!s.includes('update("sl-goal",s.monthly_cents?selectedAccess+" acessos":"—");')) throw Error('goal uses selectedAccess');
console.log('PASS: live input and target-cent calculation are present');
