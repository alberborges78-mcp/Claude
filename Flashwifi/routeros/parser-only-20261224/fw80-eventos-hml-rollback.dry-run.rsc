# Parse only. The body cannot run.
:if (false) do={
# Corte de contingencia. Executar somente na bancada e em janela autorizada.
:if (([:jobname] != "fw80-eventos-hml-rollback") or ([/system/script/job/print count-only where script="fw80-eventos-hml-rollback"] > 1)) do={ :return 0; };
:if (([/system/routerboard/get model] != "RB750r2") or ([:len [/interface/vlan/find where name="vlan80-bancada" and vlan-id=80]] != 1) or ([:len [/ip/address/find where interface="vlan80-bancada" and address="10.88.80.1/24" and disabled=no]] != 1) or ([:len [/ip/hotspot/find where name="hotspot-bancada" and interface="vlan80-bancada"]] != 1) or ([:len [/ip/dhcp-server/find where name="dhcp-bancada" and interface="vlan80-bancada"]] != 1)) do={
    :error "Escopo da bancada HML divergente";
};
:local executor [/system/scheduler/find where name="fw80-eventos-hml"];
:local guard [/system/scheduler/find where name="fw80-eventos-hml-guard"];
:if (([:len $executor] != 1) or ([:len $guard] != 1)) do={ :error "Agendadores de Eventos HML divergentes"; };
:if (([/system/scheduler/get [:pick $executor 0] on-event] != "fw80-eventos-hml") or ([/system/scheduler/get [:pick $guard 0] on-event] != "fw80-eventos-hml-guard")) do={ :error "Agendadores de Eventos HML divergentes"; };
/system/scheduler/disable $executor;
:if ([/system/script/job/print count-only where script="fw80-eventos-hml"] != 0) do={
    :error "Executor desagendado. Aguarde o fim do ciclo e repita o corte";
};
:local unsafe false;
:foreach userId in=[/ip/hotspot/user/find where server="hotspot-bancada" and name~"^evhml80-" and comment~"^flash-evhml:evhml80-"] do={
    :do {
        :local username [/ip/hotspot/user/get $userId name];
        :local marker [/ip/hotspot/user/get $userId comment];
        :local mac [/ip/hotspot/user/get $userId mac-address];
        :local ip [/ip/hotspot/user/get $userId address];
        :local deadline [:tonum [:pick $marker ([:len $username] + 13) [:len $marker]]];
        :if ((($username ~ "^evhml80-[A-Za-z0-9_-]{1,48}\$") = false) or ([:typeof $deadline] != "num") or ($marker != ("flash-evhml:" . $username . ":" . $deadline)) or ([/ip/hotspot/user/get $userId profile] != "fw80-evento-final") or (([:tostr $mac] ~ "^([0-9A-F]{2}:){5}[0-9A-F]{2}\$") = false) or (([:tostr $ip] ~ "^10[.]88[.]80[.][2-9][0-9]\$") = false)) do={
            :set unsafe true;
        } else={
            :do { /ip/hotspot/user/disable $userId; } on-error={ :set unsafe true; };
            :foreach row in=[/ip/hotspot/active/find where server="hotspot-bancada" and user=$username and mac-address=$mac and address=$ip] do={
                :do { /ip/hotspot/active/remove $row; } on-error={ :set unsafe true; };
            };
            :local denyName ("fw80-hml-deny-" . [:pick $username 8 [:len $username]]);
            :if ([:len [/ip/firewall/address-list/find where list=$denyName]] = 0) do={
                /ip/firewall/address-list/add list=$denyName address=$ip comment="Corte de contingencia HML";
            };
        };
    } on-error={ :set unsafe true; };
};
:local enabledUsers [/ip/hotspot/user/find where server="hotspot-bancada" and name~"^evhml80-" and comment~"^flash-evhml:evhml80-" and disabled=no];
:local activeSessions [/ip/hotspot/active/find where server="hotspot-bancada" and user~"^evhml80-"];
:if (($unsafe = true) or ([:len $enabledUsers] != 0) or ([:len $activeSessions] != 0)) do={
    :error "Corte HML incompleto; agenda da guarda preservada. Confira contas e sessoes";
};
/system/scheduler/disable $guard;
:log warning "FlashWiFi HML: agendadores desativados e sessoes proprias encerradas";
};
