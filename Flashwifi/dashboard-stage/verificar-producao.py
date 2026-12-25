import base64
import json
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

BASE = "https://flashwifi-api.alberborges78.workers.dev"
ROOT = Path(__file__).resolve().parent.parent

def get(path, auth=None):
    headers = {"User-Agent": "curl/8.13.0"}
    if auth:
        headers["Authorization"] = auth
    request = Request(BASE + path, headers=headers)
    try:
        with urlopen(request, timeout=15) as response:
            return response.status, response.read()
    except HTTPError as error:
        return error.code, b""

def main():
    for path in ["/healthz", "/plans"]:
        code, _ = get(path)
        print(path, code, flush=True)
        if code != 200:
            return 1
    code, _ = get("/admin/api/overview")
    print("Overview sem autenticação:", code, flush=True)
    if code != 401:
        return 1
    file = ROOT / "senha acesso ao painel administrativo.txt"
    lines = file.read_text(encoding="utf-8-sig").splitlines()
    candidates = [line.strip() for line in lines if re.fullmatch(r"[A-Za-z0-9_-]{32,128}", line.strip())]
    candidates += re.findall(r"(?im)^\s*(?:senha|FLASH_ADMIN_PASSWORD)\s*[:=]\s*([!-~]{24,128})\s*$", "\n".join(lines))
    auth = None
    for candidate in list(dict.fromkeys(candidates))[:3]:
        header = "Basic " + base64.b64encode(("admin:" + candidate).encode()).decode()
        code, html = get("/admin/?verify=" + str(time.time_ns()), header)
        if code == 200 and b"Ativos da rede" in html:
            auth = header
            break
    if auth is None:
        print("Painel autenticado não verificado com a credencial local.", flush=True)
        return 1
    print("Painel autenticado e dashboard HTML confirmados.", flush=True)
    if b"Liberar acesso" not in html or b"Acessos manuais" not in html:
        print("Interface manual ausente no HTML:", len(html), b"Liberar acesso" in html, b"Acessos manuais" in html, flush=True)
    manual_path = "/admin/api/manual-access"
    if get(manual_path)[0] != 401 or get("/device/manual-queue")[0] != 401:
        print("Proteção de autenticação da fila manual não confirmada.", flush=True)
        return 1
    code, result = get(manual_path, auth)
    if code != 200 or not isinstance(json.loads(result).get("items"), list):
        print("Histórico manual indisponível:", code, flush=True)
        return 1
    print("Interface e histórico manual confirmados. Rotas protegidas.", flush=True)
    for path in ["/admin/api/sales?period=today", "/admin/api/sales?period=week", "/admin/exports/sales.csv?period=today"]:
        code, _ = get(path, auth)
        print(path, code, flush=True)
        if code != 200:
            return 1

    for attempt in range(8):
        code, body = get("/admin/api/overview", auth)
        if code != 200:
            print("Overview autenticado:", code, flush=True)
            return 1
        data = json.loads(body)
        sample = data.get("sample")
        if sample and data["now"] - sample["sampled_at"] <= 60 and len(data.get("points", [])) >= 2:
            print(json.dumps({
                "router": sample["router"]["name"],
                "access_points": sample["access_points"],
                "interfaces": len(sample["interfaces"]),
                "client_count": sample["client_count"],
                "points": len(data["points"]),
                "latest_interval": data["points"][-1],
            }, ensure_ascii=True), flush=True)
            return 0
        if attempt == 0:
            print("Aguardando duas amostras da RB para o gráfico.", flush=True)
        time.sleep(10)
    print("Dados insuficientes para validar o gráfico.", flush=True)
    return 1

if __name__ == "__main__":
    raise SystemExit(main())
