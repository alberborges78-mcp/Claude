"""Instala apenas o coletor de métricas após a publicação autorizada do Worker."""
import json
import sys
from urllib.error import HTTPError

from router_config import ROOT, a, ns

NAME = "flashwifi-telemetry"

def main():
    if sys.argv[1:] not in (["--instalar"], ["--retomar"]):
        raise SystemExit("Uso: python dashboard-stage/instalar-coletor.py --instalar")
    token = ns.get("token")
    if not token or not ns["ping"](token):
        raise SystemExit("Token local do dispositivo indisponível ou não validado pelo Worker.")

    installed = [row for row in a.call("GET", "/rest/system/script?name=" + NAME) if row.get("name") == NAME]
    scheduled = [row for row in a.call("GET", "/rest/system/scheduler?name=" + NAME) if row.get("name") == NAME]
    resume = sys.argv[1] == "--retomar"
    if scheduled or (len(installed) != int(resume)):
        raise SystemExit("Estado do coletor diferente do esperado. Confira a instalação existente.")

    template = (ROOT / "dashboard-stage" / "telemetry-template.rsc").read_text(encoding="utf-8-sig")
    source = (
        ":local cloudUrl " + json.dumps(ns["PROD"].rstrip("/")) + ";\n"
        + ":local authHeader " + json.dumps("Authorization: Bearer " + token) + ";\n"
        + template
    )
    fields = {"name": NAME, "source": source, "policy": "read,test,ftp,sensitive"}
    if resume:
        script = installed[0]
        previous = script.get("source", "")
        if not previous.startswith(source.split(":if", 1)[0]) or "/device/telemetry" not in previous:
            raise SystemExit("A origem do script existente não corresponde a este coletor.")
        a.call("PATCH", "/rest/system/script/" + script[".id"], fields)
    else:
        script = a.call("PUT", "/rest/system/script", fields)
    stage = "teste na RB"
    try:
        a.call("POST", "/rest/system/script/run", {".id": script[".id"]})
        stage = "agendamento"
        a.call("PUT", "/rest/system/scheduler", {
            "name": NAME, "on-event": NAME, "interval": "30s",
            "start-time": "startup", "policy": "read,test,ftp,sensitive"
        })
    except HTTPError as error:
        detail = json.loads(error.read()).get("detail", "").replace(token, "[oculto]")
        raise SystemExit(f"Falha no {stage}: HTTP {error.code}, {detail[:200]}") from None
    print("Coletor testado e agendado a cada 30 segundos.")

if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("Falha na comunicação com o roteador durante a instalação.") from None
