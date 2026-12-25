# FlashWiFi Eventos — retomada da homologação em 24/12/2026

O cadastro de cortesia foi criado no D1 de Eventos HML e conferido por uma consulta independente. A ponte HTTPS voltou a escutar na porta 443. A publicação ficou bloqueada por uma sessão vencida que ainda consta como `pending` no mesmo dispositivo. O teste físico de acesso e encerramento segue aberto.

## 1. Estado inicial — CONCLUÍDO E COMPROVADO

O coordenador HML respondeu HTTP 200 em `/healthz`. O D1 do coordenador retornou modalidade `event`, revisão 2, `busy=0`. A entrada pública de Eventos respondeu 404 com “Nenhum evento disponível neste horário”. A ponte estava sem processo escutando na TCP 443. A conexão direta ao endereço HTTPS da ponte foi recusada.

## 2. Arquivos e documentos consultados — CONCLUÍDO E COMPROVADO

- Continuidade, rede e versões anteriores. `CHECKPOINT_MESTRE_FLASHWIFI_EVENTOS_2026-12-24.md`, `CHECKPOINT_ATIVACAO_HML_20261223.md`, `CHECKPOINT_PORTAL_EVENTOS_ATIVO_VLAN80_20261223.md`, `RELATORIO_RETOMADA_CODEX.md`, `RELATORIO_INTERVALO_CARROSSEL_HML_20261224.md`, `RELATORIO_RECUPERACAO_ACESSO_ADMIN_HML.md`, `MAPA_BINDINGS_PRODUCAO_HML.md` e `RELATORIO_AUDITORIA_ETAPA2_EXECUTOR_HML.md`.
- Workers, configuração e testes. `worker.js`, `worker-hml.mjs`, `previews-isolados/wrangler.{hml,eventos,production}.toml`, `wrangler.production.toml`, `package.json` e as suítes de Eventos e isolamento.
- Fluxo e persistência. Em `event-preview/nuvem/`, foram consultados `worker-web.mjs`, `admin-eventos.mjs`, `admin-eventos.html`, `convidados.mjs`, `convidados-admin.html`, `convidados-portal.html`, `shared-edge.mjs`, `fila.mjs`, `portal-settings.mjs`, `portal-assets.mjs`, `media-api.mjs`, `eventos.sql`, `admin-eventos.sql`, `convidados.sql`, `convidados-unicidade-003.sql`, `portal-assets.sql` e as migrações de recuperação indicadas na auditoria. O export foi usado para conferir o esquema efetivo.
- Ponte, Hotspot e executor. `event-preview/nuvem/{vinculo-bancada.mjs,iniciar-vinculo-bancada.ps1,executor-bancada.rsc}`, `event-preview/nuvem/hotspot-eventos-config-hml/login.html`, `event-preview/etapa07c2/routeros-https.mjs`, `routeros/{eventos-hml.mjs,flashwifi-event-guard.rsc}` e os artefatos preservados em `.safety/executor-eventos-hml/`.

## 3. Arquitetura — CONCLUÍDO E COMPROVADO

O `flashwifi-api-homologacao` lê modalidade em `DB` → `flashwifi-db-preview`. Encaminha administração por `EVENTS_ADMIN` → `EventAdministration`, fila e recuperação por `EVENTS_EDGE` → `EventEdge` e registro por `EVENTS_GUEST` → `EventGuest`. Os três destinos são entradas privadas do `flashwifi-eventos-hml-1214`. O Worker Eventos usa `EVENT_DB` no D1 próprio e `EVENT_MEDIA` no bucket `flashwifi-eventos-media-hml`. Os bindings foram conferidos nas versões com 100% do tráfego.

O Hotspot da VLAN 80 leva o navegador à ponte. A ponte obtém o IP a partir do socket e consulta lease DHCP e host Hotspot pelo REST HTTPS do MikroTik. O Worker Eventos valida o vínculo e o cadastro sem OTP. O coordenador admite solicitações do executor com credenciais dedicadas, e a autoridade Eventos controla claim, permit, ACK e revogação. A RB fica com a aplicação das permissões de rede. Os Workers e o R2 servem a mídia e executam a lógica do portal.

## 4. Bancos HML e Production — CONCLUÍDO E COMPROVADO

| Escopo | Banco e UUID | Evidência desta rodada |
| --- | --- | --- |
| Coordenador HML | `flashwifi-db-preview` · `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b` | Metadados Cloudflare, binding efetivo e `SELECT` de modalidade. |
| Eventos HML | `flashwifi-eventos-hml-1214` · `4eb5d268-6309-44c4-ab25-0fa270b08623` | Nome e UUID confirmados pela API, pelo binding ativo e pelo manifesto. Export e escrita limitados a esse UUID. |
| Production | `flashwifi-db` · `bd059dc4-7d8a-4a2a-b85c-e6a617c180a8` | Identidade conferida em manifesto local. A instância de produção ficou fora das consultas e operações desta rodada. |

O evento São João, `d2d67b68-47f6-4a92-a650-cd003e901aed`, foi conferido antes e após o cadastro. Mantém a janela de 15/01/2027 às 20h a 16/01/2027 à 01h em UTC−03, estado operacional `active` para janela futura, zero sessões e `carouselSeconds=2`. As 12 sessões fechadas e a sessão `pending` anterior foram preservadas. A rotina de pagamentos, o portal Pago e os respectivos agendadores ficaram fora das alterações. As regressões comerciais locais passaram.

## 5. Estado da cortesia — CONCLUÍDO E COMPROVADO para cadastro, BLOQUEADO para publicação

| Campo | Valor conferido |
| --- | --- |
| Nome | FLASHWIFI BANCADA TESTE 24-12 |
| Contratante | Operador de homologação |
| Local | Bancada VLAN 80 |
| Cortesia | `total=0` centavos, `method=''` |
| Janela | 24/12/2026 das 12h52 às 13h52 em UTC−03, 15h52–16h52 UTC |
| Estado | Cadastro administrativo. Zero admissões e sessões. Publicação operacional bloqueada. |

O painel envia UUID, nome, contratante, local e horários com precisão de minuto ao `POST /admin/events/cadastro/dados`. O servidor recebe `free=true` e fixa o valor em zero e a forma de pagamento vazia. O cadastro grava uma linha em `event_admin_records`. O handler e a tabela não gravam uma entrada de auditoria específica nessa etapa. Contratos, recibos e configurações do portal são registros separados. A publicação é uma segunda operação em `/admin/events/convidados/controle`, com `action=publish`. A janela administrativa em UTC−03 vira timestamps Unix. O fluxo grava `event_open_admissions` e `event_cloud_events` em lote, com estado `active` inicial e `changed_at`. A janela pode ter até 24 horas, e a elegibilidade de sessão considera estado, início, fim e expiração.

Os GETs de administração retornaram HTTP 401 com desafio Basic. A credencial administrativa HML estava indisponível para esta execução. Após identificar o caminho oficial, validar o export e conferir os UUIDs, foi feita uma inserção parametrizada com guarda por nome, limitada à tabela administrativa do D1 Eventos HML. A API D1 retornou uma linha afetada. Em cópia isolada do export, a publicação pelo mesmo conjunto de operações foi recusada com `event_open_overlap`. O gatilho encontrou uma sessão `pending` do evento `31a89529-aea1-447d-9cce-c61750971195`, vencida em 24/12 às 01h30 UTC e associada ao mesmo dispositivo. A sessão foi preservada e nenhuma publicação foi tentada no banco remoto.

## 6. ID do evento — CONCLUÍDO E COMPROVADO

`beb71e01-d1c5-421c-ad68-845b7265d81c`. Confirmado por GET de metadados do alvo e por consultas independentes ao D1 após a escrita, incluindo uma segunda leitura por UUID.

## 7. Alterações implementadas

- **CONCLUÍDO E COMPROVADO.** A ponte encaminha GETs de imagens com dois UUIDs sob `/media/events/` ao Worker Eventos HML. Preserva a origem do portal e os limites de host e IP da VLAN 80, encaminha somente o caminho de mídia aprovado e recusa redirects para imagens. O teste cobre três formatos, conteúdo binário, requisições fora da VLAN e método inválido.
- **IMPLEMENTADO, AGUARDANDO TESTE.** O gerador do candidato de executor HML usa um nome inequívoco para o valor esperado de `authorized`. No rollback, cada conta é tratada isoladamente, a desativação e remoção são tentadas antes da quarentena e a guarda só é desagendada após a releitura sem contas habilitadas e sem sessões do executor. Falha parcial mantém a agenda da guarda, caso ativa, e retorna erro explícito. O lote ainda precisa do parser e de ensaio físico de falhas.

## 8. Arquivos modificados — CONCLUÍDO E COMPROVADO

`event-preview/nuvem/vinculo-bancada.mjs`, `event-preview/nuvem/convidados.test.mjs`, `routeros/eventos-hml.mjs`, `routeros/eventos-hml.test.mjs` e `CHECKPOINT_MESTRE_FLASHWIFI_EVENTOS_2026-12-24.md`. Foram criados este relatório, os registros de testes e da ponte em `.safety/`, o backup e o lote candidato em `.safety/codex-retomada-20261224-executor/`. Os artefatos RouterOS incluem o manifesto de seis arquivos com hash e três cópias com corpo inerte para ensaio futuro.

## 9. Backups — CONCLUÍDO E COMPROVADO

- D1 Eventos HML, anterior à escrita. `backups/eventos-hml-20261224/d1-before-codex-bancada-24-12.sql`, 29.620 bytes, SHA-256 `046a76f0b143c4f01a495da6ba743295ce2e2a13a6ae4a86960c64f5cae9b7d0`. Importado em SQLite em memória, com `integrity_check=ok` e zero violações em `foreign_key_check`. O dump é material operacional de acesso restrito.
- Fontes e checkpoint anteriores. `backups/eventos-hml-20261224/codex-retomada-before/`. Os backups e artefatos da auditoria anterior foram preservados.

## 10. Testes — CONCLUÍDO E COMPROVADO para o escopo local e público

| Teste | Resultado |
| --- | --- |
| Suíte Node definida no `package.json` | 269/269, incluindo cadastro, autenticação, isolamento Eventos/Pago, Pix, expiração, concessão, ACK, revogação e recuperação em ambiente de teste. |
| Agente, perfis HML e isolamento | 2/2, 2/2 e 9/9. O agente emitiu `ResourceWarning` para uma resposta HTTP 400 simulada e terminou com código 0. |
| Controle da modalidade, fora da suíte principal | 1/1. |
| Portal e mídia no Worker HML | HTTP 200 na URL específica de São João. As três mídias responderam HTTP 200, com dimensões 960×320, uma JPEG de 18.968 bytes e duas WebP de 40.120 e 27.096 bytes. O padrão do código aceita JPEG, PNG e WebP de até 150 KB e exige três posições válidas no máximo. |
| Playwright em Chrome sem interface, perfis Pixel 7 e iPhone 13 | Três imagens renderizadas, rotação de 2 s, troca em sequência e retorno ao primeiro slide, movimento reduzido ativo, sem rolagem horizontal, contador ou controles no carrossel. |
| Ponte local e RouterOS | TLS válido, conexão TCP 443, recusa HTTP 403 fora da VLAN 80 e leituras REST autenticadas do Hotspot, leases e sessões. |

**PENDENTE** para Android/iPhone físicos no navegador do captive portal, upload pelo editor administrativo autenticado, cadastro real de um convidado, autorização no roteador, navegação e revogação. As provas locais de concessão e revogação usam SQLite e interfaces de teste. A comunicação REST de inventário foi testada no equipamento real. Log da última execução direta das suítes em `.safety/codex-retomada-20261224-direct-tests.log`.

## 11. Deploys — CONCLUÍDO E COMPROVADO para leitura das versões

Nenhum deploy nesta rodada. Versões em tráfego conferidas pela API Cloudflare do coordenador HML `7a9b0d99-a410-49b0-a679-072716bada6f` e do Worker Eventos HML `395f7dfc-c4bc-433a-a796-5674332370bc`, ambas a 100%. A mudança do portal está na ponte local, e o ajuste de executor está nos artefatos candidatos. Deploy de Production **NÃO EXECUTADO POR SEGURANÇA**.

## 12. Ponte HTTPS — CONCLUÍDO E COMPROVADO para listener, TLS e diagnóstico

Antes da retomada, o PID anterior 21068 estava ausente e a porta estava livre. O inicializador existente roda em primeiro plano e depende da sessão que o inicia. A inspeção encontrou Node instalado, DNS `bancada-flashwifi.sevenservicos-ap.com.br` → `10.88.10.199`, TCP 443 do MikroTik acessível e certificado local compatível com a chave e o hostname, válido até 14/03/2027 às 01h10 UTC. A causa histórica do encerramento continua indeterminada. As consultas a serviços protegidos do Windows tiveram visibilidade parcial.

A ponte foi recuperada como processo local, PID 24036, restrito a `10.88.10.199:443`, usando os arquivos TLS e as credenciais dedicadas disponíveis. O processo recebeu apenas as variáveis de que precisa. O listener foi conferido por `netstat`, e a sonda HTTPS sem desabilitar a validação TLS retornou HTTP 403 do PC, conforme a política da VLAN. O processo permanece ativo na última leitura. O log de partida está em `.safety/codex-retomada-20261224-ponte.log`. O handler usa a própria entrada `/convidados/` como sonda do perímetro. **PENDENTE** o teste desse endpoint com origem na VLAN 80, com evento publicado.

## 13. RB750r2 — CONCLUÍDO E COMPROVADO para inventário de leitura

O REST autenticado com validação da identidade TLS retornou hEX lite, `mipsbe`, RouterOS 7.21.4 long-term, aproximadamente 24,7 MiB livres de RAM e 3,64 MiB de flash. `hotspot-bancada` está ativo em `vlan80-bancada` com `perfil-eventos-config-hml`. Na amostra, zero leases vinculados e zero sessões Hotspot da bancada. Os três agendadores comerciais estavam habilitados. `flashwifi-eventos` e `fw-hml-native-observe` estavam desabilitados, e os agendadores do executor dedicado não apareceram. As duas regras de aceite ligadas a `fw80-evento-final` estavam desabilitadas. Mudanças de RB750r2, firewall, VLAN, Hotspot e liberação WAN **NÃO EXECUTADAS POR SEGURANÇA**.

## 14. Comunicação Cloudflare/MikroTik — PENDENTE para o fluxo de acesso

Foram comprovados os componentes PC → RouterOS REST, cliente local → TLS da ponte, Cloudflare → HTML e mídia pública, e os Service Bindings por metadados. O circuito completo ainda depende de aparelho na VLAN, prova de vínculo e consumo da fila por executor homologado. No coordenador HML ativo, `FLASH_EVENT_EXECUTOR=dedicated` e a credencial de recuperação aparece nos metadados da versão. `FLASH_EVENT_QUEUE_TOKEN` está ausente da lista de bindings da versão ativa, e a guarda local exige as duas credenciais dedicadas válidas e distintas. A instalação e a ativação do executor seguem bloqueadas.

## 15. Pendências e bloqueios

- **BLOQUEADO.** Publicação da cortesia enquanto a manutenção do fluxo de Eventos não reconciliar a sessão histórica vencida. A data administrativa desta tentativa foi registrada com a janela pedida e ficará no histórico após expirar.
- **BLOQUEADO.** Executor dedicado até validar o provisionamento em HML, passar o parser na versão do alvo e testar contingência com falhas. A ausência do binding de fila na versão em tráfego é um bloqueio adicional observado nesta rodada.
- **PENDENTE.** Prova física do portal, cadastro, validação, concessão, navegação temporária, expiração e revogação. Também falta a prova do editor administrativo HML com upload e configuração persistida por um operador autenticado.

## 16. Próximos passos — PENDENTE

1. Confirmar o provisionamento da credencial dedicada de fila no coordenador HML por canal seguro. Rodar a manutenção oficial de Eventos quando autenticada e confirmar a transição da sessão vencida, preservando seu registro.
2. Com sessão administrativa HML autorizada e uma janela física programada, publicar uma cortesia vigente pelo painel. Se a janela cadastrada já tiver expirado, preservar este registro e usar uma nova janela autorizada. Confirmar o GET público, a configuração e as imagens do evento escolhido.
3. Validar parser, identidade, permissões e rollback do candidato. Com autorização específica para a RB e WAN bloqueada, testar cadastro, vínculo e concessão local em Android e iPhone físicos. Medir revogação no roteador e reconciliar a sessão no D1.
4. Em janela com autorização específica para WAN, comprovar navegação temporária e seu corte. Usar o fluxo HML e conferir, ao final, os agendadores e indicadores do caminho comercial.

Referências consultadas para o procedimento de backup. [Export D1 pela API Cloudflare](https://developers.cloudflare.com/api/d1/methods/export/) · [Importação e exportação no D1](https://developers.cloudflare.com/d1/best-practices/import-export-data/)
