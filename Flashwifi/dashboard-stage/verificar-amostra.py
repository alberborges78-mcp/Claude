import json, time
from router_config import ROOT, a

template = (ROOT / "dashboard-stage" / "telemetry-template.rsc").read_text(encoding="utf-8-sig")
source = template.split(":local result", 1)[0] + ':global flashDashboardProbe; :set flashDashboardProbe $reportJson;'
a.call("POST", "/rest/execute", {"script": source})
time.sleep(3)
rows = a.call("GET", "/rest/system/script/environment")
for row in rows:
    if row.get("name") != "flashDashboardProbe":
        continue
    sample = json.loads(row["value"])
    print({key: type(value).__name__ for key, value in sample.items()}, flush=True)
    for key in ("sequence", "uptime_seconds", "download_bytes", "upload_bytes"):
        print(key, sample.get(key), flush=True)
    print("Local epoch:", int(time.time()), flush=True)
    break
else:
    print("Amostra de diagnóstico não encontrada.", flush=True)
