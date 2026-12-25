"""Configura apenas o piloto Cloudflare da VLAN 80. Execute em terminal interativo."""
import base64
import getpass
import hashlib
import json
import os
import re
import runpy
import secrets
import subprocess
import sys
import time
import tomllib
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlencode

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CONFIG = HERE / "wrangler.homologacao.toml"
RESOURCE = "flashwifi-eventos-hml-1214"
DATABASE_ID = "4eb5d268-6309-44c4-ab25-0fa270b08623"
ORIGIN = "https://flashwifi-eventos-hml-1214.alberborges78.workers.dev"
DEVICE = "rb-eventos-hml-simulado"
USER_AGENT = "FlashWiFi-Event-HML/1.0"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def show_panel(opener, password):
    auth = "Basic " + base64.b64encode(("operador:" + password).encode()).decode()
    for _ in range(15):
        try:
            request = urllib.request.Request(ORIGIN + "/painel/", headers={"Authorization": auth, "User-Agent": USER_AGENT})
            with opener.open(request, timeout=7) as response:
                if b"Evento FlashWiFi" in response.read(32768):
                    break
        except urllib.error.HTTPError as error:
            if error.code not in {401, 503}:
                raise RuntimeError(f"O painel de homologa??o retornou HTTP {error.code}.") from None
        time.sleep(2)
    else:
        raise RuntimeError("O painel ainda não respondeu com a nova configuração.")

    print("PILOTO CONFIGURADO. Nenhum código foi enviado.")
    print("Painel:", ORIGIN + "/painel/")
    print("Usuário: operador")
    print("Senha temporária do painel:", password)
    print("Mantenha a senha apenas no seu computador.")
    input("Pressione Enter para fechar esta janela após copiar a senha.")


def main():
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        raise RuntimeError("Abra em um terminal no PC Arte. A digitação das credenciais é oculta.")

    if sys.argv[1:] not in ([], ["--recuperar-painel"], ["--dois-convidados"]):
        raise RuntimeError("Op??o desconhecida.")
    recover_panel = sys.argv[1:]==["--recuperar-painel"]
    two_guests = sys.argv[1:]==["--dois-convidados"]
    opener = urllib.request.build_opener(NoRedirect)
    deploy = tomllib.loads(CONFIG.read_text(encoding="utf-8-sig"))
    expected_db = {"binding": "EVENT_DB", "database_name": RESOURCE, "database_id": DATABASE_ID}
    if (deploy["name"] != RESOURCE or deploy["main"] != "worker-web.mjs" or
            deploy["d1_databases"] != [expected_db] or deploy["vars"]["EVENT_DEVICE_ID"] != DEVICE):
        raise RuntimeError("O destino não é o Worker de homologação esperado.")

    cached = (Path(os.environ["LOCALAPPDATA"]) / "npm-cache" / "_npx").glob("*/node_modules/wrangler/bin/wrangler.js")
    wrangler = max(cached, key=lambda path: path.stat().st_mtime, default=None)
    if not wrangler:
        raise RuntimeError("Wrangler local indisponível.")

    def cli(args, content=None):
        result = subprocess.run(["node.exe", str(wrangler), *args, "--config", str(CONFIG)],
                                cwd=HERE, input=content, capture_output=True, text=True,
                                encoding="utf-8", timeout=90)
        if result.returncode:
            raise RuntimeError("O Cloudflare recusou a operação de homologação: " + " ".join(args[:2]))
        return result.stdout

    def sql(statement):
        answer = cli(["d1", "execute", RESOURCE, "--remote", "--json", "--yes", "--command", statement])
        return json.loads(answer)[0]["results"]

    busy = sql("SELECT COUNT(*) AS n FROM event_cloud_events "
               "WHERE id LIKE 'portal-hml-%' AND state IN ('active','paused') AND ends_at>unixepoch()")
    if busy != [{"n": 0}]:
        raise RuntimeError("Já existe um piloto Cloudflare ativo.")

    if recover_panel:
        request = urllib.request.Request(ORIGIN + "/painel/", headers={"User-Agent": USER_AGENT})
        try:
            opener.open(request, timeout=7).close()
        except urllib.error.HTTPError as error:
            if error.code != 401 or not error.headers.get("WWW-Authenticate"):
                raise RuntimeError("O painel precisa estar configurado para recuperar a senha.") from None
        else:
            raise RuntimeError("O painel protegido n?o respondeu como esperado.")
        password = secrets.token_urlsafe(32)
        cli(["secret", "bulk"], json.dumps({"EVENT_OPERATOR_PASSWORD": password}))
        show_panel(opener, password)
        return

    credentials = {}
    for line in (ROOT / ".env").read_text(encoding="utf-8-sig").splitlines():
        name, sep, value = line.strip().partition("=")
        if sep and name in {"FLASH_ROUTER_USER", "FLASH_ROUTER_PASSWORD"}:
            credentials[name] = value.strip().strip("'\"")
    if len(credentials) != 2 or not all(credentials.values()):
        raise RuntimeError("A credencial local do MikroTik está indisponível.")

    router_auth = "Basic " + base64.b64encode(
        (credentials["FLASH_ROUTER_USER"] + ":" + credentials["FLASH_ROUTER_PASSWORD"]).encode()
    ).decode()
    Api = runpy.run_path(str(ROOT / "hotspot-agent.py"), run_name="flashwifi_hml_config")["Api"]
    router = Api("https://10.88.10.1", router_auth, str(ROOT / "event-preview/etapa07c2/routeros-bancada-ca.crt"))

    def rows(path, fields, **filters):
        return router.call("GET", path + "?" + urlencode({".proplist": fields, **filters}))

    def confirm_device(ip):
        lease = rows("/rest/ip/dhcp-server/lease", "active-mac-address", server="dhcp-bancada", status="bound", address=ip)
        host = rows("/rest/ip/hotspot/host", "mac-address", server="hotspot-bancada", address=ip)
        if len(lease) != 1 or len(host) != 1:
            raise RuntimeError("O iPhone precisa estar conectado à bancada e aparecer no Hotspot.")
        mac = lease[0].get("active-mac-address", "").upper()
        if not re.fullmatch(r"(?:[0-9A-F]{2}:){5}[0-9A-F]{2}", mac) or mac != host[0].get("mac-address", "").upper():
            raise RuntimeError("DHCP e Hotspot não confirmaram o mesmo aparelho.")
        return mac

    hash_source = (ROOT / "event-preview/integracao03/pilot07.mjs").read_text(encoding="utf-8-sig")
    target = re.search(r"const target='([a-f0-9]{64})'", hash_source)
    if not target:
        raise RuntimeError("O número autorizado do piloto não foi encontrado.")

    if two_guests:
        ips = ("10.88.80.96","10.88.80.94")
        macs = tuple(confirm_device(ip) for ip in ips)
        if len(set(macs)) != 2:
            raise RuntimeError("Os convidados precisam usar aparelhos diferentes.")
        print("Bancada confirmada para os finais 1173 e 0863.")
        phone = getpass.getpass("WhatsApp completo do celular 0863, com DDD (entrada oculta): ")
        if not re.fullmatch(r"[+0-9(). -]{11,22}",phone):
            raise RuntimeError("Informe o número com DDD.")
        digits = re.sub(r"\D","",phone)
        if len(digits)==11:
            digits="55"+digits
        if not re.fullmatch(r"55\d{11}",digits) or not digits.endswith("0863"):
            raise RuntimeError("O WhatsApp deve ser do celular final 0863.")
        guests=[{"suffix":suffix,"ip":ip,"mac":mac,"hash":digest,"invite":secrets.token_urlsafe(32)}
                for suffix,ip,mac,digest in zip(("1173","0863"),ips,macs,(target[1],hashlib.sha256(digits.encode()).hexdigest()))]
        cli(["secret","bulk"],json.dumps({"EVENT_PILOT_ID":"portal-hml-"+secrets.token_hex(8),
                                         "EVENT_PILOT_GUESTS":json.dumps(guests)}))
        print("DOIS CONVIDADOS CONFIGURADOS. Nenhum código foi enviado.")
        input("Pressione Enter para fechar esta janela.")
        return

    print("Confirme no iPhone 1173 o endereço IP em Ajustes > Wi-Fi > FlashWiFi-Bancada.")
    ip = input("IP do iPhone [10.88.80.99]: ").strip() or "10.88.80.99"
    if not re.fullmatch(r"10\.88\.80\.[2-9]\d", ip):
        raise RuntimeError("IP fora da VLAN de bancada.")

    mac = confirm_device(ip)

    print("Informe as credenciais ZAPZAP da instância VENDAS-PRINCIPAL. A digitação fica oculta.")
    instance = getpass.getpass("ID da instância: ").strip()
    key = getpass.getpass("Chave API: ").strip()
    secret = getpass.getpass("Segredo API: ").strip()
    if not re.fullmatch(r"[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}", instance) or not key or not secret:
        raise RuntimeError("Credenciais incompletas.")

    check = urllib.request.Request("https://api.zapzapapi.com/api/v1/instances/" + instance,
                                   headers={"x-api-key": key, "x-api-secret": secret, "User-Agent": USER_AGENT})
    try:
        with opener.open(check, timeout=12) as response:
            info = json.loads(response.read(65536))
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"A consulta ? inst?ncia ZAPZAP retornou HTTP {error.code}.") from None
    if info.get("id") != instance or info.get("status") != "CONNECTED" or info.get("name") != "VENDAS-PRINCIPAL":
        raise RuntimeError("A instância autorizada não foi confirmada.")

    password = secrets.token_urlsafe(32)
    env = {
        "EVENT_PILOT_ID": "portal-hml-" + secrets.token_hex(8),
        "EVENT_OPERATOR_PASSWORD": password,
        "EVENT_PORTAL_HMAC": secrets.token_urlsafe(32),
        "EVENT_PILOT_INVITE": secrets.token_urlsafe(32),
        "EVENT_PILOT_GUESTS": "",
        "EVENT_PILOT_PHONE_SHA256": target[1],
        "EVENT_PILOT_IP": ip,
        "EVENT_PILOT_MAC": mac,
        "ZAPZAP_INSTANCE_ID": instance,
        "ZAPZAP_API_KEY": key,
        "ZAPZAP_API_SECRET": secret,
    }
    cli(["secret", "bulk"], json.dumps(env))
    show_panel(opener, password)


if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as error:
        print("Falha na consulta HTTPS. Código", error.code, file=sys.stderr)
        raise SystemExit(1)
    except Exception as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1)
