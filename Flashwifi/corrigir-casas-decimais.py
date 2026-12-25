from pathlib import Path
import shutil
p=Path('dashboard-page.mjs');s=p.read_text(encoding='utf-8')
if not Path('dashboard-page.mjs.before-currency-fix').exists(): shutil.copy2(p,'dashboard-page.mjs.before-currency-fix')
old='const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });'
new='const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });'
assert s.count(old)==1,s.count(old)
s=s.replace(old,new)
old='const money = cents => currency.format(cents / 100);'
new='const money = cents => Number.isFinite(Number(cents)) ? currency.format(Number(cents) / 100) : "—";'
assert s.count(old)==1,s.count(old)
p.write_text(s,encoding='utf-8')
print('BRL formatter now enforces exactly two decimal places and handles invalid values.')
