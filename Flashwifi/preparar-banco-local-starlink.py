from pathlib import Path
import sqlite3
files=list(Path('.wrangler/state/v3/d1').rglob('*.sqlite'))
candidates=[]
for p in files:
 with sqlite3.connect(str(p)) as db:
  names={r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
  if 'starlink_settings' in names: candidates.append((p,names))
assert len(candidates)==1,candidates
p,names=candidates[0]
assert 'payments' not in names and 'plans' not in names, 'Existing schema: inspect manually'
backup=Path('backup-d1-local-before-schema.sqlite')
assert not backup.exists(), 'Backup already exists'
with sqlite3.connect(str(p)) as db:
 with sqlite3.connect(str(backup)) as dst: db.backup(dst)
 print('Backup created')
 for f in ['schema-preview.sql','plan-admin.sql','checkout-windows.sql','payment-reconciliation.sql','order-contacts.sql','dashboard-telemetry.sql','manual-access.sql','dashboard-asset-names.sql','portal-carousel.sql']:
  db.executescript(Path(f).read_text(encoding='utf-8-sig'))
  print('Applied',f)
 print('Tables',db.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0])
 print('Starlink settings',db.execute('SELECT * FROM starlink_settings').fetchall())
 print('Cycles',db.execute('SELECT count(*) FROM starlink_cycles').fetchone()[0])
 print('Expenses',db.execute('SELECT count(*) FROM operational_expenses').fetchone()[0])
