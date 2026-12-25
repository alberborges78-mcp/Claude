# Parser only. No credentials. Never run as an installer.
{
# FlashWiFi EDGE - modelo sanitizado capturado do RouterOS em 2026-12-21.
# Preencher os dois placeholders apenas durante instalacao protegida.
# Nao importar diretamente: validar diff, sintaxe e rollback antes de qualquer aplicacao.

:if ([/system/script/job/print count-only where script="flashwifi-edge"] > 1) do={ :return 0 };
:local cloudUrl "https://flashwifi-api-homologacao.alberborges78.workers.dev";
:local authHeader "Authorization:Bearer __FLASH_DEVICE_TOKEN__,User-Agent:FlashWiFi-Agent/1.0";

:local claimNext do={
  :local cloudUrl $1; :local authHeader $2;
  :if ($3 != false) do={ :local queueOption $3; :return [/tool/fetch url=($cloudUrl . "/device/queue?source=event" . $queueOption) http-method=post http-data="{}" http-header-field=($authHeader . ",Content-Type:application/json") check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=user as-value]; };
  :return [/tool/fetch url=($cloudUrl . "/device/queue") http-header-field=$authHeader check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=user as-value];
};
:local sendAck do={
  :local cloudUrl $1; :local authHeader $2; :local ackJson $3; :local ackPath $4;
:local ackResult [/tool/fetch url=($cloudUrl . $ackPath) http-method=post http-header-field=($authHeader . ",Content-Type:application/json") http-data=$ackJson check-certificate=yes http-max-redirect-count=0 idle-timeout=5s output=user as-value];
  :return $ackResult;
};
:local provision do={
  :local account $1; :local saleMac $2; :local hotspotPassword $3; :local hotspotServer $4;
  :local userProfile $5; :local saleSeconds $6; :local tag $7;
  :if ($hotspotServer = "hotspot-bancada") do={
    /ip/hotspot/user/add name=$account mac-address=$saleMac password=$hotspotPassword server=$hotspotServer profile=$userProfile limit-uptime=[:totime ([:tostr $saleSeconds] . "s")] comment=$tag address=$8 disabled=yes;
  } else={
    /ip/hotspot/user/add name=$account mac-address=$saleMac password=$hotspotPassword server=$hotspotServer profile=$userProfile limit-uptime=[:totime ([:tostr $saleSeconds] . "s")] comment=$tag;
  };
};
:local paidCycle do={ :local cloudUrl $1; :local authHeader $2; :local provision $3; :local sendAck $4; :local claimNext $5;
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
:local cloudReply [$claimNext $cloudUrl $authHeader false];
:local queueData [:deserialize ($cloudReply->"data") from=json options=json.no-string-conversion];
:if (($queueData->"ok") != true) do={ :error "Fila FlashWiFi indisponivel" };
:local selected ($queueData->"mode");
:if ($selected != "paid") do={ :return $selected; };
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
    $provision $saleMac $saleMac $hotspotPassword $hotspotServer $userProfile $saleSeconds ($salePrefix . $saleEnd);
};
/ip/hotspot/active/remove [/ip/hotspot/active/find where mac-address=$saleMac and server=$hotspotServer and user=("T-" . $saleMac) and login-by="trial"];
:if ([:len [/ip/hotspot/active/find where mac-address=$saleMac and server=$hotspotServer]] = 0) do={
    /ip/hotspot/host/remove [/ip/hotspot/host/find where mac-address=$saleMac and server=$hotspotServer and authorized=no and bypassed=no];
};
:local ackJson [:serialize to=json options=json.no-string-conversion value=({"id"=$saleId;"claim_token"=$saleClaim;"success"=true;"result"="router_user_provisioned";"access_expires_at"=$saleEnd})];
:local ackResult [$sendAck $cloudUrl $authHeader $ackJson "/device/ack"];
:local ackData [:deserialize ($ackResult->"data") from=json options=json.no-string-conversion];
:if (($ackData->"ok") != true) do={ :error "ACK FlashWiFi indisponivel" };
:log info "FlashWiFi pedido aplicado no MikroTik";

};
:local guestCycle do={ :local cloud $1; :local authHeader $2; :local provision $3; :local sendAck $4; :local claimNext $5;
:if (([:jobname] != "flashwifi-edge") or ([/system/script/job/print count-only where script="flashwifi-eventos"] > 0)) do={ :return 0; };
:local hotspotName "hotspot-bancada";
:local dhcpName "dhcp-bancada";
:local singleFlow true;
:local now ([:tonsec [:timestamp]] / 1000000000);

# Journal: one static list per operation ID (IP reuse must not collide with tombstones).
# Never reference this namespace in forwarding rules. No credential is persisted here.
:local journalRead do={
    :local row $1;
    :local raw [/ip/firewall/address-list/get $row comment];
    :if ([:len $raw] > 255) do={ :error "Diario de evento invalido"; };
    :local rec [:deserialize from=json value=$raw options=json.no-string-conversion];
    :if (([:typeof $rec] != "array") or ([:len $rec] != 8) or (($rec->0) != 1)) do={ :error "Diario de evento invalido"; };
    :local jid ($rec->1); :local ev ($rec->2); :local mac ($rec->3); :local ip ($rec->4);
    :local deadline ($rec->5); :local claim ($rec->6); :local phase ($rec->7);
    :if (([:typeof $jid] != "str") or ([:len $jid] > 48) or (($jid ~ "^[A-Za-z0-9_-]+\$") = false) or ([:typeof $ev] != "str") or ([:len $ev] > 80) or (($ev ~ "^[A-Za-z0-9_-]+\$") = false) or (($mac ~ "^([0-9A-F]{2}:){5}[0-9A-F]{2}\$") = false) or (($ip ~ "^10[.]88[.]80[.][2-9][0-9]\$") = false) or ([:typeof $deadline] != "num") or ($deadline < 1700000000) or ([:len $claim] != 36) or (($claim ~ "^[a-f0-9-]+\$") = false) or (($phase ~ "^(prepared|applied|confirmed|revoking|revoked)\$") = false)) do={ :error "Identidade do diario invalida"; };
    :local listName ("fw80-journal-" . $jid);
    :if (([/ip/firewall/address-list/get $row list] != $listName) or ([:tostr [/ip/firewall/address-list/get $row address]] != $ip) or ([/ip/firewall/address-list/get $row dynamic]) or ([/ip/firewall/address-list/get $row disabled]) or ([:len [/ip/firewall/address-list/find where list=$listName]] != 1)) do={ :error "Diario duplicado ou divergente"; };
    :return {"id"=$jid;"event"=$ev;"mac"=$mac;"ip"=$ip;"expires_at"=$deadline;"claim"=$claim;"phase"=$phase};
};
:local sameIdentity do={
    :local a $1; :local b $2;
    :return ((($a->"id") = ($b->"id")) and (($a->"event") = ($b->"event")) and (($a->"mac") = ($b->"mac")) and (($a->"ip") = ($b->"ip")) and (($a->"expires_at") = ($b->"expires_at")));
};
:local journalPut do={
    :local j $1; :local phase $2; :local journalRead $3; :local sameIdentity $4;
    :local listName ("fw80-journal-" . ($j->"id"));
    :if (($phase = "prepared") or ($phase = "applied") or ($phase = "confirmed")) do={
        :if ([:len [/ip/firewall/address-list/find where list=("fw80-deny-" . ($j->"id"))]] != 0) do={ :error "Grant bloqueado por quarentena"; };
    };
    :local rows [/ip/firewall/address-list/find where list=$listName];
    :if (($5 = true) and ([:len $rows] != 1)) do={ :error "Diario anterior ausente ou duplicado"; };
    :if ([:len $rows] > 1) do={ :error "Diario duplicado"; };
    :if ([:len $rows] = 1) do={
        :local old [$journalRead [:pick $rows 0]];
        :if ([$sameIdentity $old $j] = false) do={ :error "Identidade do diario divergente"; };
        :if (((($old->"phase") = "revoking") or (($old->"phase") = "revoked")) and (($phase = "prepared") or ($phase = "applied") or ($phase = "confirmed"))) do={ :error "Grant bloqueado por tombstone"; };
        :if ((($old->"phase") = "revoked") and ($phase = "revoking")) do={ :set phase "revoked"; };
    };
    :local raw [:serialize to=json options=json.no-string-conversion value={1;($j->"id");($j->"event");($j->"mac");($j->"ip");($j->"expires_at");($j->"claim");$phase}];
    :if ([:len $raw] > 255) do={ :error "Diario excede limite"; };
    :if ([:len $rows] = 0) do={
        /ip/firewall/address-list/add list=$listName address=($j->"ip") comment=$raw;
    } else={
        :if ([/ip/firewall/address-list/get [:pick $rows 0] comment] != $raw) do={
            /ip/firewall/address-list/set [:pick $rows 0] comment=$raw;
        };
    };
    :set rows [/ip/firewall/address-list/find where list=$listName];
    :if ([:len $rows] != 1) do={ :error "Diario nao confirmado"; };
    :local verified [$journalRead [:pick $rows 0]];
    :if (([$sameIdentity $j $verified] = false) or (($verified->"claim") != ($j->"claim")) or (($verified->"phase") != $phase)) do={ :error "Diario nao confirmado"; };
};
:local ownedUser do={
    :local j $1; :local guestProfile $2;
    :local guestUser ("event80-" . ($j->"id")); :local jobMac ($j->"mac"); :local jobIp [:toip ($j->"ip")];
    :local marker ("flash-event:" . $guestUser . ":" . ($j->"expires_at"));
    :local named [/ip/hotspot/user/find where name=$guestUser];
    :local owned [/ip/hotspot/user/find where name=$guestUser and server="hotspot-bancada" and profile=$guestProfile and mac-address=$jobMac and address=$jobIp and comment=$marker];
    :if (([:len $named] != [:len $owned]) or ([:len $owned] > 1)) do={ :error "Identidade divergente"; };
    :return $owned;
};
:local ownedActive do={
    :local j $1;
    :local guestUser ("event80-" . ($j->"id")); :local jobMac ($j->"mac"); :local jobIp [:toip ($j->"ip")];
    :local activeByName [/ip/hotspot/active/find where user=$guestUser];
    :local activeOwned [/ip/hotspot/active/find where user=$guestUser and server="hotspot-bancada" and mac-address=$jobMac and address=$jobIp];
    :if (([:len $activeByName] != [:len $activeOwned]) or ([:len $activeOwned] > 1)) do={ :error "Sessao divergente"; };
    :return $activeOwned;
};
:local present do={
    :local j $1; :local authorized $2;
    :local jobMac ($j->"mac"); :local jobIp [:toip ($j->"ip")];
    :local leases [/ip/dhcp-server/lease/find where server="dhcp-bancada" and address=$jobIp and status="bound"];
    :local hosts [/ip/hotspot/host/find where server="hotspot-bancada" and address=$jobIp];
    :if (([:len $leases] != 1) or ([:len $hosts] != 1)) do={ :return false; };
    :local matching [/ip/hotspot/host/find where server="hotspot-bancada" and address=$jobIp and mac-address=$jobMac and authorized=$authorized and bypassed=no];
    :return (([:len $matching] = 1) and ([:pick $hosts 0] = [:pick $matching 0]) and ([:tostr [/ip/dhcp-server/lease/get [:pick $leases 0] active-mac-address]] = $jobMac));
};
:local cutJournal do={
    :local j $1; :local guestProfile $2; :local ownedUser $3; :local ownedActive $4;
    :local journalPut $5; :local journalRead $6; :local sameIdentity $7;
    :local owned [$ownedUser $j $guestProfile]; :local sessions [$ownedActive $j];
    :local fallback false;
    :local fenceReady true;
    :do { $journalPut $j "revoking" $journalRead $sameIdentity; } on-error={
        # A valid D1 revoke may cut an exact account even when its old journal is unreadable.
        :if ($8 != true) do={ :error "Corte local aguarda revisao do diario"; };
        :set fallback true;
        :do {
            :local denyName ("fw80-deny-" . ($j->"id"));
            :local denial [/ip/firewall/address-list/find where list=$denyName];
            :if ([:len $denial] = 0) do={ /ip/firewall/address-list/add list=$denyName address=($j->"ip") comment="D1 revoke"; };
            :set denial [/ip/firewall/address-list/find where list=$denyName and address=[:toip ($j->"ip")] and dynamic=no and disabled=no];
            :set fenceReady ([:len $denial] = 1);
        } on-error={ :set fenceReady false; };
    };
    :foreach userId in=$owned do={ /ip/hotspot/user/disable $userId; };
    :foreach row in=$sessions do={ /ip/hotspot/active/remove $row; };
    :if ([:len [$ownedActive $j]] != 0) do={ :error "Corte nao confirmado"; };
    :foreach userId in=$owned do={ /ip/hotspot/user/remove $userId; };
    :if (([:len [$ownedUser $j $guestProfile]] != 0) or ([:len [$ownedActive $j]] != 0)) do={ :error "Conta ou sessao remanescente"; };
    :if ($fenceReady = false) do={ :error "Quarentena do diario nao confirmada"; };
    :if ($fallback = false) do={ $journalPut $j "revoked" $journalRead $sameIdentity; };
};
:local sendEventAck do={
    :local j $1; :local ack $2; :local cloud $3; :local headers $4; :local sendAck $5;
    :local jobId ($j->"id");
    :local ackData [:serialize to=json options=json.no-string-conversion value={"id"=$jobId;"claim"=($j->"claim");"result"=$ack}];
    :local expected "active"; :if ($ack = "removed") do={ :set expected "closed"; };
    :local confirmedAck false;
    :for attempt from=1 to=2 do={
        :if ($confirmedAck = false) do={
            :do {
                :local resultAck [$sendAck $cloud $headers $ackData "/device/ack?source=event"];
                :local dataAck [:deserialize from=json value=($resultAck->"data") options=json.no-string-conversion];
                :local sessionAck ($dataAck->"session");
                :if ((($sessionAck->"id") = $jobId) and (($sessionAck->"state") = $expected)) do={ :set confirmedAck true; };
            } on-error={ :set confirmedAck false; };
        };
    };
    :return $confirmedAck;
};
:local guestProfile "fw80-evento-final";
:local eventMode $6;
# Complete local revocation and enforce absolute expiry even offline.
:local journalHealthy true;
:local liveRows [/ip/firewall/address-list/find where list~"^fw80-journal-" and comment!~",\"revoked\"[]]\$"];
:foreach row in=$liveRows do={
    :do {
        :local record [$journalRead $row];
        :local phase ($record->"phase");
        :if (($phase = "revoking") or (($phase != "revoked") and (($record->"expires_at") <= $now) and ([/system/ntp/client/get status] = "synchronized"))) do={
            $cutJournal $record $guestProfile $ownedUser $ownedActive $journalPut $journalRead $sameIdentity;
        };
    } on-error={
        :set journalHealthy false;
        :log warning "FlashWiFi HML: diario em revisao";
    };
};
# An orphan remains quarantined. Its local identity can request only closure from D1.
:local orphanRows [:toarray ""];
:foreach userId in=[/ip/hotspot/user/find where server=$hotspotName and profile=$guestProfile and comment~"^flash-event:event80-"] do={
    :local username [/ip/hotspot/user/get $userId name];
    :local rows [/ip/firewall/address-list/find where list=("fw80-journal-" . [:pick $username 8 [:len $username]])];
    :if ([:len $rows] != 1) do={
        :set journalHealthy false;
        :set orphanRows ($orphanRows,$userId);
    };
};

:local guardReady do={
    :global flashWifiEventGuardTick;
    :global flashWifiEventGuardHealthy;
    :if (([:typeof $flashWifiEventGuardTick] != "num") or ($flashWifiEventGuardHealthy != true) or ([/system/ntp/client/get status] != "synchronized")) do={ :return false; };
    :local profile [/ip/hotspot/user/profile/find where name="fw80-evento-final"];
    :if ([:len $profile] != 1) do={ :return false; };
    :local profileId [:pick $profile 0];
    :if (([/ip/hotspot/user/profile/get $profileId add-mac-cookie]) or ([/ip/hotspot/user/profile/get $profileId shared-users] != 1)) do={ :return false; };
    :local server [/ip/hotspot/find where name="hotspot-bancada"];
    :if ([:len $server] != 1) do={ :return false; };
    :local serverProfile [/ip/hotspot/get [:pick $server 0] profile];
    :local profiles [/ip/hotspot/profile/find where name=$serverProfile];
    :if ([:len $profiles] != 1) do={ :return false; };
    :local methods [:tostr [/ip/hotspot/profile/get [:pick $profiles 0] login-by]];
    :if (([:len $methods] = 0) or ($methods ~ "cookie|trial|(^|[,;])mac([,;]|\$)")) do={ :return false; };
    :local age ([:tonsec [/system/resource/get uptime]] - $flashWifiEventGuardTick);
    :return (($age >= 0) and ($age <= 6000000000));
};
:local credential do={
    :local userId $1;
    :local password "";
    :do { :set password [/ip/hotspot/user/get $userId password]; } on-error={ :error "Politica sensitive indisponivel"; };
    :if (([:len $password] != 32) or (($password ~ "^[A-Za-z0-9]+\$") = false)) do={ :error "Credencial existente indisponivel"; };
    :return $password;
};
:local validateJob do={
    :local job $1; :local checkTime ([:tonsec [:timestamp]] / 1000000000);
    :local jobId ($job->"id"); :local eventId ($job->"event"); :local claimId ($job->"claim");
    :local action ($job->"action"); :local jobMac ($job->"mac"); :local jobIp ($job->"ip");
    :local expiresAt ($job->"expires_at"); :local claimUntil ($job->"claim_until");
    :if (([:typeof $jobId] != "str") or ([:len $jobId] > 48) or (($jobId ~ "^[A-Za-z0-9_-]+\$") = false) or ([:typeof $eventId] != "str") or ([:len $eventId] > 80) or (($eventId ~ "^[A-Za-z0-9_-]+\$") = false) or (($claimId ~ "^[a-f0-9-]+\$") = false) or ([:len $claimId] != 36) or (($jobMac ~ "^([0-9A-F]{2}:){5}[0-9A-F]{2}\$") = false) or (($jobIp ~ "^10[.]88[.]80[.][2-9][0-9]\$") = false) or ([:typeof $expiresAt] != "num") or ($expiresAt < 1700000000) or ([:typeof $claimUntil] != "num") or (($action = "grant") and ($claimUntil <= $checkTime)) or (($action != "grant") and ($action != "revoke"))) do={ :error "Reserva de evento invalida"; };
    :if (($action = "grant") and (($expiresAt <= $checkTime) or (($expiresAt - $checkTime) > 86400))) do={ :error "Concessao fora do prazo"; };
};
:local permitGrant do={
    :local j $1; :local cloud $2; :local authorityHeaders $3;
    :local nonce [:rndstr from="abcdefghijklmnopqrstuvwxyz0123456789" length=32];
    :local data [:serialize to=json value={"id"=($j->"id");"claim"=($j->"claim");"nonce"=$nonce}];
    :local permitReply [/tool/fetch url=($cloud . "/device/permit?source=event") http-method=post http-header-field=$authorityHeaders http-data=$data output=user as-value check-certificate=yes http-max-redirect-count=0 duration=3s];
    :local payload [:deserialize from=json value=($permitReply->"data") options=json.no-string-conversion];
    :local permit ($payload->"permit");
    :local serverNow ($permit->"server_now"); :local validUntil ($permit->"valid_until");
    :local checkTime ([:tonsec [:timestamp]] / 1000000000);
    :if ((($permit->"id") != ($j->"id")) or (($permit->"claim") != ($j->"claim")) or (($permit->"nonce") != $nonce) or ([:typeof $serverNow] != "num") or ([:typeof $validUntil] != "num") or ($serverNow > $checkTime) or (($checkTime - $serverNow) > 2) or ($validUntil <= ($checkTime + 1)) or ($validUntil > ($serverNow + 4))) do={ :error "Permissao de grant ou relogio indisponivel"; };
    :return $validUntil;
};
:local applyGrant do={
    :local job $1; :local guestProfile $2; :local ownedUser $3; :local ownedActive $4;
    :local present $5; :local journalPut $6; :local journalRead $7; :local sameIdentity $8; :local credential $9;
    :local jobMac ($job->"mac"); :local jobIp [:toip ($job->"ip")]; :local expiresAt ($job->"expires_at");
    :local guestUser ("event80-" . ($job->"id")); :local marker ("flash-event:" . $guestUser . ":" . $expiresAt);
    :global flashWifiEventPending;
    :global flashWifiEventGuardAccount;
    :local owned [$ownedUser $job $guestProfile]; :local activeOwned [$ownedActive $job];
    :local existingJournal (($recovering = true) or ([:len $owned] = 1));
    :if (($existingOnly = true) and ([:len $owned] != 1)) do={ :error "Conta existente exigida no teto do diario"; };
    :if ([$guardReady] = false) do={ :error "Guarda local indisponivel"; };
    :if ([:len $activeOwned] = 1) do={
        :if (([:len $owned] != 1) or ([$present $job true] = false)) do={ :error "Sessao existente sem vinculo"; };
        :if ([/ip/hotspot/user/get [:pick $owned 0] disabled]) do={ :error "Sessao em quarentena"; };
        :local password [$credential [:pick $owned 0]];
        $journalPut $job "applied" $journalRead $sameIdentity true;
        :return 0;
    };
    :if ([$present $job false] = false) do={ :error "Vinculo de rede nao confirmado"; };
    :if ([:len [/ip/hotspot/active/find where mac-address=$jobMac]] != 0) do={ :error "Aparelho ja autorizado"; };
    :if ([:len [/ip/hotspot/user/find where mac-address=$jobMac and disabled=no and name!=$guestUser]] != 0) do={ :error "Aparelho com acesso protegido"; };
    :local password "";
    :if ([:len $owned] = 1) do={ :set password [$credential [:pick $owned 0]]; };
    # Keep the previous claim until D1 returns a permit. A recovery abandoned
    # before a permit can then be retried using the original applied claim.
    :local prepared $job;
    :if ($existingJournal = true) do={
        :local rows [/ip/firewall/address-list/find where list=("fw80-journal-" . ($job->"id"))];
        :if ([:len $rows] != 1) do={ :error "Diario anterior ausente ou duplicado"; };
        :set prepared [$journalRead [:pick $rows 0]];
        :if ([$sameIdentity $prepared $job] = false) do={ :error "Identidade do diario divergente"; };
    };
    $journalPut $prepared "prepared" $journalRead $sameIdentity $existingJournal;
    :local checkTime ([:tonsec [:timestamp]] / 1000000000);
    :if (($expiresAt <= $checkTime) or (($job->"claim_until") <= $checkTime)) do={ :error "Reserva expirou"; };
    :if ([:len $owned] = 0) do={
        :set password [:rndstr from="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" length=32];
        $provision $guestUser $jobMac $password "hotspot-bancada" $guestProfile ($expiresAt - $checkTime) $marker $jobIp;
        :set owned [$ownedUser $job $guestProfile];
    };
    :if ([:len $owned] != 1) do={ :error "Conta nao confirmada"; };
    :local userId [:pick $owned 0];
    :set password [$credential $userId];
    :if (([$present $job false] = false) or ([:len [/ip/hotspot/active/find where mac-address=$jobMac]] != 0)) do={ :error "Vinculo mudou antes do login"; };
    :set checkTime ([:tonsec [:timestamp]] / 1000000000);
    :if (($expiresAt <= $checkTime) or (($job->"claim_until") <= $checkTime)) do={ :error "Reserva expirou"; };
    :local permitUntil [$permitGrant $job $cloud $authorityHeaders];
    $journalPut $job "prepared" $journalRead $sameIdentity true;
    :if (([$present $job false] = false) or ([:len [/ip/hotspot/active/find where mac-address=$jobMac]] != 0)) do={ :error "Vinculo mudou durante o permit"; };
    /ip/hotspot/user/reset-counters $userId;
    :set checkTime ([:tonsec [:timestamp]] / 1000000000);
    :if (($expiresAt <= ($checkTime + 3)) or (($job->"claim_until") <= $checkTime)) do={ :error "Reserva expirou"; };
    /ip/hotspot/user/set $userId limit-uptime=(($expiresAt - $checkTime - 3) . "s");
    :if (([$present $job false] = false) or ([:len [/ip/hotspot/active/find where mac-address=$jobMac]] != 0)) do={ :error "Vinculo mudou antes do login"; };
    :set checkTime ([:tonsec [:timestamp]] / 1000000000);
    :if (($expiresAt <= ($checkTime + 3)) or (($job->"claim_until") <= $checkTime) or ($permitUntil <= ($checkTime + 1)) or ([$guardReady] = false)) do={ :error "Reserva expirou ou guarda indisponivel"; };
    :if ([:typeof $flashWifiEventPending] != "array") do={ :set flashWifiEventPending [:toarray ""]; };
    :set ($flashWifiEventPending->$guestUser) ($job->"claim_until");
    # The guard marks the account before taking its quarantine snapshot. If it
    # starts after this check, it sees the already published pending deadline.
    :if (($flashWifiEventGuardAccount = $userId) and ([/system/script/job/print count-only where script="flashwifi-event-guard"] > 0)) do={ :error "Conta em verificacao pela guarda"; };
    /ip/hotspot/user/enable $userId;
    :do {
        :if (([$guardReady] = false) or ($permitUntil <= (([:tonsec [:timestamp]] / 1000000000) + 1))) do={ :error "Permissao expirada"; };
        /ip/hotspot/active/login user=$guestUser password=$password ip=$jobIp mac-address=$jobMac;
        :if (([:len [$ownedActive $job]] != 1) or ([$present $job true] = false)) do={ :error "Sessao nao confirmada"; };
        :if (([$guardReady] = false) or ($expiresAt <= (([:tonsec [:timestamp]] / 1000000000) + 3))) do={ :error "Guarda ou prazo invalido depois do login"; };
        $journalPut $job "applied" $journalRead $sameIdentity true;
    } on-error={
        /ip/hotspot/user/disable $userId;
        :foreach sessionId in=[$ownedActive $job] do={ /ip/hotspot/active/remove $sessionId; };
        :error "Login de evento nao confirmado";
    };
};
:local headers ($authHeader . ",Content-Type:application/json");
:local authorityHeaders "Authorization: Bearer __FLASH_EVENT_RECOVERY_TOKEN__,Content-Type: application/json";
:local requestRecovery do={
    :local cloud $1; :local authorityHeaders $2; :local data $3;
    :local recovered [/tool/fetch url=($cloud . "/device/recover?source=event") http-method=post http-header-field=$authorityHeaders http-data=$data output=user as-value check-certificate=yes http-max-redirect-count=0 duration=3s];
    :return [:deserialize from=json value=($recovered->"data") options=json.no-string-conversion];
};
:local prepareSingle do={
    :local job $1;
    :local cloud $2;
    :local headers $3;
    :local username ($job->"username");
    :local ip [:toip ($job->"ip")];
    :local password ($job->"password");
    :local deadline ($job->"expires_at");
    :local now ([:tonsec [:timestamp]] / 1000000000);
    :if (([:len $username] != 39) or (($username ~ "^link80-[0-9a-f]+\$") = false) or ([:len $password] != 64) or (($password ~ "^[0-9a-f]+\$") = false) or (([:tostr $ip] ~ "^10[.]88[.]80[.][2-9][0-9]\$") = false) or ([:typeof $deadline] != "num") or ($deadline <= $now) or ($deadline > ($now + 90))) do={ :error "Vínculo HML inválido"; };
    :local leases [/ip/dhcp-server/lease/find where server="dhcp-bancada" and address=$ip and status="bound"];
    :if ([:len $leases] != 1) do={ :return 0; };
    :local mac [/ip/dhcp-server/lease/get [:pick $leases 0] active-mac-address];
    :if (([:tostr $mac] ~ "^([0-9A-F]{2}:){5}[0-9A-F]{2}\$") = false) do={ :return 0; };
    :if ([:len [/ip/hotspot/host/find where server="hotspot-bancada" and address=$ip and mac-address=$mac and authorized=no and bypassed=no]] != 1) do={ :return 0; };
    :if ([:len [/ip/hotspot/active/find where mac-address=$mac]] != 0) do={ :return 0; };
    :local marker ("flash-link:" . $username . ":" . $deadline);
    :if ([:len [/ip/hotspot/user/find where mac-address=$mac and disabled=no and comment!=$marker]] != 0) do={ :return 0; };
    :local existing [/ip/hotspot/user/find where name=$username];
    :local owned [/ip/hotspot/user/find where name=$username and server="hotspot-bancada" and profile="fw80-vinculo" and address=$ip and mac-address=$mac and comment=$marker and disabled=no];
    :if (([:len $existing] != [:len $owned]) or ([:len $owned] > 1)) do={ :error "Conta de vínculo divergente"; };
    :local guards [/ip/firewall/address-list/find where list="fw80-vinculo-bloqueado" and address=$ip and comment=$marker];
    :if ([:len $guards] = 0) do={
        /ip/firewall/address-list/add list="fw80-vinculo-bloqueado" address=$ip comment=$marker;
    };
    :if ([:len $owned] = 0) do={
        /ip/hotspot/user/add name=$username server="hotspot-bancada" profile="fw80-vinculo" address=$ip mac-address=$mac password=$password limit-uptime=25s comment=$marker;
    };
    :local data [:serialize to=json value={"username"=$username;"ip"=[:tostr $ip];"mac"=[:tostr $mac]}];
    /tool/fetch url=($cloud . "/device/ack?source=event&binding=prepared") http-method=post http-header-field=$headers http-data=$data output=none check-certificate=yes http-max-redirect-count=0 duration=3s;
};

# A lista é persistente e precede a criação da conta. Limpe mesmo sem acesso ao Worker.
:foreach guard in=[/ip/firewall/address-list/find where list="fw80-vinculo-bloqueado" and comment~"^flash-link:link80-[0-9a-f]+:[0-9]+\$"] do={
    :local marker [/ip/firewall/address-list/get $guard comment];
    :local username [:pick $marker 11 50];
    :local deadline [:tonum [:pick $marker 51 [:len $marker]]];
    :local ip [:toip [/ip/firewall/address-list/get $guard address]];
    :local users [/ip/hotspot/user/find where name=$username and server=$hotspotName and profile="fw80-vinculo" and address=$ip and comment=$marker];
    :local active [/ip/hotspot/active/find where server=$hotspotName and user=$username and address=$ip and login-by=https];
    :local confirmed false;
    :local mac "";
    :if (($singleFlow = true) and ($deadline > $now) and ([:len $users] = 1) and ([:len $active] = 1)) do={
        :set mac [/ip/hotspot/user/get [:pick $users 0] mac-address];
        :local leases [/ip/dhcp-server/lease/find where server=$dhcpName and address=$ip and status="bound" and active-mac-address=$mac];
        :local hosts [/ip/hotspot/host/find where server=$hotspotName and address=$ip and mac-address=$mac and authorized=yes and bypassed=no];
        :set confirmed (([:len $leases] = 1) and ([:len $hosts] = 1) and ([/ip/hotspot/active/get [:pick $active 0] mac-address] = $mac));
    };
    :if (($confirmed = true) or ($deadline <= $now) or ($singleFlow = false)) do={
        :foreach user in=$users do={ /ip/hotspot/user/disable $user; };
        :foreach session in=[/ip/hotspot/active/find where server=$hotspotName and user=$username] do={ /ip/hotspot/active/remove $session; };
        :if ([:len [/ip/hotspot/active/find where server=$hotspotName and user=$username]] != 0) do={ :error "Corte de vínculo não confirmado"; };
        :foreach user in=$users do={ /ip/hotspot/user/remove $user; };
        :if ([:len [/ip/hotspot/user/find where server=$hotspotName and name=$username]] != 0) do={ :error "Conta de vínculo remanescente"; };
        :if ($confirmed = true) do={
            /ip/firewall/address-list/set $guard comment=("flash-seen:" . $username . ":" . $deadline . ":" . $mac);
        } else={
            /ip/firewall/address-list/remove $guard;
        };
    };
};

# A conta já foi removida. Se a confirmação cair no caminho, a próxima execução
# reenvia a observação idempotente. A guarda se mantém até a confirmação ou o prazo.
:local sendObservations ($eventMode = "event");
:foreach guard in=[/ip/firewall/address-list/find where list="fw80-vinculo-bloqueado" and comment~"^flash-seen:link80-[0-9a-f]+:[0-9]+:([0-9A-F]{2}:){5}[0-9A-F]{2}\$"] do={
    :local marker [/ip/firewall/address-list/get $guard comment];
    :local username [:pick $marker 11 50];
    :local macStart ([:len $marker] - 17);
    :local mac [:pick $marker $macStart [:len $marker]];
    :local deadline [:tonum [:pick $marker 51 ($macStart - 1)]];
    :if (($singleFlow = false) or ($deadline <= ([:tonsec [:timestamp]] / 1000000000))) do={
        /ip/firewall/address-list/remove $guard;
    } else={
        :local ip [:toip [/ip/firewall/address-list/get $guard address]];
        :if (($sendObservations = true) and ([:len [/ip/hotspot/user/find where server=$hotspotName and name=$username]] = 0) and ([:len [/ip/hotspot/active/find where server=$hotspotName and user=$username]] = 0)) do={
            :local data [:serialize to=json value={"username"=$username;"ip"=[:tostr $ip];"mac"=$mac}];
            :do {
                /tool/fetch url=($cloud . "/device/ack?source=event&binding=observed") http-method=post http-header-field=$headers http-data=$data output=none check-certificate=yes http-max-redirect-count=0 duration=3s;
                /ip/firewall/address-list/remove $guard;
            } on-error={
                :set sendObservations false;
                :log warning "FlashWiFi HML: confirmação do vínculo indisponível";
            };
        };
    };
};


# At most one recovery request per tick; do not claim a recovery lease for absent devices.
:if (($eventMode != "event") and ($eventMode != "drain-event")) do={ :return 0; };
:local job;
:local recoveryAttempted false;
:local recovering false;
:local recoveryFailed false;
:local maintenance false;
:do { :set maintenance (($journalHealthy = false) or ([$guardReady] = false)); } on-error={ :set maintenance true; };
:local existingOnly false;
:if ([/ip/firewall/address-list/print count-only where list~"^fw80-(journal|deny)-"] >= 512) do={
    :set existingOnly ($maintenance = false);
    :set maintenance true;
};
:global flashWifiEventRecoveryCursor;
:if ([:typeof $flashWifiEventRecoveryCursor] != "num") do={ :set flashWifiEventRecoveryCursor 0; };
:global flashWifiEventOrphanCursor;
:if ([:typeof $flashWifiEventOrphanCursor] != "num") do={ :set flashWifiEventOrphanCursor 0; };
:if ((($eventMode = "event") or ($eventMode = "drain-event")) and ([:len $orphanRows] > 0)) do={
    :local index ($flashWifiEventOrphanCursor % [:len $orphanRows]);
    :set flashWifiEventOrphanCursor ($index + 1);
    :do {
        :local userId [:pick $orphanRows $index];
        :local username [/ip/hotspot/user/get $userId name];
        :local marker [/ip/hotspot/user/get $userId comment];
        :local deadline [:tonum [:pick $marker ([:len $username] + 13) [:len $marker]]];
        :if (([/ip/hotspot/user/get $userId disabled]) and ($marker = ("flash-event:" . $username . ":" . $deadline))) do={
            :local data [:serialize to=json value={"orphan"=true;"id"=[:pick $username 8 [:len $username]];"mac"=[:tostr [/ip/hotspot/user/get $userId mac-address]];"ip"=[:tostr [/ip/hotspot/user/get $userId address]];"expires_at"=$deadline}];
            $requestRecovery $cloud $authorityHeaders $data;
        };
    } on-error={ :set recoveryFailed true; };
};
:local recoveryRows $liveRows;
:local totalRows [:len $recoveryRows];
:if (($eventMode = "event") and ($totalRows > 0) and (($maintenance = false) or ($existingOnly = true))) do={
    :local first ($flashWifiEventRecoveryCursor % $totalRows);
    :set flashWifiEventRecoveryCursor (($first + 1) % $totalRows);
    :local pos 0;
    :while (($pos < $totalRows) and ($recoveryAttempted = false)) do={
        :local index (($first + $pos) % $totalRows);
        :set pos ($pos + 1);
        :local row [:pick $recoveryRows $index];
        :do {
            :local record [$journalRead $row];
            :local phase ($record->"phase");
            :if ((($phase = "prepared") or ($phase = "applied") or ($phase = "confirmed")) and (($record->"expires_at") > ([:tonsec [:timestamp]] / 1000000000))) do={
                :local owned [$ownedUser $record $guestProfile]; :local activeOwned [$ownedActive $record];
                :if ([:len $activeOwned] = 1) do={
                    :if (($phase != "confirmed") and ([:len $owned] = 1) and ([/ip/hotspot/user/get [:pick $owned 0] disabled] = false) and ([$present $record true])) do={
                        :local password [$credential [:pick $owned 0]];
                        $journalPut $record "applied" $journalRead $sameIdentity true;
                        :set recoveryAttempted true;
                        :set flashWifiEventRecoveryCursor (($index + 1) % $totalRows);
                        :if ([$sendEventAck $record "applied" $cloud $authHeader $sendAck]) do={
                            $journalPut $record "confirmed" $journalRead $sameIdentity true;
                        };
                    };
                } else={
                    :if ((($existingOnly = false) or ([:len $owned] = 1)) and ([$present $record false])) do={
                        :local mac ($record->"mac"); :local guestName ("event80-" . ($record->"id"));
                        :if (([:len [/ip/hotspot/active/find where mac-address=$mac]] = 0) and ([:len [/ip/hotspot/user/find where mac-address=$mac and disabled=no and name!=$guestName]] = 0)) do={
                            :if ([:len $owned] = 1) do={ :local password [$credential [:pick $owned 0]]; };
                            :set recoveryAttempted true;
                            :set flashWifiEventRecoveryCursor (($index + 1) % $totalRows);
                            :local data [:serialize to=json value={"id"=($record->"id");"claim"=($record->"claim")}];
                            :local payload [$requestRecovery $cloud $authorityHeaders $data];
                            :local candidate ($payload->"job");
                            :if ([:typeof $candidate] = "array") do={
                                $validateJob $candidate;
                                :if ((($candidate->"action") != "grant") or ([$sameIdentity $candidate $record] = false)) do={ :error "Recuperacao divergente"; };
                                :set job $candidate;
                                :set recovering true;
                            };
                        };
                    };
                };
            };
        } on-error={
            :set job false;
            :set recoveryFailed true;
        };
    };
};
:if ($recoveryFailed = true) do={ :log warning "FlashWiFi HML: recuperacao em revisao"; };
:if ([:typeof $job] != "array") do={
:local queueQuery "&replay=1";
:if ($maintenance = true) do={ :set queueQuery "&maintenance=1"; };
:local reply [$claimNext $cloud $authHeader $queueQuery];
:local payload [:deserialize from=json value=($reply->"data") options=json.no-string-conversion];
:set job ($payload->"job");
};
:if ([:typeof $job] != "array") do={
    :if (($eventMode != "event") or ($maintenance = true)) do={ :return 0; };
    :if ($singleFlow = true) do={
        :if (([:len [/ip/firewall/filter/find where comment="FlashWiFi HML vinculo bloquear ida" and disabled=no]] != 1) or ([:len [/ip/firewall/filter/find where comment="FlashWiFi HML vinculo bloquear retorno" and disabled=no]] != 1)) do={ :error "Bloqueio de vínculo HML ausente"; };
        :if (([:len [/ip/firewall/filter/find where comment="FlashWiFi HML vinculo borda sem SNI ida" and disabled=no]] != 1) or ([:len [/ip/firewall/filter/find where comment="FlashWiFi HML vinculo borda sem SNI retorno" and disabled=no]] != 1)) do={ :error "Bloqueio da borda HML ausente"; };
        :local next [/tool/fetch url=($cloud . "/device/queue?source=event&binding=claim") http-method=post http-header-field=$headers http-data="{}" output=user as-value check-certificate=yes http-max-redirect-count=0 duration=3s];
        :local binding ([:deserialize from=json value=($next->"data") options=json.no-string-conversion]->"binding");
        :if ([:typeof $binding] = "array") do={ $prepareSingle $binding $cloud $headers; };
    };
    :return 0;
};

$validateJob $job;
:local action ($job->"action");
:if ($action = "revoke") do={
    $cutJournal $job $guestProfile $ownedUser $ownedActive $journalPut $journalRead $sameIdentity true;
    :if ([$sendEventAck $job "removed" $cloud $authHeader $sendAck] = false) do={ :error "ACK de revogacao incerto"; };
} else={
    :if (($eventMode != "event") or (($maintenance = true) and ($recovering = false))) do={ :return 0; };
    $applyGrant $job $guestProfile $ownedUser $ownedActive $present $journalPut $journalRead $sameIdentity $credential provision=$provision permitGrant=$permitGrant guardReady=$guardReady cloud=$cloud authorityHeaders=$authorityHeaders recovering=$recovering existingOnly=$existingOnly;
    :if ([$sendEventAck $job "applied" $cloud $authHeader $sendAck] = false) do={ :error "ACK do evento incerto; conta e sessao preservadas"; };
    $journalPut $job "confirmed" $journalRead $sameIdentity true;
};

};
:local nextMode "none";
:do { :set nextMode [$paidCycle $cloudUrl $authHeader $provision $sendAck $claimNext]; } on-error={ :log warning "FlashWiFi edge pago indisponivel"; };
:do { $guestCycle $cloudUrl $authHeader $provision $sendAck $claimNext $nextMode; } on-error={ :log warning "FlashWiFi edge evento indisponivel"; };
}
