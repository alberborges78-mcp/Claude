from pathlib import Path
import shutil
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
if not Path('starlink-ui.mjs.before-calendar').exists(): shutil.copy2(p,'starlink-ui.mjs.before-calendar')
needle='<small class="sl-disclaimer">Estimativa, não representa cobrança confirmada. Não inclui tributos ou custos ainda não registrados.</small></section>'
insert='<section class="sl-calendar-wrap"><div class="sl-calendar-heading"><div><span class="sl-eyebrow">PLANEJAMENTO DO CICLO</span><h3>Calendário de melhores datas para ativar</h3><small>Selecione um dia para simular o custo e o ponto de equilíbrio.</small></div><div class="sl-legend"><span><i class="sl-dot sl-dot-good"></i> Menor custo</span><span><i class="sl-dot sl-dot-mid"></i> Custo intermediário</span><span><i class="sl-dot sl-dot-high"></i> Custo maior</span></div></div><div class="sl-calendar-grid" id="sl-calendar"></div><div class="sl-calendar-selected" id="sl-calendar-selected">Selecione uma data no calendário.</div></section><small class="sl-disclaimer">Estimativa, não representa cobrança confirmada. Não inclui tributos ou custos ainda não registrados.</small></section>'
assert s.count(needle)==1
s=s.replace(needle,insert)
needle=' update("sl-daily",s.monthly_cents?money(q.estimate_cents/q.days):"—");'
assert s.count(needle)==1
render=''' update("sl-daily",s.monthly_cents?money(q.estimate_cents/q.days):"—");
 const cal=byId("sl-calendar");cal.replaceChildren();
 const cycleStart=new Date(q.start_date+"T00:00:00Z"),cycleEnd=new Date(q.end_date+"T00:00:00Z");
 const weekday=cycleStart.getUTCDay();
 for(let i=0;i<weekday;i++){const blank=document.createElement("div");blank.className="sl-day-blank";cal.append(blank);}
 const totalDays=Math.round((cycleEnd-cycleStart)/86400000);
 for(let i=0;i<totalDays;i++){
  const dt=new Date(cycleStart.getTime()+i*86400000),iso=dt.toISOString().slice(0,10);
  const remaining=Math.max(0,(cycleEnd-dt)/86400000);
  const base=Math.max(0,s.monthly_cents-(s.credit?s.standby_cents:0));
  const cents=Math.round(base*remaining/totalDays);
  const accesses=s.target_cents?Math.ceil(cents/s.target_cents):0;
  const ratio=totalDays?remaining/totalDays:0;
  const level=ratio<=.2?"good":ratio<=.55?"mid":"high";
  const cell=document.createElement("button");cell.type="button";cell.className="sl-day sl-day-"+level+(iso===byId("sl-date").value?" selected":"");
  const num=document.createElement("strong");num.textContent=String(dt.getUTCDate());
  const val=document.createElement("span");val.textContent=money(cents);
  const qty=document.createElement("small");qty.textContent=accesses+" acessos";
  cell.append(num,val,qty);
  cell.title="Ativar em "+slDate(iso)+" · "+money(cents)+" · "+accesses+" acessos para empatar";
  cell.onclick=()=>{byId("sl-date").value=iso;slLoad();};
  cal.append(cell);
 }
 const selectedCost=q.estimate_cents,selectedAccess=s.target_cents?Math.ceil(selectedCost/s.target_cents):0;
 update("sl-calendar-selected","Data selecionada: "+slDate(byId("sl-date").value)+" · custo estimado "+money(selectedCost)+" · ponto de equilíbrio "+selectedAccess+" acessos.");
'''
s=s.replace(needle,render)
p.write_text(s,encoding='utf-8')
css=Path('starlink-professional.css');c=css.read_text(encoding='utf-8')
if '.sl-calendar-wrap' not in c:
 c+='''

#sl-panel .sl-calendar-wrap{margin-top:22px;padding-top:20px;border-top:1px solid rgba(160,190,215,.14)}
#sl-panel .sl-calendar-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin-bottom:14px}
#sl-panel .sl-calendar-heading h3{margin:5px 0;font-size:17px}
#sl-panel .sl-calendar-heading small{color:#9fb1c1}
#sl-panel .sl-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:#aabac9}
#sl-panel .sl-legend span{display:flex;align-items:center;gap:5px}
#sl-panel .sl-dot{width:8px;height:8px;border-radius:50%;display:inline-block}
#sl-panel .sl-dot-good{background:#39b982}.sl-dot-mid{background:#d6a34d}.sl-dot-high{background:#d87575}
#sl-panel .sl-calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px}
#sl-panel .sl-day-blank{min-height:1px}
#sl-panel .sl-day{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;padding:9px 3px;border:1px solid rgba(160,190,215,.13);border-radius:10px;color:#eaf2f8;cursor:pointer}
#sl-panel .sl-day strong{font-size:13px}
#sl-panel .sl-day span{font-size:11px;font-weight:700;white-space:nowrap}
#sl-panel .sl-day small{font-size:9px;color:#b7c7d4;white-space:nowrap}
#sl-panel .sl-day-good{background:rgba(42,169,117,.13);border-color:rgba(42,169,117,.25)}
#sl-panel .sl-day-mid{background:rgba(214,163,77,.11);border-color:rgba(214,163,77,.22)}
#sl-panel .sl-day-high{background:rgba(216,117,117,.10);border-color:rgba(216,117,117,.2)}
#sl-panel .sl-day.selected{outline:2px solid #54c7f2;outline-offset:1px;background:rgba(34,142,190,.24)}
#sl-panel .sl-calendar-selected{margin-top:12px;padding:11px 14px;border-radius:10px;background:rgba(40,132,174,.12);color:#c6e5f3;font-size:12px}
@media(max-width:600px){#sl-panel .sl-calendar-heading{align-items:flex-start;flex-direction:column}#sl-panel .sl-calendar-grid{gap:4px}#sl-panel .sl-day{padding:7px 1px}#sl-panel .sl-day span{font-size:9px}#sl-panel .sl-day small{font-size:8px}}
'''
 css.write_text(c,encoding='utf-8')
print('Calendar added inside financial forecast. Existing single-cycle model preserved.')
