# Preparação de migração HML — FlashWiFi Eventos

> **Atualização pós-auditoria.** As correções locais da fila manual, do Pix e da auditoria foram validadas. A [revisão local](#revisão-local-antes-da-migração) registra as mudanças na drenagem e as pendências para a ativação. As seções anteriores registram o estado observado em cada etapa.
Data: 21/12/2026
Ambiente: `flashwifi-db-preview`
Database ID: `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`

## Escopo executado
- Identidade Cloudflare conferida via `wrangler whoami`.
- Nome e UUID do D1 conferidos com `wrangler.preview.toml`.
- Consultas remotas somente de leitura.
- Exportação integral do D1 HML para backup local.
- Validação do arquivo exportado com SQLite em memória.
- Smoke test da migração `modalidade-hml.sql` em D1 local isolado.
- Nenhuma escrita no D1 remoto, nenhuma alteração de Worker, secret, MikroTik ou produção.

## Backup
Arquivo: `backups/flashwifi-db-preview-before-mode-20261221.sql`
Tamanho: 22.506 bytes
SHA-256: `FF0BC6632AE2E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`
Validação: importado em SQLite `:memory:`; `PRAGMA integrity_check` retornou `ok`.

Contagens encontradas no backup:
- orders: 18
- payments: 18
- device_queue: 6
- access_grants: 6
- checkout_windows: 20
- manual_access: 0
- plans: 4
- webhook_events: 8

A exportação remota exibiu aviso de que o D1 poderia ficar indisponível durante a operação. A exportação terminou com sucesso. Não foi feita restauração remota.

## Estado remoto observado (somente leitura)
- `flash_mode`: tabela inexistente.
- `device_queue`: 6 `completed`; nenhuma outra linha por status.
- `access_grants`: 6 com status `active`; as 6 têm `ends_at` no passado.
- `orders`: 6 `access_active` e 12 `pending`; os 12 pendentes têm `expires_at` no passado.
- `payments`: 6 `confirmed` e 12 `pending`.
- `checkout_windows`: 20; todas com `expires_at` no passado.
- `manual_access`: 0.

### Interpretação e bloqueio
Os seis grants com status `active` estão temporalmente expirados. Isso é divergência entre status persistido e validade temporal, não prova de sessão ativa no MikroTik. Os seis pedidos `access_active` também não devem ser reclassificados sem conciliação com evidência do equipamento e histórico do executor.
Os doze pedidos/pagamentos pendentes expirados e as vinte janelas expiradas parecem registros históricos, mas não se presume que sejam descartáveis.
Nenhum registro foi excluído, atualizado ou revogado.

## Smoke test local da migração
Executado em diretório temporário isolado, com `--local --persist-to`, sem `--remote`:
1. Primeira aplicação do `modalidade-hml.sql`: sucesso.
2. Estado inicial: `id=1, mode=paid, revision=0, busy=0`.
3. Simulação local de alteração para `mode=event, revision=7`.
4. Reaplicação do SQL: sucesso.
5. Estado após reaplicação: `id=1, mode=event, revision=7, busy=0`.

Resultado: `CREATE TABLE IF NOT EXISTS` e `INSERT OR IGNORE` preservam a decisão existente no cenário testado. A pasta temporária foi removida após o teste.

## Próximas pendências
1. Confrontar os seis grants expirados e seis pedidos `access_active` com sessões e logs do MikroTik/executor. Não executar revogação ou limpeza como parte desta etapa.
2. Identificar a origem dos 12 pedidos e pagamentos pendentes expirados e das 20 checkout windows; preservar histórico.
3. Confirmar o destino de recuperação do backup e executar um ensaio de restauração em banco local isolado, caso necessário.
4. Rever autenticação/autorização da rota administrativa de modalidade e os bindings HML antes de aplicar o SQL remoto.
5. Confirmar janela de manutenção: exportações D1 podem afetar disponibilidade durante o processo.

## Estado e autorização
- Backup local: criado e validado.
- Migração local isolada: smoke test aprovado.
- D1 remoto: não alterado.
- SQL remoto: NÃO aplicado.
- Deploy: não realizado.
- MikroTik/Grandstream: não acessados nem alterados.
- Produção: intocada.

Próxima aprovação necessária: autorização específica para aplicar `modalidade-hml.sql` no D1 `flashwifi-db-preview`, depois de concluída a conciliação dos registros expirados e a revisão de segurança da rota administrativa. Esta autorização não cobre deploy, ativação de modalidade ou alterações físicas.

## Continuação de 21/12/2026 — Conciliação e revisão da coordenação

**A migração e a troca de modalidade continuam bloqueadas.** A fila registra seis ACKs históricos de provisionamento. O estado físico dos acessos continua por verificar. A configuração Eventos examinada também impede a conclusão da drenagem via `/readiness`.

Nesta continuação, as únicas operações remotas concluídas foram `SELECT` no UUID `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`, via Wrangler 4.176.1 com `wrangler.preview.toml`. Os resultados confirmaram `changes=0`, `rows_written=0` e `changed_db=false`. A leitura de estado foi às 21:15:52 de 21/12 em São Paulo (00:15:52 UTC de 22/12). As alterações locais ficaram restritas a este relatório e ao checkpoint.

### Backup e conciliação dos seis registros

O backup existente tem **22.506 bytes**. PowerShell e Python calcularam SHA-256 **`FF0BC6632AE0E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`**. O checkpoint registra **`FF0BC6632AE2E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`**. Há divergência de um dígito entre o hash medido e o registrado. A importação somente em SQLite `:memory:` devolveu `integrity_check=ok`. A projeção das seis linhas coincidiu integralmente entre backup e remoto. Não houve nova exportação.

O mapeamento junta `orders.id` ao `order_id` de `access_grants`, `device_queue` e `payments`. A seleção abrangeu a união dos pedidos `access_active` e dos grants `active` vencidos. Resultaram exatamente seis correspondências 1:1, todas com pagamento `confirmed`, fila comercial `completed`, uma tentativa, `claimed_at` preenchido e `acknowledged_at = started_at`. O próprio SQL classificou o resultado por uma lista fixa, sem retornar o campo bruto. Os seis continham `router_user_provisioned` e expiração absoluta em formato inteiro. A tabela registra UUIDs operacionais e horas de **10/11/2026 UTC**.

| Ref. | Pedido | Grant | Tarefa da fila | ACK / início | Vencimento |
| --- | --- | --- | --- | --- | --- |
| 1 | `16707e8f-ebf3-48ab-8c5c-cc2623d9ee03` | `9d841dd8-c60a-47de-a243-9cd4a0381061` | `7c26c8ed-23c6-4989-849c-d34a87be9780` | 15:17:47 | 16:17:44 |
| 2 | `58011878-f721-40a4-ace1-edb86b05f8c7` | `377b103d-c77e-4ddd-bb19-1fc7ebfbf053` | `5c6ee58f-0417-4b3b-8bfa-f0e6c05c0376` | 16:41:05 | 17:05:12 |
| 3 | `7545792e-2617-42d9-9caf-92b1baaf0561` | `ed7a3360-a6d5-4777-abed-23f45fcb0a31` | `59698c7c-1ca2-45b9-818e-f4042d8100df` | 18:25:53 | 19:25:52 |
| 4 | `77782418-921d-4e5d-9594-070f274f3668` | `6416e036-ed0c-434f-9ef4-7e207f778880` | `b8333bca-5b13-4c6c-a011-c1628c956812` | 19:08:11 | 19:39:18 |
| 5 | `02d845fb-e94b-4c5a-b6ce-b94f87dee637` | `cba06c81-4f74-47b2-ad98-cdab8309eb82` | `0f172d5c-a723-44a7-b347-69d72dbe7d5c` | 19:50:15 | 20:09:17 |
| 6 | `b9fbe535-a4aa-40cd-9a1a-e970f1dc5e1b` | `6f9992f9-fde7-440a-a223-65a4a4ab9e00` | `de1ade07-59ec-4bf8-b25d-c37fb460079b` | 20:10:53 | 20:15:51 |

O SELECT agregado também confirmou ausência de `flash_mode`, zero tarefas `pending` ou `claimed`, zero grants `active` ainda válidos, 12 pedidos pendentes vencidos com 12 pagamentos ainda pendentes e 20 janelas de checkout vencidas. O vencimento dos pagamentos refere-se ao prazo do pedido associado. Esses registros continuam sujeitos à conciliação histórica.

**O que o ACK comprova.** O Worker registra o ACK positivo e, no mesmo lote D1, cria o grant e marca o pedido `access_active` ([worker.js](worker.js), linhas 690–732). A rota pública de status apresenta esses pedidos como `access_expired` quando o grant vence, sem alterar a linha (linhas 658–687). O template RouterOS e o agente Python emitem a mesma mensagem de provisionamento. A mensagem indica confirmação de cadastro ou reaproveitamento da conta conforme o executor e não comprova login, tráfego, corte posterior ou qual executor enviou aquele ACK.

**Busca de evidência independente.** A busca pelos 18 UUIDs operacionais do mapeamento em 412 artefatos locais legíveis, incluindo relatórios e logs de Wrangler, RouterOS, Eventos e bancada, não encontrou referência fora da cópia D1 analisada. O [checkpoint de 09/11](FlashWiFi-Checkpoint-2026-11-09.md) descreve um ensaio com identidade simulada e sem UUID que o vincule a uma das seis linhas. O [relatório do executor Eventos](RELATORIO_HML_EVENTOS_EXECUTOR_NATIVO.md) descreve ensaios de outra fila. Os templates e os logs genéricos ilustram o contrato. A identidade do executor, a ocorrência de login e o estado físico atual permanecem indeterminados por pedido.

**Conferência física pendente em janela separada e somente de leitura.** Identificar primeiro o RB/Hotspot e o executor que atendiam ao endpoint HML nas horas do ACK. Conferir relógio, fuso e retenção de log. Para cada pedido, procurar a conta em `/ip hotspot user` pelo comentário comercial `flashwifi:<order_id>:<epoch>` e confirmar servidor, perfil, expiração e limite de uptime. Correlacionar a conta em memória com `/ip hotspot active` e verificar `login-by`, uptime e tempo restante. Consultar também `/ip hotspot host` e `/ip hotspot cookie` para identificar associação ou cookie residual, registrando-os separadamente de sessões autenticadas. Se a conta já foi removida, usar logs retidos do RouterOS, do agente ou do Worker HML para ligar o UUID da tarefa e a hora do ACK ao cadastro, login e expiração/remoção. Classificar cada referência como sessão observada, resíduo sem sessão, ausente no instante da leitura ou historicamente inconclusiva quando faltar log. Preservar acessos manuais, trial e outras contas. Registrar só UUID operacional, horário e conclusão sanitizada. Nenhuma consulta ao equipamento foi realizada nesta continuação.

### Rota administrativa e proteções

- Rota exata **`GET|POST https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/api/mode`**. O fetch encaminha o prefixo `/admin` para `admin()`. Essa função verifica HTTPS e uma senha administrativa configurada no formato aceito, autentica `Authorization: Basic` com o usuário fixo `admin` e só depois verifica a origem da **URL de destino** e o binding `EVENTS_EDGE` para chamar `modeAdmin()`. Sem credencial válida, devolve 401 com desafio Basic. A exceção de HTTP loopback de outras páginas do admin não satisfaz a origem HTTPS exata da rota. [worker.js](worker.js), linhas 918–926, 1052–1072 e 1230–1235.
- A autorização é o papel único e compartilhado `admin`, com o mesmo acesso ao painel Pago. Não há função exclusiva de operador de modalidade, MFA no handler, identidade individual ou trilha persistente de transição. `modeAdmin()` confia no chamador autenticado e possui um único call site de aplicação. A revisão é controle de concorrência. Nenhuma credencial ou versão publicada foi consultada.
- GET lê `mode,revision,busy` com `no-store`. POST requer `Origin` exatamente igual à origem HML e `Sec-Fetch-Site: same-origin` como proteção CSRF para a credencial Basic do navegador. Não há token CSRF adicional nem validação de MIME. O JSON exige destino `paid` ou `event` e revisão inteira segura igual à atual. Métodos fora de GET/POST não mudam estado. Não há cabeçalhos CORS permissivos nem preflight autorizado para o admin. O wrapper devolve 500 se a leitura do coordenador falhar, inclusive na ausência da tabela. [modalidade-hml.mjs](modalidade-hml.mjs).
- Um POST inicia a drenagem. Outro com a revisão atual conclui, ou cancela se solicitar o modo anterior. A escrita exige modo, revisão e `busy=0` no mesmo UPDATE. A conclusão da saída do Pago verifica tarefas comerciais `claimed`. As duas conclusões consultam `/readiness` de Eventos. O painel separado `/admin/events/*` reutiliza a autenticação, exige mesma origem e Fetch Metadata para POST e retira Authorization/Cookie antes de chamar `EventAdministration`. Esse serviço altera calendário/estado de Evento no D1 próprio, fora da alteração de modalidade. [worker.js](worker.js), linhas 1073–1086. [worker-web.mjs](event-preview/nuvem/worker-web.mjs).

### Inventário de chamadas e caminhos públicos

| Caminho local | Efeito do coordenador e controle relevante |
| --- | --- |
| `/admin/api/mode` | `modeAdmin` chama `currentMode` para GET e para ler a revisão antes do POST. Única entrada de administração da modalidade. |
| `POST /fluxo-evento/atual`, `POST /fluxo-evento/<uuid>/state` | `currentMode` controla descoberta e consulta. Ambos encaminham em `event`. Durante `drain-event`, `state` encaminha e `atual` responde `paused`. Em `paid` ou `drain-paid`, o gateway responde `paid` ou `paused`, respectivamente. A leitura não incrementa `busy`. A resposta sintética de modo reflete Origin (ou `null`) e não inclui credenciais nem dados da sessão. |
| `POST /fluxo-evento/<uuid>/{session,request,verify}` | `admitted(event)` cobre criação de vínculo, solicitação de código e verificação que pode enfileirar concessão. Fora de `event`, devolve 409. Host Pago HML, rota e método são filtrados. `OPTIONS` segue direto para `EventGuest`, que valida `EVENT_SINGLE_ORIGIN` e permite POST com `Content-Type` e `X-Event-Session`, sem CORS com credenciais. O serviço também verifica configuração, janela de evento e a credencial de sessão nas ações que a exigem. |
| Host público Eventos | O fetch de `worker-web.mjs` devolve 404 `private_only` em modo exclusivo ou edge compartilhado. Fecham-se as rotas legadas de portal, convidado, vínculo, prova e fila. `EventGuest`, `EventEdge` e `EventAdministration` são entrypoints privados que confiam no serviço chamador. A coordenação depende de inventariar todos os bindings e versões efetivos. |
| `POST /payments/session`, `POST /payments/orders` | `admitted(paid)` protege abrir checkout e criar/retomar Pix. Fora de `paid`, devolve 409. CORS do grupo Pago permite a origem configurada ou a própria URL quando não configurada, com GET/POST/OPTIONS e cabeçalhos `Content-Type` e `Idempotency-Key`, sem credenciais. Esse CORS não autentica o cliente. |
| `GET /payments/status`, `POST /payments/reconcile`, `POST /webhooks/mercadopago`, cron | Passam fora de `admitted`. Status é leitura. A reconciliação HTTP e cron podem confirmar cobrança existente e inserir tarefa `pending`. O webhook autentica a assinatura e valida o pagamento com o provedor antes de produzir o mesmo efeito. A concessão comercial ainda depende de claim. `/plans`, `/healthz`, carrossel, assets e consulta manual são independentes do modo. |
| `GET /device/queue` Pago | Bearer do dispositivo, depois `currentMode`. Só em `paid` processa vencimento de claims e tenta reivindicar tarefa. O UPDATE de claim confere a revisão no mesmo D1. Fora de `paid`, devolve modo e fila vazia. A recuperação de claim vencido fica suspensa em `drain-paid`. `POST /device/ack` valida Bearer e corresponde tarefa/claim, sem travar pelo modo para concluir trabalho iniciado. |
| `POST /device/queue?source=event` | Bearer, origem HML e binding privado. `admitted(event)` protege claim de concessão e `binding=claim`. Se negar, `currentMode` só libera manutenção em `drain-event` para polling sem `binding`. A manutenção entrega revogações e trata vencimentos sem conceder. |
| `POST /device/ack?source=event` | Bearer, origem HML e binding privado. ACK de tarefa e `binding=prepared/observed` seguem direto para o serviço, com verificações de estado/reserva da operação destinatária. Sem `admitted` ou guarda pelo modo. Fila/ACK manual, ping e telemetria têm Bearer e permanecem separados. |

As referências no Worker Pago são `worker.js:1071,1195,1208,1274,1283,1337–1338,1376` e o primeiro acesso de `modeAdmin` em `modalidade-hml.mjs:23`. O flag `exclusive` sem `EVENTS_EDGE` retorna 503 para as novas entradas `/fluxo-evento/*`, `/device/queue`, `/payments/orders` e `/payments/session`. Sem flag e sem binding, o Pago mantém o comportamento anterior e o proxy de Eventos, se configurado, encaminha sem coordenar. O TOML alternativo [wrangler.bb.preview.toml](wrangler.bb.preview.toml) tem o mesmo nome de Worker e DB HML, mas omite o flag e os bindings de Eventos. Evitar confundir os alvos. Nenhuma rota remota de Worker foi chamada para validar código ou configuração publicada.

### Binding, migração e consistência entre bancos

- [wrangler.preview.toml](wrangler.preview.toml) declara `flashwifi-api-homologacao`, entrada `worker.js` e **`DB → flashwifi-db-preview → 5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`**. `flash_mode`, `device_queue`, pedidos, pagamentos e grants do fluxo Pago usam o mesmo `env.DB`. O claim compara modo e revisão nessa base. O D1 de produção é separado.
- [wrangler.homologacao.toml](event-preview/nuvem/wrangler.homologacao.toml) declara **`EVENT_DB → flashwifi-eventos-hml-1214 → 4eb5d268-6309-44c4-ab25-0fa270b08623`**. O Worker Pago usa `EVENTS_EDGE → EventEdge`, `EVENTS_GUEST → EventGuest` e `EVENTS_ADMIN → EventAdministration` desse serviço. A consulta de readiness e os efeitos de Evento ocorrem no D1 separado.
- [modalidade-hml.sql](modalidade-hml.sql) cria a tabela singleton `flash_mode`, quatro modos, `busy>=0` e insere `paid/0/0` com `INSERT OR IGNORE`. Reaplicação preserva uma linha existente. A revisão tem afinidade INTEGER sem restrição de valor não negativo no esquema. SHA-256 do arquivo `1C66A677DB72CF0D6121F006DB1F4EFF40ACA064B21B674F4755FF3010EE5C6F`. O SQL não escolhe o ambiente, não toca nas filas e não deve ser aplicado ao `EVENT_DB`.
- A reserva `busy` no D1 Pago protege o início normal das operações admitidas. O efeito em `EVENT_DB`, a leitura de `/readiness` e a transição final no Pago não integram uma única transação. ACK, manutenção e administração de Evento seguem caminhos próprios. Uma resposta perdida após efeito remoto pode liberar `busy` em `finally` mesmo com resultado incerto. Interrupção abrupta antes do `finally` pode deixar a reserva presa. A prontidão cobre sessões `granting/active/revoking` e certos vínculos não confirmados ainda válidos, mas deixa de fora tarefas Eventos `pending`, vínculos ainda não reservados e a fila Pago `pending`. Pode haver trabalho residual no próximo ciclo. Em `drain-paid`, perda de ACK de um claim pode bloquear a conclusão mesmo depois do prazo nominal do claim.
- O TOML de Eventos mantém `EVENT_SHARED_EDGE="false"`. [shared-edge.mjs](event-preview/nuvem/shared-edge.mjs) devolve 503 inclusive para `/readiness` com essa configuração. A primeira mudança pode entrar em drenagem antes dessa checagem. A conclusão normal fica bloqueada. `EVENT_SINGLE_ENABLE` também não está declarado no TOML de Eventos. Os arquivos locais não demonstram a configuração publicada.

### Testes e bloqueios vigentes

- Foco em administração, modalidade, drenagem, fila, ACK e reconciliação com `node --test --test-name-pattern` sobre Worker Pago, testes Eventos e templates RouterOS. O runner reportou **24 aprovações, 0 falhas**.
- `npm.cmd test` terminou com saída 0, **134 Node + 2 Python = 136 aprovações**. A suíte Python emitiu o HTTP 400 simulado e o aviso de limpeza de `HTTPError`, terminando em OK. Não houve mudança de fonte de aplicação nem adição de testes. A suíte usa simulação/SQLite local e inspeção estática dos templates, com prova física ainda pendente.
- **Conferência física.** Identificar o executor e o Hotspot HML e concluir a conferência por pedido descrita acima. Preservar o histórico dos 12 pedidos e pagamentos pendentes e das 20 janelas encerradas. Qualquer reconciliação que altere estado permanece fora deste escopo.
- **Prontidão operacional.** Confirmar a política de acesso para a credencial administrativa compartilhada e definir o registro sanitizado de operador, revisão e resultado. Em etapa autorizada, conferir as versões, flags e bindings efetivos de ambos os Workers, a prontidão, a presença de um único consumidor HML e o firmware em bancada isolada. Definir como tratar ACK incerto, `busy` preso, claims e filas residuais sem repetição cega.
- **Janela de migração e recuperação.** Reconciliar o SHA-256 com uma referência independente do momento da exportação antes de tratar a cópia como base verificada de recuperação. A igualdade da projeção das seis linhas e o SQLite íntegro não resolvem a divergência. Definir janela, responsável e destino isolado de recuperação, conforme o [parecer pré-bancada](APROVACAO_TECNICA_PRE_BANCADA_EVENTOS.md) e o [runbook](RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md). A preparação atual termina antes de migração, mudança de modo, revogação, término de sessão, deploy ou ação em MikroTik/Grandstream. Produção, secrets e registros D1 permaneceram sem alterações.

## Continuação de implementação local

- **Fila manual.** O D1 verifica a modalidade na própria escrita de criação e claim. Novas concessões são admitidas somente em Pago. Encerramento, expiração, revogação e ACK continuam operantes, com prioridade para cortes. A troca Pago → Eventos aguarda operações manuais em trânsito. Acessos já confirmados mantêm seu ciclo de vida.
- **Pix.** Webhook e reconciliação persistem a confirmação e o pedido no HML antes de tentar materializar a tarefa. Eventos, drenagens e indisponibilidade do coordenador deixam o pagamento confirmado e recuperável. O cron e a reconciliação retomam o processamento em Pago na fila existente. Um pagamento gera uma única tarefa, e um ACK repetido conserva um único grant.
- **Auditoria.** O SQL local passou a incluir `flash_mode_audit`. A transição e o resultado aplicado são atômicos no D1 Pago. Tentativas rejeitadas e falhas têm código sanitizado. O responsável registrado é a conta autenticada `admin`, compartilhada na configuração atual. O SHA-256 do SQL atualizado é `FFA77828E0F834A2B750E89751C38B1B795CFD7B10996B751115366D821925CE`.
- **Evidências.** `npm.cmd test` aprovou 142 testes Node e 2 Python. O recorte focado aprovou 22 testes. A cópia existente do backup foi restaurada em memória para verificar integridade, contagens e reaplicação do SQL atualizado. D1 emulado localmente confirmou duas transições, a rejeição de revisão obsoleta e o rollback em falha de auditoria.
- **Ativação pendente.** `EVENT_SHARED_EDGE=false` continua bloqueando a prontidão do serviço privado. Antes da janela, concluir a conferência física dos seis ACKs históricos, demonstrar drenagem e consumidor único, conferir o destino de manuais e telemetria e convergir os bindings, flags e versões HML. A migração e qualquer ação remota ou física aguardarão autorização específica.

A lista de arquivos, os casos testados, os riscos de ACK perdido e de consistência entre os dois D1 existentes, e os requisitos exatos de configuração e bancada estão no [relatório de correções do coordenador](RELATORIO_CODEX_CORRECOES_COORDENADOR_HML.md).

## Revisão local antes da migração

- `EVENT_SHARED_EDGE=false` devolve `503 edge_disabled` no serviço privado. O código revisado verifica a disponibilidade antes de iniciar `paid → drain-paid`, mantém a revisão em Pago quando a prontidão está indisponível e audita a tentativa. Com o controle exclusivo configurado e o binding ausente, a rota autenticada registra a indisponibilidade e permite cancelar uma drenagem já iniciada.
- A escrita de `drain-paid → event` verifica no mesmo D1 a existência da tentativa auditada, os claims comerciais e as operações manuais em trânsito. No teste de concorrência, um encerramento solicitado durante a consulta de prontidão adiou a troca até o ACK da remoção.
- O recorte aprovou 19 testes. A reconciliação HTTP confirmou um Pix em Eventos com o binding ausente. Depois de voltar a Pago, chamadas concorrentes materializaram uma única tarefa. Os testes existentes também cobriram webhook, Pix BB, reinício com banco reaberto e perda de ACK.
- A execução final de `npm.cmd test` terminou com saída 0, 146 testes Node e 2 Python aprovados, incluindo as regressões comerciais e de Eventos.
- A restauração em memória do backup de 22.506 bytes passou em `PRAGMA integrity_check`. A aplicação inicial e a reaplicação de `modalidade-hml.sql` preservaram as contagens das oito tabelas. A reaplicação conservou a modalidade em drenagem, a revisão, `busy` e a linha de auditoria de teste. O SHA-256 medido nesta revisão permanece `FF0BC6632AE0E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`. A divergência com o registro histórico requer referência independente antes de aprovar a recuperação.
- Migração e ativação seguem pendentes de autorização, revisão das versões e bindings efetivos, identificação do consumidor HML, conciliação física dos seis ACKs históricos e ensaio de drenagem e retorno em bancada isolada. A auditoria identifica a conta compartilhada `admin`. Atribuição individual exige uma identidade administrativa verificável. O edge entre os dois D1 existentes ainda depende da prontidão remota e de uma decisão sobre recuperação de efeitos incertos se for necessária recuperação autônoma.

Os requisitos de configuração, o inventário dos arquivos e os casos de bancada estão no [relatório de correções do coordenador](RELATORIO_CODEX_CORRECOES_COORDENADOR_HML.md). Esta revisão ocorreu integralmente no workspace local.
