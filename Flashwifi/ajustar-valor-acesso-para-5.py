from pathlib import Path
import sqlite3, shutil
db=next(Path('.wrangler/state/v3/d1/miniflare-D1DatabaseObject').glob('*.sqlite'))
backup=Path('backup-starlink-target-before-r5.sqlite')
assert not backup.exists(), 'Backup already exists'
shutil.copy2(db,backup)
with sqlite3.connect(db) as c:
 row=c.execute('SELECT target_cents FROM starlink_settings WHERE id=1').fetchone()
 assert row and row[0]==1000, row
 c.execute('UPDATE starlink_settings SET target_cents=500 WHERE id=1')
 c.commit()
 print('target_cents:',c.execute('SELECT target_cents FROM starlink_settings WHERE id=1').fetchone()[0])
print('Backup:',backup)
