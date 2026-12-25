# FlashWiFi EDGE - modelo sanitizado capturado do RouterOS em 2026-12-21.
# Preencher os dois placeholders apenas durante instalacao protegida.
# Nao importar diretamente: validar diff, sintaxe e rollback antes de qualquer aplicacao.

:if ([/system/script/job/print count-only where script="flashwifi-edge"] > 1) do={ :return 0 };
:local cloudUrl "https://flashwifi-api.alberborges78.workers.dev";
:local authHeader "Authorization:Bearer __FLASH_DEVICE_TOKEN__,User-Agent:FlashWiFi-Agent/1.0";
:local hotspotPassword "__FLASH_HOTSPOT_MAC_PASSWORD__";
:local hotspotServer "hotspot-flash";
:local userProfile "default";
:local epochNow ([:tonsec [:timestamp]] / 1000000000);
:if ($epochNow < 1700000000) do={ :error "Relogio FlashWiFi invalido" };
:foreach accountId in=[/ip/hotspot/user/find where server=$hotspotServer] do={
    :local accountTag [/ip/hotspot/user/get $accountId comment];
    :if ($accountTag ~ "^flashwifi:[a-fA-F0-9-]{36}:[0-9]+\$") do={
        :local tagEnd [:tonum [:pick $accountTag 47 [:len $accountTag]]];
        :if (($tagEnd > 0) && ($tagEnd <= $epochNow)) do={
            :local accountName [/ip/hotspot/user/get $accountId name];
            /ip/hotspot/user/set $accountId disabled=yes;
            /ip/hotspot/active/remove [/ip/hotspot/active/find where user=$accountName and server=$hotspotServer];
            :if (($tagEnd + 900) <= $epochNow) do={ /ip/hotspot/user/remove $accountId };
        };
    };
};
:local cloudReply [/tool/fetch url=($cloudUrl . "/device/queue") http-header-field=$authHeader check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=user as-value];
:local queueData [:deserialize ($cloudReply->"data") from=json options=json.no-string-conversion];
:if (($queueData->"ok") != true) do={ :error "Fila FlashWiFi indisponivel" };
:global flashWifiEdgeLastLog;
:if (([:typeof $flashWifiEdgeLastLog] != "num") || (($epochNow - $flashWifiEdgeLastLog) >= 60)) do={
    :log info "FlashWiFi fila nativa OK";
    :set flashWifiEdgeLastLog $epochNow;
};
:local sale ($queueData->"item");
:if ([:typeof $sale] != "array") do={ :return 0 };
:local saleMac ($sale->"client_id");
:local saleOrder ($sale->"order_id");
:local saleId ($sale->"id");
:local saleClaim ($sale->"claim_token");
:local saleSeconds ($sale->"duration_seconds");
:if ((($saleMac ~ "^[0-9A-F]{2}(:[0-9A-F]{2}){5}\$") = false) || ([:len $saleOrder] != 36) || (($saleOrder ~ "^[a-fA-F0-9-]+\$") = false) || ([:typeof $saleSeconds] != "num") || ($saleSeconds < 1) || ($saleSeconds > 86400) || ([:len $saleId] != 36) || ([:len $saleClaim] != 36)) do={ :error "Pedido FlashWiFi invalido" };
:local saleEnd ($epochNow + $saleSeconds);
:local salePrefix ("flashwifi:" . $saleOrder . ":");
:local existing [/ip/hotspot/user/find where name=$saleMac];
:local createUser true;
:foreach accountId in=$existing do={
    :local accountTag [/ip/hotspot/user/get $accountId comment];
    :if ([:pick $accountTag 0 [:len $salePrefix]] = $salePrefix) do={
        :if (([/ip/hotspot/user/get $accountId server] != $hotspotServer) || ([:tostr [/ip/hotspot/user/get $accountId mac-address]] != $saleMac)) do={ :error "Pedido FlashWiFi com cadastro divergente" };
        :set saleEnd [:tonum [:pick $accountTag [:len $salePrefix] [:len $accountTag]]];
        :if ($saleEnd <= $epochNow) do={ :error "Pedido FlashWiFi ja expirado" };
        :if ([/ip/hotspot/user/get $accountId disabled]) do={ :error "Pedido FlashWiFi desativado" };
        :set createUser false;
    } else={
        :if ((($accountTag ~ "^flashwifi:[a-fA-F0-9-]{36}:[0-9]+\$") = false) || ([:tonum [:pick $accountTag 47 [:len $accountTag]]] > $epochNow) || ([/ip/hotspot/user/get $accountId server] != $hotspotServer)) do={ :error "Conflito de cadastro FlashWiFi" };
        /ip/hotspot/user/remove $accountId;
    };
};
:if ($createUser) do={
    /ip/hotspot/user/add name=$saleMac mac-address=$saleMac password=$hotspotPassword server=$hotspotServer profile=$userProfile limit-uptime=[:totime ([:tostr $saleSeconds] . "s")] comment=($salePrefix . $saleEnd);
};
/ip/hotspot/active/remove [/ip/hotspot/active/find where mac-address=$saleMac and server=$hotspotServer and user=("T-" . $saleMac) and login-by="trial"];
:if ([:len [/ip/hotspot/active/find where mac-address=$saleMac and server=$hotspotServer]] = 0) do={
    /ip/hotspot/host/remove [/ip/hotspot/host/find where mac-address=$saleMac and server=$hotspotServer and authorized=no and bypassed=no];
};
:local ackJson [:serialize to=json options=json.no-string-conversion value=({"id"=$saleId;"claim_token"=$saleClaim;"success"=true;"result"="router_user_provisioned";"access_expires_at"=$saleEnd})];
:local ackResult [/tool/fetch url=($cloudUrl . "/device/ack") http-method=post http-header-field=($authHeader . ",Content-Type:application/json") http-data=$ackJson check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=user as-value];
:local ackData [:deserialize ($ackResult->"data") from=json options=json.no-string-conversion];
:if (($ackData->"ok") != true) do={ :error "ACK FlashWiFi indisponivel" };
:log info "FlashWiFi pedido aplicado no MikroTik";
