from router_config import a
rows = a.call("GET", "/rest/system/scheduler?name=flashwifi-manual")
row = next(r for r in rows if r.get("name") == "flashwifi-manual")
assert row.get("on-event") == "flashwifi-manual"
a.call("PATCH", "/rest/system/scheduler/" + row[".id"], {"on-event": ":execute {/system/script/run flashwifi-manual}"})
print("Agendamento manual atualizado para execução em segundo plano.", flush=True)
