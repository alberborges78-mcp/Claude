"""Configure/deploy only the approved FlashWiFi homologation bridge. No secret values printed."""
import base64
import datetime
import json
import os
import pathlib
import re
import secrets
import subprocess
import sys
import tomllib
import urllib.error
import urllib.request
import uuid

ROOT = pathlib.Path(__file__).resolve().parent
RELAY = ROOT / "webhook-relay"
PROJECT = "prj_BrePJqPiOVqaMjalQsgmjaIVxT1x"
TEAM = "team_Qr3AIzZHBuiLTzDybTlDh5L0"
URL = "https://webhook-flashwifi-hml.sevenservicos-ap.com.br/api/bb-pix"
WORKER = "https://flashwifi-api-homologacao.alberborges78.workers.dev"
bundle = json.loads(sys.stdin.buffer.read().decode("utf-8"))
password = bundle["password"]
pfx_base64 = bundle["pfx"]
validation = subprocess.run(["node", "-e", "const fs=require('node:fs');const tls=require('node:tls');const b=JSON.parse(fs.readFileSync(0,'utf8'));tls.createSecureContext({pfx:Buffer.from(b.pfx,'base64'),passphrase:b.password});"],
    input=json.dumps(bundle).encode(), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
if validation.returncode:
    raise SystemExit("Node nao conseguiu abrir o PFX. Nenhum segredo enviado.")
if not password:
    raise SystemExit("Senha vazia; nenhuma alteracao.")
project = json.loads((RELAY / ".vercel" / "project.json").read_text())
config_path = ROOT / "wrangler.bb.preview.toml"
config = tomllib.loads(config_path.read_text(encoding="utf-8-sig"))
if project.get("projectId") != PROJECT or project.get("orgId") != TEAM:
    raise SystemExit("Projeto Vercel inesperado. Operacao bloqueada.")
if config.get("name") != "flashwifi-api-homologacao" or config.get("vars", {}).get("BB_PIX_ENV") != "sandbox":
    raise SystemExit("Worker inesperado. Operacao bloqueada.")
if config.get("d1_databases", [{}])[0].get("database_id") != "5ab15dac-6a0d-49a3-9d99-8b2d6e66167b":
    raise SystemExit("Banco inesperado. Operacao bloqueada.")
if not (RELAY / "api" / "mercadopago.ts").is_file():
    raise SystemExit("Rota antiga ausente. Publicacao bloqueada.")
data = {}
for line in (ROOT / "certificados" / "credenciais-apl304100.txt").read_text(encoding="utf-8-sig").splitlines():
    match = re.fullmatch(r"\s*(client\s*id|client\s*secret|app\s*key)\s*[:=]\s*(\S+)\s*", line, re.I)
    if match:
        data[re.sub(r"\s", "", match[1]).lower()] = match[2]
if set(data) != {"clientid", "clientsecret", "appkey"}:
    raise SystemExit("Credenciais incompletas. Operacao bloqueada.")
relay_secret = secrets.token_urlsafe(48)
values = {
    "BB_PIX_ENV": "sandbox",
    "BB_CLIENT_ID": data["clientid"],
    "BB_CLIENT_SECRET": data["clientsecret"],
    "BB_APP_KEY": data["appkey"],
    "BB_PIX_KEY": "24149777000180",
    "BB_PFX_BASE64": pfx_base64,
    "BB_PFX_PASSWORD": password,
    "BB_RELAY_SECRET": relay_secret,
}
def redact(text):
    for value in values.values():
        if value:
            text = text.replace(value, "[redacted]")
    return text
def run(command, cwd, body=None, log=None, timeout=180):
    result = subprocess.run(["cmd.exe", "/d", "/c", command], cwd=cwd,
        input=body, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout)
    output = redact((result.stdout + result.stderr).decode("utf-8", errors="replace"))
    if log:
        (ROOT / log).write_text(output, encoding="utf-8")
    if result.returncode:
        print("Falha no comando; codigo:", result.returncode, flush=True)
        print(output[-2500:], flush=True)
        raise SystemExit(1)
    return output
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
opener = urllib.request.build_opener(NoRedirect)
def call(url, body=None, headers=None):
    headers = {"User-Agent": "Flashwifi-Agent/1.0", **(headers or {})}
    if body is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(body).encode()
    try:
        with opener.open(urllib.request.Request(url, data=body, headers=headers), timeout=35) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            return error.code, json.loads(raw)
        except ValueError:
            return error.code, {}
for key, value in values.items():
    run("npx.cmd --yes vercel env add " + key +
        " --environment production --sensitive --force --yes --project " + PROJECT + " --scope alber8",
        RELAY, value.encode())
    print("Segredo configurado no projeto HML:", key, flush=True)
print("Publicando Worker HML antes dos secrets (wrangler versions requirement)...", flush=True)
run("npx.cmd --yes wrangler deploy --config wrangler.bb.preview.toml", ROOT,
    log="bb-relay-worker-predeploy.log")
run("npx.cmd --yes wrangler secret bulk --config wrangler.bb.preview.toml", ROOT,
    json.dumps({"BB_RELAY_SECRET": relay_secret}).encode())
print("Autenticacao da ponte configurada no Worker HML.", flush=True)
print("Publicando ponte no projeto FlashWiFi HML...", flush=True)
run("npx.cmd --yes vercel --prod --yes --scope alber8", RELAY,
    log="bb-relay-deploy.log", timeout=300)
status, body = call(URL, {"method": "GET", "txid": "FW123e4567e89b42d3a456426614174099"})
if status != 401 or body.get("error") != "unauthorized":
    raise SystemExit("Protecao da ponte nao validada. Worker nao ativado. HTTP " + str(status))
status, body = call(URL, {"method": "GET", "txid": "FW" + str(uuid.uuid4()).replace("-", "")},
    {"Authorization": "Bearer " + relay_secret})
print("Consulta autenticada mTLS via Vercel: HTTP", status, flush=True)
if status != 404 or body.get("error") != "bb_charge_rejected":
    raise SystemExit("mTLS Vercel ainda nao validado. Worker nao ativado.")
status, _ = call(URL.replace("/bb-pix", "/mercadopago"))
if status != 405:
    raise SystemExit("Rota antiga nao validada. Worker nao ativado.")
print("Ponte autenticada validada e rota antiga preservada.", flush=True)
text = config_path.read_text(encoding="utf-8-sig")
for key, value in {"BB_TRANSPORT": "relay", "BB_RELAY_URL": URL}.items():
    pattern = r"(?m)^" + key + r"\s*=.*$"
    line = key + " = " + json.dumps(value)
    text = re.sub(pattern, lambda match: line, text) if re.search(pattern, text) else text.replace("[vars]", "[vars]\n" + line, 1)
config_path.write_text(text, encoding="utf-8")
run("npx.cmd --yes wrangler deploy --config wrangler.bb.preview.toml", ROOT,
    log="bb-relay-worker-deploy.log")
print("Worker HML conectado a ponte. Iniciando prova Pix sandbox...", flush=True)
session = str(uuid.uuid4())
order = str(uuid.uuid4())
mac = "02:BB:00:00:00:06"
status, body = call(WORKER + "/payments/session", {"client_id": mac, "session_id": session})
if status != 200:
    raise SystemExit("Janela de teste indisponivel: HTTP " + str(status))
payload = {"client_id": mac, "session_id": session, "plan_id": "teste-5-min",
    "payer_email": "homologacao@example.com", "privacy_notice_acknowledged": True}
headers = {"Idempotency-Key": order, "Origin": WORKER}
status, body = call(WORKER + "/payments/orders", payload, headers)
result = {"order_id": order, "session_id": session, "client_id": mac, "http_status": status,
    "error": body.get("error"), "support_code": body.get("support_code")}
(ROOT / "bb-sandbox-probe.json").write_text(json.dumps(result), encoding="utf-8")
print("Criacao Pix sandbox:", status, "diagnostico:", body.get("support_code"), flush=True)
if status != 200 or not body.get("qr_code"):
    raise SystemExit("Pix ainda nao validado. Consulte o diagnostico salvo.")
expiry = body.get("payment_expires_at")
status2, resumed = call(WORKER + "/payments/orders", payload, headers)
if status2 != 200 or resumed.get("payment_expires_at") != expiry or resumed.get("qr_code") != body["qr_code"]:
    raise SystemExit("Retomada do Pix nao validada.")
print("PIX SANDBOX GERADO. Retomada manteve QR e vencimento:", expiry, flush=True)
with opener.open("https://pedidos.sevenservicos-ap.com.br", timeout=15) as response:
    print("Seven Pedidos HTTP", response.status, flush=True)
print("Prova sem pagamento real. Homologacao de confirmacao e hotspot ainda pendente.", flush=True)
