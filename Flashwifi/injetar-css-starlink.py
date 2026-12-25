from pathlib import Path
import shutil
p=Path('dashboard-page.mjs');s=p.read_text(encoding='utf-8')
if not Path('dashboard-page.mjs.before-starlink-professional').exists(): shutil.copy2(p,'dashboard-page.mjs.before-starlink-professional')
css=Path('starlink-professional.css').read_text(encoding='utf-8')
assert s.count('</style>')==1
s=s.replace('</style>',css+'\n</style>')
p.write_text(s,encoding='utf-8')
print('Professional CSS injected.')
