import time
from router_config import a
row = next(r for r in a.call("GET", "/rest/system/script?name=flashwifi-manual") if r.get("name") == "flashwifi-manual")
source = row["source"]
needle = ':local queueBody ($cloudReply->"data");'
assert source.count(needle) == 1
probe = source.replace(needle, needle + '\n:log warning ("FW-MANUAL-PROBE-" . ([:tonsec [:timestamp]] / 1000000000) . "-" . [:len $queueBody]);')
endpoint = "/rest/system/script/" + row[".id"]
a.call("PATCH", endpoint, {"source": probe})
start = int(time.time())
try:
    time.sleep(15)
    for row in a.call("GET", "/rest/log?.proplist=topics,time,message"):
        m = row.get("message", "")
        if m.startswith("FW-MANUAL-PROBE-") and len(m) < 60:
            print(m, "after", start, flush=True)
        if "error" in row.get("topics", "") and len(m) < 140 and ("manual" in m or "executing script" in m):
            print(row.get("time"), m, flush=True)
finally:
    a.call("PATCH", endpoint, {"source": source})
