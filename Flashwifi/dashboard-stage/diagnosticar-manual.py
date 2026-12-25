from router_config import a
from datetime import datetime
schedulers = a.call("GET", "/rest/system/scheduler?.proplist=name,run-count,disabled,interval,next-run,start-date,start-time,owner")
for row in schedulers:
    if row.get("name") in {"flashwifi-manual", "flashwifi-edge", "flashwifi-telemetry"}:
        print(row, flush=True)
for row in a.call("GET", "/rest/system/script?.proplist=name,run-count,owner"):
    if row.get("name") == "flashwifi-manual":
        print(row, flush=True)
for row in a.call("GET", "/rest/log?.proplist=topics,time,message")[-70:]:
    m = row.get("message", "")
    if "error" in row.get("topics", "") and any(x in m for x in ("flashwifi-manual", "manual queue", "permission", "invalid json")):
        if len(m) < 210 and not any(ch in m for ch in ("Bearer", "source=", "Authorization")):
            print(row, flush=True)
for row in a.call("GET", "/rest/system/script/environment"):
    if row.get("name") == "flashManualLastPoll":
        print("Marker", row.get("user"), row.get("value"), flush=True)
