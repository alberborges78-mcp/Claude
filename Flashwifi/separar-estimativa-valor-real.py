from pathlib import Path
import shutil, json, sqlite3, datetime
p=Path('starlink-ui.mjs'); s=p.read_text(encoding='utf-8')
if not Path('starlink-ui.mjs.before-estimate-vs-actual').exists(): shutil.copy2(p,'starlink-ui.mjs.before-estimate-vs-actual')
old='<div class="sl-metric"><span>Starlink / Modo de espera</span><strong id="sl-cost">—</strong></div><div class="sl-metric"><span>Despesas adicionais</span><strong id="sl-other">—</strong></div>'
new='<div class="sl-metric"><span>Custo estimado Starlink + espera</span><strong id="sl-cost">—</strong></div><div class="sl-metric"><span>Valor real da fatura</span><strong id="sl-actual">Não informado</strong></div><div class="sl-metric"><span>Despesas adicionais</span><strong id="sl-other">—</strong></div>'
assert s.count(old)==1
s=s.replace(old,new)
old='const cost=c?(c.actual_cents??(c.standby_cents+c.estimate_cents)):unresolved?null:s.standby_cents;'
new='const estimatedCycleCost=c?(c.standby_cents+c.estimate_cents):unresolved?null:s.standby_cents;\n const actualCycleCost=c?.actual_cents??null;\n const cost=actualCycleCost??estimatedCycleCost;'
assert s.count(old)==1
s=s.replace(old,new)
old='update("sl-revenue",money(revenue));update("sl-cost",cost===null?"Renovação a conferir":money(cost));update("sl-other",money(other));update("sl-profit",cost===null?"Pendente de conferência":money(revenue-cost-other));update("sl-payable",cost===null?"A conferir":money(cost+other));update("sl-payable-note",c&&c.actual_cents!==null?"Cobrança real informada + despesas":"Estimativa Starlink + despesas registradas");'
new='update("sl-revenue",money(revenue));update("sl-cost",estimatedCycleCost===null?"A conferir":money(estimatedCycleCost));update("sl-actual",actualCycleCost===null?"Não informado":money(actualCycleCost));update("sl-other",money(other));update("sl-profit",cost===null?"Pendente de conferência":money(revenue-cost-other));update("sl-payable",cost===null?"A conferir":money(cost+other));update("sl-payable-note",actualCycleCost!==null?"Cobrança real informada + despesas":"Estimativa Starlink + espera + despesas registradas");'
assert s.count(old)==1
s=s.replace(old,new)
p.write_text(s,encoding='utf-8')
print('UI separates estimated cycle cost from actual invoice.')
