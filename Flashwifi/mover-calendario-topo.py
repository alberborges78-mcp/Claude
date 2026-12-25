from pathlib import Path
import shutil
p=Path('starlink-ui.mjs')
s=p.read_text(encoding='utf-8')
if not Path('starlink-ui.mjs.before-calendar-top').exists():
 shutil.copy2(p,'starlink-ui.mjs.before-calendar-top')
start=s.index('<section class="sl-calendar-wrap">')
end=s.index('</section>',start)+len('</section>')
calendar=s[start:end]
s=s[:start]+s[end:]
anchor='<div class="panel-head"><div><h2>Custos operacionais | Starlink</h2><small>Estimativas por ciclo de faturamento, sem alterar sua assinatura.</small></div></div>'
assert s.count(anchor)==1, s.count(anchor)
s=s.replace(anchor,anchor+'\n'+calendar,1)
p.write_text(s,encoding='utf-8')
print('Calendar moved to the top of the Starlink module.')
