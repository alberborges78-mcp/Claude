import json, time
from router_config import a, ns

base = ns["PROD"]
token = ns["token"]
client = ns["agent"]["Api"](base, "Bearer " + token)
client.opener.addheaders = [("User-Agent", "FlashWiFi-Agent/1.0")]
for path in ("/device/manual-queue",):
    print("Cloud", path, client.call("GET", path), flush=True)
prefix = ":local cloudUrl " + json.dumps(base) + ";\n:local authHeader " + json.dumps("Authorization: Bearer " + token) + ";\n"
source = prefix + '''
:local f [/tool/fetch url=($cloudUrl . "/device/manual-queue") http-header-field=$authHeader check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=user as-value];
:local d ($f->"data");
:global flashManualProbe;
:set flashManualProbe ([:typeof $f] . "," . [:typeof $d] . "," . [:len $d]);
:do {
    :local parsed [:deserialize ($f->"data") from=json options=json.no-string-conversion];
    :set flashManualProbe ($flashManualProbe . ",parsed=" . [:typeof $parsed]);
} on-error={ :set flashManualProbe ($flashManualProbe . ",invalid-null") };
:do {
    :local parsed [:deserialize from=json value="{\\"item\\":{\\"status\\":\\"granting\\",\\"duration\\":600}}" options=json.no-string-conversion];
    :set flashManualProbe ($flashManualProbe . ",example=" . [:typeof ($parsed->"item")]);
} on-error={ :set flashManualProbe ($flashManualProbe . ",invalid-example") };

'''
a.call("POST", "/rest/execute", {"script": source})
time.sleep(2)
for row in a.call("GET", "/rest/system/script/environment"):
    if row.get("name") == "flashManualProbe":
        print("RouterOS dados:", row.get("value", "")[:55], flush=True)
