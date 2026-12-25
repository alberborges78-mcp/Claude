# Comandos de homologação FlashWiFi · RB750r2

As etapas 2 a 6 são procedimentos preparados para uso futuro. Manter gestão dedicada por cabo. Confirmar em 10B que o alvo é a bancada isolada, que as interfaces correspondem ao inventário e que os nomes filtrados têm uma única correspondência antes de qualquer comando de escrita. Os comandos de primeira leitura podem ser executados por Alber em sessão já autenticada ou por operador com acesso de leitura. Fornecer apenas a saída sanitizada.

## 1. Inventário e ajuda de sintaxe

```routeros
/system/identity/print
/system/routerboard/print proplist=model,current-firmware,upgrade-firmware
/system/resource/print
/system/package/print
/system/clock/print
/system/ntp/client/print
/interface/print proplist=name,type,running,disabled
/interface/vlan/print proplist=name,interface,vlan-id,running,disabled
/interface/bridge/port/print proplist=interface,bridge,pvid,hw,disabled
/interface/bridge/vlan/print proplist=bridge,vlan-ids,tagged,untagged
/ip/dhcp-server/print proplist=name,interface,address-pool,disabled
/ip/dhcp-server/lease/print count-only where server="dhcp-bancada" and status=bound
/ip/hotspot/print proplist=name,interface,profile,disabled
/ip/hotspot/profile/print proplist=name,login-by
/ip/hotspot/user/profile/print proplist=name,shared-users,add-mac-cookie,address-list
/ip/hotspot/user/print count-only where server="hotspot-bancada"
/ip/hotspot/active/print count-only where server="hotspot-bancada"
/ip/hotspot/user/print count-only where server="hotspot-flash"
/ip/hotspot/active/print count-only where server="hotspot-flash"
/system/script/print proplist=name,owner,policy,run-count
/system/scheduler/print proplist=name,owner,disabled,start-time,interval,policy,run-count,next-run
/system/script/job/print proplist=script,owner,started
/ip/firewall/address-list/print count-only where list~"^fw80-(journal|deny)-"
/ip/firewall/filter/print proplist=chain,action,disabled,dynamic,in-interface,out-interface,in-interface-list,out-interface-list,connection-state,src-address-list,dst-address-list,hotspot,jump-target
/ip/firewall/mangle/print proplist=chain,action,disabled,in-interface,out-interface,connection-mark,new-connection-mark
/ip/firewall/nat/print proplist=chain,action,disabled,in-interface,out-interface
/ipv6/firewall/filter/print proplist=chain,action,disabled,in-interface,out-interface,in-interface-list,out-interface-list
/interface/bridge/filter/print proplist=chain,action,disabled,in-interface,out-interface
```

Conferir a ajuda contextual digitando `/import ` e usando conclusão com Tab ou F1 conforme o terminal, sem executar a linha. Verificar `file-name`, `verbose` e `dry-run` no 7.21.4. Examinar localmente em interface protegida o vínculo scheduler → script sem copiar `on-event`. Comparar índices e ordem das regras, inclusive FastTrack, IP bindings, walled garden, rotas e caminhos de bridge. Se um campo `proplist` não existir nesse build, consultar ajuda e reduzir a lista preservando as exclusões de dados sensíveis. [Import](https://manual.mikrotik.com/docs/cli-reference/import/)

## 2. Contenção externa, antes de conectar a bancada

**Procedimento proposto para 10B.** Com o RB desligado ou desconectado, usar switch de laboratório e uma rede dedicada sem uplink de produção. Ligar gestão à porta fora da VLAN 80. Conectar a WAN a um gateway de ensaio previamente configurado. No gateway, usar política persistente de descarte para tráfego entre o RB e outras redes nos dois sentidos, IPv4 e IPv6. Permitir somente destinos de HML descartável, NTP/DNS de laboratório e o destino-canário instrumentado quando o teste da janela for autorizado. Usar uma única rota de saída e remover alternativas de bridge, trunk e Wi-Fi que liguem os telefones a redes externas. Como NAT pode apagar o IP de origem da VLAN, aplicar o isolamento à porta ou segmento WAN físico do RB, mantendo todo o equipamento fora da produção.

Antes de energizar, verificar em cada interface a topologia e a política persistente. Se o gateway reiniciar, sua política precisa continuar fechada. O ensaio de primeiro pacote deve manter o isolamento de produção e liberar apenas o canário em rede de teste. Um observador externo registra tentativa contínua e qualquer pacote que chegar ao canário antes de autorização válida. Uma regra externa que bloqueie também o canário durante a medição ocultaria o resultado. Se passar tráfego prematuro, interromper a instalação funcional e definir uma barreira de encaminhamento que inicialize fechada. A contenção externa foi escolhida porque protege o ambiente sem depender de scheduler, NTP ou inicialização do Hotspot.

## 3. Backup e parser

1. Usar WinBox → Files → Backup em sessão protegida, definir nome `flashwifi-pre-10b` e senha no diálogo, com criptografia habilitada. A forma CLI equivalente consta abaixo para referência em console protegido. Substituir o placeholder apenas no equipamento, em canal que preserve a senha. Baixar o arquivo binário criptografado para armazenamento restrito e verificar duas cópias por SHA-256. Conferir tamanho e registrar firmware e hora. Export administrativo, se necessário, deve ficar em armazenamento restrito, pois o texto dos scripts pode conter credenciais.
2. Carregar somente os três arquivos sanitizados de `routeros/bancada-final` e conferir SHA-256 antes da transferência. Confirmar acesso a backup e compatibilidade de restauração, com ensaio em cópia separada. Solicitar autorização expressa para cada rodada de parser. Os arquivos *.dry-run.rsc têm placeholders e são destinados a essa validação.

```routeros
/system/backup/save name=flashwifi-pre-10b encryption=aes-sha256 dont-encrypt=no password="<SENHA_DO_BACKUP>"
/file/print proplist=name,size where name="flashwifi-pre-10b.backup"
/import file-name=guard.dry-run.rsc verbose=yes dry-run
/import file-name=edge.dry-run.rsc verbose=yes dry-run
/import file-name=standalone.dry-run.rsc verbose=yes dry-run
```

```powershell
Get-ChildItem routeros/bancada-final -File | Get-FileHash -Algorithm SHA256
Get-FileHash -Algorithm SHA256 -LiteralPath '<CAMINHO_DO_BACKUP_BAIXADO>'
node --test --test-name-pattern='migração estrutural|002 e retorno' event-preview/nuvem/fila.test.mjs
```

Parar em qualquer erro ou ajuda incompatível. Dry-run verifica sintaxe. Escopo global, política efetiva, semântica dos comandos e desempenho exigem ensaios. [Backup RouterOS](https://manual.mikrotik.com/docs/getting-started/configuration-management/backup/) · [Importação RouterOS](https://manual.mikrotik.com/docs/getting-started/configuration-management/)

## 4. Preparar HML e instalar somente após autorização

Confirmar painel de metadados, recursos descartáveis, Worker/entrypoints, ausência de cron e serviços externos, esquema 002, device ID e segredos dedicados presentes. Usar `EVENT_SHARED_EDGE=true` somente na configuração descartável autorizada do Worker de Evento. A base criada pelo `eventos.sql` atual já inclui 002. Bases anteriores precisam de autorização de migration, snapshot consistente, parada dos escritores e conferência no schema. O caminho standalone fica reservado ao parser. Usar o edge integrado no ensaio funcional.

Gerar o corpo local sanitizado do edge, sem interpolar credenciais em terminal. Em WinBox → System → Scripts, abrir **New**, cadastrar `flashwifi-event-guard` com o corpo de `routeros/flashwifi-event-guard.rsc` e `flashwifi-edge` com o corpo gerado. Preencher os placeholders apenas no editor protegido da bancada. Se o inventário já mostrar um edge ativo, arquivar sua configuração e parar sua execução apenas em alvo isolado, após autorização. Preservar o script anterior em cópia recuperável e evitar dois executores concorrentes. Conferir mesmo proprietário e políticas efetivas. A lista abaixo é a proposta inicial para a bancada e deve ser confrontada com a política comprovada no equipamento. A guarda não precisa de `sensitive` para contar ou desativar contas. O edge precisa de leitura de senha Hotspot e de fetch. Manter `dont-require-permissions=no`.

```powershell
node --input-type=module -e 'import {buildEdgeHml} from "./routeros/edge-eventos-hml.mjs"; import {writeFileSync} from "node:fs"; writeFileSync("routeros/bancada-final/edge.source.rsc", buildEdgeHml(),{flag:"wx"})'
```

```routeros
/system/scheduler/add name=flashwifi-10b-guard interval=2s on-event=flashwifi-event-guard policy=read,write,test disabled=yes
/system/scheduler/add name=flashwifi-10b-edge interval=5s on-event=flashwifi-edge policy=read,write,test,sensitive disabled=yes
/system/script/print proplist=name,owner,policy,run-count
/system/scheduler/enable [find where name="flashwifi-10b-guard"]
```

Com tráfego contido, observar dez ciclos da guarda, testar quarentena da conta sintética e confirmar heartbeat saudável antes de habilitar o edge. Conferir sincronismo NTP, `hotspot-bancada`, `dhcp-bancada`, faixa .20–.99, `fw80-evento-final`, `shared-users=1`, `add-mac-cookie=no` e ausência de cookie, login MAC automático ou trial no perfil de servidor. Evitar mostrar o conteúdo global completo. Registrar somente a idade do heartbeat e saúde.

```routeros
:global flashWifiEventGuardTick; :global flashWifiEventGuardHealthy;
:if ([:typeof $flashWifiEventGuardTick] = "num") do={ :put ([:tonsec [/system/resource/get uptime]] - $flashWifiEventGuardTick); :put $flashWifiEventGuardHealthy; } else={ :put "guard-tick ausente"; }
/system/scheduler/enable [find where name="flashwifi-10b-edge"]
/system/script/job/print proplist=script,owner,started
```

Os globals devem ser consultados sob o mesmo proprietário dos scripts. Se o alvo recusar a lista de políticas ou o acesso, parar e revisar em sessão protegida. Seguir a matriz de dois celulares, reboot, falta de energia e ausência de WAN do checklist, com autorizações correspondentes.

## 5. Reversão controlada

Isolar a rede de Evento no gateway externo e suspender admissões no HML. Drenar estados físicos e D1, inclusive granting e revoking, preservando histórico e tombstones. Manter guarda e manutenção enquanto seguros. Depois de conferir os nomes e o fim dos jobs, desabilitar scheduler do candidato e, após zerar contas utilizáveis, o da guarda. Restaurar por comparação os estados anteriores de scripts, schedulers e perfis a partir do inventário e backup. Contenção segue ativa até confirmar que sessões vencidas e revogadas continuam bloqueadas.

```routeros
/system/scheduler/disable [find where name="flashwifi-10b-edge"]
/system/script/job/print proplist=script,owner,started
/ip/hotspot/active/print count-only where server="hotspot-bancada"
/system/scheduler/disable [find where name="flashwifi-10b-guard"]
```

Retorno lógico do esquema, com autorização de banco, em cópia pré-verificada e sem escritores. No SQLite local, o comando abaixo é para ensaio descartável. No D1, aplicar atomically o conteúdo do arquivo com o mecanismo que o operador validar para o banco descartável. Preservar o backup após a execução e conferir estados, contagens e chaves estrangeiras. A tabela auxiliar permanece. Nova ida pela 002 integral exige base pré-002 ou reaplicação revisada de triggers.

```powershell
sqlite3.exe .\COPIA_DESCARTAVEL_EVENTO.sqlite '.bail on' 'BEGIN IMMEDIATE;' '.read event-preview/nuvem/rollback-routeros-002.sql' 'COMMIT;' 'PRAGMA foreign_key_check;'
```

Como último recurso, em equipamento isolado com autorização de reinicialização e reconciliação dos dados posteriores ao snapshot, a forma CLI é abaixo. Preferir o diálogo protegido de restauração e verificar o par de firmware e hardware. A restauração física pode fazer voltar estado anterior de contas e firewall.

```routeros
/system/backup/load name=flashwifi-pre-10b.backup password="<SENHA_DO_BACKUP>"
```

Consultar [Plano de rollback final](PLANO_ROLLBACK_FINAL_ROUTEROS.md) e [Checklist de bancada](CHECKLIST_OPERACIONAL_BANCADA_ROUTEROS.md).
