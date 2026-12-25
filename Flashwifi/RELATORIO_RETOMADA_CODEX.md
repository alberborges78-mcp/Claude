# FlashWiFi — auditoria de retomada do Modo Eventos HML

23/12/2026, após as 21h, UTC−03. Escopo de leitura da bancada RB750r2 e dos ambientes HML. A produção foi consultada apenas para verificar a versão ativa do Worker e o health check.

## Estado encontrado

| Componente | Evidência desta rodada |
| --- | --- |
| Coordenador `flashwifi-api-homologacao` | Versão `00b1c2a8-8114-4c5f-9c1f-9fd7371f61ac` com 100% do tráfego. Binding `DB` no D1 HML `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`. `EVENTS_ADMIN`, `EVENTS_EDGE` e `EVENTS_GUEST` apontam a `EventAdministration`, `EventEdge` e `EventGuest` no Worker Eventos HML. Controle exclusivo e provedor de pagamento desabilitado. |
| Worker `flashwifi-eventos-hml-1214` | Versão `c71bf680-f03b-4f2b-9cc1-4d20e6ce0ac7` com 100% do tráfego. Binding `EVENT_DB` no D1 `4eb5d268-6309-44c4-ab25-0fa270b08623`. `EVENT_SHARED_EDGE=true`, `EVENT_OPEN_ENABLE_REGISTRATION=true`, `EVENT_OPEN_ENABLE_ZAPZAP=false` e `EVENT_SINGLE_ENABLE_ZAPZAP=false` na versão ativa. |
| Modalidade HML | SELECT retornou `event`, revisão `2`, `busy=0`. Health check do coordenador HTTP 200. GET anônimo de `/admin/api/mode` HTTP 401. |
| Evento de cortesia | **HML FLASHWIFI BANCADA 23-12**, ID `762afda1-f9ef-4a70-89ea-f9025ea165d1`. Valor zero, publicação e configuração do portal presentes no D1. A linha operacional ainda está em `active`, porém a janela de 18h a 21h UTC−03 expirou. O D1 tem zero eventos vigentes. GET público de `/convidados/` retornou HTTP 404 com “Nenhum evento disponível neste horário.” |
| Sessões e fila de Eventos | D1 com **12 sessões históricas fechadas** e zero em `pending`, `granting`, `active` ou `revoking`. Zero cadastros e zero sessões no evento auditado. Zero permits, vínculos legados vigentes ou códigos legados pendentes. Tabela de permits e triggers de limpeza e encerramento presentes. |
| RouterBOARD | REST HTTPS autenticado com verificação de certificado confirmou RB750r2, hEX lite, RouterOS 7.21.4 long-term, arquitetura mipsbe e NTP sincronizado. A amostra registrou 26,1 MiB de RAM e 3,66 MiB de flash livres. |
| VLAN e Hotspot | VLAN 80 em execução na `vlan80-bancada`, endereço `10.88.80.1/24`, `dhcp-bancada` ativo e pool `10.88.80.20–10.88.80.99`. `hotspot-bancada` usa `perfil-eventos-config-hml`, com `login-by` vazio e pasta `flash/hotspot-eventos-config-hml`. Arquivos presentes com 379, 480 e 183 bytes para `login.html`, `rlogin.html` e `api.json`, respectivamente. Zero hosts, leases vinculados do DHCP da bancada, sessões Hotspot ou usuários identificados pelo padrão do executor de Eventos. |
| Produção | Health check HTTP 200 e versão `991d0e44-f501-4a81-a380-a65dcddf575c` com 100% do tráfego, igual à registrada na auditoria anterior. `hotspot-flash` continua associado a `perfil-flash`. O D1 de produção ficou fora das consultas. |

Na RB, o walled garden ativo permite TCP 443 para `10.88.10.199` no `hotspot-bancada`. As regras específicas de ponte, API/SNI e isolamento da VLAN 80 estão habilitadas. As exceções antigas dos pilotos seguem cadastradas. O par de regras de WAN autenticada final está desabilitado, e a lista `fw80-evento-final` estava vazia. O perfil de usuário associado a essa lista existe com `shared-users=1` e cookie MAC desativado. O inventário demonstra a configuração lida. O isolamento e a navegação ainda exigem prova de tráfego com clientes físicos.

### Ponte HTTPS indisponível

O DNS consultado no PC e o registro estático da RB apontam `bancada-flashwifi.sevenservicos-ap.com.br` para `10.88.10.199`. Esse IPv4 está ativo na placa Ethernet do PC Arte. O certificado local cobre o hostname e tem validade até 13/03/2027 às 22h10 UTC−03. O GET HTTPS falhou na conexão TCP 443. A inspeção local encontrou zero listeners na TCP 443 e nenhum processo Node executando `vinculo-bancada.mjs`. A causa do encerramento do processo segue indeterminada. A ponte precisa estar em execução para testar o vínculo do portal.

### Scripts e schedulers

Os contadores são a amostra da leitura desta rodada. O destino dos scripts foi classificado em memória, sem registrar o código bruto da RB.

| Scheduler | Estado | Intervalo | Execuções do scheduler | Script ou função |
| --- | --- | --- | --- | --- |
| `flashwifi-edge` | Habilitado | 5 s | 250 | `flashwifi-edge`, 262 execuções, Worker de produção. |
| `flashwifi-manual` | Habilitado | 10 s | 125 | `flashwifi-manual`, 144 execuções, Worker de produção. |
| `flashwifi-telemetry` | Habilitado | 30 s | 41 | `flashwifi-telemetry`, 178 execuções, Worker de produção. |
| `flashwifi-eventos` | Desabilitado | 10 s | 0 | Script legado instalado, 1 execução histórica, destino HML. |
| `fw-hml-native-observe` | Desabilitado | 2 s | 0 | Observador de prova de vínculo, destino HML. |

Nenhum executor dedicado ao fluxo atual de Eventos HML está ativo. A prova nativa assistida por login HTTPS é um candidato distinto do vínculo usado no portal configurável. O perfil HTTPS dessa prova existe, mas o Hotspot da bancada está associado ao perfil configurável.

## Contrato auditado no código local

O coordenador em `worker.js`, via `worker-hml.mjs`, encaminha o tráfego de dispositivo de Eventos para o binding privado `EVENTS_EDGE`. A autoridade de fila está em `shared-edge.mjs`, `worker.mjs` e `fila.mjs`. Os metadados das versões em tráfego confirmam a topologia, as flags visíveis e a presença nominal dos segredos. A equivalência byte a byte do código local com os bundles publicados e o valor dos segredos ficaram fora da verificação.

| Rota ou mecanismo | Comportamento do contrato local |
| --- | --- |
| `POST /device/queue?source=event` | Restrito à origem do coordenador HML. Com `FLASH_EVENT_RECOVERY_TOKEN` configurado, a forma simples executa manutenção, inclusive expiração e reivindicação de revogação. Para obter concessões em `event`, usa-se `replay=1`. Pode reentregar um claim inicial ainda válido. Em `drain-event`, a fila regular de Eventos força manutenção. Nos demais modos, responde 409 `event_inactive`. |
| `POST /device/ack?source=event` | Encaminha JSON com `id`, `claim` e `result=applied\|removed`. Com recuperação configurada, usa ACK estrito e exige permit existente para confirmar concessão. Repetições compatíveis podem retornar o estado já confirmado. Claim vencido ou conflitante pode retornar 409 `stale_claim`. O ACK é encaminhado sem a admissão de modalidade aplicada à fila. |
| Autenticação da fila e ACK | Ambas passam pela guarda genérica `authorized`, que aceita `FLASH_DEVICE_TOKEN` e tokens anteriores configurados. Com `FLASH_DEVICE_ID_SOURCE=routerboard`, exigem também `X-Flash-Router-ID` correspondente a `EVENT_DEVICE_ID`. O token aceito por essa guarda tem escopo mais amplo que Eventos dentro do coordenador HML. A presença dos segredos foi confirmada, e a igualdade do identificador nas duas versões com a RB física permanece pendente. |
| `POST /device/recover?source=event` | Exige `FLASH_EVENT_RECOVERY_TOKEN` distinto do aceito pela guarda genérica e o identificador da RB. Recupera por `id` e claim, reavaliando validade e devolvendo `job` ou `null`. A variante de órfão usa `id`, MAC, IP e vencimento, pode encaminhar revogação e é admitida também em `drain-event`. |
| `POST /device/permit?source=event` | Usa a mesma autenticação de recuperação, em modo `event`. Exige `id`, `claim` e nonce. A janela do permit é de até quatro segundos, limitada também pelo lease do claim e pela expiração da sessão. A fila usa lease de 30 segundos e prioriza revogação. |
| Encerramento e modalidade | No código local, encerrar evento pelo painel fecha pendências e encaminha concessões em andamento e sessões ativas para revogação. A transição para Pago da HML passa por `drain-event` e depende da prontidão da fila. `GET /admin/api/mode` lê o estado sob autenticação administrativa. O candidato combinado usa `GET /device/queue` sem `source` como sonda e essa chamada pode reivindicar tarefa comercial. |

## Arquivos analisados e candidatos RouterOS

- Continuidade e evidências: `CHECKPOINT_MESTRE_FLASHWIFI_EVENTOS_2026-12-23.md`, `RELATORIO_HML_EVENTOS_EXECUTOR_NATIVO.md` e `RELATORIO_HML_PROVA_VINCULO_NATIVO.md` lidos integralmente. Também foram consultados `CHECKPOINT_PORTAL_EVENTOS_ATIVO_VLAN80_20261223.md`, `CHECKPOINT_10B2_HML.md` e `AUDITORIA_CONTINUIDADE_HML_20261223.md`.
- Estrutura e contratos: `package.json`, `worker.js`, `worker-hml.mjs`, `modalidade-hml.mjs`, inventários e preflight de `previews-isolados/`, `event-preview/nuvem/{worker-web,worker,shared-edge,fila,convidados,vinculo-bancada}.mjs` e esquemas de Evento, portal, cadastro e recuperação. A gestão HTTPS reutilizou a CA e a verificação de identidade de `event-preview/etapa07c2/routeros-https.mjs`.
- `routeros/edge-eventos-hml.mjs`: candidato **combinado**, com poll, provisionamento e ACK comerciais além de Eventos. O poll comercial e a nomenclatura atual impedem seu uso como executor dedicado ao lado da produção.
- `event-preview/nuvem/executor-bancada.rsc`: referência para prova DHCP/Hotspot, conta temporária, ACK, recuperação e diário. Usa transporte standalone e inclui caminhos legados de vínculo. A API standalone de fila/ACK é desabilitada no código com o edge compartilhado ativo. A trava do candidato também verifica a execução de `flashwifi-edge`, cujo scheduler comercial está habilitado nesta RB.
- `routeros/flashwifi-event-guard.rsc` e `routeros/event-journal-model.mjs`: guarda offline, heartbeat, reconciliação local e fases do diário. Guard e executor existentes pressupõem o mesmo proprietário e nomes específicos. Os três arquivos em `routeros/bancada-recuperacao-reboot/` conferiram com `SHA256SUMS.txt`.
- `event-preview/nuvem/observar-vinculo-nativo.rsc`, as pastas `hotspot-eventos-config-hml/` e `hotspot-bancada-hml/` e os arquivos `backups/portal-vlan80-antes-1798060456156.json` e `backups/portal-vlan80-rollback-1798060456156.json` foram identificados como referências de perfil, portal e reversão. O manifesto de reversão existente cobre a ativação anterior do portal. Uma instalação de executor exigirá seu próprio backup, inventário de objetos e rollback.

## Riscos, dependências e próximas ações

1. **Isolamento da credencial.** Na etapa de projeto, delimitar no coordenador HML uma credencial de fila e ACK com escopo exclusivo de Eventos, negar seu uso nas rotas comerciais e preservar a credencial independente de recuperação. Confirmar a identidade RouterBOARD nos dois Workers sem registrar valores. Usar as respostas do contrato de Eventos para tomar decisões e avaliar uma leitura de modalidade com privilégio mínimo somente se necessária. Manter a credencial administrativa fora do roteador.
2. **Coexistência na RB.** Reusar as rotinas de Evento e criar nomes próprios para script, scheduler e guarda, com proteção de concorrência e escopo explícito por Hotspot, interface, rede e pool. O pool observado é mais estreito que o /24 solicitado. A validação deve exigir lease bound e host coerentes, preservando o subescopo efetivamente suportado. Medir TLS, NTP após boot, janela do permit de quatro segundos, uso de recursos, comentários do diário e crescimento de tombstones na RB.
3. **Recuperação e corte.** Exercitar em ambiente descartável ACK perdido, claim vencido, retransmissão, reboot, guarda indisponível, órfãos, duplicidade, troca de IP/MAC e encerramento concorrente. O dry-run e o rollback da futura versão devem cobrir o corte dos acessos próprios e a preservação do diário e do histórico. Qualquer modificação crítica do firewall, importação, ativação ou deploy depende de autorização. Manter o tráfego restrito aos caminhos aprovados.
4. **Pré-requisitos físicos.** Estabelecer uma janela de bancada com ponte HTTPS disponível e evento cortesia vigente. O registro expirado deve ser preservado. O handler local de encerramento exige `ends_at > now`, portanto uma tentativa tardia de marcar esse registro `ended` pode ser recusada pelo painel. Validar depois Android e iPhone, cadastro sem OTP, vínculo MAC/IP, dois acessos simultâneos, encerramento e revogação, filas zeradas e retorno ao Pago HML em janela autorizada. A operação com o PC Arte desligado continua pendente.

## Implementado

O ambiente já contém portal configurável, persistência aditiva no D1 Eventos HML, cadastro sem OTP, controle administrativo de modalidade e perfil cativo dedicado à VLAN 80. Nesta etapa foi produzido este relatório.

## Testado

- Consulta de versões ativas com Severino e API Cloudflare. Leitura de bindings das versões HML e SELECTs dirigidos aos dois D1 HML. O transporte da API D1 usou POST com SQL exclusivamente SELECT.
- REST GET autenticado na RB com certificado validado. Inventário de recursos, NTP, VLAN, DHCP, Hotspot, arquivos, scripts, schedulers, listas e regras relevantes. Conferência de DNS, listener, certificado local e conectividade HTTPS da ponte.
- GETs de health check HML e produção, proteção administrativa anônima e estado público do portal. As rotas de claim, ACK, recuperação, permit e transição de modalidade foram inspecionadas na fonte, sem chamadas a elas no ambiente ativo.
- `npm.cmd test` concluído com 234 testes Node e 13 testes Python aprovados. `event-mode-page.test.mjs` passou separadamente, totalizando **248 verificações aprovadas**. O teste Python do agente emitiu um `ResourceWarning` de `HTTPError` simulado e passou. Os resultados são automatizados e locais. Os checksums dos três RSC de recuperação também conferiram.

## Homologado

Nenhuma homologação física nova nesta etapa. Os relatórios de 15/12 registram provas do piloto e do cadastro anterior com OTP. A homologação física do portal configurável sem OTP continua pendente.

## Pendente

Restabelecer a ponte em janela apropriada e preparar novo evento vigente. Projetar e validar o executor exclusivo conforme os bloqueios acima. A importação, a ativação e a prova física pertencem às etapas seguintes.

**Confirmação da auditoria.** Nenhuma alteração operacional foi executada. Sem escrita nos D1, deploy, importação, alteração RouterOS, mudança de modalidade, retomada da ponte ou liberação WAN. A única gravação no projeto foi este relatório.
