import re
from urllib.error import HTTPError
from router_config import a, ns

def safe(value):
    secret = ns.get("token") or ""
    result = str(value)
    if secret:
        result = result.replace(secret, "[oculto]")
    return re.sub(r"(?i)Bearer\s+[^\s\"]+", "Bearer [oculto]", result)[:550]

rows = a.call("GET", "/rest/system/script?.proplist=.id,name,policy,run-count&name=flashwifi-telemetry")
script = next(row for row in rows if row.get("name") == "flashwifi-telemetry")
print("Script:", script, flush=True)
try:
    a.call("POST", "/rest/system/script/run", {".id": script[".id"]})
    print("Execução solicitada.", flush=True)
except HTTPError as error:
    print("RouterOS:", error.code, safe(error.read().decode(errors="replace")), flush=True)
except Exception as error:
    print("RouterOS:", type(error).__name__, flush=True)
logs = a.call("GET", "/rest/log?.proplist=topics,message")
for row in logs[-100:]:
    message = row.get("message", "")
    if re.search(r"telemetry|script error|expected end|bad command|syntax error", message, re.I):
        print(safe(message), flush=True)
