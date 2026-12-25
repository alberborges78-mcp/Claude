from pathlib import Path
from datetime import datetime
import subprocess,sys,json,os
os.environ['PYTHONUTF8']='1'
sys.stdout.reconfigure(encoding='utf-8')
here=Path(__file__).resolve().parent
out=here.parent/'evidencias1213'/datetime.now().strftime('web-%Y%m%d-%H%M%S-%f')
out.mkdir()
print(out,flush=True)
for script in sys.argv[1:] or ['guest_test']:
 proc=subprocess.Popen(['node',str(here/'server.mjs'),'--test'],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
 try:
  cfg=json.loads(proc.stdout.readline())
  print(script,cfg,flush=True)
  r=subprocess.run([sys.executable,'-B',str(here/(script+'.py')),cfg['guest'],cfg['admin'],str(out)],capture_output=True)
  (out/(script+'.log')).write_bytes(r.stdout+r.stderr)
  print(r.stdout.decode(errors='replace'),flush=True)
  if r.returncode:
   print(r.stderr.decode(errors='replace')[:1000])
   sys.exit(1)
 finally:
  if proc.poll() is None:proc.terminate()
  proc.wait(timeout=10)

