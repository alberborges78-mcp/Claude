from pathlib import Path
files=['dashboard-page.mjs','starlink-professional.css']
old='@media(max-width:600px){#sl-panel .sl-calendar-heading{align-items:flex-start;flex-direction:column}#sl-panel .sl-calendar-grid{gap:4px}#sl-panel .sl-day{padding:7px 1px}#sl-panel .sl-day span{font-size:9px}#sl-panel .sl-day small{font-size:8px}}'
new='''@media(max-width:600px){
#sl-panel .sl-calendar-heading{align-items:flex-start;flex-direction:column}
#sl-panel .sl-calendar-grid{grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;width:100%;min-width:0}
#sl-panel .sl-day,#sl-panel .sl-weekday{min-width:0;max-width:100%;overflow:hidden}
#sl-panel .sl-day{padding:7px 1px;gap:3px;border-radius:7px}
#sl-panel .sl-day strong{font-size:11px;line-height:1.1}
#sl-panel .sl-day span{font-size:clamp(6px,2.1vw,9px);line-height:1.15;white-space:normal;overflow-wrap:anywhere;word-break:break-word;max-width:100%;letter-spacing:-.25px}
#sl-panel .sl-day small{font-size:clamp(6px,1.9vw,8px);line-height:1.1;white-space:normal;overflow-wrap:anywhere;max-width:100%}
#sl-panel .sl-weekday{font-size:9px;padding:4px 0}
}
@media(max-width:380px){
#sl-panel .sl-calendar-grid{gap:2px}
#sl-panel .sl-day{padding:6px 0}
#sl-panel .sl-day span{font-size:6.5px;letter-spacing:-.35px}
#sl-panel .sl-day small{font-size:6px}
}
'''
for f in files:
 p=Path(f); s=p.read_text(encoding='utf-8')
 if old not in s: raise SystemExit(f'Bloco mobile esperado nao encontrado em {f}')
 p.write_text(s.replace(old,new),encoding='utf-8')
 print(f'Atualizado: {f}')
