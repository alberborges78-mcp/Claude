# Parse only. The body cannot run.
:if (false) do={
# Guarda offline de Eventos HML. Mesmo proprietario do executor.
:if (([:jobname] != "fw80-eventos-hml-guard") or ([/system/script/job/print count-only where script="fw80-eventos-hml-guard"] > 1)) do={ :return 0; };
:if (([/system/routerboard/get model] != "RB750r2") or ([:len [/interface/vlan/find where name="vlan80-bancada" and vlan-id=80]] != 1) or ([:len [/ip/address/find where interface="vlan80-bancada" and address="10.88.80.1/24" and disabled=no]] != 1) or ([:len [/ip/hotspot/find where name="hotspot-bancada" and interface="vlan80-bancada"]] != 1) or ([:len [/ip/dhcp-server/find where name="dhcp-bancada" and interface="vlan80-bancada"]] != 1)) do={
    :error "Escopo da bancada HML divergente";
};
:global flashWifiEventHmlGuardTick;
:global flashWifiEventHmlGuardHealthy;
:global flashWifiEventHmlPending;
:global flashWifiEventHmlGuardAccount;
:local boot ([:typeof $flashWifiEventHmlGuardTick] != "num");
:local now ([:tonsec [:timestamp]] / 1000000000);
:local clockReady false;
:do { :set clockReady (([/system/ntp/client/get status] = "synchronized") and ($now >= 1700000000)); } on-error={ :set clockReady false; };
:local healthy true;
:foreach userId in=[/ip/hotspot/user/find where server="hotspot-bancada" and name~"^evhml80-" and comment~"^flash-evhml:evhml80-"] do={
    :set flashWifiEventHmlGuardAccount $userId;
    :do {
        :local username [/ip/hotspot/user/get $userId name];
        :local marker [/ip/hotspot/user/get $userId comment];
        :local profile [/ip/hotspot/user/get $userId profile];
        :local accountMac [/ip/hotspot/user/get $userId mac-address];
        :local mac [:tostr $accountMac];
        :local ip [:tostr [/ip/hotspot/user/get $userId address]];
        :local deadline [:tonum [:pick $marker ([:len $username] + 13) [:len $marker]]];
        :if ((($username ~ "^evhml80-[A-Za-z0-9_-]{1,48}\$") = false) or ($profile != "fw80-evento-final") or (($mac ~ "^([0-9A-F]{2}:){5}[0-9A-F]{2}\$") = false) or ($mac = "00:00:00:00:00:00") or (($ip ~ "^10[.]88[.]80[.][2-9][0-9]\$") = false) or ([:typeof $deadline] != "num") or ($marker != ("flash-evhml:" . $username . ":" . $deadline))) do={ :error "Conta fora da guarda"; };
        :local journalName ("fw80-hml-journal-" . [:pick $username 8 [:len $username]]);
        :local rows [/ip/firewall/address-list/find where list=$journalName];
        :local trusted false;
        :local denied [/ip/firewall/address-list/find where list=("fw80-hml-deny-" . [:pick $username 8 [:len $username]])];
        :if (([:len $rows] = 1) and ([:len $denied] = 0) and ($boot = false) and ($clockReady = true) and ($deadline > ($now + 3))) do={
            :do {
                :local row [:pick $rows 0];
                :local rec [:deserialize from=json value=[/ip/firewall/address-list/get $row comment] options=json.no-string-conversion];
                :local phase ($rec->7);
                :set trusted (([:typeof $rec] = "array") and ([:len $rec] = 8) and (($rec->0) = 1) and (("evhml80-" . ($rec->1)) = $username) and (($rec->3) = $mac) and (($rec->4) = $ip) and (($rec->5) = $deadline) and ([:tostr [/ip/firewall/address-list/get $row address]] = $ip) and ([/ip/firewall/address-list/get $row disabled] = false) and ([/ip/firewall/address-list/get $row dynamic] = false) and (($phase = "prepared") or ($phase = "applied") or ($phase = "confirmed")));
                :if (((($rec->2) ~ "^[A-Za-z0-9_-]{1,80}\$") = false) or ((($rec->6) ~ "^[a-f0-9-]{36}\$") = false)) do={ :set trusted false; };
                :if ($phase != "confirmed") do={
                    :local until ($flashWifiEventHmlPending->$username);
                    :set trusted (($trusted = true) and ([:typeof $until] = "num") and ($until > $now));
                };
            } on-error={ :set trusted false; };
        };
        :if ($trusted = false) do={
            /ip/hotspot/user/disable $userId;
            :foreach row in=[/ip/hotspot/active/find where server="hotspot-bancada" and user=$username and mac-address=$accountMac and address=[:toip $ip]] do={ /ip/hotspot/active/remove $row; };
            :if ([:len [/ip/hotspot/active/find where server="hotspot-bancada" and user=$username]] != 0) do={ :error "Sessao em revisao"; };
        };
    } on-error={ :set healthy false; :log warning "FlashWiFi HML: guarda local em revisao"; };
    :set flashWifiEventHmlGuardAccount "";
};
# Retry a failed initial sweep before publishing the first heartbeat.
:set flashWifiEventHmlGuardHealthy $healthy;
:if (($boot = false) or ($healthy = true)) do={ :set flashWifiEventHmlGuardTick [:tonsec [/system/resource/get uptime]]; };
};
