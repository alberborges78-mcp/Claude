from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
old='<button class="primary">Salvar configurações</button>'
new='<button class="primary" id="sl-save-settings" type="button">Salvar configurações</button>'
if old in s:s=s.replace(old,new)
start=s.index('byId("sl-settings").onsubmit=e=>{')
end=s.index('byId("sl-date").onchange=slLoad;',start)
block='''byId("sl-save-settings").onclick=async()=>{
 const monthly=slCents("sl-monthly"),standby=slCents("sl-standby"),target=slCents("sl-target"),closing=Number(byId("sl-closing").value);
 if(!Number.isInteger(monthly)||monthly<1||monthly>100000000||!Number.isInteger(standby)||standby<0||standby>100000000||!Number.isInteger(target)||target<1||target>100000000||!Number.isInteger(closing)||closing<1||closing>28){update("sl-status","Confira os valores. Use, por exemplo, 600,00 ou 600.00.");return;}
 ["sl-monthly","sl-standby","sl-target"].forEach(id=>byId(id).value=slFormatBRL(slCents(id)));
 await slPost({action:"settings",monthly_cents:monthly,standby_cents:standby,closing_day:closing,target_cents:target,credit:byId("sl-credit").checked?1:0});
};
'''
s=s[:start]+block+s[end:]
old='async function slPost(body){if(slBusy)return;slBusy=true;try{const r=await fetch("/admin/api/starlink-costs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error(detail.error||"save_failed");}update("sl-status","Registro salvo.");slLoaded=false;await slLoad();}catch{update("sl-status","Não foi possível salvar. Confira os campos e as datas.");}finally{slBusy=false;}}'
new='''async function slPost(body){if(slBusy)return false;slBusy=true;try{const r=await fetch("/admin/api/starlink-costs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error("HTTP "+r.status+" · "+(detail.error||"save_failed"));}slLoaded=false;await slLoad();update("sl-status","Configurações salvas e recarregadas da API.");return true;}catch(error){update("sl-status","Falha ao salvar: "+(error?.message||"erro desconhecido"));return false;}finally{slBusy=false;}}'''
assert old in s
s=s.replace(old,new)
p.write_text(s,encoding='utf-8')
print('Explicit save button and API diagnostics implemented.')
