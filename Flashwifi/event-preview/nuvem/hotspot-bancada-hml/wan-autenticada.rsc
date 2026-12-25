# Preparar somente com aprovação. As duas regras são criadas desativadas.
{
    :local portalSaida "FlashWiFi HML portal sem PC - WAN autenticada ida";
    :local portalRetorno "FlashWiFi HML portal sem PC - WAN autenticada retorno";
    :local bloqueioSaida [/ip/firewall/filter/find where chain=forward and action=drop and in-interface=vlan80-bancada and comment="FlashWiFi bancada - bloquear saida entre redes"];
    :local bloqueioRetorno [/ip/firewall/filter/find where chain=forward and action=drop and out-interface=vlan80-bancada and comment="FlashWiFi bancada - bloquear entrada entre redes"];
    :if (([:len $bloqueioSaida] != 1) or ([:len $bloqueioRetorno] != 1)) do={ :error "Bloqueios da VLAN 80 divergentes"; };
    :if ([:len [/ip/firewall/address-list/find where list="fw80-evento-reservados"]] = 0) do={ :error "Lista de redes reservadas ausente"; };
    :if (([:len [/ip/firewall/filter/find where comment=$portalSaida]] != 0) or ([:len [/ip/firewall/filter/find where comment=$portalRetorno]] != 0)) do={ :error "Confira as regras de homologação existentes"; };

    /ip/firewall/filter/add chain=forward action=accept disabled=yes in-interface=vlan80-bancada out-interface=ether1 src-address=10.88.80.0/24 dst-address-list=!fw80-evento-reservados hotspot=from-client,auth place-before=$bloqueioSaida comment=$portalSaida;
    /ip/firewall/filter/add chain=forward action=accept disabled=yes in-interface=ether1 out-interface=vlan80-bancada dst-address=10.88.80.0/24 src-address-list=!fw80-evento-reservados hotspot=to-client,auth connection-state=established,related place-before=$bloqueioRetorno comment=$portalRetorno;
}
