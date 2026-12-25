# C?pia sanitizada capturada do RouterOS em 2026-12-21. N?o importar diretamente.
:local cloudUrl "https://flashwifi-api.alberborges78.workers.dev";
:local authHeader "Authorization: Bearer __FLASH_DEVICE_TOKEN__";
:if ([/system/script/job/print count-only where script="flashwifi-telemetry"] > 1) do={ :return 0 };
:local sampleEpoch ([:tonsec [:timestamp]] / 1000000000);
:if ($sampleEpoch < 1700000000) do={ :error "Relogio invalido para telemetria" };
:local downloadTotal 0;
:local uploadTotal 0;
:local hostRows [:toarray ""];
:local apRows [:toarray ""];
:local interfaceRows [:toarray ""];
:local clientCount 0;
:local accessPoints ({"10.88.50.250"="Grandstream GWN7660E"});
:foreach iface in=[/interface/ethernet/find] do={
    :local portName [/interface/ethernet/get $iface name];
    :local portComment [:tostr [/interface/ethernet/get $iface comment]];
    :local isRunning [/interface/ethernet/get $iface running];
    :local record ({"name"=$portName;"comment"=$portComment;"running"=$isRunning});
    :set interfaceRows ($interfaceRows, {$record});
};
:foreach bridgePort in=[/interface/bridge/port/find where bridge="bridge-clientes" and disabled=no] do={
    :local portName [/interface/bridge/port/get $bridgePort interface];
    :local portId [/interface/find where name=$portName];
    :if ([:len $portId] = 1) do={
        :set downloadTotal ($downloadTotal + [/interface/get $portId tx-byte]);
        :set uploadTotal ($uploadTotal + [/interface/get $portId rx-byte]);
    };
};
:foreach hostId in=[/ip/hotspot/host/find where server="hotspot-flash"] do={
    :local hostIp [:tostr [/ip/hotspot/host/get $hostId address]];
    :local hostMac [:tostr [/ip/hotspot/host/get $hostId mac-address]];
    :if ([:len [:tostr ($accessPoints->$hostIp)]] = 0) do={
        :set clientCount ($clientCount + 1);
        :local accessType "portal";
        :local timeLeft 0;
        :local downloadBytes [/ip/hotspot/host/get $hostId bytes-out];
        :local uploadBytes [/ip/hotspot/host/get $hostId bytes-in];
        :local hostName "";
        :foreach leaseId in=[/ip/dhcp-server/lease/find where mac-address=$hostMac and server="dhcp-clientes"] do={
            :set hostName [/ip/dhcp-server/lease/get $leaseId host-name];
        };
        :foreach activeId in=[/ip/hotspot/active/find where mac-address=$hostMac and server="hotspot-flash"] do={
            :set accessType "paid";
            :if ([/ip/hotspot/active/get $activeId login-by] = "trial") do={ :set accessType "trial" };
            :local remaining [/ip/hotspot/active/get $activeId session-time-left];
            :if ([:typeof $remaining] = "time") do={ :set timeLeft ([:tonsec $remaining] / 1000000000) };
            :set downloadBytes [/ip/hotspot/active/get $activeId bytes-out];
            :set uploadBytes [/ip/hotspot/active/get $activeId bytes-in];
        };
        :if ([:len $hostName] > 80) do={ :set hostName [:pick $hostName 0 80] };
        :if ([:len $hostRows] < 250) do={
            :local clientRecord ({"name"=$hostName;"ip"=$hostIp;"mac"=$hostMac;"access"=$accessType;"remaining_seconds"=$timeLeft;"download_bytes"=$downloadBytes;"upload_bytes"=$uploadBytes});
            :set hostRows ($hostRows, {$clientRecord});
        };
    };
};
:foreach apIp,apName in=$accessPoints do={
    :local apStatus "unreachable";
    :if ([/ping address=$apIp count=1 interval=300ms] > 0) do={ :set apStatus "reachable" };
    :local apLink "";
    :foreach neighbor in=[/ip/neighbor/find where address=$apIp] do={
        :set apLink [:tostr [/ip/neighbor/get $neighbor interface]];
    };
    :local record ({"name"=$apName;"ip"=$apIp;"status"=$apStatus;"link"=$apLink});
    :set apRows ($apRows, {$record});
};
:local neighborRows [:toarray ""];
:foreach neighbor in=[/ip/neighbor/find] do={
    :local identity [:tostr [/ip/neighbor/get $neighbor identity]];
    :local address [:tostr [/ip/neighbor/get $neighbor address]];
    :if (([:len $identity] > 0) and ([:len [:tostr ($accessPoints->$address)]] = 0) and ([:len $neighborRows] < 30)) do={
        :local platform [:tostr [/ip/neighbor/get $neighbor platform]];
        :local link [:tostr [/ip/neighbor/get $neighbor interface]];
        :local record ({"name"=$identity;"ip"=$address;"model"=$platform;"link"=$link});
    :set neighborRows ($neighborRows, {$record});
    };
};
:local routerInfo ({"name"=[/system/identity/get name];"model"=[/system/resource/get board-name];"version"=[/system/resource/get version];"ip"="10.88.10.1";"cpu_percent"=[/system/resource/get cpu-load];"memory_free"=[/system/resource/get free-memory];"memory_total"=[/system/resource/get total-memory]});
:local report ({"router"=$routerInfo;"sequence"=$sampleEpoch;"uptime_seconds"=([:tonsec [/system/resource/get uptime]] / 1000000000);"download_bytes"=$downloadTotal;"upload_bytes"=$uploadTotal;"clients"=$hostRows;"client_count"=$clientCount;"interfaces"=$interfaceRows;"neighbors"=$neighborRows;"access_points"=$apRows});
:local reportJson [:serialize to=json options=json.no-string-conversion value=$report];
/tool/fetch url=($cloudUrl . "/device/telemetry") http-method=post http-header-field=($authHeader . ",Content-Type:application/json") http-data=$reportJson check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=none;