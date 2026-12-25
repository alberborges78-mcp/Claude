from pathlib import Path
from datetime import datetime
import os,sys,subprocess
root=Path(__file__).resolve().parents[1]
os.chdir(root.parent)
os.environ['FW_NIGHT_TEST']='1'
out=root/'evidencias1213'/datetime.now().strftime('regressao-%Y%m%d-%H%M%S-%f')
out.mkdir()
os.environ['FW_NIGHT_OUT']=str(out)
print(out,flush=True)
def check(*args):
    r=subprocess.run(args,capture_output=True)
    print(*args, r.returncode, flush=True)
    with (out/'suite.txt').open('ab') as log:log.write(r.stdout+r.stderr)
    if r.returncode:
        print((r.stdout+r.stderr)[-1600:])
        sys.exit(1)
for script in ('model.test','contracts/core.test','contracts/revisao.test'):
    check('node',f'event-preview/{script}.mjs')
if '--all' in sys.argv:
    check('pwsh','-NoProfile','-File','event-lab/check.ps1')
proc=subprocess.Popen(['node','event-preview/server.mjs'],stdout=subprocess.PIPE,text=True,creationflags=subprocess.CREATE_NO_WINDOW)
try:
    base=proc.stdout.readline().split()[0]
    assert base.startswith('http://127.0.0.1:') and int(base.split(':')[-1])>=4250
    print(base,flush=True)
    for s in ['contracts/browser04','contracts/extra','contracts/restart','contracts/legacy','browser','visual']:
        file=root/(s+'.py')
        args=[str(Path.home()/'Backups/Flashwifi/Rev01_20261212_224943')] if s.endswith('legacy') else []
        check(sys.executable,'-B',str(file),*args,base)
finally:
    if proc.poll() is None:proc.terminate()
    proc.wait(timeout=10)
print('PASS',flush=True)

