from pathlib import Path
p=Path('starlink-ui.mjs')
s=p.read_text(encoding='utf-8')
old='actions.append(actionButton("Pausa",()=>{const d=prompt("Data da solicitação de pausa (AAAA-MM-DD)",slToday());if(d)slPost({action:"pause",start_date:c.start_date,date:d});}),actionButton("Valor real"'
new='actions.append(actionButton("Pausa",()=>{const iso=slToday();const initial=iso.split("-").reverse().join("/");const d=prompt("Data da solicitação de pausa (DD/MM/AAAA)",initial);if(d){const m=d.trim().match(/^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/);if(!m){update("sl-status","Use o formato DD/MM/AAAA.");return;}const normalized=m[3]+"-"+m[2]+"-"+m[1];const check=new Date(normalized+"T00:00:00Z");if(!Number.isFinite(check.getTime())||check.toISOString().slice(0,10)!==normalized){update("sl-status","Data inválida. Confira dia, mês e ano.");return;}slPost({action:"pause",start_date:c.start_date,date:normalized});}}),actionButton("Valor real"'
assert s.count(old)==1,s.count(old)
backup=Path('starlink-ui.mjs.before-date-format')
if not backup.exists(): backup.write_text(s,encoding='utf-8')
p.write_text(s.replace(old,new),encoding='utf-8')
print('Pause date now accepts and validates DD/MM/YYYY; API still receives ISO date.')
