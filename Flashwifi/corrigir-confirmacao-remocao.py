from pathlib import Path
p=Path('starlink-ui.mjs')
lines=p.read_text(encoding='utf-8').splitlines()
for i,line in enumerate(lines):
 if 'tableRows("sl-expenses"' in line:
  lines[i]=' tableRows("sl-expenses",expenses.map(e=>{const action=actionButton("− Remover",()=>{if(confirm("Remover esta despesa: "+e.description+"?"))slPost({action:"delete_expense",id:e.id});});return [slDate(e.expense_date),e.description,money(e.amount_cents),action];}),4,"Sem despesas no ciclo");'
  break
else: raise SystemExit('expense row not found')
p.write_text('\n'.join(lines)+'\n',encoding='utf-8')
print('Fixed expense action syntax.')
