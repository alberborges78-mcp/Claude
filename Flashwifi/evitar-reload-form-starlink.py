from pathlib import Path
p=Path('starlink-ui.mjs');s=p.read_text(encoding='utf-8')
needle='''byId("sl-save-settings").onclick=async()=>{'''
insert='''byId("sl-settings").addEventListener("submit",e=>{e.preventDefault();byId("sl-save-settings").click();});
byId("sl-save-settings").onclick=async()=>{'''
assert s.count(needle)==1
p.write_text(s.replace(needle,insert),encoding='utf-8')
print('Settings form now prevents implicit page reload and routes Enter through the same validated save handler.')
