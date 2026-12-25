"""Consume the FlashWi-fi queue from a host on the RouterOS administration LAN."""
import base64
import json
import os
import re
import ssl
import time
from urllib.error import HTTPError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

MAC = re.compile(r"(?:[0-9A-F]{2}:){5}[0-9A-F]{2}")
UUID = re.compile(r"[0-9a-f-]{36}", re.I)
TAG = re.compile(r"flashwifi:([0-9a-f-]{36}):([0-9]+)", re.I)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Api:
    def __init__(self, base, auth, ca=None):
        url = urlsplit(base)
        if url.scheme != "https" or not url.hostname or url.username or url.password or url.query or url.fragment or url.path not in ("", "/"):
            raise ValueError("Use uma origem HTTPS sem credenciais na URL")
        self.base = base.rstrip("/")
        self.auth = auth
        self.opener = build_opener(HTTPSHandler(context=ssl.create_default_context(cafile=ca)), NoRedirect())

    def call(self, method, path, body=None):
        data = None if body is None else json.dumps(body).encode()
        request = Request(self.base + path, data, method=method, headers={
            "Authorization": self.auth, "Content-Type": "application/json"
        })
        with self.opener.open(request, timeout=10) as response:
            content = response.read()
            return json.loads(content) if content else None


def user_rows(router, **query):
    fields = ".id,name,mac-address,comment,server,disabled,limit-uptime"
    return router.call("GET", "/rest/ip/hotspot/user?" + urlencode({".proplist": fields, **query}))


def remove_user(router, user, delete=True):
    name = user["name"]
    user_id = quote(user[".id"], safe="*")
    if user.get("disabled") != "true":
        router.call("PATCH", "/rest/ip/hotspot/user/" + user_id, {"disabled": "true"})
    for active in router.call("GET", "/rest/ip/hotspot/active?" + urlencode({"user": name, ".proplist": ".id,user"})):
        if active.get("user") == name:
            router.call("DELETE", "/rest/ip/hotspot/active/" + quote(active[".id"], safe="*"))
    if delete:
        router.call("DELETE", "/rest/ip/hotspot/user/" + user_id)


def log_failure(stage, error):
    if isinstance(error, HTTPError):
        print(f"{stage}: HTTP {error.code} em {urlsplit(error.url).path}", flush=True)
    else:
        print(f"{stage}: {type(error).__name__}", flush=True)


def expire_accounts(router, now):
    for user in user_rows(router):
        tag = TAG.fullmatch(user.get("comment", ""))
        if not tag or int(tag[2]) > now:
            continue
        delete = int(tag[2]) + 900 <= now
        if delete or user.get("disabled") != "true":
            try:
                remove_user(router, user, delete=delete)
            except OSError as error:
                log_failure("Limpeza Hotspot", error)


def renew_captive_host(router, mac, server):
    match = {"mac-address": mac, "server": server}
    trial_sessions = router.call("GET", "/rest/ip/hotspot/active?" + urlencode({
        ".proplist": ".id,user,mac-address,server,login-by", **match
    }))
    for session in trial_sessions:
        if (session.get("mac-address") == mac and session.get("server") == server
                and session.get("user") == "T-" + mac and session.get("login-by") == "trial"):
            try:
                router.call("DELETE", "/rest/ip/hotspot/active/" + quote(session[".id"], safe="*"))
            except HTTPError as error:
                if error.code != 404:
                    raise
    hosts = router.call("GET", "/rest/ip/hotspot/host?" + urlencode({
        ".proplist": ".id,mac-address,server,authorized,bypassed", **match
    }))
    captive_hosts = [
        host for host in hosts
        if host.get("mac-address") == mac and host.get("server") == server
        and host.get("authorized") == "false" and host.get("bypassed") == "false"
    ]
    if not captive_hosts:
        return
    active = router.call("GET", "/rest/ip/hotspot/active?" + urlencode({
        ".proplist": "mac-address,server", **match
    }))
    if any(row.get("mac-address") == mac and row.get("server") == server for row in active):
        return
    for host in captive_hosts:
        try:
            router.call("DELETE", "/rest/ip/hotspot/host/" + quote(host[".id"], safe="*"))
        except HTTPError as error:
            if error.code != 404:
                raise


def provision(router, item, settings, now):
    mac = item.get("client_id", "")
    order = item.get("order_id", "")
    duration = item.get("duration_seconds")
    if not MAC.fullmatch(mac) or not UUID.fullmatch(order) or type(duration) is not int or not 0 < duration <= 86400:
        raise ValueError("pedido_invalido")
    for user in user_rows(router, name=mac):
        if user.get("name") != mac:
            continue
        tag = TAG.fullmatch(user.get("comment", ""))
        if tag and tag[1] == order and user.get("mac-address") == mac and user.get("server") == settings["server"]:
            expires = int(tag[2])
            if expires > now:
                if user.get("disabled") == "true":
                    raise ValueError("conta_desabilitada")
                renew_captive_host(router, mac, settings["server"])
            return expires
        if tag and int(tag[2]) <= now:
            remove_user(router, user)
            continue
        raise ValueError("conta_existente_para_dispositivo")

    expires = now + duration
    router.call("PUT", "/rest/ip/hotspot/user", {
        "name": mac, "mac-address": mac, "password": settings["mac_password"],
        "server": settings["server"], "profile": settings["profile"],
        "limit-uptime": f"{duration}s", "comment": f"flashwifi:{order}:{expires}"
    })
    renew_captive_host(router, mac, settings["server"])
    return expires


def worker_ack(worker, item, success, result, expires=None):
    body = {"id": item["id"], "claim_token": item["claim_token"], "success": success, "result": result}
    if expires is not None:
        body["access_expires_at"] = expires
    worker.call("POST", "/device/ack", body)


def check_router(router, settings):
    profiles = router.call("GET", "/rest/ip/hotspot/profile?" + urlencode({
        "name": settings["server_profile"], ".proplist": "name,login-by,trial-uptime,trial-uptime-limit,trial-uptime-reset"
    }))
    if not any(row.get("name") == settings["server_profile"] and
               "mac" in row.get("login-by", "").split(",") and
               ("trial" not in row.get("login-by", "").split(",") or
                row.get("trial-uptime") in {"2m/10m", "00:02:00/00:10:00"} or
                (row.get("trial-uptime-limit") in {"2m", "00:02:00"} and
                 row.get("trial-uptime-reset") in {"10m", "00:10:00"}))
               for row in profiles):
        raise ValueError("Perfil Hotspot precisa de login MAC e trial limitado a 2 minutos")

    servers = router.call("GET", "/rest/ip/hotspot?" + urlencode({
        "name": settings["server"], ".proplist": "name,profile,disabled"
    }))
    if not any(row.get("name") == settings["server"] and row.get("profile") == settings["server_profile"]
               and row.get("disabled") == "false" for row in servers):
        raise ValueError("Servidor Hotspot não corresponde ao perfil configurado")


def main():
    settings = {
        "server": os.getenv("FLASH_HOTSPOT_SERVER", "hotspot-flash"),
        "server_profile": os.getenv("FLASH_HOTSPOT_SERVER_PROFILE", "perfil-flash"),
        "profile": os.getenv("FLASH_HOTSPOT_USER_PROFILE", "default"),
        "mac_password": os.environ["FLASH_HOTSPOT_MAC_PASSWORD"]
    }
    if not settings["mac_password"]:
        raise ValueError("Defina a senha de autenticação MAC localmente")
    credentials = os.environ["FLASH_ROUTER_USER"] + ":" + os.environ["FLASH_ROUTER_PASSWORD"]
    router = Api(os.environ["FLASH_ROUTER_URL"], "Basic " + base64.b64encode(credentials.encode()).decode(),
                 os.getenv("FLASH_ROUTER_CA_FILE"))
    worker = Api(os.environ["FLASH_WORKER_URL"], "Bearer " + os.environ["FLASH_DEVICE_TOKEN"])
    worker.opener.addheaders = [("User-Agent", "FlashWiFi-Agent/1.0")]
    check_router(router, settings)
    worker.call("GET", "/device/ping")
    print("Agente autenticado no MikroTik e no Cloudflare. Aguardando pedidos.", flush=True)

    while True:
        now = int(time.time())
        try:
            expire_accounts(router, now)
        except OSError as error:
            log_failure("Consulta de contas Hotspot", error)
        try:
            item = worker.call("GET", "/device/queue").get("item")
            if item:
                try:
                    expires = provision(router, item, settings, now)
                except ValueError as error:
                    worker_ack(worker, item, False, str(error))
                else:
                    worker_ack(worker, item, True, "router_user_provisioned", expires)
        except OSError as error:
            log_failure("Processamento da fila", error)
        time.sleep(5)


if __name__ == "__main__":
    main()
