from pathlib import Path
files=['dashboard-page.mjs','starlink-professional.css']
repls={
'#sl-panel .sl-day-red{background:rgba(216,117,117,.13);border-color:rgba(216,117,117,.3);box-shadow:0 2px 6px rgba(216,117,117,.18)}':'#sl-panel .sl-day-red{background:linear-gradient(145deg,rgba(225,65,75,.38),rgba(130,32,43,.32));border-color:rgba(255,105,115,.72);box-shadow:0 5px 14px rgba(225,55,70,.28),inset 0 1px 0 rgba(255,190,195,.18)}',
'#sl-panel .sl-day-orange{background:rgba(214,163,77,.12);border-color:rgba(214,163,77,.28);box-shadow:0 2px 6px rgba(214,163,77,.16)}':'#sl-panel .sl-day-orange{background:linear-gradient(145deg,rgba(245,145,35,.38),rgba(150,78,18,.32));border-color:rgba(255,170,75,.75);box-shadow:0 5px 14px rgba(245,135,25,.27),inset 0 1px 0 rgba(255,220,175,.18)}',
'#sl-panel .sl-day-green{background:rgba(42,169,117,.13);border-color:rgba(42,169,117,.28);box-shadow:0 2px 6px rgba(42,169,117,.16)}':'#sl-panel .sl-day-green{background:linear-gradient(145deg,rgba(25,170,110,.38),rgba(12,95,70,.34));border-color:rgba(65,215,155,.72);box-shadow:0 5px 14px rgba(25,185,120,.26),inset 0 1px 0 rgba(175,255,220,.16)}',
'#sl-panel .sl-day.selected{outline:2px solid #54c7f2;outline-offset:1px;background:rgba(34,142,190,.24)}':'#sl-panel .sl-day.selected{outline:2px solid #54c7f2;outline-offset:1px;filter:brightness(1.16);box-shadow:0 0 0 2px rgba(84,199,242,.20),0 7px 18px rgba(0,0,0,.28)}'
}
for f in files:
 p=Path(f); s=p.read_text(encoding='utf-8'); n=0
 for a,b in repls.items():
  n+=s.count(a); s=s.replace(a,b)
 if n<4: raise SystemExit(f'{f}: expected 4 replacements, got {n}')
 p.write_text(s,encoding='utf-8')
 print(f'{f}: {n} visual rules updated')
