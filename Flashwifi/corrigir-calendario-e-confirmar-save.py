from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
old='''  const cents=Math.round(base*remaining/totalDays);
  const accesses=accessesFor(cents);'''
new='''  const proratedCents=Math.round(base*remaining/totalDays);
  const cents=proratedCents+s.standby_cents+other;
  const accesses=accessesFor(cents);'''
assert s.count(old)==1
s=s.replace(old,new)
old=''' const selectedCost=q.estimate_cents,selectedAccess=accessesFor(selectedCost);
 update("sl-calendar-selected","Data selecionada: "+slDate(byId("sl-date").value)+" · custo estimado "+money(selectedCost)+" · acesso a "+money(targetCents)+" · ponto de equilíbrio "+selectedAccess+" acessos.");'''
new=''' const selectedCost=q.estimate_cents+s.standby_cents+other,selectedAccess=accessesFor(selectedCost);
 update("sl-calendar-selected","Data selecionada: "+slDate(byId("sl-date").value)+" · valor aproximado a pagar "+money(selectedCost)+" · acesso a "+money(targetCents)+" · ponto de equilíbrio "+selectedAccess+" acessos.");'''
assert s.count(old)==1
s=s.replace(old,new)
old='''async function slPost(body){if(slBusy)return false;slBusy=true;try{const r=await fetch("/admin/api/starlink-costs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error("HTTP "+r.status+" · "+(detail.error||"save_failed"));}if(body.action==="settings")slDirty.clear();slLoaded=false;await slLoad();update("sl-status",body.action==="settings"?"Configurações salvas e confirmadas pela API.":"Registro salvo.");return true;}catch(error){update("sl-status","Falha ao salvar: "+(error?.message||"erro desconhecido"));return false;}finally{slBusy=false;}}'''
new='''async function slPost(body){if(slBusy)return false;slBusy=true;try{const r=await fetch("/admin/api/starlink-costs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error("HTTP "+r.status+" · "+(detail.error||"save_failed"));}if(body.action==="settings"){const verify=await fetch("/admin/api/starlink-costs?date="+encodeURIComponent(byId("sl-date").value),{cache:"no-store"});if(!verify.ok)throw Error("Salvou, mas não foi possível confirmar a leitura da API (HTTP "+verify.status+").");const saved=await verify.json();const v=saved.settings;if(v.monthly_cents!==body.monthly_cents||v.standby_cents!==body.standby_cents||v.closing_day!==body.closing_day||v.target_cents!==body.target_cents||v.credit!==body.credit)throw Error("A API não confirmou os valores enviados. Acesso: "+slFormatBRL(v.target_cents)+"; enviado: "+slFormatBRL(body.target_cents)+".");slDirty.clear();}slLoaded=false;await slLoad();update("sl-status",body.action==="settings"?"Configurações salvas e conferidas com os valores retornados pelo banco.":"Registro salvo.");return true;}catch(error){update("sl-status","Falha ao salvar: "+(error?.message||"erro desconhecido"));return false;}finally{slBusy=false;}}'''
assert s.count(old)==1
s=s.replace(old,new)
p.write_text(s,encoding='utf-8')
print('Calendar now divides full approximate payable by access price; settings save verifies persisted values via GET.')
