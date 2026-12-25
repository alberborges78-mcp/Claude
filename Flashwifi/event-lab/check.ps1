$ErrorActionPreference='Continue'
$failed=$false
$env:NODE_DISABLE_COMPILE_CACHE='1'
foreach($file in 'worker.test.mjs','webhook-relay/relay.test.mjs','portal.test.cjs','testar-calculo-acessos.mjs','event-lab/lab.test.mjs','event-lab/load.mjs'){
  node --permission --allow-fs-read=. --require ./event-lab/offline.cjs $file
  if ($LASTEXITCODE -ne 0) { $failed=$true }
  "$file exit $LASTEXITCODE"
}
python -I -B -S -c "import sys,runpy
def guard(e,a):
 if e.startswith(('socket.','urllib.','subprocess.')): raise RuntimeError('offline')
sys.addaudithook(guard)
runpy.run_path('hotspot-agent.test.py',run_name='__main__')"
"python exit $LASTEXITCODE"
if ($failed -or $LASTEXITCODE -ne 0) { exit 1 }
exit 0
