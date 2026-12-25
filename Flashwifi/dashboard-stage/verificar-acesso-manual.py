import time
from router_config import a

def last_poll():
    rows = a.call("GET", "/rest/system/script/environment")
    return next((int(row["value"]) for row in rows if row.get("name") == "flashManualLastPoll"), 0)

before = last_poll()
for attempt in range(5):
    time.sleep(4)
    after = last_poll()
    if after > before:
        break
else:
    raise SystemExit("Fila manual não avançou pelo agendamento.")
print("Fila manual: leitura automática confirmada após", after - before, "segundos.", flush=True)
schedulers = a.call("GET", "/rest/system/scheduler?.proplist=name,run-count,disabled,interval,next-run")
for row in schedulers:
    if row.get("name") in {"flashwifi-manual", "flashwifi-edge", "flashwifi-telemetry"}:
        print(row, flush=True)
a.call("POST", "/rest/execute", {"script": ":global flashManualProbe; :set flashManualProbe;"})
