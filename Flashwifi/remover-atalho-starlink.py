from pathlib import Path
p=Path('dashboard-page.mjs');s=p.read_text(encoding='utf-8')
assert s.count('$'+'{costOverview}')==1
s=s.replace('$'+'{costOverview}','')
s=s.replace('import { costOverview, costPanel, costScript } from "./starlink-ui.mjs";','import { costPanel, costScript } from "./starlink-ui.mjs";')
p.write_text(s,encoding='utf-8')
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
s=s.replace('export const costOverview = \'<article class="panel"><h2>Starlink · Custos operacionais</h2><p id="sl-overview">Consultando ciclo...</p><button id="sl-open" type="button">Ver custos e simular</button></article>\';\n','')
start=s.index(' const active=cycles.find(');end=s.index(' tableRows("sl-expenses"',start);s=s[:start]+s[end:]
s=s.replace('update("sl-status","Não foi possível consultar os custos. Confira o banco local.");update("sl-overview","Custos indisponíveis");','update("sl-status","Não foi possível consultar os custos. Confira o banco local.");')
start=s.index('byId("sl-open").onclick=');end=s.index('\n',start);s=s[:start]+s[end+1:]
p.write_text(s,encoding='utf-8')
print('OK')
