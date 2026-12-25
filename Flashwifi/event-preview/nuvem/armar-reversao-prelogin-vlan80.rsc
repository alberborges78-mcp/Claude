# Arma a reversao; execute somente apos conferir o inventario e a ordem no roteador.
{
    :local job "fw80-prelogin-reverter";
    :local portal "bancada-flashwifi.sevenservicos-ap.com.br";
    :local vlan "vlan80-bancada";
    :local prefix "FlashWiFi HML vinculo ";
    :if (([:len [/system/scheduler/find where name=$job]] != 0) or ([:len [/system/script/find where name=$job]] != 0)) do={
        :error "Ja existe uma reversao com este nome";
    };
    :if (([:len [/ip/hotspot/find where name="hotspot-bancada" and interface=$vlan and disabled=no]] != 1) or ([:len [/ip/hotspot/active/find where server="hotspot-bancada"]] != 0)) do={
        :error "Hotspot fora do escopo ou com sessoes";
    };
    :local dns [/ip/dns/static/find where name=$portal];
    :if ([:len $dns] != 1) do={ :error "Registro DNS interno indefinido"; };
    :if ([:len [/ip/dns/static/find where name=$portal and type=A and address=10.88.10.199 and disabled=no and match-subdomain=no]] != 1) do={
        :error "Registro DNS interno diferente do esperado";
    };
    :if (([:len [/ip/hotspot/walled-garden/ip/find where comment~"^FlashWiFi HML vinculo "]] != 1) or ([:len [/ip/firewall/mangle/find where comment~"^FlashWiFi HML vinculo "]] != 1) or ([:len [/ip/firewall/filter/find where comment~"^FlashWiFi HML vinculo "]] != 10)) do={
        :error "As 12 entradas preparadas nao foram encontradas";
    };
    :if ([:len [/ip/hotspot/walled-garden/ip/find where comment=($prefix . "API") and server="hotspot-bancada" and disabled=yes]] != 1) do={
        :error "Walled Garden fora do estado esperado";
    };
    :if ([:len [/ip/firewall/mangle/find where comment=($prefix . "SNI") and chain=forward and in-interface=$vlan and disabled=yes]] != 1) do={
        :error "Regra SNI fora do estado esperado";
    };
    :foreach suffix in={"API SYN";"API ida";"bloquear ida";"borda sem SNI ida";"evento ida"} do={
        :if ([:len [/ip/firewall/filter/find where comment=($prefix . $suffix) and chain=forward and in-interface=$vlan and disabled=yes]] != 1) do={
            :error ("Regra de ida divergente: " . $suffix);
        };
    };
    :foreach suffix in={"API SYN-ACK";"API retorno";"bloquear retorno";"borda sem SNI retorno";"evento retorno"} do={
        :if ([:len [/ip/firewall/filter/find where comment=($prefix . $suffix) and chain=forward and out-interface=$vlan and disabled=yes]] != 1) do={
            :error ("Regra de retorno divergente: " . $suffix);
        };
    };

    /system/script/add name=$job policy=read,write source={
        :local prefix "FlashWiFi HML vinculo ";
        :local vlan "vlan80-bancada";
        :foreach rule in=[/ip/hotspot/walled-garden/ip/find where comment=($prefix . "API") and server="hotspot-bancada" and disabled=no] do={
            /ip/hotspot/walled-garden/ip/disable $rule;
        };
        :foreach rule in=[/ip/firewall/mangle/find where comment=($prefix . "SNI") and chain=forward and in-interface=$vlan and disabled=no] do={
            /ip/firewall/mangle/disable $rule;
        };
        :foreach suffix in={"API SYN";"API ida";"bloquear ida";"borda sem SNI ida"} do={
            :foreach rule in=[/ip/firewall/filter/find where comment=($prefix . $suffix) and chain=forward and in-interface=$vlan and disabled=no] do={
                /ip/firewall/filter/disable $rule;
            };
        };
        :foreach suffix in={"API SYN-ACK";"API retorno";"bloquear retorno";"borda sem SNI retorno"} do={
            :foreach rule in=[/ip/firewall/filter/find where comment=($prefix . $suffix) and chain=forward and out-interface=$vlan and disabled=no] do={
                /ip/firewall/filter/disable $rule;
            };
        };
        :local portal "bancada-flashwifi.sevenservicos-ap.com.br";
        :local dns [/ip/dns/static/find where name=$portal];
        :if ([:len $dns] != 1) do={ :error "Reversao: registro DNS ambiguo"; };
        :local testDns [/ip/dns/static/find where name=$portal and type=A and address=10.88.80.1 and disabled=no and match-subdomain=no];
        :if ([:len $testDns] = 1) do={ /ip/dns/static/set $testDns address=10.88.10.199; };
        :if ([:len [/ip/dns/static/find where name=$portal and type=A and address=10.88.10.199 and disabled=no and match-subdomain=no]] != 1) do={
            :error "Reversao: estado final do DNS divergente";
        };
        /system/scheduler/disable [find where name="fw80-prelogin-reverter"];
        :log warning "FlashWiFi HML: reversao do pre-login da VLAN 80 executada";
    };

    :local limit [:tonsec ([:timestamp] + 15m)];
    :local invoke (":if ([:tonsec [:timestamp]] >= " . $limit . ") do={ /system/script/run fw80-prelogin-reverter; }");
    /system/scheduler/add name=$job policy=read,write start-date=[/system/clock/get date] start-time=[/system/clock/get time] interval=1m on-event=$invoke;
    /system/scheduler/print detail where name=$job;
    :put "Confira next-run e run-count antes de ativar; reversao apos 15 minutos no proximo tick.";
}
