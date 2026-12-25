# Parser only. No credentials. Never run as an installer.
{
# Run as the separate flashwifi-event-guard script under the same owner as the event executor.
# No network operations. The scheduler and Hotspot profile are configured only in authorized HML.
:if (([:jobname] != "flashwifi-event-guard") or ([/system/script/job/print count-only where script="flashwifi-event-guard"] > 1)) do={ :return 0 };
:global flashWifiEventGuardTick;
:global flashWifiEventGuardHealthy;
:global flashWifiEventPending;
:global flashWifiEventGuardAccount;
:local boot ([:typeof $flashWifiEventGuardTick] != "num");
:local now ([:tonsec [:timestamp]] / 1000000000);
:local clockReady false;
:do { :set clockReady (([/system/ntp/client/get status] = "synchronized") and ($now >= 1700000000)); } on-error={ :set clockReady false; };
:local healthy true;
:foreach userId in=[/ip/hotspot/user/find where server="hotspot-bancada" and name~"^event80-" and comment~"^flash-event:event80-"] do={
    :set flashWifiEventGuardAccount $userId;
    :do {
        :local username [/ip/hotspot/user/get $userId name];
        :local marker [/ip/hotspot/user/get $userId comment];
        :local profile [/ip/hotspot/user/get $userId profile];
        :local accountMac [/ip/hotspot/user/get $userId mac-address];
        :local mac [:tostr $accountMac];
        :local ip [:tostr [/ip/hotspot/user/get $userId address]];
        :local deadline [:tonum [:pick $marker ([:len $username] + 13) [:len $marker]]];
        :if ((($username ~ "^event80-[A-Za-z0-9_-]{1,48}\$") = false) or (($profile != "fw80-evento-final") and ($profile != "default")) or (($mac ~ "^([0-9A-F]{2}:){5}[0-9A-F]{2}\$") = false) or ($mac = "00:00:00:00:00:00") or (($ip ~ "^10[.]88[.]80[.][2-9][0-9]\$") = false) or ([:typeof $deadline] != "num") or ($marker != ("flash-event:" . $username . ":" . $deadline))) do={ :error "Conta fora da guarda"; };
        :local journalName ("fw80-journal-" . [:pick $username 8 [:len $username]]);
        :local rows [/ip/firewall/address-list/find where list=$journalName];
        :local trusted false;
        :local denied [/ip/firewall/address-list/find where list=("fw80-deny-" . [:pick $username 8 [:len $username]])];
        :if (([:len $rows] = 1) and ([:len $denied] = 0) and ($boot = false) and ($clockReady = true) and ($deadline > ($now + 3))) do={
            :do {
                :local row [:pick $rows 0];
                :local rec [:deserialize from=json value=[/ip/firewall/address-list/get $row comment] options=json.no-string-conversion];
                :local phase ($rec->7);
                :set trusted (([:typeof $rec] = "array") and ([:len $rec] = 8) and (($rec->0) = 1) and (("event80-" . ($rec->1)) = $username) and (($rec->3) = $mac) and (($rec->4) = $ip) and (($rec->5) = $deadline) and ([:tostr [/ip/firewall/address-list/get $row address]] = $ip) and ([/ip/firewall/address-list/get $row disabled] = false) and ([/ip/firewall/address-list/get $row dynamic] = false) and (($phase = "prepared") or ($phase = "applied") or ($phase = "confirmed")));
                :if (((($rec->2) ~ "^[A-Za-z0-9_-]{1,80}\$") = false) or ((($rec->6) ~ "^[a-f0-9-]{36}\$") = false)) do={ :set trusted false; };
                :if ($phase != "confirmed") do={
                    :local until ($flashWifiEventPending->$username);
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
    :set flashWifiEventGuardAccount "";
};
# Retry a failed initial sweep before publishing the first heartbeat.
:set flashWifiEventGuardHealthy $healthy;
:if (($boot = false) or ($healthy = true)) do={ :set flashWifiEventGuardTick [:tonsec [/system/resource/get uptime]]; };

}
