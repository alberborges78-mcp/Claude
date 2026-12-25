import base64
import json
import pathlib
import secrets
import subprocess
import tomllib
import urllib.request
import urllib.error

stage = pathlib.Path(__file__).resolve().parent
root = stage.parent
relay = stage / "relay"
cfg = tomllib.loads((stage / "worker" / "wrangler.production.toml").read_text(encoding="utf-8-sig"))
project = "prj_lcBYLPZZnLKtlBVvRxrbx2zbFgc7"
team = "team_Qr3AIzZHBuiLTzDybTlDh5L0"
assert cfg["name"] == "flashwifi-api" and cfg["vars"]["BB_PIX_ENV"] == "production"
assert (relay / "api" / "mercadopago.ts").is_file()
cert = root / "certificados" / "bb-cadeia-publica.pem"
key = root / "certificados" / "client-key.pem"
subprocess.run(["node", "-e", "const fs=require('node:fs');require('node:tls').createSecureContext({cert:fs.readFileSync(process.argv[1]),key:fs.readFileSync(process.argv[2])})",str(cert),str(key)],check=True)
folder = relay / ".vercel"
folder.mkdir(exist_ok=True)
(folder / "project.json").write_text(json.dumps({"projectId":project,"orgId":team,"projectName":"flashwifi-webhook-prod"}))
secret = secrets.token_urlsafe(48)
dpapi = stage / "relay-auth.dpapi"
command = "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $b=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))"
encrypted = subprocess.run(["powershell.exe","-NoProfile","-Command",command],input=secret.encode(),capture_output=True,check=True).stdout.decode().strip()
if not encrypted: raise SystemExit("Protecao local do segredo falhou.")
dpapi.write_text(encrypted,encoding="ascii")
values = {
    "BB_PIX_ENV":"production",
    "BB_PIX_KEY":cfg["vars"]["BB_PIX_KEY"],
    "BB_CERT_BASE64":base64.b64encode(cert.read_bytes()).decode(),
    "BB_KEY_BASE64":base64.b64encode(key.read_bytes()).decode(),
    "BB_RELAY_SECRET":secret,
}
def run(command, data=None):
    r = subprocess.run(["cmd.exe","/d","/c",command],cwd=relay,input=data,capture_output=True,timeout=180)
    output=(r.stdout+r.stderr).decode("utf-8",errors="replace")
    for value in values.values():
        output=output.replace(value,"[redacted]")
    if r.returncode:
        print(output[-2000:],flush=True)
        raise SystemExit(r.returncode)
    return output
for name,value in values.items():
    run("npx.cmd --yes vercel env add "+name+" --environment production --sensitive --force --yes --project "+project+" --scope alber8",value.encode())
    print("Segredo da ponte configurado",name,flush=True)
output=run("npx.cmd --yes vercel --prod --yes --scope alber8")
(stage/"deploy-relay.log").write_text(output,encoding="utf-8")
url="https://flashwifi-webhook-prod.vercel.app"
def read(path,body=None):
    try:
        r=urllib.request.urlopen(urllib.request.Request(url+path,data=body,headers={"Content-Type":"application/json"}),timeout=15)
        return r.status,r.read(1000)
    except urllib.error.HTTPError as e:
        return e.code,e.read(1000)
status,body=read("/api/bb-pix",b"{}")
assert status==401 and json.loads(body)["error"]=="unauthorized",(status,"Autenticacao da ponte nao verificada")
assert read("/api/mercadopago")[0]==405
print("Ponte de producao publicada. Autenticacao 401 verificada e rota anterior 405.",flush=True)
