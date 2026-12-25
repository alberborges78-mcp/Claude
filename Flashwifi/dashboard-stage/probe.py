from pathlib import Path
import json
root=Path(r"C:\Users\Alecrim\Claude\Flashwifi")
p=root/"iniciar-hotspot-producao.py"
src=p.read_text(encoding="utf-8-sig")
ns={"__file__":str(p),"__name__":"dashboard_probe"}
exec(compile(src[:src.index("if not token or not ping(token):")],str(p),"exec"),ns)
a=ns["router"]
for path in ["/rest/system/resource","/rest/system/identity","/rest/interface/bridge/port","/rest/ip/hotspot/active","/rest/ip/hotspot/host","/rest/ip/dhcp-server/lease"]:
 try:
  rows=a.call("GET",path)
  if path.endswith("lease"): rows=[r for r in rows if r.get("address")=="10.88.50.250"]
  print(path,json.dumps(rows,ensure_ascii=True)[:10000],flush=True)
 except Exception as e: print(path,type(e).__name__,flush=True)
