from pathlib import Path
import shutil
def edit(file, pairs):
 p=Path(file)
 s=p.read_text(encoding='utf-8')
 for old,new in pairs:
  if new in s: continue
  assert s.count(old)==1, (file,old,s.count(old))
  s=s.replace(old,new)
 backup=Path(file+'.before-starlink')
 if not backup.exists(): shutil.copy2(p,backup)
 p.write_text(s,encoding='utf-8')
edit('dashboard-page.mjs',[
 ('export function adminSidebar','import { costOverview, costPanel, costScript } from "./starlink-ui.mjs";\n\nexport function adminSidebar'),
 ('<article class="panel"><div class="panel-head"><div><h2>Uso da conexão','${costOverview}<article class="panel"><div class="panel-head"><div><h2>Uso da conexão'),
 ('</article></div></section>\n</main></div>','</article></div>${costPanel}</section>\n</main></div>'),
 ('</script>\n</html>','${costScript}\n</script>\n</html>')])
edit('worker.test.mjs',[
 ('.replace(\'"./manual-access.mjs"\', JSON.stringify(new URL(\'./manual-access.mjs\', import.meta.url).href));','.replace(\'"./manual-access.mjs"\', JSON.stringify(new URL(\'./manual-access.mjs\', import.meta.url).href))\n  .replace(\'"./starlink-costs.mjs"\', JSON.stringify(new URL(\'./starlink-costs.mjs\', import.meta.url).href));')])
s=Path('worker.js').read_text(encoding='utf-8')
assert s.count('import { costsAdmin }')==1
assert s.count('return costsAdmin(request, env.DB, url, json)')==1
print('Integration complete')
