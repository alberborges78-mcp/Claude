import base64
import json
import os
from pathlib import Path
import runpy
import secrets
import subprocess
import sys
import urllib.error

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
for line in (ROOT / ".env").read_text(encoding="utf-8-sig").splitlines():
    key, sep, value = line.strip().partition("=")
    if not sep or not key.startswith("FLASH_"):
        continue
    value = value.strip()
    if len(value) > 1 and value[0] == value[-1] and value[0] in ('"', "'"):
        value = value[1:-1]
    os.environ[key] = value
required = ["FLASH_ROUTER_URL", "FLASH_ROUTER_USER", "FLASH_ROUTER_PASSWORD", "FLASH_HOTSPOT_MAC_PASSWORD"]
if any(not os.environ.get(name) for name in required):
    raise SystemExit("Configuracao local do MikroTik incompleta.")
agent = runpy.run_path(str(ROOT / "hotspot-agent.py"), run_name="flashwifi_agent_config_check")
auth = "Basic " + base64.b64encode((os.environ["FLASH_ROUTER_USER"] + ":" + os.environ["FLASH_ROUTER_PASSWORD"]).encode()).decode()
router = agent["Api"](os.environ["FLASH_ROUTER_URL"], auth, os.getenv("FLASH_ROUTER_CA_FILE"))
settings = {
    "server": os.getenv("FLASH_HOTSPOT_SERVER", "hotspot-flash"),
    "server_profile": os.getenv("FLASH_HOTSPOT_SERVER_PROFILE", "perfil-flash"),
}
try:
    agent["check_router"](router, settings)
except urllib.error.HTTPError as error:
    raise SystemExit("MikroTik REST HTTP " + str(error.code))
except Exception as error:
    raise SystemExit("Validacao MikroTik falhou: " + type(error).__name__ + " " + str(error)[:160])
print("MikroTik autenticado e perfil MAC verificado.", flush=True)
PROD = "https://flashwifi-api.alberborges78.workers.dev"
path = ROOT / "flashwifi-device-production.dpapi"
dpapi_prefix = "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; "
scope = "[Security.Cryptography.DataProtectionScope]::CurrentUser"
def dpapi(code, data):
    r = subprocess.run(["powershell.exe", "-NoProfile", "-Command", dpapi_prefix + code],
        input=data, capture_output=True, timeout=15)
    if r.returncode:
        raise SystemExit("Falha na protecao local do token.")
    return r.stdout.strip()
def ping(token):
    client = agent["Api"](PROD, "Bearer " + token)
    client.opener.addheaders = [("User-Agent", "FlashWiFi-Agent/1.0")]
    try:
        return client.call("GET", "/device/ping").get("authenticated") is True
    except urllib.error.HTTPError as error:
        if error.code == 401:
            return False
        raise SystemExit("Worker producao HTTP " + str(error.code))
token = None
if path.exists():
    token = dpapi("$b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($b,$null,"+scope+"))",path.read_bytes()).decode()
if not token or not ping(token):
    token = secrets.token_urlsafe(48)
    encoded = dpapi("$b=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,"+scope+"))",token.encode())
    path.write_bytes(encoded)
    result = subprocess.run(["cmd.exe","/d","/c","npx.cmd --yes wrangler secret bulk --config wrangler.production.toml"],
        input=json.dumps({"FLASH_DEVICE_TOKEN":token}).encode(), capture_output=True, timeout=120)
    if result.returncode:
        msg = (result.stdout + result.stderr).decode("utf-8",errors="replace").replace(token,"[redacted]")
        print(msg[-1800:],flush=True)
        raise SystemExit(result.returncode)
    print("Token do agente configurado no Worker de producao.",flush=True)
if not ping(token):
    raise SystemExit("Worker nao aceitou o token de producao.")
os.environ["FLASH_WORKER_URL"] = PROD
os.environ["FLASH_DEVICE_TOKEN"] = token
print("Worker de producao autenticado. Iniciando agente.", flush=True)
os.execv(sys.executable, [sys.executable, "-u", str(ROOT / "hotspot-agent.py")])
