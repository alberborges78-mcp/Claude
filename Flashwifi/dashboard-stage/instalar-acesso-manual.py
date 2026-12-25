"""Prepare or install the separate native manual-access collector."""
import json
import os
import sys
from urllib.parse import quote
from router_config import ROOT, a, ns

NAME = "flashwifi-manual"

def configured_rows(kind, name):
    return [row for row in a.call("GET", f"/rest/system/{kind}?name={name}") if row.get("name") == name]

def set_source(row, source):
    a.call("PATCH", "/rest/system/script/" + quote(row[".id"], safe="*"), {"source": source})

def main():
    if sys.argv[1:] != ["--instalar"]:
        raise SystemExit("Use --instalar após publicar o Worker e aplicar a migração D1.")
    token = ns.get("token")
    if not token or not ns["ping"](token):
        raise SystemExit("Token do dispositivo indisponível.")
    settings = ns["settings"]
    values = {
        "cloudUrl": ns["PROD"].rstrip("/"), "authHeader": "Authorization: Bearer " + token,
        "hotspotServer": settings["server"], "userProfile": os.getenv("FLASH_HOTSPOT_USER_PROFILE", "default"),
        "hotspotPassword": os.environ["FLASH_HOTSPOT_MAC_PASSWORD"],
    }
    prefix = "".join(":local " + key + " " + json.dumps(value) + ";\n" for key, value in values.items())
    stage = ROOT / "dashboard-stage"
    manual = prefix + (stage / "manual-template.rsc").read_text(encoding="utf-8-sig")
    telemetry = configured_rows("script", "flashwifi-telemetry")
    if len(telemetry) != 1:
        raise SystemExit("Coletor de telemetria atual não encontrado.")
    template = (stage / "telemetry-template.rsc").read_text(encoding="utf-8-sig")
    original = telemetry[0].get("source", "")
    if "/device/telemetry" not in original or ":if" not in original:
        raise SystemExit("Origem inesperada no coletor de telemetria.")
    updated = original.split(":if", 1)[0] + template
    scripts = configured_rows("script", NAME)
    schedules = configured_rows("scheduler", NAME)
    if len(scripts) > 1 or len(schedules) > 1 or (schedules and not scripts):
        raise SystemExit("Configuração inesperada na RB.")
    if scripts:
        script = scripts[0]
        previous = script.get("source", "")
        if previous != manual:
            if schedules or not previous.startswith(prefix) or "/device/manual-queue" not in previous:
                raise SystemExit("Já existe um coletor manual com outra origem.")
            set_source(script, manual)
    else:
        script = a.call("PUT", "/rest/system/script", {
            "name": NAME, "source": manual, "policy": "read,write,test,ftp,sensitive"
        })
    import time
    before = int(time.time()) - 2
    a.call("POST", "/rest/execute", {"script": "/system/script/run " + NAME})
    for attempt in range(8):
        rows = a.call("GET", "/rest/system/script/environment")
        marker = next((row.get("value", "") for row in rows if row.get("name") == "flashManualLastPoll"), "")
        if marker.isdigit() and int(marker) >= before:
            break
        time.sleep(1)
    else:
        raise SystemExit("RB não confirmou leitura da fila manual.")
    if not schedules:
        a.call("PUT", "/rest/system/scheduler", {
            "name": NAME, "on-event": ":execute {/system/script/run " + NAME + "}", "interval": "10s",
            "start-time": "startup", "policy": "read,write,test,ftp,sensitive"
        })
    if updated != original:
        set_source(telemetry[0], updated)
        try:
            a.call("POST", "/rest/system/script/run", {".id": telemetry[0][".id"]})
        except Exception:
            set_source(telemetry[0], original)
            raise
    print("Fila manual agendada e telemetria atualizada.")

if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        from urllib.error import HTTPError
        from urllib.parse import urlsplit
        if isinstance(error, HTTPError):
            import re
            detail = json.loads(error.read()).get("detail", "")
            if re.fullmatch(r"[A-Za-z0-9 .,:;()/_-]{1,140}", detail):
                print("RouterOS:", detail, flush=True)
            print("HTTP", error.code, urlsplit(error.url).path, flush=True)
        else:
            print(type(error).__name__, flush=True)
        raise SystemExit("Falha ao preparar a RB. Confira script e agendamento antes de repetir.") from None
