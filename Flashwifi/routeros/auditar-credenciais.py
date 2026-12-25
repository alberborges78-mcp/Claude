"""Read-only credential comparison. Never prints secrets or calls the Worker."""
import base64
import hashlib
import json
import pathlib
import re
import ssl
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
env = {}
for line in (ROOT / ".env").read_text(encoding="utf-8-sig").splitlines():
    if "=" in line and not line.lstrip().startswith("#"):
        key, value = line.split("=", 1)
        env[key.strip()] = value.strip().strip('"')

base = env["FLASH_ROUTER_URL"].rstrip("/")
credentials = (env["FLASH_ROUTER_USER"] + ":" + env["FLASH_ROUTER_PASSWORD"]).encode()
authorization = "Basic " + base64.b64encode(credentials).decode()
context = ssl.create_default_context(cafile=env.get("FLASH_ROUTER_CA_FILE") or None)

def get_script(name):
    query = urllib.parse.urlencode({"name": name, ".proplist": "name,source"})
    request = urllib.request.Request(
        base + "/rest/system/script?" + query,
        headers={"Authorization": authorization},
    )
    with urllib.request.urlopen(request, timeout=12, context=context) as response:
        rows = json.loads(response.read())
    if len(rows) != 1 or rows[0].get("name") != name:
        raise RuntimeError("script_missing_or_ambiguous:" + name)
    return rows[0]["source"]

def extract_token(source):
    matches = re.findall("Authorization:[ ]*Bearer[ ]*([^, ]+)", source, re.I)
    if len(matches) != 1:
        raise RuntimeError("token_count_invalid")
    return matches[0]

names = ["flashwifi-edge", "flashwifi-manual", "flashwifi-telemetry"]
tokens = {name: extract_token(get_script(name)) for name in names}
fingerprints = {name: hashlib.sha256(value.encode()).hexdigest()[:12] for name, value in tokens.items()}
unique = len(set(tokens.values())) == 1
local = env.get("FLASH_DEVICE_TOKEN", "")
same_as_local = bool(local) and unique and next(iter(tokens.values())) == local

print(json.dumps({
    "router_scripts_read": names,
    "all_router_scripts_share_same_token": unique,
    "router_token_fingerprint": next(iter(fingerprints.values())) if unique else None,
    "individual_fingerprints": fingerprints,
    "router_token_matches_local_agent_env": same_as_local,
    "worker_network_calls": 0,
    "router_operations": "GET only",
}, ensure_ascii=False, indent=2))
