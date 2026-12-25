from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
old='''if(!slLoaded){byId("sl-monthly").value=s.monthly_cents?slFormatBRL(s.monthly_cents):"";byId("sl-standby").value=slFormatBRL(s.standby_cents);byId("sl-closing").value=s.closing_day;byId("sl-target").value=slFormatBRL(s.target_cents);byId("sl-credit").checked=!!s.credit;slLoaded=true;}'''
new='''const editingSettings=["sl-monthly","sl-standby","sl-closing","sl-target","sl-credit"].includes(document.activeElement?.id);
 if(!slLoaded||!editingSettings){byId("sl-monthly").value=s.monthly_cents?slFormatBRL(s.monthly_cents):"";byId("sl-standby").value=slFormatBRL(s.standby_cents);byId("sl-closing").value=s.closing_day;byId("sl-target").value=slFormatBRL(s.target_cents);byId("sl-credit").checked=!!s.credit;slLoaded=true;}'''
assert s.count(old)==1
s=s.replace(old,new)
old='''if(!Number.isInteger(monthly)||monthly<1||monthly>100000000||!Number.isInteger(standby)||standby<0||standby>100000000||!Number.isInteger(target)||target<1||target>100000000||!Number.isInteger(closing)||closing<1||closing>28){update("sl-status","Confira os valores. Use, por exemplo, 600,00 ou 600.00.");return;}'''
new='''const invalid=![["Plano Viagem",monthly,1,100000000],["Modo de espera",standby,0,100000000],["Valor por acesso",target,1,100000000]].find(([,v,min,max])=>Number.isInteger(v)&&v>=min&&v<=max);
 const bad=[["Plano Viagem",monthly,1,100000000],["Modo de espera",standby,0,100000000],["Valor por acesso",target,1,100000000]].find(([,v,min,max])=>!Number.isInteger(v)||v<min||v>max);
 if(bad||!Number.isInteger(closing)||closing<1||closing>28){update("sl-status",bad?"Valor inválido em "+bad[0]+": "+byId(bad[0]==="Plano Viagem"?"sl-monthly":bad[0]==="Modo de espera"?"sl-standby":"sl-target").value+". Use 600,00 ou 5,00.":"Dia de fechamento inválido.");return;}'''
assert s.count(old)==1
s=s.replace(old,new)
p.write_text(s,encoding='utf-8')
print('Settings now resync from API when not being edited; validation identifies the exact invalid field.')
