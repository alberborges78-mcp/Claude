# Cria regras desativadas. Ativar somente na janela da VLAN 80, após conferir a ordem.
{
    :local vlan "vlan80-bancada";
    :local wan "ether1";
    :local host "flashwifi-api-homologacao.alberborges78.workers.dev";
    :local marker "FlashWiFi HML vinculo";
    :if (([:len [/ip/hotspot/find where name="hotspot-bancada" and interface=$vlan]] != 1) or ([:len [/ip/firewall/address-list/find where list="fw80-evento-reservados"]] = 0)) do={ :error "Inventário da bancada divergente"; };
    :if (([:len [/ip/firewall/filter/find where comment~"^FlashWiFi HML vinculo "]] != 0) or ([:len [/ip/firewall/mangle/find where comment~"^FlashWiFi HML vinculo "]] != 0) or ([:len [/ip/hotspot/user/profile/find where name~"^fw80-(vinculo|evento-final)\$"]] != 0) or ([:len [/ip/firewall/address-list/find where list="fw80-evento-api"]] != 0) or ([:len [/ip/hotspot/walled-garden/ip/find where comment~"^FlashWiFi HML vinculo "]] != 0)) do={ :error "Confira a instalação anterior"; };
    :local anchor [:pick [/ip/firewall/filter/find where chain=forward and dynamic=no] 0];
    :local mangleAnchor [:pick [/ip/firewall/mangle/find where chain=forward and dynamic=no] 0];
    :if ([:len $anchor] = 0) do={ :error "Âncora forward ausente"; };
    /ip/hotspot/user/profile/add name="fw80-vinculo" shared-users=1 add-mac-cookie=no session-timeout=25s;
    /ip/hotspot/user/profile/add name="fw80-evento-final" shared-users=1 add-mac-cookie=no address-list="fw80-evento-final";
    /ip/firewall/address-list/add list="fw80-evento-api" address=$host comment=($marker . " API");
    # Mesmo destino TCP/443 do Hotspot pago, com escopo no Hotspot e na rede de bancada.
    /ip/hotspot/walled-garden/ip/add action=accept disabled=yes server="hotspot-bancada" src-address=10.88.80.0/24 protocol=tcp dst-port=443 dst-host=$host comment=($marker . " API");
    :if ([:len $mangleAnchor] = 0) do={
        /ip/firewall/mangle/add chain=forward action=mark-connection disabled=yes in-interface=$vlan out-interface=$wan protocol=tcp dst-port=443 dst-address-list=fw80-evento-api tls-host=$host new-connection-mark=fw80-evento-api passthrough=no comment=($marker . " SNI");
    } else={
        /ip/firewall/mangle/add chain=forward action=mark-connection disabled=yes in-interface=$vlan out-interface=$wan protocol=tcp dst-port=443 dst-address-list=fw80-evento-api tls-host=$host new-connection-mark=fw80-evento-api passthrough=no place-before=$mangleAnchor comment=($marker . " SNI");
    };
    /ip/firewall/filter/add chain=forward action=accept disabled=yes in-interface=$vlan out-interface=$wan protocol=tcp dst-port=443 connection-state=new tcp-flags=syn,!ack packet-size=40-80 dst-address-list=fw80-evento-api place-before=$anchor comment=($marker . " API SYN");
    /ip/firewall/filter/add chain=forward action=accept disabled=yes in-interface=$wan out-interface=$vlan protocol=tcp src-port=443 connection-state=established tcp-flags=syn,ack packet-size=40-80 src-address-list=fw80-evento-api place-before=$anchor comment=($marker . " API SYN-ACK");
    /ip/firewall/filter/add chain=forward action=accept disabled=yes in-interface=$vlan out-interface=$wan protocol=tcp dst-port=443 connection-mark=fw80-evento-api dst-address-list=fw80-evento-api place-before=$anchor comment=($marker . " API ida");
    /ip/firewall/filter/add chain=forward action=accept disabled=yes in-interface=$wan out-interface=$vlan protocol=tcp src-port=443 connection-mark=fw80-evento-api connection-state=established src-address-list=fw80-evento-api place-before=$anchor comment=($marker . " API retorno");
    /ip/firewall/filter/add chain=forward action=drop disabled=yes in-interface=$vlan src-address-list=fw80-vinculo-bloqueado place-before=$anchor comment=($marker . " bloquear ida");
    /ip/firewall/filter/add chain=forward action=drop disabled=yes out-interface=$vlan dst-address-list=fw80-vinculo-bloqueado place-before=$anchor comment=($marker . " bloquear retorno");
    # O walled garden devolve o tráfego à cadeia forward. Fechar antes das regras genéricas de established.
    /ip/firewall/filter/add chain=forward action=drop disabled=yes in-interface=$vlan out-interface=$wan protocol=tcp dst-port=443 hotspot=from-client,!auth dst-address-list=fw80-evento-api place-before=$anchor comment=($marker . " borda sem SNI ida");
    /ip/firewall/filter/add chain=forward action=drop disabled=yes in-interface=$wan out-interface=$vlan protocol=tcp src-port=443 hotspot=to-client,!auth src-address-list=fw80-evento-api place-before=$anchor comment=($marker . " borda sem SNI retorno");
    /ip/firewall/filter/add chain=forward action=accept disabled=yes in-interface=$vlan out-interface=$wan src-address-list=fw80-evento-final dst-address-list=!fw80-evento-reservados hotspot=from-client,auth place-before=$anchor comment=($marker . " evento ida");
    /ip/firewall/filter/add chain=forward action=accept disabled=yes in-interface=$wan out-interface=$vlan dst-address-list=fw80-evento-final src-address-list=!fw80-evento-reservados hotspot=to-client,auth connection-state=established,related place-before=$anchor comment=($marker . " evento retorno");
};
