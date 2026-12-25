import re
from router_config import a
for row in a.call("GET", "/rest/system/script?name=flashwifi-edge"):
    if row.get("name") != "flashwifi-edge":
        continue
    for line in row.get("source", "").splitlines():
        if re.search(r"fetch|deserialize|limit-uptime|hotspot/user/add|macPassword|^:local (server|profile)", line):
            if not re.search(r"^\s*:local .*password.*\"", line, re.I):
                print(line)
