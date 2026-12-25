# Executar sob demanda pelo operador. O login e o bloqueio WAN são preparados antes.
{
    :local challenge "__CHALLENGE__";
    :local deviceKey "__EVENT_DEVICE_KEY__";
    :local ip "10.88.80.90";
    :local hotspotName "hotspot-bancada";
    :if ((($challenge ~ "^vn80-[a-f0-9]+$") = false) or ([:len $challenge] != 37) or (($deviceKey ~ "^[A-Za-z0-9_-]{32,128}$") = false) or ($deviceKey = "__EVENT_DEVICE_KEY__")) do={ :error "Parâmetros da prova ausentes"; };
    :local leases [/ip/dhcp-server/lease/find where server=dhcp-bancada and address=$ip and status=bound];
    :if ([:len $leases] != 1) do={ :error "Lease da prova não confirmado"; };
    :local mac [/ip/dhcp-server/lease/get [:pick $leases 0] active-mac-address];
    :local hosts [/ip/hotspot/host/find where server=$hotspotName and address=$ip and mac-address=$mac and authorized=yes and bypassed=no];
    :local active [/ip/hotspot/active/find where server=$hotspotName and user=$challenge and address=$ip and mac-address=$mac and login-by=https];
    :local users [/ip/hotspot/user/find where server=$hotspotName and name=$challenge and address=$ip and mac-address=$mac and comment="FlashWiFi prova nativa HML"];
    :if (([:len $hosts] != 1) or ([:len $active] != 1) or ([:len $users] != 1)) do={ :error "Login HTTPS da prova não confirmado"; };
    /ip/hotspot/user/disable $users;
    /ip/hotspot/active/remove $active;
    :if ([:len [/ip/hotspot/active/find where server=$hotspotName and user=$challenge]] != 0) do={ :error "Corte não confirmado"; };
    /ip/hotspot/user/remove $users;
    :local data [:serialize to=json options=json.no-string-conversion value={"challenge"=$challenge}];
    /tool/fetch url="https://flashwifi-eventos-hml-1214.alberborges78.workers.dev/prova-nativa/observe" http-method=post http-header-field=("Authorization: Bearer " . $deviceKey . ",Content-Type: application/json") http-data=$data output=none check-certificate=yes http-max-redirect-count=0 duration=10s;
}
