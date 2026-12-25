from pathlib import Path
p=Path('dashboard-page.mjs');s=p.read_text(encoding='utf-8')
css=Path('starlink-professional.css').read_text(encoding='utf-8')
marker='.sl-calendar-wrap'
if marker not in s:
 assert s.count('</style>')==1
 s=s.replace('</style>',css+'\n</style>')
 p.write_text(s,encoding='utf-8')
print('Calendar styles included in generated dashboard.')
