from pathlib import Path
p=Path('starlink-ui.mjs')
s=p.read_text(encoding='utf-8')
old=''' const other=expenses.reduce((a,b)=>a+b.amount_cents,0);
 const alert='''
new=''' const other=expenses.reduce((a,b)=>a+b.amount_cents,0);
 const enteredTarget=slCents("sl-target");
 const targetCents=Number.isInteger(enteredTarget)&&enteredTarget>0?enteredTarget:s.target_cents;
 const accessesFor=cents=>targetCents>0?Math.ceil(Math.max(0,cents)/targetCents):0;
 const alert='''
assert s.count(old)==1,s.count(old)
s=s.replace(old,new)
s=s.replace('const accesses=s.target_cents?Math.ceil(cents/s.target_cents):0;','const accesses=accessesFor(cents);')
s=s.replace('const selectedCost=q.estimate_cents,selectedAccess=s.target_cents?Math.ceil(selectedCost/s.target_cents):0;','const selectedCost=q.estimate_cents,selectedAccess=accessesFor(selectedCost);')
s=s.replace('update("sl-calendar-selected","Data selecionada: "+slDate(byId("sl-date").value)+" · custo estimado "+money(selectedCost)+" · ponto de equilíbrio "+selectedAccess+" acessos.");','update("sl-calendar-selected","Data selecionada: "+slDate(byId("sl-date").value)+" · custo estimado "+money(selectedCost)+" · acesso a "+money(targetCents)+" · ponto de equilíbrio "+selectedAccess+" acessos.");')
s=s.replace('update("sl-goal",s.monthly_cents?Math.ceil((q.estimate_cents+s.standby_cents+other)/s.target_cents)+" acessos":"—");','update("sl-goal",s.monthly_cents?accessesFor(q.estimate_cents+s.standby_cents+other)+" acessos":"—");')
old='''byId("sl-date").onchange=slLoad;
byId("sl-activate").onclick='''
new='''byId("sl-date").onchange=slLoad;
byId("sl-target").addEventListener("input",()=>slLoad());
byId("sl-activate").onclick='''
assert s.count(old)==1
s=s.replace(old,new)
p.write_text(s,encoding='utf-8')
print('Calendar access break-even now uses live BRL input and persisted target cents.')
