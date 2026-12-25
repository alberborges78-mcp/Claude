from pathlib import Path
import sqlite3, json, shutil, datetime
root=Path('.wrangler/state/v3/d1/miniflare-D1DatabaseObject')
dbs=[p for p in root.glob('*.sqlite') if p.name!='metadata.sqlite']
assert len(dbs)==1, dbs
dbp=dbs[0]
backup=Path('backup-d1-local-before-archive-fake-cycle.sqlite')
assert not backup.exists(), 'Backup already exists; inspect before retry'
with sqlite3.connect(str(dbp)) as db:
 row=db.execute("SELECT * FROM starlink_cycles WHERE start_date='2026-11-21'").fetchone()
 cols=[x[1] for x in db.execute('PRAGMA table_info(starlink_cycles)')]
 assert row is not None, 'Expected homologation cycle not found'
 rec=dict(zip(cols,row))
 assert rec.get('activation_date')=='2026-12-06' and rec.get('actual_cents')==33000, rec
 with sqlite3.connect(str(backup)) as dst: db.backup(dst)
 archive=Path('starlink-homologacao-arquivada.json')
 assert not archive.exists(), 'Archive already exists; inspect before retry'
 archive.write_text(json.dumps({
  'type':'homologation_only_archived_cycle',
  'archived_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),
  'reason':'Valor real ficticio de R$ 330,00 e ativacao/pausa usados em homologacao; removido do ciclo operacional local para preparar a operacao real.',
  'original_record':rec
 },ensure_ascii=False,indent=2),encoding='utf-8')
 cur=db.execute("DELETE FROM starlink_cycles WHERE start_date='2026-11-21' AND activation_date='2026-12-06' AND actual_cents=33000")
 assert cur.rowcount==1, cur.rowcount
 db.commit()
 print('Archived and removed only the verified fictitious cycle:',rec)
 print('Remaining cycles:',db.execute('SELECT start_date,activation_date,pause_date,estimate_cents,actual_cents FROM starlink_cycles').fetchall())
