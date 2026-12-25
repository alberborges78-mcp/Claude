from router_config import a
rows = a.call("GET", "/rest/system/scheduler?.proplist=name,run-count,interval,next-run,disabled&name=flashwifi-telemetry")
for row in rows:
    if row.get("name") == "flashwifi-telemetry":
        print(row, flush=True)
a.call("POST", "/rest/execute", {"script": ":global flashDashboardProbe; :set flashDashboardProbe;"})
