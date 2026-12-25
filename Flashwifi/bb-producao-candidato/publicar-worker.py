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
preamble=source[source.index("function bbConfigured("):source.index("function decimalCents(")]
(root/"preflight.mjs").write_text(preamble+"export default {\n  async fetch(request, env) {\n    const path = new URL(request.url).pathname;\n    const expected = \"Bearer \" + (env.BB_RELAY_SECRET || \"\");\n    const supplied = request.headers.get(\"Authorization\") || \"\";\n    if (path !== \"/__bb-connection-check\" || request.method !== \"GET\" ||\n        !env.BB_RELAY_SECRET || supplied.length !== expected.length ||\n        !crypto.subtle.timingSafeEqual(new TextEncoder().encode(supplied), new TextEncoder().encode(expected))) {\n      return new Response(null, {status: 404});\n    }\n    try {\n      const token = await bbAccessToken(env);\n      const txid = \"FW\" + crypto.randomUUID().replaceAll(\"-\", \"\");\n      const response = await bbRequest(env, token, txid, { method: \"GET\" });\n      const body = await response.json().catch(() => null);\n      return Response.json({ bank_status: response.status, ok: response.status === 404 && body?.error === \"bb_charge_rejected\" });\n    } catch (error) {\n      const code = String(error?.message || \"\");\n      return Response.json({ ok: false, error: /^bb_oauth_http_[0-9]{3}$/.test(code) ? code : \"bb_connection_failed\" });\n    }\n  }\n};",encoding="utf-8")
(root/"wrangler.preflight.toml").write_text(text.replace('main = "worker.js"','main = "preflight.mjs"').replace('preview_urls = false','preview_urls = true'),encoding="utf-8")
run("versions secret bulk --config wrangler.production.toml",json.dumps({"BB_RELAY_SECRET":secret}).encode())
print("Segredo sincronizado em versao do Worker, sem ativacao de trafego.",flush=True)
output=run("versions upload --config wrangler.preflight.toml --keep-vars --preview-alias bb-prod-readonly")
candidate=version(output)
(stage/"preflight-upload.log").write_text(output,encoding="utf-8")
url="https://"+candidate[:8]+"-flashwifi-api.alberborges78.workers.dev/__bb-connection-check"
print("Versao de verificacao somente leitura enviada:",candidate,flush=True)
status=0; result={}
for i in range(3):
    try:
        status,result=get(url,{"Authorization":"Bearer "+secret,"User-Agent":"Flashwifi-Agent/1.0"})
        if status==200:break
    except (urllib.error.URLError, ValueError, TimeoutError):pass
    if i<2:time.sleep(3)
print("Consulta protegida:",status,"BB",result.get("bank_status"),result.get("error"),flush=True)
if status!=200 or result.get("ok") is not True:
    raise SystemExit("Consulta BB ainda nao validada. Trafego principal preservado.")
output=run("versions upload --config wrangler.production.toml --keep-vars")
final=version(output)
(stage/"worker-upload.log").write_text(output,encoding="utf-8")
v=run("versions view "+final+" --config wrangler.production.toml --json")
bindings=json.loads(v)["resources"]["bindings"]
assert any(b.get("name")=="BB_RELAY_SECRET" and b.get("type")=="secret_text" for b in bindings)
output=run("versions deploy "+final+"@100% --yes --config wrangler.production.toml")
(stage/"worker-deploy.log").write_text(output,encoding="utf-8")
print("Worker de producao ativado:",final,flush=True)
status,body=get("https://flashwifi-api.alberborges78.workers.dev/healthz",{"User-Agent":"Flashwifi-Agent/1.0"})
assert status==200 and body.get("ok") is True
print("Portal e banco verificados. Nenhuma cobranca foi emitida pelo verificador.",flush=True)
