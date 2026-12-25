# FlashWiFi — auditoria técnica independente da etapa 2

23/12/2026, UTC−03. Projeto `C:\Users\Alecrim\Claude\Flashwifi`. Evidência obtida por leitura local, comparação com o backup da etapa, reexecução de testes isolados e consulta à documentação dos fabricantes.

## 1. Resumo executivo

**Parecer final. REPROVADO para importação e ativação do lote atual.** O isolamento do tráfego de Eventos está demonstrado na fonte e nos testes locais com a configuração dedicada. Os seis artefatos correspondem ao manifesto e ao gerador atual. As **253 verificações** foram reproduzidas. O log histórico comprova o **dry-run local do coordenador HML pelo Wrangler**, com o binding de Eventos e o D1 HML esperados.

O rollback de contingência tem uma falha bloqueante. Ele desativa os agendadores e depois tenta gravar a quarentena antes de cortar cada sessão. Uma falha nessa gravação interrompe o lote com a guarda fora da agenda e pode deixar acessos ativos. A prova de vínculo no Hotspot também tem um filtro que usa como variável o próprio nome de uma propriedade do menu. A referência do fabricante documenta que essa construção pode resolver para o valor do item e perder a comparação desejada. O efeito no equipamento ainda exige confirmação.

| Área | Classificação |
| --- | --- |
| Cinco chamadas exclusivas de Eventos e seleção de credencial | **APROVADO** no código e nas verificações locais. |
| Isolamento da fila Pago e dos namespaces de escrita RouterOS | **APROVADO** no código, na comparação com a base e nas regressões locais. |
| Identidade efetiva da RB, bindings ativos e segredos provisionados | **NÃO VERIFICADO** nesta rodada. |
| Prova DHCP/Hotspot | **REPROVADO** quanto ao filtro explícito de estado autorizado. A validação do lease e da dupla MAC/IP está implementada. |
| Guarda offline, recuperação e tempo de ciclo | **PARCIAL**. Provas no modelo e análise da fonte. Falta prova do comportamento real. |
| Corte de contingência | **REPROVADO** no caminho de falha parcial. |
| Hashes, regressão e build local | **APROVADO** para a evidência local. |
| Parser RouterOS 7.21.4, instalação e homologação física | **NÃO VERIFICADO**. |

## 2. Arquivos inspecionados

- Gerador completo, seleção de blocos, substituições, três fontes geradas, três versões com corpo inerte e manifesto. Os seis RSC foram comparados integralmente, byte a byte, com a geração em memória. A tabela de hashes está na seção 8. [Gerador](routeros/eventos-hml.mjs) · [Manifesto](.safety/executor-eventos-hml/SHA256SUMS.txt)
- `worker.js` inspecionado por fluxo e comparação integral com o backup anterior à etapa. As alterações concentram-se na guarda de dispositivo e no despacho de Eventos. O corpo de pagamentos, administração e webhook anterior à guarda, e o trecho de acessos manuais, telemetria, fila/ACK Pago e exportações posteriores foram conferidos contra o backup. [Worker](worker.js) · [Backup do Worker](backups/executor-eventos-hml-antes-20261223-212233/worker.js) · [Entrada HML](./worker-hml.mjs#L1)
- Configuração integral do coordenador e seus bindings, manifestos alternativos de HML, validação de grafo e autoridade privada. [Manifesto dedicado](previews-isolados/wrangler.hml.toml) · [Validador](./previews-isolados/validate.py#L42) · [Entry points de Eventos](./event-preview/nuvem/worker-web.mjs#L19) · [Edge privado](./event-preview/nuvem/shared-edge.mjs#L7)
- Controle de modalidade, validação de payload, fila D1, triggers, motor RSC de origem e templates comerciais de referência. [Modalidade](modalidade-hml.mjs) · [API interna](event-preview/nuvem/worker.mjs) · [Fila](event-preview/nuvem/fila.mjs) · [Esquema de Eventos](event-preview/nuvem/eventos.sql) · [RSC de origem](event-preview/nuvem/executor-bancada.rsc) · [Guarda de origem](routeros/flashwifi-event-guard.rsc) · [Edge Pago](routeros/flashwifi-edge.template.rsc) · [Acesso manual Pago](routeros/flashwifi-manual.template.rsc)
- Plano integral, definição das suítes, testes de integração, testes textuais, modelo de recuperação, log do Wrangler e evidência histórica de inventário. [Plano](PLANO_EXECUTOR_EVENTOS_HML.md) · [Suítes](./package.json#L6) · [Testes do executor](./worker.test.mjs#L1419) · [Testes dos RSC](routeros/eventos-hml.test.mjs) · [Modelo de recuperação](routeros/event-journal-model.test.mjs) · [Log do Wrangler](./.safety/executor-eventos-hml-wrangler.log#L83) · [Auditoria de retomada](RELATORIO_RETOMADA_CODEX.md)

## 3. Arquitetura encontrada

O gerador extrai o motor de Evento do RSC anterior e troca transporte e namespaces. A fonte do executor fixa `flashwifi-api-homologacao.alberborges78.workers.dev` e exige RB750r2 com `vlan80-bancada`, VLAN ID 80, `10.88.80.1/24`, `hotspot-bancada` e `dhcp-bancada` na interface. O código admite endereços de convidados de `10.88.80.20` a `10.88.80.99` e valida evidência DHCP/Hotspot ao aplicar ou recuperar concessões. O teste de escopo verifica a topologia e os padrões do lote. O inventário vivo ficou fora desta fiscalização. **APROVADO** para o escopo declarado. [Gerador](./routeros/eventos-hml.mjs#L23) · [Executor](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L2)

O coordenador lê modalidade em seu D1 HML `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b` e encaminha os comandos por `EVENTS_EDGE → EventEdge` ao Worker `flashwifi-eventos-hml-1214`. A autoridade usa o D1 Eventos HML `4eb5d268-6309-44c4-ab25-0fa270b08623`. A guarda atua apenas localmente. O rollback interrompe agendamento e tenta fazer o corte local de contingência, deixando ACK e reconciliação cloud para o procedimento de reversão. **APROVADO** para a arquitetura dos manifestos. [Binding do coordenador](./previews-isolados/wrangler.hml.toml#L26) · [Binding do D1 Eventos](previews-isolados/wrangler.eventos.portal-config.toml) · [Entrada da autoridade](./event-preview/nuvem/worker-web.mjs#L23)

## 4. Auditoria de credenciais

| Controle | Evidência e classificação |
| --- | --- |
| Chave de fila, ACK e leitura de modo | **APROVADO**. `FLASH_EVENT_QUEUE_TOKEN` no coordenador corresponde ao marcador `__EVENT_QUEUE_KEY__` na RB. O RSC usa `$headers` para as três chamadas. Fila e ACK compartilham essa chave dedicada. |
| Chave de recuperação e permit | **APROVADO**. `FLASH_EVENT_RECOVERY_TOKEN` corresponde ao marcador `__EVENT_RECOVERY_KEY__`. As duas chamadas usam `$authorityHeaders`, e a chave de fila é recusada nesse caminho. |
| Separação e origem HML | **APROVADO** no perfil dedicado. A autorização exige dois valores válidos de 32 a 128 caracteres, diferentes entre si e dos tokens comerciais atuais e anteriores, origem fixa HML, `source=event` único e Router ID esperado. O binding privado recebe JSON e fica sem o bearer do cliente. |
| Prova por dispositivo | **PARCIAL**. O RSC usa o serial local no cabeçalho `X-Flash-Router-ID`. No Worker, esse cabeçalho é comparado ao identificador configurado. O cabeçalho é uma associação de aplicação, sem atestação física independente. A fila filtra pelo dispositivo do ambiente do Worker de Eventos. Readiness compara o identificador dos dois Workers em caminhos específicos de transição. O pareamento efetivo de ambos com a RB desta bancada segue pendente. |
| Provisionamento e proteção dos valores reais | **NÃO VERIFICADO**. O manifesto contém nomes obrigatórios. Os RSC em disco contêm marcadores, e o código evita imprimir bearer e senha de Hotspot. A fiscalização não abriu valores existentes. A instalação precisa tratar a fonte do executor, exports e permissões de leitura como material sensível. |

[Guarda de credenciais](./worker.js#L39) · [Cabeçalhos do executor](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L6) · [Despacho dedicado](./worker.js#L1392) · [Identidade na prontidão](./event-preview/nuvem/shared-edge.mjs#L15)

## 5. Auditoria dos endpoints

| Rota e método | Credencial | Contrato e classificação |
| --- | --- | --- |
| `POST /device/queue?source=event` | Fila | **APROVADO**. Em `event`, `replay=1` aceita concessão e pode reentregar a reserva inicial. `maintenance=1` faz expiração e reclama apenas revogações. Em `drain-event`, o coordenador força manutenção. Em `paid` ou `drain-paid`, devolve 409. O encaminhamento termina no binding privado sem alcançar a fila comercial. |
| `POST /device/ack?source=event` | Fila | **APROVADO** para o contrato do backend. Valida `id`, `claim`, resultado e prazo. A confirmação de concessão exige registro de permit no claim, sessão e evento ainda elegíveis. ACK de remoção fecha a sessão em revogação. A repetição válida retorna o estado compatível sem reaplicar a transição. O ACK segue acessível na drenagem e é encaminhado sem a admissão de modalidade usada pela fila. O executor tenta até duas vezes e confere ID e estado. |
| `POST /device/recover?source=event` | Recuperação | **APROVADO** no backend. Recupera sessão ativa com base no claim anterior ou devolve reserva compatível, sem estender a expiração original. A reconciliação de órfão exige ID, MAC, IP e vencimento exatos e só pode encaminhar o estado para revogação. Em `drain-event`, essa reconciliação é a única variante admitida. |
| `POST /device/permit?source=event` | Recuperação | **APROVADO** no backend. Exige modo `event`, claim elegível e nonce. A janela de até 4 s é limitada também pelo vencimento da sessão e do lease do claim. O banco impede novo permit para o mesmo item durante a janela vigente. A execução física dentro dessa janela ainda precisa de medição. |
| `GET /device/event-mode?source=event` | Fila | **APROVADO**. Consulta `flash_mode`, responde apenas com `mode` e `Cache-Control: no-store`, sem reclamar item ou escrever no D1. Falha de leitura evita novas operações remotas naquele ciclo do RSC. |

O claim dura 30 s. Expiração e prioridade de revogação são decididas na autoridade. No encerramento, a trigger fecha pendências e encaminha sessões concedidas ou em concessão para revogação. O retorno ao Pago HML passa por `drain-event` e verifica se ainda há itens abertos. O ACK estrito comprova a existência de um permit do claim. A verificação temporal imediatamente anterior ao login fica no RSC, de modo que a confirmação cloud pode chegar após o vencimento do permit e antes do lease do claim. **PARCIAL** para a coordenação no mundo real, inclusive interrupção entre permit, login e ACK. [Despacho HML](./worker.js#L1421) · [Validação interna](./event-preview/nuvem/worker.mjs#L17) · [Fila](./event-preview/nuvem/fila.mjs#L61) · [Permit e ACK](./event-preview/nuvem/fila.mjs#L141) · [Trigger de encerramento](./event-preview/nuvem/eventos.sql#L46) · [Drenagem](./modalidade-hml.mjs#L54)

## 6. Auditoria RouterOS

| Item | Classificação e evidência |
| --- | --- |
| Sintaxe e comandos | **PARCIAL** documental. A família de comandos consta da documentação, incluindo `/tool/fetch`, `duration`, validação TLS, `:jobname`, serialização e login no Hotspot. A referência CLI consultada exibe uma versão mais nova que a bancada. A lista oficial confirma 7.21.4 no canal long-term. Os testes locais conferem texto e delimitadores. Compatibilidade completa, nomes de propriedades e retorno real das funções em 7.21.4 seguem **NÃO VERIFICADOS**. |
| Validação de vínculo | **REPROVADO** quanto ao estado autorizado. O lease bound e o host único são conferidos por MAC/IP e servidor. A expressão `authorized=$authorized` no `where` usa um nome reservado pelo próprio menu, conforme a regra de resolução documentada pelo fabricante. A seleção pode deixar de comparar com o estado autorizado esperado antes e depois do login. |
| Guarda offline | **PARCIAL**. Percorre contas marcadas no Hotspot da bancada e valida nome, comentário, perfil, MAC, IP e diário. Em reboot, falta de sincronismo ou perda da confiança do diário, tenta desabilitar a conta e remover apenas a sessão do mesmo usuário, IP, MAC e servidor. Identidade de conta inválida gera erro antes do corte. Sessão sem conta correspondente não é enumerada por essa rotina. Nenhuma operação de rede foi encontrada na guarda. |
| Concorrência | **PARCIAL**. Cada corpo confere `:jobname` e contagem de jobs pelo próprio nome. Executor e guarda compartilham heartbeat, saúde, conta em análise e prazo de pendência. O executor revalida a guarda antes e depois do login, e o permit reduz concorrência no D1. Os testes de concorrência e reboot modelam essas transições. As políticas reais do scheduler e o compartilhamento de globais entre scripts do mesmo proprietário ainda precisam ser observados. |
| Timeouts e recuperação | **PARCIAL**. A fonte configura 3 s para modalidade, recovery, permit e cada tentativa de ACK e 10 s para fila. Há chamadas sequenciais e até duas tentativas de ACK. TLS valida certificado e bloqueia redirecionamento. Expiração local roda antes da leitura remota de modalidade. Falha de modalidade interrompe a parte remota. Duração real de DNS/TLS, efeitos de sobreposição e tempo de corte offline ficaram sem medição. |
| Rollback | **REPROVADO** sob falha parcial. O lote normal é repetível para contas reconhecidas e agendas intactas, usa nomes e `on-event` exatos e preserva histórico. A ordem das operações permite parar antes de cortar acessos, após desagendar a guarda. Ele também depende da topologia intacta e dos dois schedulers presentes para iniciar o corte. |

[Executor, vínculo](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L86) · [Executor, login e cerca](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L259) · [Guarda](./.safety/executor-eventos-hml/fw80-eventos-hml-guard.source.rsc#L15) · [Rollback](./.safety/executor-eventos-hml/fw80-eventos-hml-rollback.source.rsc#L6) · [Nomes reservados e funções do RouterOS](https://manual.mikrotik.com/docs/developer-guides/scripting/#reserved-variable-names) · [Fetch e parâmetros](https://help.mikrotik.com/docs/spaces/ROS/pages/8978514/Fetch) · [Login Hotspot](https://manual.mikrotik.com/docs/cli-reference/ip/hotspot/active/login/) · [Scheduler e permissões](https://manual.mikrotik.com/docs/developer-guides/scripting/scripting-tips-and-tricks/) · [Histórico RouterOS 7.21](https://mikrotik.com/download/changelogs?versionFilter=7.21)

### Capacidade e agendamento

A RB750r2 é MIPSBE, com um núcleo de 850 MHz, 64 MB nominais de RAM e 16 MB de flash. A última leitura registrada na retomada indicou 26,1 MiB de RAM e 3,66 MiB de flash livres. São referências históricas, sem nova amostragem nesta auditoria. [Ficha da RB750r2](https://mikrotik.com/product/RB750r2) · [Inventário anterior](./RELATORIO_RETOMADA_CODEX.md#L14)

Os seis arquivos somam **76.741 bytes**. O corpo do executor tem 30.373 bytes, já na faixa do limite nominal de 30 mil caracteres documentado para o editor de scripts do terminal. Esse limite do editor não estabelece o limite de armazenamento de fonte nem comprova compatibilidade de um método alternativo de instalação. O canal pretendido de configuração e o readback de uma fonte sanitizada precisam ser validados na versão alvo. [Manual de scripting](https://manual.mikrotik.com/docs/developer-guides/scripting/)

Os intervalos de 5 s e 2 s são propostos no plano. Correspondem, sem atrasos, a até 12 ciclos de executor e 30 de guarda por minuto. Um ciclo ocioso em `event` faz uma leitura de modalidade e um poll de Eventos, ou cerca de 24 chamadas por minuto na cadência nominal. Chamadas sequenciais podem ocupar mais que um intervalo. A guarda percorre contas próprias e consulta diário e quarentena por conta. O executor percorre o diário local, e há um mapa global de prazos pendentes sem remoção explícita de entradas no corpo. O limiar de 512 registros de diário/quarentena impede novas concessões e preserva operações existentes e revogações. Ele funciona como limite de admissão, sem comprovação de limite rígido de objetos ou de flash. **PARCIAL** para o desenho de controle de carga. CPU, memória, flash, latência, filas, duração e erros de jobs com carga representativa estão **NÃO VERIFICADOS**. [Limite e cursores](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L312) · [Plano da janela](./PLANO_EXECUTOR_EVENTOS_HML.md#L40)

## 7. Auditoria de isolamento do Pago

- **APROVADO — transporte.** Os cinco `/tool/fetch` do novo executor usam o host do coordenador HML e `source=event`. A fonte não contém consulta à fila comercial, telemetria ou acesso manual. Para fila/ACK com parâmetro `source`, o ramo dedicado rejeita parâmetros inválidos ou resolve a chamada dentro do caminho de Eventos, sem cair nos blocos comerciais. A suíte confirma a recusa das credenciais trocadas e conserva uma tarefa comercial sintética pendente. [Despacho](./worker.js#L1392) · [Teste de isolamento](./worker.test.mjs#L1419)
- **APROVADO — escrita local.** As contas usam `evhml80-*`, comentários `flash-evhml:…`, diário `fw80-hml-journal-*` e quarentena `fw80-hml-deny-*`. O motor Pago de referência usa `hotspot-flash`, nomes MAC e marcas `flashwifi:` ou `flashmanual:`. O HML faz verificações globais de MAC em modo de leitura e recusa concessão a dispositivo com outro acesso protegido. O perfil e a lista final de Evento são recursos da bancada já previstos. O lote RSC não escreve em regras de filtro WAN. [Propriedade local](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L69) · [Proteção por MAC](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L234) · [Template comercial](./routeros/flashwifi-edge.template.rsc#L9)
- **PARCIAL — proteção de configuração.** O isolamento de chave dedicado depende de `FLASH_EVENT_EXECUTOR=dedicated`. Há outros manifestos com o mesmo nome de coordenador que preservam o comportamento legado. A validação do manifesto dedicado cobre a configuração local examinada. A prova de que um futuro rollout usa esse perfil e mantém a rejeição a tokens comerciais continua obrigatória. O código de prontidão de modalidade verifica o segredo de recuperação legado, mas não verifica integralmente os requisitos da nova autorização dedicada. [Flag local](./previews-isolados/wrangler.hml.toml#L7) · [Manifesto HML alternativo](./wrangler.preview.toml#L1) · [Manifesto BB](./wrangler.bb.preview.toml#L1) · [Prontidão](./modalidade-hml.mjs#L73)

## 8. Testes e evidências

**APROVADO — contagem reproduzida.** Os onze arquivos Node definidos no `package.json` retornaram 239 aprovados. O teste independente do controle de modalidade somou 1. Os três conjuntos Python somaram 13. Total **253 aprovados**, sem falhas ou skips reportados pelo Node. O teste do agente Python emitiu `ResourceWarning` de `HTTPError 400` simulado e terminou com sucesso. A reexecução usou Node 24, bloqueio de `fetch` externo, loopback local quando exigido e Python sem bytecode. Os arquivos temporários de teste eram descartáveis.

| Conjunto | Aprovados |
| --- | ---: |
| `worker.test.mjs` | 78 |
| `portal.test.cjs` | 1 |
| `webhook-relay/relay.test.mjs` | 19 |
| `event-preview/model.test.mjs` | 3 |
| `event-preview/nuvem/admin-eventos.test.mjs` | 1 |
| `event-preview/nuvem/convidados.test.mjs` | 59 |
| `event-preview/nuvem/fila.test.mjs` | 26 |
| `routeros/flashwifi-edge.test.mjs` | 27 |
| `routeros/flashwifi-templates.test.mjs` | 7 |
| `routeros/event-journal-model.test.mjs` | 15 |
| `routeros/eventos-hml.test.mjs` | 3 |
| `event-preview/nuvem/event-mode-page.test.mjs`, fora do npm | 1 |
| `hotspot-agent.test.py` | 2 |
| `perfis-hml.test.py` | 2 |
| `previews-isolados/test_isolamento.py` | 9 |

Os testes dedicados do Worker incluem uma resposta de binding simulada para autenticação e um percurso com autoridade real de fila sobre dois SQLite em memória. Esse percurso cobre claim, replay, permit concorrente, ACK repetido, recuperação, encerramento, revogação de duas sessões e retorno ao Pago após drenagem. As regressões do Pago cobrem Pix, reconciliação, unicidade de fila, claims vencidos, ACK e acesso manual com banco de teste e integrações simuladas. Os testes RouterOS incluem verificações textuais e um modelo JavaScript de diário e reboot. Distinguem-se do parser e da execução física. Nenhum dos conjuntos avaliou o defeito de corte do rollback com falha de gravação na RB. [Credenciais e fila isolada](./worker.test.mjs#L1419) · [Integração em memória](./worker.test.mjs#L1506) · [Regressão de acesso manual e Pix](./worker.test.mjs#L1655) · [Testes textuais](./routeros/eventos-hml.test.mjs#L10) · [Modelo de reboot](./routeros/event-journal-model.test.mjs#L12)

**APROVADO — dry-run histórico do coordenador.** O log de 24/12/2026 às 00h27 UTC registra Wrangler 4.177.0, argumento `dryRun=true`, 195,41 KiB compilados, 51,26 KiB comprimidos e saída por `--dry-run`. O D1 do coordenador, `EVENTS_EDGE` e a flag `dedicated` aparecem no log. O diretório registrado contém README datado e não oferece um bundle verificável por hash nesta inspeção. O dry-run foi comprovado pelo registro da execução, com rastreabilidade limitada do bundle. A documentação da Cloudflare descreve essa operação como compilação local. Nenhum novo dry-run Wrangler foi disparado. [Log](./.safety/executor-eventos-hml-wrangler.log#L83) · [Saída](.safety/executor-eventos-hml-worker/README.md) · [Documentação do Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/workers/)

### Manifesto dos seis arquivos RouterOS

**APROVADO**. Hashes calculados diretamente nos bytes em disco e confirmados também contra os corpos produzidos em memória pelo gerador. Cada dry-run contém o corpo correspondente e o invólucro inerte. [SHA256SUMS.txt](.safety/executor-eventos-hml/SHA256SUMS.txt)

| Artefato | Bytes | Linhas | SHA-256 |
| --- | ---: | ---: | --- |
| `fw80-eventos-hml.source.rsc` | 30.373 | 421 | `42c5e6d2d2e7b37d105dbebf59982f61ba9d432ba0ee0e4d9b7c2bff4188b255` |
| `fw80-eventos-hml.dry-run.rsc` | 30.428 | 424 | `0c720c8268954e58a69f87d352145725a3efeef0a91a72c84a82f7c61f296d54` |
| `fw80-eventos-hml-guard.source.rsc` | 4.630 | 53 | `305564e78955704f7f3442a65ce3fdedcf5c8a6ea96ee72a12be3d8b976b69b2` |
| `fw80-eventos-hml-guard.dry-run.rsc` | 4.685 | 56 | `0faf4f3644248b841ab1560a808a3be14e749cb03df3329136247c851c403f7b` |
| `fw80-eventos-hml-rollback.source.rsc` | 3.285 | 37 | `c47c1be09bc7d245f6736f1c8513ede3815df4be1f788031f9f09199fe2b3255` |
| `fw80-eventos-hml-rollback.dry-run.rsc` | 3.340 | 40 | `30d142d32b6674130bb086645a16083959ebe9a4184d9c1d626ee28a720acf3c` |

Hashes adicionais de rastreabilidade.

- `worker.js` — `b1714723d96e3123cc5fcc833f6b2a516e5f22446b7583eaa92a85f683708109`
- `routeros/eventos-hml.mjs` — `fa46dd751feff741712abeb93d5518d384534a58f0168052173ffee1bb63417d`
- `previews-isolados/wrangler.hml.toml` — `f58c587e20fc5c467925254b5a30d3c15cc9445a38281041f9e6b9d632a7a4e7`
- `.safety/executor-eventos-hml-wrangler.log` — `d81bf9e60c614f35d992025cb864783ae3a49b23ca5b17954adcf5013c7aa27e`

## 9. Riscos e falhas

| Severidade | Classificação | Constatação e impacto |
| --- | --- | --- |
| **CRÍTICA** | **REPROVADO** | **Corte incompleto com a guarda desagendada.** O rollback desabilita o executor e a guarda nas linhas 10 e 14. Nas linhas 28–32, a criação da quarentena precede a desabilitação da conta e a remoção da sessão. O laço não trata falha por conta. Falta de flash, permissão ou um erro de escrita pode interromper esse caminho antes do corte, além de impedir o processamento dos demais convidados. O risco é a continuidade de acesso residual enquanto a guarda está fora da agenda. É necessário comprovar corte e readback por conta mesmo diante de falha de persistência, com estado explícito de reversão incompleta. [Rollback](./.safety/executor-eventos-hml/fw80-eventos-hml-rollback.source.rsc#L10) |
| **ALTA, bloqueante** | **REPROVADO** | **Filtro de estado do host ambíguo.** O parâmetro local `authorized` é usado em `authorized=$authorized`. A documentação avisa que a propriedade do item pode prevalecer sobre a variável dentro do `where`. A dependência da prova antes/depois do login fica sem garantia. A correção e o ensaio precisam provar a distinção entre os dois estados na RB, além do lease e MAC/IP. Isso não comprova concessão indevida na bancada. [Filtro](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L86) · [Regra do fabricante](https://manual.mikrotik.com/docs/developer-guides/scripting/#reserved-variable-names) |
| **ALTA** | **PARCIAL** | **Contingência depende de objetos e topologia intactos.** A guarda e o rollback abortam se o escopo completo divergir. O rollback também exige ambos os schedulers com `on-event` intacto. Uma falha de instalação ou indisponibilidade da própria configuração pode impedir o corte por esse mecanismo. A guarda trata contas identificadas no inventário de usuários. Um ativo sem conta correspondente precisa de verificação e contingência próprias. [Guarda](./.safety/executor-eventos-hml/fw80-eventos-hml-guard.source.rsc#L2) · [Rollback](./.safety/executor-eventos-hml/fw80-eventos-hml-rollback.source.rsc#L3) |
| **ALTA** | **PARCIAL** | **Prontidão e deriva da configuração.** A admissão do modo Eventos pode ser aprovada sem confirmar o novo token da fila, embora o fluxo dedicado recuse a execução com o segredo ausente ou conflitante. Manifestos alternativos do mesmo coordenador permitem voltar ao comportamento legado se usados numa publicação futura. Exigir verificação explícita do perfil dedicado, presença e separação dos segredos e ligação correta do dispositivo antes de mudar modalidade. [Autorização](./worker.js#L62) · [Prontidão](./modalidade-hml.mjs#L73) |
| **MÉDIA** | **PARCIAL** | **Limites do ACK e contenção.** O leitor de ACK limita o corpo a 1.024 bytes, mas não estabelece prazo próprio para leitura, ao contrário do leitor de recuperação. Prazos do RSC limitam cada chamada configurada, sem garantir duração limite do ciclo inteiro. A reserva `busy` do coordenador também depende de conclusão do `finally` para retornar a zero. Medir falhas e auditar a recuperação da reserva em interrupção de execução. [Leitores](./event-preview/nuvem/worker.mjs#L17) · [Reserva de modalidade](./modalidade-hml.mjs#L12) |
| **MÉDIA** | **PARCIAL** | **Operação prolongada, prazo e recursos.** Tombstones e quarentena consomem capacidade até o limite de admissão, e o mapa global de pendências não tem coleta explícita. A janela de permit de 4 s e a margem local estreita tornam latência, NTP e carga simultânea relevantes. Persistência do diário após perda súbita de energia, posição efetiva das regras e tempo real de corte seguem sem medição. [Limite do diário](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L318) · [Verificação temporal](./.safety/executor-eventos-hml/fw80-eventos-hml.source.rsc#L204) |

## 10. Pendências para importação

1. Revisar o filtro de autorização do host e o rollback de contingência em atividade futura autorizada. Validar por evidência as falhas de gravação e mutação parcial, a conservação do corte WAN e a condição de repetição segura. Gerar novo lote e hashes após a revisão.
2. Com autorização de bancada, confirmar identidade, versão, recursos, perfis, CAPPORT, DHCP, topologia, políticas de scripts, NTP e cadeia TLS. Verificar escopo dos objetos novos e ausência de colisões, sessões legadas ou alterações do caminho comercial. Registrar backup, restauração testada e IDs dos objetos da janela.
3. Confirmar versão e tamanho da fonte no canal de instalação proposto. Testar parser com os arquivos inertes e sem segredos na versão alvo, em janela expressamente autorizada. O lote atual é referência de auditoria, com execução operacional bloqueada pelo parecer.
4. Após aprovação técnica e autorização de publicação, confirmar a configuração HML dedicada, as duas chaves distintas, o identificador da RB nos dois Workers e a disponibilidade do caminho de política HML. Manter a WAN final bloqueada durante a validação inicial.

## 11. Plano seguro de homologação física

1. Em janela autorizada e após resolver os bloqueios, preparar evento cortesia vigente e confirmar ponte HTTPS, DNS, cadeia de confiança e ausência de sessões antigas. Registrar baseline de CPU, RAM, flash, filas, contadores e status dos schedulers comerciais. 
2. Executar o parser no alvo e verificar ausência de efeitos na configuração. Após autorização específica para instalação, manter os dois novos schedulers desabilitados até conferir nomes, proprietário, políticas e fontes. Validar primeiro a guarda e seu heartbeat. Com WAN bloqueada, verificar login nativo no perfil atual, proteção do host pré-autorizado e prova independente DHCP/Hotspot.
3. Cobrir no equipamento perda de resposta de ACK, repetição de claim, mudança de MAC/IP, coexecução de guarda e executor, timeout de rede, reinício, perda súbita de energia, expiração e erro de persistência durante contingência. Medir tempos de ciclo e corte com os três schedulers comerciais em atividade. Atingir zero sessões próprias nos cenários de corte e demonstrar reconciliação no D1 HML sem expor dados de convidados.
4. Somente em janela autorizada para a regra WAN dedicada, provar Android e iPhone físicos, dois convidados simultâneos, cadastro sem OTP, acesso somente após autorização e bloqueio de cliente não autorizado. Encerrar pelo painel, confirmar `closed`, zero sessões e fila pendente, e testar o retorno ao Pago HML com revisão auditada. Preservar produção e registrar resultados de cada dispositivo sem dados pessoais.

## 12. Parecer final

**REPROVADO para importar ou ativar o lote atual.** O parecer abrange os bloqueios de segurança operacional da seção 9. A regressão local, o isolamento de endpoints no perfil dedicado, a integridade dos seis RSC e o dry-run do coordenador estão aprovados em seus respectivos escopos. A compatibilidade com o parser e a homologação física na RB750r2 seguem pendentes.

A única gravação no projeto nesta rodada foi este relatório. Nenhuma chamada foi feita ao MikroTik, a endpoints de produção ou à fila remota. A auditoria não executou deploy, importação, criação de credenciais, alteração de firewall, mudança de modalidade ou escrita no D1 remoto.
