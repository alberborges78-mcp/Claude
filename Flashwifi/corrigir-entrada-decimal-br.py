from pathlib import Path
import shutil
p=Path('starlink-ui.mjs'); s=p.read_text(encoding='utf-8')
if not Path('starlink-ui.mjs.before-decimal-input').exists(): shutil.copy2(p,'starlink-ui.mjs.before-decimal-input')
repls=[
('id="sl-monthly" type="number" min="0.01" max="1000000" step=".01" required','id="sl-monthly" type="text" inputmode="decimal" autocomplete="off" placeholder="600,00" required'),
('id="sl-standby" type="number" min="0" step=".01" required','id="sl-standby" type="text" inputmode="decimal" autocomplete="off" placeholder="36,00" required'),
('id="sl-target" type="number" min=".01" step=".01" required','id="sl-target" type="text" inputmode="decimal" autocomplete="off" placeholder="5,00" required'),
('id="sl-amount" type="number" min=".01" step=".01" placeholder="0,00" required','id="sl-amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" required'),
('const slCents=id=>Math.round(Number(byId(id).value)*100);','''const slParseBRL=value=>{
 let raw=String(value??"").trim().replace(/R\\$/gi,"").replace(/\\s/g,"");
 if(!raw)return NaN;
 if(raw.includes(",")&&raw.includes("."))raw=raw.replace(/\\./g,"").replace(",",".");
 else if(raw.includes(","))raw=raw.replace(",",".");
 if(!/^\\d+(\\.\\d{0,2})?$/.test(raw))return NaN;
 const n=Number(raw);
 return Number.isFinite(n)?Math.round(n*100):NaN;
};
const slFormatBRL=cents=>(Number(cents)/100).toFixed(2).replace(".",",");
const slCents=id=>slParseBRL(byId(id).value);
const slBindDecimal=id=>{
 const el=byId(id);
 el.addEventListener("blur",()=>{const cents=slParseBRL(el.value);if(Number.isFinite(cents))el.value=slFormatBRL(cents);});
};'''),
('byId("sl-date").value=slToday();byId("sl-exp-date").value=slToday();','''byId("sl-date").value=slToday();byId("sl-exp-date").value=slToday();
["sl-monthly","sl-standby","sl-target","sl-amount"].forEach(slBindDecimal);'''),
('byId("sl-monthly").value=s.monthly_cents?s.monthly_cents/100:"";byId("sl-standby").value=s.standby_cents/100;byId("sl-closing").value=s.closing_day;byId("sl-target").value=s.target_cents/100;','byId("sl-monthly").value=s.monthly_cents?slFormatBRL(s.monthly_cents):"";byId("sl-standby").value=slFormatBRL(s.standby_cents);byId("sl-closing").value=s.closing_day;byId("sl-target").value=slFormatBRL(s.target_cents);'),
('if(!r.ok)throw Error();update("sl-status","Registro salvo.");','if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error(detail.error||"save_failed");}update("sl-status","Registro salvo.");'),
('byId("sl-settings").onsubmit=e=>{e.preventDefault();slPost({action:"settings",monthly_cents:slCents("sl-monthly"),standby_cents:slCents("sl-standby"),closing_day:Number(byId("sl-closing").value),target_cents:slCents("sl-target"),credit:byId("sl-credit").checked?1:0});};','''byId("sl-settings").onsubmit=e=>{
 e.preventDefault();
 const monthly=slCents("sl-monthly"),standby=slCents("sl-standby"),target=slCents("sl-target"),closing=Number(byId("sl-closing").value);
 if(!Number.isInteger(monthly)||monthly<1||monthly>100000000||!Number.isInteger(standby)||standby<0||standby>100000000||!Number.isInteger(target)||target<1||target>100000000||!Number.isInteger(closing)||closing<1||closing>28){update("sl-status","Confira os valores. Use, por exemplo, 600,00 ou 600.00.");return;}
 ["sl-monthly","sl-standby","sl-target"].forEach(id=>byId(id).value=slFormatBRL(slCents(id)));
 slPost({action:"settings",monthly_cents:monthly,standby_cents:standby,closing_day:closing,target_cents:target,credit:byId("sl-credit").checked?1:0});
};'''),
('byId("sl-expense").onsubmit=e=>{e.preventDefault();slPost({action:"expense",date:byId("sl-exp-date").value,description:byId("sl-desc").value,amount_cents:slCents("sl-amount")});};','''byId("sl-expense").onsubmit=e=>{
 e.preventDefault();const amount=slCents("sl-amount");
 if(!Number.isInteger(amount)||amount<1||amount>100000000){update("sl-status","Informe um valor válido, por exemplo 34,50.");return;}
 byId("sl-amount").value=slFormatBRL(amount);
 slPost({action:"expense",date:byId("sl-exp-date").value,description:byId("sl-desc").value,amount_cents:amount});
};''')
]
for old,new in repls:
 count=s.count(old)
 assert count==1,(old[:90],count)
 s=s.replace(old,new)
p.write_text(s,encoding='utf-8')
print('Decimal inputs now accept comma/dot and persist exact cents.')
