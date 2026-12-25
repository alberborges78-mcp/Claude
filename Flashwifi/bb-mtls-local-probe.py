"""Read-only BB sandbox mTLS probe. Never prints tokens, keys or payment data."""
import base64
import json
import pathlib
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

root = pathlib.Path(__file__).resolve().parent
data = {}
for line in (root / "certificados" / "credenciais-apl304100.txt").read_text(encoding="utf-8-sig").splitlines():
    match = re.fullmatch(r"\s*(client\s*id|client\s*secret|app\s*key)\s*[:=]\s*(\S+)\s*", line, re.I)
    if match:
        data[re.sub(r"\s", "", match[1]).lower()] = match[2]

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

try:
    opener = urllib.request.build_opener(NoRedirect)
    auth = base64.b64encode((data["clientid"] + ":" + data["clientsecret"]).encode()).decode()
    request = urllib.request.Request(
        "https://oauth.hm.bb.com.br/oauth/token",
        data=urllib.parse.urlencode({"grant_type": "client_credentials", "scope": "cob.write cob.read"}).encode(),
        headers={"Authorization": "Basic " + auth, "Content-Type": "application/x-www-form-urlencoded"},
    )
    with opener.open(request, timeout=15) as response:
        token = json.load(response)["access_token"]
        print("OAuth HTTPS:", response.status)
    context = ssl.create_default_context()
    context.load_cert_chain(certfile=sys.argv[2], keyfile=sys.argv[1])
    opener = urllib.request.build_opener(NoRedirect, urllib.request.HTTPSHandler(context=context))
    probe = json.loads((root / "bb-sandbox-probe.json").read_text())
    txid = "FW" + probe["order_id"].replace("-", "")
    url = "https://api-pix.hm.bb.com.br/pix/v2/cob/" + txid + "?" + urllib.parse.urlencode({"gw-dev-app-key": data["appkey"]})
    try:
        with opener.open(urllib.request.Request(url, headers={"Authorization": "Bearer " + token}), timeout=15) as response:
            print("Consulta BB mTLS pelo PC:", response.status)
    except urllib.error.HTTPError as error:
        print("Consulta BB mTLS pelo PC: HTTP", error.code)
        if error.code == 404:
            print("TLS e autenticacao aceitos; cobrança de prova nao encontrada.")
        else:
            print("Resposta do banco recebida. Nenhuma cobranca criada.")
except Exception as error:
    print("Falha no teste local:", type(error).__name__)
    if isinstance(error, (ssl.SSLError, urllib.error.URLError)):
        print("Detalhe TLS/transporte:", str(error)[:350])
    sys.exit(1)
