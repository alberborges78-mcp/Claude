from router_config import a,ROOT
from urllib.parse import quote
import json
name="flashwifi-dashboard-probe"
rows=a.call("GET","/rest/system/script")
existing=[x for x in rows if x.get("name")==name]
assert not existing,"Probe existente; interrompido"
template=(ROOT/"dashboard-stage/telemetry-template.rsc").read_text(encoding="utf-8-sig")
source=template[:template.index(":local result")]+':global flashDashboardProbe $reportJson;'
r=a.call("PUT","/rest/system/script",{"name":name,"source":source,"policy":"read,write,test"})
try:
 a.call("POST","/rest/system/script/run",{".id":r[".id"]})
 rows=a.call("GET","/rest/system/script/environment")
 for row in rows:
  if row.get("name")=="flashDashboardProbe":
   (ROOT/"dashboard-stage/probe-sample.json").write_text(row["value"],encoding="utf-8")
   print("SAMPLE",row["value"])
finally:
 a.call("DELETE","/rest/system/script/"+quote(r[".id"],safe="*"))
