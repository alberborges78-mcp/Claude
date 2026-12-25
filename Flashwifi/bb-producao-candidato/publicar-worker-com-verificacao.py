import json,pathlib,re,subprocess,urllib.request,urllib.error,time,tomllib
stage=pathlib.Path(__file__).resolve().parent
root=stage/"worker"
config=root/"wrangler.production.toml"
text=config.read_text(encoding="utf-8-sig")
cfg=tomllib.loads(text)
assert cfg["name"]=="flashwifi-api" and cfg["vars"]["BB_PIX_ENV"]=="production" and cfg["vars"]["BB_TRANSPORT"]=="relay"
source=(root/"worker.js").read_text(encoding="utf-8-sig")
assert '/debug-bb' not in source
encrypted=(stage/"relay-auth.dpapi").read_bytes()
dpapi="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))"
secret=subprocess.run(["powershell.exe","-NoProfile","-Command",dpapi],input=encrypted,capture_output=True,check=True).stdout.decode().strip()
assert len(secret)>=32
def run(args, body=None):
    r=subprocess.run(["cmd.exe","/d","/c","npx.cmd --yes wrangler "+args],cwd=root,input=body,capture_output=True,timeout=140)
    output=(r.stdout+r.stderr).decode("utf-8",errors="replace").replace(secret,"[redacted]")
    if r.returncode:
        print(output[-2500:],flush=True)
        raise SystemExit(r.returncode)
    return output
def version(output):
    match=re.search(r"Worker Version ID:\s*([0-9a-f-]{36})",output)
    if not match:raise SystemExit("Identificador de versao ausente.")
    return match[1]
def get(url,headers=None):
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):return None
    req=urllib.request.Request(url,headers=headers or {})
    try:
        with urllib.request.build_opener(NoRedirect).open(req,timeout=25) as r:return r.status,json.load(r)
    except urllib.error.HTTPError as e:
        try:return e.code,json.load(e)
        except ValueError:return e.code,{}
(root/"worker-preflight-base.mjs").write_text(source+"\nexport { bbAccessToken, bbRequest, constantTimeEqual };\n",encoding="utf-8")
probe_source = """import worker, { bbAccessToken, bbRequest, constantTimeEqual } from './worker-preflight-base.mjs';
export default {
  ...worker,
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname !== '/__bb-connection-check') return worker.fetch(request, env, ctx);
    if (request.method !== 'GET' || !env.BB_RELAY_SECRET ||
        !constantTimeEqual(request.headers.get('Authorization') || '', 'Bearer ' + env.BB_RELAY_SECRET)) {
      return new Response(null, { status: 404 });
    }
    const bridgeEnv = { ...env, BB_TRANSPORT: 'relay' };
    try {
      const token = await bbAccessToken(bridgeEnv);
      const txid = 'FW' + crypto.randomUUID().replaceAll('-', '');
      const reply = await bbRequest(bridgeEnv, token, txid, { method: 'GET' });
      const body = await reply.json().catch(() => null);
      return Response.json({ bank_status: reply.status, ok: reply.status === 404 && body?.error === 'bb_charge_rejected' }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      const code = String(error?.message || '');
      return Response.json({ ok: false, error: /^bb_oauth_http_[0-9]{3}$/.test(code) ? code : 'bb_connection_failed' }, { headers: { 'Cache-Control': 'no-store' } });
    }
  }
};
"""
(root/"preflight-active.mjs").write_text(probe_source,encoding="utf-8")
(root/"wrangler.preflight-active.toml").write_text(text.replace('main = "worker.js"','main = "preflight-active.mjs"').replace('BB_TRANSPORT = "relay"','BB_TRANSPORT = "direct"'),encoding="utf-8")
output=(stage/"preflight-active-upload.log").read_text(encoding="utf-8")
candidate=version(output)
(stage/"preflight-active-upload.log").write_text(output,encoding="utf-8")
v=run("versions view "+candidate+" --config wrangler.production.toml --json")
bindings=json.JSONDecoder().raw_decode(v.lstrip())[0]["resources"]["bindings"]
assert any(b.get("name")=="BB_RELAY_SECRET" and b.get("type")=="secret_text" for b in bindings)
output=run("versions deploy "+candidate+"@100% --yes --config wrangler.preflight-active.toml")
(stage/"preflight-active-deploy.log").write_text(output,encoding="utf-8")
print("Verificacao protegida publicada. Checkout ainda usa o transporte anterior.",flush=True)
url="https://flashwifi-api.alberborges78.workers.dev/__bb-connection-check"
status=0; result={}
for i in range(3):
    try:
        status,result=get(url,{"Authorization":"Bearer "+secret,"User-Agent":"Flashwifi-Agent/1.0"})
        if status==200:break
    except (urllib.error.URLError, ValueError, TimeoutError):pass
    if i<2:time.sleep(3)
print("Consulta protegida:",status,"BB",result.get("bank_status"),result.get("error"),flush=True)
if status!=200 or result.get("ok") is not True:
    raise SystemExit("Consulta BB ainda nao validada. Checkout preservado no transporte anterior.")
output=run("versions upload --config wrangler.production.toml --keep-vars")
final=version(output)
(stage/"worker-upload.log").write_text(output,encoding="utf-8")
v=run("versions view "+final+" --config wrangler.production.toml --json")
bindings=json.JSONDecoder().raw_decode(v.lstrip())[0]["resources"]["bindings"]
assert any(b.get("name")=="BB_RELAY_SECRET" and b.get("type")=="secret_text" for b in bindings)
output=run("versions deploy "+final+"@100% --yes --config wrangler.production.toml")
(stage/"worker-deploy.log").write_text(output,encoding="utf-8")
print("Worker de producao ativado:",final,flush=True)
status,body=get("https://flashwifi-api.alberborges78.workers.dev/healthz",{"User-Agent":"Flashwifi-Agent/1.0"})
assert status==200 and body.get("ok") is True
print("Portal e banco verificados. Nenhuma cobranca foi emitida pelo verificador.",flush=True)
