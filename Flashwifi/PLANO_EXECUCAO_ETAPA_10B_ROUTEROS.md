# FlashWiFi · Plano de execução da etapa 10B no WinBox

**Alvo:** RB750r2 dedicado à bancada, com RouterOS 7.21.4 a conferir na abertura. Cada bloco começa após autorização para suas ações. Alber executa os comandos em **New Terminal** e usa as telas indicadas para inserir segredos. Os valores entre < > precisam ser preenchidos com os dados do inventário. Execute um bloco de cada vez, registre o resultado e faça a conferência antes de passar ao seguinte.

Alber confirmou VLAN 80 tagged em bridge-clientes e ether3, vlan-filtering=yes, rede sem tag VLAN 1 preservada, bloqueios IPv4 após exceções, bloqueio IPv6 na VLAN 80 e NAT pela FLASH-WAN. Use gestão cabeada fora da VLAN 80. Com o equipamento isolado fisicamente da produção, mantenha o gateway externo fechado nos dois sentidos e abra apenas destinos de bancada autorizados. Preserve os bloqueios, a bridge e a configuração da VLAN 1. Compare Pago, Manual e Telemetria com a linha de base em cada transição.

## 1. Backup e preservação

**Execução.** Capturar os estados iniciais e salvar uma saída sanitizada dos comandos abaixo em arquivo fora do RB. Conferir também o vínculo scheduler → script no WinBox, os comentários e a posição das regras, os marcadores de disabled e os IDs internos das regras escolhidas em blocos posteriores. Não capture o conteúdo dos scripts, o campo on-event que contenha credenciais ou um export sem proteção.

~~~routeros
/system/identity/print
/system/resource/print
/system/package/print
/interface/bridge/print proplist=name,vlan-filtering
/interface/bridge/vlan/print proplist=bridge,vlan-ids,tagged,untagged
/ip/dhcp-server/print proplist=name,interface,address-pool,disabled
/ip/hotspot/print proplist=name,interface,profile,disabled
/ip/hotspot/active/print count-only where server="hotspot-bancada"
/ip/hotspot/active/print count-only where server="hotspot-flash"
/ip/firewall/filter/print stats
/ipv6/firewall/filter/print stats
/ip/firewall/nat/print proplist=chain,action,disabled,out-interface,out-interface-list
/system/script/print proplist=name,owner,policy,run-count
/system/scheduler/print proplist=name,owner,disabled,interval,policy,run-count,next-run
/system/script/job/print proplist=script,owner,started
/system/ntp/client/print
/system/ntp/client/servers/print
~~~

Em Files → Backup, usar o nome flashwifi-pre-10b, ativar criptografia AES e informar uma senha no diálogo protegido. A forma equivalente em console protegido é esta.

~~~routeros
/system/backup/save name=flashwifi-pre-10b encryption=aes-sha256 dont-encrypt=no password="<SENHA_DO_BACKUP>"
/file/print proplist=name,size where name="flashwifi-pre-10b.backup"
~~~

Baixar duas cópias protegidas e conferir no Windows com o comando abaixo para cada arquivo. Guardar também uma cópia dos corpos e propriedades dos scripts legados que possam ser substituídos, usando armazenamento restrito. Repetir o hash após copiar.

~~~powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '<CAMINHO_DO_BACKUP_BAIXADO>'
~~~

**Esperado.** Identidade e versão confirmadas, gestão acessível, backup criptografado com hashes iguais, mapa de retorno de regras e schedulers disponível e linha de base dos três modos registrada.

**Interromper se** o equipamento não for o RB isolado, houver uso comercial real, faltar acesso fora da VLAN 80, o backup falhar ou os hashes divergirem.

**Reversão.** Nesta fase basta parar e conservar as cópias. O retorno binário do bloco 7 é reservado a falha de restauração seletiva. [Backup RouterOS](https://manual.mikrotik.com/docs/getting-started/configuration-management/backup/)

## 2. Configuração e conferência do NTP

**Execução.** Com admissão de Evento suspensa, obter o endereço do NTP autorizado no laboratório. O exemplo abaixo pressupõe cliente inicialmente desativado e modo unicast já confirmado. Se o modo inicial divergir, registrar seu valor para retorno antes de mudar. Se o servidor exato já existir, registrar seu estado e, se necessário, habilitar somente essa entrada. Para um endereço novo, verificar que existe zero correspondência antes de adicionar. Se o laboratório usa DNS, verificar a resolução e limitar a saída no gateway à infraestrutura autorizada.

~~~routeros
/system/ntp/client/print
/system/ntp/client/servers/print
/system/clock/print
/system/ntp/client/servers/add address="<IP_OU_FQDN_NTP_DA_BANCADA>"
/system/ntp/client/set enabled=yes mode=unicast
/system/ntp/client/print
/system/ntp/client/servers/print
/system/clock/print
~~~

**Esperado.** Estado synchronized, peer esperado e UTC coerente com a referência e com a hora do HML. Repetir as leituras após estabilizar.

**Interromper se** o relógio saltar de forma inesperada, a fonte for desconhecida ou a sincronização não se firmar. Não contornar a checagem da guarda com data manual.

**Reversão.** No cenário inicial confirmado, retornar ao cliente desativado. Desabilitar a entrada desta rodada ou retornar o estado anterior da entrada reutilizada. Conferir uma única correspondência pelo endereço. Se alterou o modo, restaurar o valor anotado.

~~~routeros
/system/ntp/client/set enabled=no mode=<MODO_ORIGINAL>
/system/ntp/client/servers/print where address="<IP_OU_FQDN_NTP_DA_BANCADA>"
/system/ntp/client/servers/disable [find where address="<IP_OU_FQDN_NTP_DA_BANCADA>"]
/system/ntp/client/print
~~~

O comando disable aplica-se à entrada nova ou à entrada que estava desabilitada. Uma entrada reutilizada que já estava habilitada conserva o estado registrado. [Cliente NTP RouterOS](https://manual.mikrotik.com/docs/cli-reference/system/ntp/client/servers/)

## 3. Validação dos três RSC sanitizados

**Execução.** No Windows, na raiz da obra, calcular os hashes e comparar com a tabela do checkpoint 10A. Após autorização de transferência, enviar somente os arquivos *.dry-run.rsc em Files. Conferir nome e tamanho. No terminal, usar a ajuda ou Tab em /import para confirmar as opções e limpar a linha de ajuda. Depois de autorizada a execução do parser, enviar cada linha isoladamente e arquivar a saída.

~~~powershell
Get-ChildItem -LiteralPath .\routeros\bancada-final -Filter '*.dry-run.rsc' -File | Get-FileHash -Algorithm SHA256
~~~

~~~routeros
/file/print proplist=name,size where name~"^(guard|edge|standalone)[.]dry-run[.]rsc"
/import file-name=guard.dry-run.rsc verbose=yes dry-run
/import file-name=edge.dry-run.rsc verbose=yes dry-run
/import file-name=standalone.dry-run.rsc verbose=yes dry-run
~~~

**Esperado.** Três saídas de parser sem erro e contagens de scripts, schedulers e regras iguais às do início. Os arquivos enviados contêm somente placeholders de credenciais.

**Interromper se** dry-run não aparecer, houver divergência de hash/tamanho, mensagem de erro ou saída inesperada. Registrar o arquivo e a linha. O standalone participa apenas desta validação.

**Reversão.** Conservar o log e arquivar os RSC sanitizados. O dry-run não altera configuração. Compare contagens e estados com a captura do bloco 1 diante de qualquer diferença. [Import RouterOS](https://manual.mikrotik.com/docs/cli-reference/import/)

## 4. Isolar regras legadas de Evento

**Execução.** Manter a contenção externa e a rede sem tag acessível. Localizar as regras de piloto, portal HML, dois convidados e medidores que de fato interferem na VLAN 80, usando a ordem real, comentários, escopo e contadores. Registrar por regra o menu, ID interno, comentário, cadeia, interfaces e estado anterior. Conferir se há scheduler legado de Evento que possa repor regras ou conceder sessão. Excluir da seleção os bloqueios IPv4/IPv6, o masquerade, gestão, as exceções necessárias e qualquer regra usada por Pago, Manual ou Telemetria. A lista de nomes informados pelo operador identifica famílias, então cada seleção deve ser confirmada em WinBox.

~~~routeros
/ip/firewall/filter/print detail without-paging
/ip/firewall/mangle/print detail without-paging
/ip/firewall/nat/print detail without-paging
/ipv6/firewall/filter/print detail without-paging
/ip/hotspot/walled-garden/ip/print detail without-paging
/system/scheduler/print proplist=name,owner,disabled,interval,policy
~~~

Para cada ID ativo e confirmado, aplicar apenas a linha correspondente ao seu menu. Use o ID interno obtido via print as-value e confira o registro antes e depois com a tela WinBox. Para scheduler legado, exigir que o nome retorne exatamente uma correspondência e que pertença somente ao Evento. O ID é válido na instalação corrente. Após reboot ou restauração, localizar de novo pelo registro anotado.

~~~routeros
:put [/ip/firewall/filter/print as-value proplist=.id,comment,chain,disabled]
:put [/ip/firewall/mangle/print as-value proplist=.id,comment,chain,disabled]
:put [/ip/firewall/nat/print as-value proplist=.id,comment,chain,disabled]
:put [/ip/hotspot/walled-garden/ip/print as-value proplist=.id,comment,server,disabled]
/ip/firewall/filter/disable <ID_DO_FILTER_LEGADO>
/ip/firewall/mangle/disable <ID_DO_MANGLE_LEGADO>
/ip/firewall/nat/disable <ID_DO_NAT_LEGADO>
/ip/hotspot/walled-garden/ip/disable <ID_DA_EXCECAO_LEGADA>
/system/scheduler/disable [find where name="<NOME_EXATO_DO_SCHEDULER_LEGADO_DE_EVENTO>"]
~~~

**Esperado.** Somente as entradas marcadas na lista de mudanças ficam desativadas. A VLAN 80 segue sob os bloqueios de ida/volta. A VLAN 1 e os contadores/estados da linha de base continuam verificáveis. Conferir se não há FastTrack fora da amostra original.

**Interromper se** o ID for ambíguo, houver referência compartilhada com outro modo, a proteção da VLAN diminuir ou a gestão perder conectividade. O template do candidato usa ether1. Para a ativação do bloco 6, conferir as interfaces de todas as regras contra a saída real, pois o masquerade informado cita FLASH-WAN. Divergência requer revisão explícita do conjunto no RB antes de ativar.

**Reversão.** Com a VLAN ainda contida, reabilitar somente as entradas originalmente ativas que foram desativadas nesta rodada.

~~~routeros
/ip/firewall/filter/enable <ID_DO_FILTER_LEGADO>
/ip/firewall/mangle/enable <ID_DO_MANGLE_LEGADO>
/ip/firewall/nat/enable <ID_DO_NAT_LEGADO>
/ip/hotspot/walled-garden/ip/enable <ID_DA_EXCECAO_LEGADA>
/system/scheduler/enable [find where name="<NOME_EXATO_DO_SCHEDULER_LEGADO_DE_EVENTO>"]
~~~

## 5. Preparar a guarda offline

**Execução.** Com a VLAN contida e NTP sincronizado, conferir que o nome flashwifi-event-guard está livre. Em System → Scripts → New, cadastrar esse nome com o corpo de routeros/flashwifi-event-guard.rsc. Usar o mesmo proprietário previsto para o executor, as políticas read,write,test e Dont Require Permissions desmarcado. Conferir os campos antes de salvar. Registrar o proprietário e o êxito do parser. Criar o scheduler inicialmente desabilitado sob o mesmo usuário. Preferir o nome direto no on-event conforme o roteiro de homologação do candidato.

~~~routeros
/system/script/print proplist=name,owner,policy,run-count where name="flashwifi-event-guard"
/system/scheduler/print proplist=name,owner,disabled,interval,policy where name="flashwifi-10b-guard"
/system/scheduler/add name=flashwifi-10b-guard interval=2s on-event=flashwifi-event-guard policy=read,write,test disabled=yes
/system/scheduler/enable [find where name="flashwifi-10b-guard"]
/system/scheduler/print proplist=name,owner,disabled,interval,policy,run-count where name="flashwifi-10b-guard"
/system/script/job/print proplist=script,owner,started
~~~

Após dez ciclos, consultar sob o mesmo proprietário em uma linha. O resultado mostra somente a idade em segundos e o indicador de saúde.

~~~routeros
{ :global flashWifiEventGuardTick; :global flashWifiEventGuardHealthy; :if ([:typeof $flashWifiEventGuardTick] = "num") do={ :put (([:tonsec [/system/resource/get uptime]] - $flashWifiEventGuardTick) / 1000000000); :put $flashWifiEventGuardHealthy; } else={ :put "guard-tick ausente"; }; }
~~~

**Esperado.** Heartbeat saudável com idade de 0 a 6 s. A guarda não faz fetch. Uma conta sintética de Evento sem diário deve permanecer em quarentena. A guarda atua sobre a identidade de Evento, com conta, MAC e IP exatos.

**Interromper se** houver erro de permissão, relógio incerto, tick ausente, idade superior a 6 s, execução sobreposta ou alteração observada em conta de outro Hotspot. Manter a barreira externa desde antes do boot.

**Reversão.** Com a VLAN contida e sem sessões utilizáveis de Evento, parar o scheduler e aguardar saída da guarda. Se já houver executor em operação, aplicar o bloco 7 antes de parar a guarda.

~~~routeros
/system/scheduler/disable [find where name="flashwifi-10b-guard"]
/system/script/job/print proplist=script,owner,started
~~~

[Agendamento RouterOS](https://manual.mikrotik.com/docs/system-information-and-utilities/scheduler/)

## 6. Preparar executor e regras do candidato

**Condição de partida.** Obter evidência autenticada de que a origem exata do builder chega ao Worker HML descartável. Conferir versão publicada, IDs dos bancos do coordenador e de Evento distintos dos de produção, os bindings EVENTS_EDGE, EVENTS_GUEST e EVENTS_ADMIN e seus entrypoints EventEdge, EventGuest e EventAdministration. Confirmar cron e integrações externas reais desativados e capacidade dedicada provisionada sob autorização. Verificar modo exclusivo, EVENT_SHARED_EDGE=true, device ID e esquema 002 por metadados sem valores de secrets. O manifesto atual ainda declara EVENT_SHARED_EDGE=false. Sem essas evidências, manter o scheduler do candidato desativado. Se for necessária outra origem, revisar e aprovar o par Worker/builder e repetir hashes e parser antes de usar.

**Execução.** Gerar o corpo sanitizado local do edge. Em System → Scripts cadastrar como flashwifi-edge, mesmo proprietário da guarda, políticas read,write,test,sensitive propostas e sem bypass de permissões. Inserir somente os valores HML pelo editor protegido. O candidato integrado exige o nome flashwifi-edge. Se já houver script com esse nome, conferir o dono, preservar o corpo e as propriedades em arquivo restrito e deixar arquivada uma cópia com nome distinto antes da troca autorizada. Parar apenas o scheduler do edge anterior na bancada, conferir que o job cessou e que a fila foi drenada. A troca envolve o executor de rede integrado e não autoriza rodar dois edges juntos. Manter schedulers Manual e Telemetria com os estados originais. Verificar o modo Evento no coordenador descartável para o ensaio e manter a configuração da VLAN 1.

~~~powershell
node --input-type=module -e 'import {buildEdgeHml} from "./routeros/edge-eventos-hml.mjs"; import {writeFileSync} from "node:fs"; writeFileSync("routeros/bancada-final/edge.source.rsc", buildEdgeHml(),{flag:"wx"})'
~~~

~~~routeros
/system/scheduler/print proplist=name,owner,disabled,interval,policy,run-count
/system/script/job/print proplist=script,owner,started
/system/scheduler/disable [find where name="<NOME_EXATO_DO_SCHEDULER_EDGE_ANTERIOR>"]
/system/script/job/print proplist=script,owner,started
/ip/dhcp-server/print proplist=name,interface,address-pool,disabled where name="dhcp-bancada"
/ip/hotspot/print proplist=name,interface,profile,disabled where name="hotspot-bancada"
/ip/hotspot/user/profile/print proplist=name,shared-users,add-mac-cookie,address-list
/ip/hotspot/profile/print proplist=name,login-by
/system/scheduler/add name=flashwifi-10b-edge interval=5s on-event=flashwifi-edge policy=read,write,test,sensitive disabled=yes
~~~

A linha de desativação antiga cabe somente se o edge anterior existir ativo e seu nome tiver uma única correspondência. Antes de liberar qualquer tráfego, confirmar perfis fw80-vinculo e fw80-evento-final, servidor e DHCP da bancada na VLAN 80, ausência de MAC automático, cookie e trial no Hotspot de Evento, e as listas fw80-evento-api e fw80-evento-reservados. O firewall do candidato já existe desativado segundo Alber. Verificar, sem importar o template, os dez filtros IPv4, o mangle SNI e a exceção walled garden. A ordem e os critérios devem coincidir com o arquivo local e a WAN efetiva. A regra de borda deve manter o descarte de não autenticados após as exceções específicas. O candidato verifica nominalmente as quatro regras de bloqueio de vínculo e borda.

~~~routeros
/ip/firewall/filter/print detail where comment~"^FlashWiFi HML vinculo "
/ip/firewall/mangle/print detail where comment="FlashWiFi HML vinculo SNI"
/ip/hotspot/walled-garden/ip/print detail where comment="FlashWiFi HML vinculo API"
~~~

Sob contenção, aplicar o bloco abaixo **somente** se cada comentário de filtro tiver uma linha estática em forward e o mangle e o walled garden pertencerem exclusivamente à bancada, com todas as entradas desativadas e revisadas. O bloco para diante de contagem ou estado divergente. Guardar a lista para reversão.

~~~routeros
{
    :local labels {"API SYN";"API SYN-ACK";"API ida";"API retorno";"bloquear ida";"bloquear retorno";"borda sem SNI ida";"borda sem SNI retorno";"evento ida";"evento retorno"};
    :foreach suffix in=$labels do={
        :local label ("FlashWiFi HML vinculo " . $suffix);
        :if ([:len [/ip/firewall/filter/find where comment=$label and chain=forward and dynamic=no and disabled=yes]] != 1) do={ :error ("Filtro divergente: " . $label); };
        :if ([:len [/ip/firewall/filter/find where comment=$label]] != 1) do={ :error ("Comentario duplicado: " . $label); };
    };
    :local sni [/ip/firewall/mangle/find where comment="FlashWiFi HML vinculo SNI" and chain=forward and disabled=yes];
    :local portal [/ip/hotspot/walled-garden/ip/find where comment="FlashWiFi HML vinculo API" and server="hotspot-bancada" and disabled=yes];
    :if (([:len $sni] != 1) or ([:len $portal] != 1)) do={ :error "SNI ou walled garden divergente"; };
    /ip/firewall/mangle/enable $sni;
    :foreach suffix in=$labels do={
        :local label ("FlashWiFi HML vinculo " . $suffix);
        /ip/firewall/filter/enable [find where comment=$label];
    };
    /ip/hotspot/walled-garden/ip/enable $portal;
}
~~~

**Esperado.** Uma única instância de rede, guarda saudável, dez filtros mais uma regra SNI e uma exceção habilitados para a VLAN certa, modo Evento no HML e sem alterações em Manual/Telemetria. Confirmar as regras de fallback e IP/IPv6 antes de liberar o canário. Só então habilitar o scheduler após aprovação.

~~~routeros
/system/scheduler/enable [find where name="flashwifi-10b-edge"]
/system/scheduler/print proplist=name,owner,disabled,interval,policy,run-count where name="flashwifi-10b-edge"
/system/script/job/print proplist=script,owner,started
~~~

**Interromper se** houver falta de evidência do HML, destino inesperado, execução duplicada, HML fora do modo Evento, heartbeat inválido, regra com interface ou ordem divergente ou mudança de comportamento dos modos preservados. Se uma operação do bloco falhar parcialmente, conter a VLAN e reverter as entradas efetivamente alteradas pelo registro.

**Reversão.** Isolar a VLAN, suspender admissões, tratar o corte pelo bloco 7 e parar o edge candidato. Desabilitar apenas as regras do candidato habilitadas aqui. Com a premissa validada de comentários únicos e todas inicialmente desativadas, o bloco de retorno é:

~~~routeros
{
    :local labels {"API SYN";"API SYN-ACK";"API ida";"API retorno";"bloquear ida";"bloquear retorno";"borda sem SNI ida";"borda sem SNI retorno";"evento ida";"evento retorno"};
    /ip/hotspot/walled-garden/ip/disable [find where comment="FlashWiFi HML vinculo API" and server="hotspot-bancada"];
    :foreach suffix in=$labels do={
        :local label ("FlashWiFi HML vinculo " . $suffix);
        /ip/firewall/filter/disable [find where comment=$label];
    };
    /ip/firewall/mangle/disable [find where comment="FlashWiFi HML vinculo SNI" and chain=forward];
}
~~~

Restaurar o nome, dono, conteúdo e política do edge anterior a partir da cópia protegida. Só reabilitar o scheduler anterior se era ativo na linha de base, se o destino anterior foi conferido e se a bancada continua segregada. 

## 7. Testes físicos e rollback

**Execução.** Em cada rodada registrar UTC, dispositivo, estado D1, fase local, permit/claim mascarados, tráfego, tempo de corte e recursos. Rodar com dois celulares em VLAN 80 com dados móveis e VPN desligados. Manter um controle separado na VLAN 1 para conferir o que o teste não deve afetar. Usar apenas identidades sintéticas.

~~~routeros
/system/resource/print
/system/ntp/client/print
/ip/hotspot/active/print count-only where server="hotspot-bancada"
/ip/hotspot/active/print count-only where server="hotspot-flash"
/ip/firewall/address-list/print count-only where list~"^fw80-(journal|deny)-"
/ip/firewall/filter/print stats
/ipv6/firewall/filter/print stats
/system/scheduler/print proplist=name,disabled,interval,run-count,next-run
/system/script/job/print proplist=script,owner,started
~~~

1. Com canário de bancada observável, medir os dois celulares antes de autorizar. Autorizar A e verificar sessão única. Autorizar B e revogar A, conferindo corte de A e continuidade de B. Inverter os papéis.
2. Ensaiar perda de ACK e recuperação, expiração absoluta, pausa/término e vínculo DHCP/MAC divergente. Confirmar ausência de extensão e de duplicidade. Para ensaios de teto, usar uma cópia descartável por carga e preservar tombstones.
3. Após autorização por cenário, desconectar apenas a WAN física do RB por 90 s e verificar corte do prazo local curto. Na reconexão medir a recuperação da fila. Para reboot ordenado em janela isolada autorizada, executar o comando abaixo e confirmar o diálogo. No corte de energia, Alber opera a chave apropriada. O observador externo e sua captura devem continuar ativos. Registrar desde o primeiro pacote. Durante o ensaio do canário, a contenção deve excluir produção sem ocultar o resultado do canário.

~~~routeros
/system/reboot
~~~

**Esperado.** Zero acesso fora do pré-login antes da autorização válida, inclusive no reboot. Sem grants duplicados e sem extensão do vencimento. Usar os limites do checklist como critério inicial de bancada: heartbeat de até 6 s, corte online até 10 s, retomada da fila até 30 s após WAN saudável, RAM livre de pelo menos 8 MiB, flash livre de pelo menos 2 MiB e p95 comercial até 20% acima da linha de base. Conferir os estímulos de Pago, Manual e Telemetria do início. [Checklist operacional](CHECKLIST_OPERACIONAL_BANCADA_ROUTEROS.md)

**Interromper se** passar tráfego prematuro, ocorrer acesso indevido, efeito em outro modo, sessão duplicada, perda de gestão, pressão de recursos ou divergência de D1 e físico. Suspender novas admissões e isolar a VLAN de Evento no gateway. Se a execução do candidato causar o incidente, parar seu scheduler imediatamente sob contenção. Caso contrário, manter guarda e manutenção apenas enquanto forem seguras para drenar.

**Reversão.** Confirmar drenagem em D1 e Hotspot. Desabilitar o edge candidato e aguardar a saída do job. Depois de confirmar ausência de contas de Evento utilizáveis, parar a guarda e reverter as regras do candidato do bloco 6. Recuperar apenas os itens anotados do bloco 4 e a configuração anterior do NTP, se necessário e com o candidato parado.

~~~routeros
/system/scheduler/disable [find where name="flashwifi-10b-edge"]
/system/script/job/print proplist=script,owner,started
/ip/hotspot/active/print count-only where server="hotspot-bancada"
/system/scheduler/disable [find where name="flashwifi-10b-guard"]
~~~

Para reversão lógica da 002, usar event-preview/nuvem/rollback-routeros-002.sql apenas em base descartável autorizada, com escritores parados, backup, verificação de integridade e preservação de histórico/tombstones. Se o retorno seletivo falhar, obter autorização específica de restauração com reboot e usar o backup verificado do mesmo equipamento em rede isolada. Conciliar contas, sessões e tombstones surgidos após o snapshot antes de restabelecer tráfego.

~~~routeros
/system/backup/load name=flashwifi-pre-10b.backup password="<SENHA_DO_BACKUP>"
~~~

Anexar resultados ao [Inventário](RELATORIO_INVENTARIO_BANCADA_ROUTEROS.md) e aplicar o [Plano de rollback final](PLANO_ROLLBACK_FINAL_ROUTEROS.md) se houver divergência remanescente. A homologação só encerra quando houver evidência de todas as rodadas no equipamento.
