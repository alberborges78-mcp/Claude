#!/usr/bin/env python3
"""Script de configuração inicial do MikroTik para FlashWifi - Homologação.

Aplica via REST API:
1. Limpa regras duplicadas/placeholder do Walled Garden
2. Garante 1 regra estática correta
3. Valida perfil hotspot (perfil-flash) com MAC auth
4. Verifica servidor hotspot (hotspot-flash)
5. Valida login.html instalado

Uso:
    python mikrotik-setup.py [--dry-run]

Requer .env com:
    FLASH_ROUTER_URL, FLASH_ROUTER_USER, FLASH_ROUTER_PASSWORD
    FLASH_ROUTER_CA_FILE (opcional)
"""
import base64
import json
import os
import ssl
import sys
from urllib.error import HTTPError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

WALLED_GARDEN_HOST = "flashwifi-api-homologacao.alberborges78.workers.dev"
HOTSPOT_SERVER = "hotspot-flash"
HOTSPOT_PROFILE = "perfil-flash"
LOGIN_HTML_PATH = "flash/hotspot/login.html"
LOGIN_HTML_EXPECTED_SIZE = 396

DRY_RUN = "--dry-run" in sys.argv


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Api:
    def __init__(self, base, auth, ca=None):
        url = urlsplit(base)
        if url.scheme != "https":
            raise ValueError("Use HTTPS para a REST API do MikroTik")
        self.base = base.rstrip("/")
        self.auth = auth
        ctx = ssl.create_default_context(cafile=ca) if ca else ssl.create_default_context()
        self.opener = build_opener(HTTPSHandler(context=ctx), NoRedirect())

    def call(self, method, path, body=None):
        data = None if body is None else json.dumps(body).encode()
        request = Request(
            self.base + path,
            data,
            method=method,
            headers={"Authorization": self.auth, "Content-Type": "application/json"},
        )
        with self.opener.open(request, timeout=10) as response:
            content = response.read()
            return json.loads(content) if content else []


def log(msg, success=True):
    prefix = "[OK]" if success else "[FALHA]"
    print(f"{prefix} {msg}", flush=True)


def log_action(msg):
    if DRY_RUN:
        print(f"[DRY-RUN] {msg}", flush=True)
    else:
        print(f"→ {msg}", flush=True)


def check_login_html(router):
    """Verifica se login.html está instalado e tem o tamanho correto."""
    try:
        files = router.call("GET", "/rest/file?" + urlencode({"name": LOGIN_HTML_PATH}))
        if not files:
            log(f"login.html não encontrado em {LOGIN_HTML_PATH}", success=False)
            return False
        file = files[0]
        size = int(file.get("size", 0))
        if size < LOGIN_HTML_EXPECTED_SIZE:
            log(f"login.html tem {size} bytes (esperado ~{LOGIN_HTML_EXPECTED_SIZE})", success=False)
            return False
        log(f"login.html instalado ({size} bytes)")
        return True
    except HTTPError as e:
        log(f"Erro ao verificar login.html: HTTP {e.code}", success=False)
        return False


def check_hotspot_profile(router):
    """Verifica se perfil-flash existe e tem MAC auth habilitado."""
    try:
        profiles = router.call(
            "GET",
            "/rest/ip/hotspot/profile?"
            + urlencode({"name": HOTSPOT_PROFILE, ".proplist": "name,login-by"}),
        )
        if not profiles:
            log(f"Perfil '{HOTSPOT_PROFILE}' não encontrado", success=False)
            return False
        profile = profiles[0]
        login_by = profile.get("login-by", "")
        methods = [m.strip() for m in login_by.split(",")]
        if "mac" not in methods:
            log(f"Perfil '{HOTSPOT_PROFILE}' não tem MAC auth (login-by: {login_by})", success=False)
            return False
        if "trial" in methods:
            log(f"Perfil '{HOTSPOT_PROFILE}' tem trial habilitado (deve desativar)", success=False)
            return False
        log(f"Perfil '{HOTSPOT_PROFILE}' OK (login-by: {login_by})")
        return True
    except HTTPError as e:
        log(f"Erro ao verificar perfil: HTTP {e.code}", success=False)
        return False


def check_hotspot_server(router):
    """Verifica se servidor hotspot-flash existe e usa perfil-flash."""
    try:
        servers = router.call(
            "GET",
            "/rest/ip/hotspot?"
            + urlencode({"name": HOTSPOT_SERVER, ".proplist": "name,profile,disabled"}),
        )
        if not servers:
            log(f"Servidor '{HOTSPOT_SERVER}' não encontrado", success=False)
            return False
        server = servers[0]
        if server.get("profile") != HOTSPOT_PROFILE:
            log(
                f"Servidor '{HOTSPOT_SERVER}' usa perfil '{server.get('profile')}' (esperado '{HOTSPOT_PROFILE}')",
                success=False,
            )
            return False
        if server.get("disabled") == "true":
            log(f"Servidor '{HOTSPOT_SERVER}' está desabilitado", success=False)
            return False
        log(f"Servidor '{HOTSPOT_SERVER}' OK (perfil: {HOTSPOT_PROFILE})")
        return True
    except HTTPError as e:
        log(f"Erro ao verificar servidor: HTTP {e.code}", success=False)
        return False


def cleanup_walled_garden(router):
    """Remove regras duplicadas e placeholder do Walled Garden."""
    try:
        # Lista todas as regras estáticas (não dinâmicas)
        rules = router.call(
            "GET",
            "/rest/ip/hotspot/walled-garden?"
            + urlencode({".proplist": ".id,dst-host,comment,action,server,dynamic"}),
        )
        static_rules = [r for r in rules if r.get("dynamic") != "true"]
        log(f"Walled Garden: {len(static_rules)} regras estáticas encontradas")

        if not static_rules:
            log_action(f"Criando regra estática para {WALLED_GARDEN_HOST}")
            if not DRY_RUN:
                router.call(
                    "PUT",
                    "/rest/ip/hotspot/walled-garden",
                    {
                        "action": "allow",
                        "dst-host": WALLED_GARDEN_HOST,
                        "server": HOTSPOT_SERVER,
                    },
                )
            log("Regra estática criada")
            return True

        # Identifica regras para remover (placeholder e duplicadas)
        to_remove = []
        kept = False
        for rule in static_rules:
            dst = rule.get("dst-host", "")
            comment = rule.get("comment", "")
            if "place hotspot rules here" in comment.lower():
                to_remove.append(rule)
            elif dst == WALLED_GARDEN_HOST:
                if kept:
                    to_remove.append(rule)  # duplicada
                else:
                    kept = True  # mantém a primeira

        if to_remove:
            log_action(f"Removendo {len(to_remove)} regras duplicadas/placeholder")
            if not DRY_RUN:
                for rule in to_remove:
                    rule_id = quote(rule[".id"], safe="*")
                    try:
                        router.call(
                            "DELETE",
                            f"/rest/ip/hotspot/walled-garden/{rule_id}",
                        )
                    except HTTPError as e:
                        if e.code != 404:  # já removida
                            raise
            log(f"Removidas {len(to_remove)} regras")

        # Garante que existe ao menos uma regra correta
        if not kept and not DRY_RUN:
            log_action(f"Criando regra estática para {WALLED_GARDEN_HOST}")
            router.call(
                "PUT",
                "/rest/ip/hotspot/walled-garden",
                {
                    "action": "allow",
                    "dst-host": WALLED_GARDEN_HOST,
                    "server": HOTSPOT_SERVER,
                },
            )
            log("Regra estática criada")

        # Verificação final
        final_rules = router.call(
            "GET",
            "/rest/ip/hotspot/walled-garden?"
            + urlencode(
                {
                    "dst-host": WALLED_GARDEN_HOST,
                    ".proplist": ".id,dst-host,dynamic",
                }
            ),
        )
        static_final = [r for r in final_rules if r.get("dynamic") != "true"]
        if len(static_final) == 1:
            log(f"Walled Garden limpo (1 regra estática para {WALLED_GARDEN_HOST})")
            return True
        else:
            log(f"Walled Garden com {len(static_final)} regras estáticas (esperado 1)", success=False)
            return False

    except HTTPError as e:
        log(f"Erro ao limpar Walled Garden: HTTP {e.code}", success=False)
        return False


def main():
    print("=" * 60)
    print("FlashWifi - Script de Configuração MikroTik (Homologação)")
    print("=" * 60)
    if DRY_RUN:
        print("[MODO DRY-RUN - nenhuma alteração será aplicada]\n")

    # Carrega variáveis do .env
    router_url = os.environ.get("FLASH_ROUTER_URL", "")
    router_user = os.environ.get("FLASH_ROUTER_USER", "")
    router_pass = os.environ.get("FLASH_ROUTER_PASSWORD", "")
    router_ca = os.environ.get("FLASH_ROUTER_CA_FILE")

    if not router_url or not router_user or not router_pass:
        print("✗ Variáveis obrigatórias não definidas:", flush=True)
        print("  FLASH_ROUTER_URL, FLASH_ROUTER_USER, FLASH_ROUTER_PASSWORD", flush=True)
        print("\n  Execute: set -a && source .env && set +a", flush=True)
        sys.exit(1)

    # Conecta ao MikroTik
    try:
        credentials = f"{router_user}:{router_pass}"
        auth = "Basic " + base64.b64encode(credentials.encode()).decode()
        router = Api(router_url, auth, router_ca)
        # Testa conexão
        identity = router.call("GET", "/rest/system/identity")
        log(f"Conectado ao MikroTik: {identity.get('name', 'desconhecido')}")
    except HTTPError as e:
        log(f"Falha na autenticação: HTTP {e.code}", success=False)
        sys.exit(1)
    except Exception as e:
        log(f"Erro de conexão: {type(e).__name__}: {e}", success=False)
        sys.exit(1)

    print()

    # Executa verificações e correções
    results = []
    results.append(("login.html", check_login_html(router)))
    results.append(("Perfil Hotspot", check_hotspot_profile(router)))
    results.append(("Servidor Hotspot", check_hotspot_server(router)))
    results.append(("Walled Garden", cleanup_walled_garden(router)))

    # Resumo
    print()
    print("=" * 60)
    print("RESUMO")
    print("=" * 60)
    for name, ok in results:
        log(f"{name}: {'OK' if ok else 'FALHOU'}", success=ok)

    all_ok = all(ok for _, ok in results)
    if all_ok:
        print("\n[OK] Todas as configuracoes validadas com sucesso!")
        print("  O ambiente de homologacao esta pronto para testes.")
        sys.exit(0)
    else:
        print("\n[FALHA] Algumas configuracoes precisam de atencao.")
        print("  Corrija os itens acima e execute novamente.")
        sys.exit(1)


if __name__ == "__main__":
    main()