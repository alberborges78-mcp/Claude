from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
old='''let slLoaded=false,slSeq=0,slBusy=false;'''
new='''let slLoaded=false,slSeq=0,slBusy=false;
const slDirty=new Set();
["sl-monthly","sl-standby","sl-closing","sl-target","sl-credit"].forEach(id=>{
 const el=byId(id);
 el.addEventListener(el.type==="checkbox"||el.type==="number"?"change":"input",()=>slDirty.add(id));
});'''
assert s.count(old)==1
s=s.replace(old,new)
old='''const editingSettings=["sl-monthly","sl-standby","sl-closing","sl-target","sl-credit"].includes(document.activeElement?.id);
 if(!slLoaded||!editingSettings){byId("sl-monthly").value=s.monthly_cents?slFormatBRL(s.monthly_cents):"";byId("sl-standby").value=slFormatBRL(s.standby_cents);byId("sl-closing").value=s.closing_day;byId("sl-target").value=slFormatBRL(s.target_cents);byId("sl-credit").checked=!!s.credit;slLoaded=true;}'''
new='''if(!slDirty.has("sl-monthly"))byId("sl-monthly").value=s.monthly_cents?slFormatBRL(s.monthly_cents):"";
 if(!slDirty.has("sl-standby"))byId("sl-standby").value=slFormatBRL(s.standby_cents);
 if(!slDirty.has("sl-closing"))byId("sl-closing").value=s.closing_day;
 if(!slDirty.has("sl-target"))byId("sl-target").value=slFormatBRL(s.target_cents);
 if(!slDirty.has("sl-credit"))byId("sl-credit").checked=!!s.credit;
 slLoaded=true;'''
assert s.count(old)==1
s=s.replace(old,new)
old='''async function slPost(body){if(slBusy)return false;slBusy=true;try{const r=await fetch("/admin/api/starlink-costs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error("HTTP "+r.status+" · "+(detail.error||"save_failed"));}slLoaded=false;await slLoad();update("sl-status","Configurações salvas e recarregadas da API.");return true;}catch(error){update("sl-status","Falha ao salvar: "+(error?.message||"erro desconhecido"));return false;}finally{slBusy=false;}}'''
new='''async function slPost(body){if(slBusy)return false;slBusy=true;try{const r=await fetch("/admin/api/starlink-costs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error("HTTP "+r.status+" · "+(detail.error||"save_failed"));}if(body.action==="settings")slDirty.clear();slLoaded=false;await slLoad();update("sl-status",body.action==="settings"?"Configurações salvas e confirmadas pela API.":"Registro salvo.");return true;}catch(error){update("sl-status","Falha ao salvar: "+(error?.message||"erro desconhecido"));return false;}finally{slBusy=false;}}'''
assert s.count(old)==1
s=s.replace(old,new)
p.write_text(s,encoding='utf-8')
print('Per-field dirty tracking implemented.')
