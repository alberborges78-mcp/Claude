# C?pia sanitizada capturada do RouterOS em 2026-12-21. N?o importar diretamente.
:local cloudUrl "https://flashwifi-api.alberborges78.workers.dev";
:local authHeader "Authorization: Bearer __FLASH_DEVICE_TOKEN__";
:local hotspotServer "hotspot-flash";
:local userProfile "default";
:local hotspotPassword "__FLASH_HOTSPOT_MAC_PASSWORD__";
:if ([/system/script/job/print count-only where script="flashwifi-manual"] > 1) do={ :return 0 };
:local now ([:tonsec [:timestamp]] / 1000000000);
:if ($now < 1700000000) do={ :error "Clock unavailable" };

:local removeManual do={
    :local userId $1;
    :local serverName $2;
    :local userMac [/ip/hotspot/user/get $userId name];
    /ip/hotspot/user/disable $userId;
    :foreach session in=[/ip/hotspot/active/find where user=$userMac and mac-address=$userMac and server=$serverName] do={
        /ip/hotspot/active/remove $session;
    };
    :foreach cookie in=[/ip/hotspot/cookie/find where user=$userMac and mac-address=$userMac] do={
        /ip/hotspot/cookie/remove $cookie;
    };
    /ip/hotspot/user/remove $userId;
};

:foreach userId in=[/ip/hotspot/user/find where server=$hotspotServer and comment~"^flashmanual:"] do={
    :local marker [/ip/hotspot/user/get $userId comment];
    :local delimiter [:find $marker ":" 12];
    :local deadline [:tonum [:pick $marker ($delimiter + 1) [:len $marker]]];
    :if (([:typeof $deadline] = "num") and ($deadline <= $now)) do={ $removeManual $userId $hotspotServer };
};

:local cloudReply [/tool/fetch url=($cloudUrl . "/device/manual-queue") http-header-field=$authHeader check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=user as-value];
:local queueBody ($cloudReply->"data");
:if ([:len $queueBody] = 0) do={ :error "Empty manual queue response" };
:global flashManualLastPoll;
:if ($queueBody = "{\"item\":null}") do={ :set flashManualLastPoll $now; :return 0 };
:local queueData [:deserialize from=json value=$queueBody options=json.no-string-conversion];
:local job ($queueData->"item");
:if ([:typeof $job] != "array") do={ :return 0 };
:local id ($job->"id");
:local claim ($job->"claim");
:local state ($job->"status");
:local mac ($job->"mac");
:local ip [:toip ($job->"ip")];
:local expiration ($job->"expires_at");
:if (([:typeof $expiration] != "num") or ([:len $id] != 36) or ([:len $claim] != 36) or ([:len $mac] != 17)) do={ :error "Invalid manual task" };
:local markerPrefix ("flashmanual:" . $id . ":");
:local markerPattern ("^" . $markerPrefix . "[0-9]+\$");
:local owned [/ip/hotspot/user/find where name=$mac and mac-address=$mac and server=$hotspotServer and comment~$markerPattern];
:local grantedUntil 0;
:local result "skipped";

:if ($state = "revoking") do={
    :foreach userId in=$owned do={ $removeManual $userId $hotspotServer };
    :set result "removed";
} else={
    :if ($state != "granting") do={ :error "Invalid manual state" };
    :local provisionedAt ([:tonsec [:timestamp]] / 1000000000);
    :local duration ($job->"duration");
    :local remaining ($expiration - $provisionedAt);
    :if ($remaining > $duration) do={ :set remaining $duration };
    :if (([:len $owned] = 1) and ($remaining > 0)) do={
        :local recorded [/ip/hotspot/user/get [:pick $owned 0] comment];
        :set grantedUntil [:tonum [:pick $recorded [:len $markerPrefix] [:len $recorded]]];
        :if ($grantedUntil > $provisionedAt) do={ :set result "applied" };
    } else={
        :if (($remaining > 0) and ($remaining <= 86400) and ([:len [/ip/hotspot/user/find where name=$mac]] = 0) and ([:len [/ip/hotspot/active/find where mac-address=$mac and server=$hotspotServer]] = 0)) do={
            :local hosts [/ip/hotspot/host/find where mac-address=$mac and address=$ip and server=$hotspotServer and authorized=no and bypassed=no];
            :if ([:len $hosts] = 1) do={
                :set grantedUntil ($provisionedAt + $remaining);
                :local marker ($markerPrefix . $grantedUntil);
                /ip/hotspot/user/add name=$mac mac-address=$mac password=$hotspotPassword server=$hotspotServer profile=$userProfile limit-uptime=[:totime ([:tostr $remaining] . "s")] comment=$marker;
                :foreach host in=$hosts do={
                    :do { /ip/hotspot/host/remove $host } on-error={};
                };
                :set result "applied";
            };
        };
    };
};

:local ack ({"id"=$id;"claim"=$claim;"result"=$result});
:if ($result = "applied") do={ :set ($ack->"expires_at") $grantedUntil };
:local ackJson [:serialize to=json options=json.no-string-conversion value=$ack];
/tool/fetch url=($cloudUrl . "/device/manual-ack") http-method=post http-header-field=($authHeader . ",Content-Type:application/json") http-data=$ackJson check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=none;