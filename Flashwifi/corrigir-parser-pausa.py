from pathlib import Path
p=Path('starlink-ui.mjs')
s=p.read_text(encoding='utf-8')
a=s.index('const m=d.trim().match(')
b=s.index('const check=new Date(normalized',a)
old=s[a:b]
new='const parts=d.trim().split("/");if(parts.length!==3||parts[0].length!==2||parts[1].length!==2||parts[2].length!==4||parts.some(x=>!/^\\\\d+$/.test(x))){update("sl-status","Use o formato DD/MM/AAAA.");return;}const normalized=parts[2]+"-"+parts[1]+"-"+parts[0];'
s=s[:a]+new+s[b:]
p.write_text(s,encoding='utf-8')
print('Replaced pause date parser')
