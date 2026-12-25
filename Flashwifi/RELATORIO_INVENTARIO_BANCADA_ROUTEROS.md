# FlashWiFi · Inventário somente leitura · Etapa 10A

**Parecer para 10B — inventário físico básico confirmado por Alber. O roteiro está pronto para execução autorizada na bancada. O executor HML aguarda prova dos vínculos publicados e do isolamento efetivo.**

Foram lidos o relatório de fiscalização, o checklist operacional, os dois planos finais e o README RouterOS. As evidências históricas do README são de 21/12/2026. O parecer funcional de pré-bancada permanece sujeito às ressalvas registradas.

## Consulta ao equipamento

O cliente HTTPS do projeto abriu a conexão com a CA local e a impressão digital esperada do certificado para `10.88.10.1`. Um GET filtrado para o Hotspot de bancada retornou **HTTP 401**. Essa evidência confirma acesso ao endpoint de gestão com a identidade TLS configurada. O coletor existente solicita credenciais em entrada protegida, e esta sessão não recebeu credencial nem encontrou sessão WinBox já autenticada. O token de dispositivo e a credencial de recovery pertencem ao Worker. O inventário interno permanece pendente.

| Item | Evidência disponível | Confirmação pendente |
|---|---|---|
| Identidade e versão | FLASH-WIFI, RB750r2 / hEX lite e RouterOS 7.21.4 long-term no registro de 21/12. | Identidade, placa, build, pacotes e uptime atuais. |
| CPU, RAM e flash | Nenhuma leitura atual autenticada. | CPU e carga, memória total e livre, armazenamento total e livre. |
| Interfaces, VLAN 80, DHCP e Hotspot | Hotspot comercial `hotspot-flash` e perfil `perfil-flash` no README. Templates usam `vlan80-bancada`, `dhcp-bancada` e `hotspot-bancada`. | Interfaces físicas, bridges, tags, rede, pools, configuração e estado em uso. |
| Scripts e schedulers | Captura histórica registrou edge comercial, manual e telemetria habilitados com intervalos de 5, 10 e 30 s. | Nomes, proprietário, políticas efetivas, intervalos, contadores e jobs. Consultar sem `source` ou `on-event`. |
| NTP | O candidato exige estado synchronized para grants. | Servidores e sincronização atuais, UTC e diferença em relação a uma referência. |
| Contas e sessões | Nenhuma contagem atual autenticada. | Contagens por Hotspot, sessões órfãs, entradas estáticas de diário e quarentena. A existência de uso comercial ainda é possível. |
| Firewall e isolamento | O arquivo de configuração da VLAN 80 contém regras de ensaio com `disabled=yes`. O candidato usa perfil dedicado. | Regras instaladas, ordem e contadores, FastTrack, IPv6, bridge, VRFs, NAT e caminho dos dois sentidos. |
| Parser | A documentação oficial descreve `dry-run` com `verbose=yes`. | Opções oferecidas pelo build 7.21.4 via conclusão interativa. Invocação futura sob autorização separada. [Configuração e importação RouterOS](https://manual.mikrotik.com/docs/getting-started/configuration-management/) |

## Segregação HML

| Componente | Confirmado nos manifestos | Prova operacional faltante |
|---|---|---|
| Worker coordenador | `flashwifi-api-homologacao` é separado nominalmente de `flashwifi-api`. Preview usa `worker-hml.mjs`, modo exclusivo e DB `flashwifi-db-preview`, com ID diferente do manifesto de produção. | Versão publicada, origem efetiva, ID real do binding DB, indisponibilidade de rotas para produção. |
| Worker de Evento | `flashwifi-eventos-hml-1214` e `EVENT_DB` têm um terceiro ID de D1. `EVENTS_ADMIN`, `EVENTS_EDGE` e `EVENTS_GUEST` apontam para entrypoints nomeados desse Worker. | Bindings publicados, versão do esquema, device ID e `EVENT_SHARED_EDGE`. O manifesto de Evento traz `false` e o entrypoint privado exige `true`. |
| Cron e integrações | Ambos os manifestos preview declaram cron de um minuto. A variante BB usa relay HML e declara sandbox. | Cron ausente no ambiente descartável e destinos externos substituídos por dublês, incluindo pagamentos e mensagens. |
| Transporte RouterOS | Edge local usa a origem HML fixa também esperada em `worker.js`. | Vínculo dessa origem a recursos descartáveis e tokens dedicados. O nome HML sozinho não demonstra isolamento. |

As duas interfaces Severino responderam `CLOUDFLARE_NAO_CONFIGURADO_PARA_OBRA` à consulta de status. Sem metadados autenticados de implantação, não foi possível confirmar isolamento publicado. Conferir os IDs e entrypoints no painel somente leitura antes de permitir fetch. Se a origem fixa não corresponder ao laboratório descartável, será preciso aprovar uma adaptação pareada do Worker e do builder e recalcular os hashes.

## Risco de reboot

A janela começa quando o equipamento volta a encaminhar quadros e termina quando a primeira varredura saudável da guarda confirma a quarentena. A duração efetiva e a presença de tráfego indevido ainda não foram medidas. As regras de aceitação de Evento examinadas dependem de autenticação Hotspot e da lista do perfil. Elas não verificam o heartbeat. A contingência proposta usa isolamento externo persistente nos dois sentidos desde antes da energização, com apenas destinos de ensaio e gestão segregada. O roteiro descreve a distinção entre contenção e o ensaio de primeiro pacote. Nenhuma configuração foi aplicada.

## Complementação da sessão disponibilizada por Alber

O processo WinBox estava aberto e respondendo no Windows. A interface de controle devolveu lista vazia de aplicativos e erro ao conectar ao canal nativo (`os error 2`). Uma segunda tentativa direta de enumerar janelas devolveu o mesmo erro. O host de acesso ao navegador também estava indisponível. A sessão disponibilizada pelo operador, portanto, não pôde ser consultada pelo conector. A tentativa HTTPS 401 descrita acima é evidência da etapa anterior. Nenhum valor atual de hardware, recursos, interfaces, DHCP, Hotspot, scripts, políticas, schedulers, NTP, firewall ou sessões foi obtido no WinBox nesta complementação.

- **Dry-run.** A MikroTik documenta o modo `verbose` com `dry-run` na seção que descreve os recursos de importação a partir da série 7.16.x. A opção é esperada no 7.21.4 histórico. A disponibilidade no RB desta sessão ainda exige conferir a ajuda do terminal sem enviar a linha. [Scripting RouterOS](https://help.mikrotik.com/docs/spaces/ROS/pages/47579229/Scripting) · [Comando import](https://manual.mikrotik.com/docs/cli-reference/import/)
- **Isolamento do Evento.** O candidato usa `hotspot-bancada` restrito a `vlan80-bancada`, perfil `fw80-evento-final` e regras de ida/volta por interface. Essas regras estão desativadas no artefato local. O desenho permite avaliar contenção seletiva da VLAN, condicionada à comprovação da topologia instalada, das duas direções do encaminhamento, da ordem em relação a FastTrack e regras genéricas e dos caminhos IPv6 e bridge. Confirmar previamente que nenhum cliente comercial, porta de gestão ou serviço compartilhado depende dessa VLAN. A captura histórica do Hotspot `hotspot-flash` em perfil próprio não comprova separação de todo o caminho atual. Isolar a WAN inteira de um RB em produção poderia afetar o serviço comercial. [Regras locais](event-preview/nuvem/firewall-fluxo-unico.rsc)
- **HML efetivo.** O painel autenticado ficou inacessível pelo conector e Severino retornou `CLOUDFLARE_NAO_CONFIGURADO_PARA_OBRA`. Os nomes e IDs nos manifestos seguem como evidência estática. Faltam os vínculos publicados e a confirmação dos destinos externos, cron e valores de configuração não secretos.
- **Reserva.** Ambas as tentativas de abertura de sessão nesta missão foram bloqueadas pela política `never`. As duas consultas finais listaram zero sessões e zero operações para FlashWiFi. Nenhuma sessão própria foi aberta.

**Parecer 10B desta complementação — execução pendente.** O pacote local e o roteiro permanecem prontos. A seguir, obter as leituras da sessão de Alber pelo conector restabelecido ou por saída sanitizada da seção 1 dos comandos, confirmar a ajuda de importação e demonstrar o isolamento seletivo. A validação por parser no equipamento continua condicionada a autorização específica. [Parecer de prontidão](PARECER_PRONTIDAO_ETAPA_10B_FLASHWIFI.md) · [Comandos de inventário](COMANDOS_HOMOLOGACAO_ROUTEROS.md)

## Inventário físico complementar informado por Alber na etapa 10B

| Item | Evidência comunicada pelo operador |
|---|---|
| Destinação do equipamento | RB750r2 dedicado exclusivamente à bancada. |
| Bridge e VLAN | `bridge-clientes` com `vlan-filtering=yes`. VLAN 80 tagged em `bridge-clientes` e `ether3`. Rede sem tag VLAN 1 preservada. |
| IPv4 | Bloqueios de entrada e saída para a VLAN 80 presentes após exceções específicas. NAT masquerade pela interface `FLASH-WAN`. FastTrack não foi identificado no conjunto de regras apresentado. |
| IPv6 | Bloqueios de encaminhamento da VLAN 80 ativos. |
| Regras de Evento | Piloto, portal HML, dois convidados e medidores ainda configurados. Regras HML de vínculo e evento do candidato estão desativadas. |
| NTP | Cliente desativado. A guarda e a concessão exigirão conferência de sincronismo. |

Esses dados foram fornecidos por Alber. Os valores correntes de CPU, RAM e flash, estados de DHCP e Hotspot, sessões, nomes e políticas dos schedulers e ajuda de importação devem entrar na captura de início do roteiro quando ainda não estiverem registrados. A confirmação de FastTrack se limita à amostra informada. Revisar a ordem efetiva das exceções e dos bloqueios antes de desativar regras.

O modelo local do firewall cita `ether1` como WAN. A interface de saída efetiva deve ser confirmada no RB, pois o masquerade informado usa `FLASH-WAN`. O roteiro seleciona apenas regras legadas identificadas individualmente e mantém os bloqueios da VLAN 80, a rede sem tag e os fluxos comerciais fora da troca funcional do executor. A separação publicada dos Workers e bancos permanece pendente. [Plano de execução 10B](PLANO_EXECUCAO_ETAPA_10B_ROUTEROS.md)
