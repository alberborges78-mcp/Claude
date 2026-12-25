from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
old='const weekday=cycleStart.getUTCDay();\n for(let i=0;i<weekday;i++)'
new='const weekday=cycleStart.getUTCDay();\n ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].forEach(label=>{const head=document.createElement("div");head.className="sl-weekday";head.textContent=label;cal.append(head);});\n for(let i=0;i<weekday;i++)'
assert s.count(old)==1
p.write_text(s.replace(old,new),encoding='utf-8')
css=Path('starlink-professional.css');c=css.read_text(encoding='utf-8')
c+='\\n#sl-panel .sl-weekday{padding:5px 0;text-align:center;color:#8fa4b5;font-size:10px;font-weight:700}\\n'
css.write_text(c,encoding='utf-8')
print('Weekday headings added.')
