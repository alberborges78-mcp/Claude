# RELATÓRIO DE AUDITORIA COMPARATIVA — PAGO × EVENTOS

**Projeto:** FlashWiFi  
**Data:** 24/12/2026  
**Papel:** Especialista auditor  
**Modo:** SOMENTE LEITURA  
**Escopo:** `worker.js`, `hotspot-agent.py`, `routeros/flashwifi-edge.template.rsc`,
`routeros/edge-eventos-hml.mjs`, `routeros/flashwifi-edge.test.mjs`,
`routeros/eventos-hml.mjs`, `routeros/eventos-hml.test.mjs`,
`event-preview/nuvem/executor-bancada.rsc`, `event-preview/nuvem/fila.mjs`,
`event-preview/nuvem/worker.mjs`, `modalidade-hml.mjs`, e relatórios/checkpoints
pertinentes.

> **Declaração expressa:** nenhuma implementação ou alteração operacional foi
> realizada nesta auditoria. Não foram editados ou criados arquivos de
> implementação, não houve alteração de banco, SQL remoto, secrets, Production,
> comandos no MikroTik, deploy, instalação/ativação de scripts, nem modificação
> de firewall ou WAN. A única gravação persistente é este relatório.
>
> **Limite de evidência:** testes textuais, de modelo e de simulação **não
> comprovam** funcionamento no RouterOS. Parser real (7.21.4), instalação e
> homologação física permanecem pendentes.

---

## 1. Arquivos e funções examinados

### 1.1 Coordenador (nuvem)

| Arquivo | Funções / responsabilidades examinadas |
|---|---|
| `worker.js` (1.632 linhas) | `openCheckout`, `createOrResumePayment`, `processOrderWebhook`, `paymentConfirmationStatements`, `resumeConfirmedPayments`, `reconcileOrder`, `reconcilePendingPayments`, `recordAck`, `orderStatus`, `authorized`, `authorizedEventDevice`, `matchesBenchRouter`, despacho `/device/queue`, `/device/ack`, `/device/recover`, `/device/permit`, `/device/event-mode`, `/device/manual-*`, `/device/telemetry`, `/device/ping`, `scheduled` (cron) |
| `modalidade-hml.mjs` | `usesModeControl`, `currentMode`, `admitted`, `modeAdmin` — controle `paid`/`event`/`drain-paid`/`drain-event` em `flash_mode` |
| `worker-hml.mjs` | Entrada HML: reexporta `coordinatedWorker` de `worker.js` |
| `previews-isolados/wrangler.hml.toml` | Perfil HML: `FLASH_MODE_CONTROL=exclusive`, `FLASH_EVENT_EXECUTOR=dedicated`, `FLASH_DEVICE_ID_SOURCE=routerboard`, D1 `flashwifi-db-preview`, bindings `EVENTS_ADMIN`/`EVENTS_EDGE`/`EVENTS_GUEST` → `flashwifi-eventos-hml-1214`, cron `* * * * *` |

### 1.2 Autoridade de Eventos (nuvem)

| Arquivo | Funções / responsabilidades examinadas |
|---|---|
| `event-preview/nuvem/fila.mjs` | `createEvent`, `updateEvent`, `enqueueVerified`, `eventQueueReady`, `claimEventJob` (lease 30 s), `recoverEventJob`, `reconcileEventOrphan`, `permitEventGrant` (nonce, validade ≤ 4 s), `acknowledgeEventJob` (ACK estrito), `expireJobs` |
| `event-preview/nuvem/worker.mjs` | `eventDeviceApi`, `processEventJob` — rotas legadas `/device/events/{claim,ack,recover,permit}` |
| `event-preview/nuvem/worker-web.mjs` | Entrypoints `EventGuest`, `EventEdge`, `EventAdministration`; despacho público |
| `event-preview/nuvem/shared-edge.mjs` | `sharedEdge` — `/readiness`, `/device/events/maintenance`, delegação a `processEventJob` |
| `event-preview/nuvem/admin-eventos.mjs` | `eventAdministration` — cadastro de eventos, contratos, recibos, portal, mídias |

### 1.3 Executores RouterOS

| Arquivo | Papel |
|---|---|
| `routeros/flashwifi-edge.template.rsc` | Executor **Pago** nativo (modelo sanitizado, não importável direto) |
| `routeros/edge-eventos-hml.mjs` | Builder do executor **unificado** `flashwifi-edge` (Pago + Eventos) |
| `routeros/flashwifi-edge.test.mjs` | Testes textuais do unificado (37 testes) |
| `event-preview/nuvem/executor-bancada.rsc` | Motor de **Eventos** standalone (origem do builder dedicado) |
| `routeros/eventos-hml.mjs` | Builder do executor **dedicado** `fw80-eventos-hml` + guarda + rollback |
| `routeros/eventos-hml.test.mjs` | Testes textuais do dedicado (3 testes) |
| `routeros/flashwifi-event-guard.rsc` | Guarda offline de Eventos (sem rede) |
| `routeros/event-journal-model.mjs` | Modelo JS do diário (journal) de Eventos |
| `routeros/flashwifi-manual.template.rsc` | Executor de acesso manual (Pago) |
| `routeros/flashwifi-telemetry.template.rsc` | Coletor de telemetria (Pago) |
| `hotspot-agent.py` | Agente **Pago** em host externo (REST), alternativa ao executor nativo |

### 1.4 Documentação examinada

`CHECKPOINT_MESTRE_FLASHWIFI_EVENTOS_2026-12-24.md`,
`CHECKPOINT_COMPLETO_EVENTOS_HML_2026-12-24.md`,
`RELATORIO_AUDITORIA_EXECUTOR_EVENTOS_HML_20261224.md`,
`RELATORIO_AUDITORIA_ETAPA2_EXECUTOR_HML.md`,
`routeros/orcamento-eventos.sim.mjs`, `routeros/latencia-eventos.sim.mjs`.

---

## 2. Fluxo completo de autorização — PAGO

```
Portal (cliente)                Coordenador (worker.js)          Provedor
─────────────                   ──────────────────────────        ────────
POST /payments/session  ──────► openCheckout()  → checkout_windows
POST /payments/orders   ──────► createOrResumePayment()
  (Idempotency-Key = order_id)   ├─ BB Pix (relay/mTLS) ou Mercado Pago Pix
                                 └─ orders + payments (pending)
Webhook /payments/reconcile ───► processOrderWebhook() / reconcileOrder()
                                 └─ paymentConfirmationStatements()
                                      └─ orders → paid_access_pending
                                      └─ device_queue (pending)  [se sem controle de modo]
                                      └─ resumeConfirmedPayments() [se EVENTS_EDGE]
                                            └─ device_queue (pending) somente se flash_mode='paid'

Executor RouterOS (flashwifi-edge.template.rsc) — ciclo de 5 s:
  1. Varredura local de expiração: contas com tag flashwifi:{order}:{end}
     vencidas → disabled=yes; após +900 s → /ip/hotspot/user/remove
  2. GET /device/queue (Bearer FLASH_DEVICE_TOKEN, X-Flash-Router-ID)
     → item {client_id (MAC), order_id, id, claim_token, duration_seconds}
  3. Validação: MAC, UUID, 1 ≤ duration ≤ 86400, claim_token 36 chars
  4. Provisionamento: /ip/hotspot/user/add name=MAC, mac-address=MAC,
     password=__FLASH_HOTSPOT_MAC_PASSWORD__, server=hotspot-flash,
     profile=default, limit-uptime, comment=flashwifi:{order}:{end}
  5. Limpeza: remove active trial T-{MAC}; remove host captive se sem active
  6. POST /device/ack {id, claim_token, success, result, access_expires_at}
     → recordAck(): device_queue → completed/failed, access_grants (active),
       orders → access_active (ou paid_access_pending se falha)

Alternativa host: hotspot-agent.py — mesmo contrato, loop de 5 s via REST,
check_router() valida perfil trial 2 min / reset 10 min.
```

**Características:** autorização é **por pedido** (um MAC = um pedido), sem
diário persistente além do `comment` da conta; expiração é local e absoluta;
ACK é a única confirmação de sucesso; sem guarda offline; sem permit prévio.

---

## 3. Fluxo completo de autorização — EVENTOS

```
Admin (admin-eventos.mjs) ──► event_cloud_events (D1 Eventos HML)
Portal convidado ─────────► enqueueVerified() → event_cloud_sessions (pending)
                              (MAC + IP 10.88.80.20–99, evento active)

Coordenador (worker.js) — rotas dedicadas, source=event:
  POST /device/queue?source=event        → claimEventJob() (lease 30 s)
  POST /device/ack?source=event         → acknowledgeEventJob() (strict)
  POST /device/recover?source=event      → recoverEventJob() / reconcileEventOrphan()
  POST /device/permit?source=event       → permitEventGrant() (nonce, ≤ 4 s)
  GET  /device/event-mode?source=event   → currentMode()
  Autenticação: FLASH_EVENT_QUEUE_TOKEN (fila/ACK/modo) e
                 FLASH_EVENT_RECOVERY_TOKEN (recover/permit), distintos dos
                 tokens comerciais; X-Flash-Router-ID obrigatório.

Executor RouterOS (executor-bancada.rsc / fw80-eventos-hml):
  1. Varredura local de expiração do diário (address-list fw80-journal-*)
     e órfãos (contas event80-* sem diário) — antes de qualquer fetch
  2. GET /device/event-mode?source=event (dedicado) ou leitura de "mode"
     na resposta da fila (unificado)
  3. POST /device/queue?source=event → job {id, event, mac, ip, expires_at,
     claim, claim_until, action: grant|revoke}
  4. grant: present() prova DHCP bound + host único (MAC/IP) →
     journalPut "prepared" → permitGrant (nonce) → provision (conta
     event80-{id}, perfil fw80-evento-final, address=IP, disabled=yes) →
     reset-counters → active/login → journalPut "applied" → ACK "applied"
     → journalPut "confirmed"
  5. revoke: cutJournal "revoking" → disable + remove active + remove user
     → ACK "removed" → journalPut "revoked"
  6. Guarda offline (flashwifi-event-guard.rsc): sem rede; desabilita conta
     sem diário confiável, sem sincronismo NTP ou vencida; publica heartbeat
     global flashWifiEventGuardTick / flashWifiEventGuardHealthy.
```

**Características:** autorização é **por sessão de convidado** (MAC + IP
fixo da bancada), com **diário persistente** (address-list com JSON de
fases), **permit de curta duração** antes do login, **recuperação por claim
anterior** após reboot, **quarentena** (`fw80-deny-*`) e **guarda offline**
independente do Worker.

---

## 4. Funcionalidades já compartilhadas

| Capacidade | Pago | Eventos |
|---|---|---|
| Transporte HTTPS com `check-certificate=yes`, sem redirects | ✅ template | ✅ executor-bancada / dedicado |
| Identidade do roteador `X-Flash-Router-ID: rb750r2-{serial}` | ✅ (unificado) | ✅ (dedicado) |
| Claim com token + lease + ACK idempotente | ✅ `device_queue` | ✅ `event_cloud_sessions` |
| Expiração local absoluta (sem depender da nuvem) | ✅ varredura de tag | ✅ varredura do diário + guarda |
| Provisionamento de usuário Hotspot com `limit-uptime` e marcador de prazo | ✅ `flashwifi:{order}:{end}` | ✅ `flash-event:{user}:{deadline}` |
| Limpeza de sessão trial / host captive | ✅ | ✅ (via `present()` / `prepareSingle`) |
| Controle de modo `flash_mode` (paid/event/drain-*) | ✅ | ✅ |
| Comparação de credenciais em tempo constante | ✅ `constantTimeEqual` | ✅ `authorizedEventDevice` |
| Validação de MAC / UUID / IP de bancada | ✅ | ✅ |
| Cron de reconciliação (1 min) | ✅ `reconcilePendingPayments` | — (Eventos usa poll do executor) |

---

## 5. Duplicações de código e responsabilidades

1. **Duas filas distintas:** `device_queue` (D1 do coordenador) ×
   `event_cloud_sessions` (D1 Eventos). Mesma ideia (pending → claimed →
   ACK), semânticas diferentes (pedido vs. sessão de convidado).
2. **Dois ACKs:** `recordAck()` (worker.js) × `acknowledgeEventJob()` (fila.mjs).
   O de Eventos exige `permit` prévio; o Pago não.
3. **Três provisionadores Pago/Eventos:** `flashwifi-edge.template.rsc`,
   `applyGrant`/`provision` do `executor-bancada.rsc` e `provision()` do
   `hotspot-agent.py` — mesma operação, três implementações.
4. **Dois despachos de Eventos:** rotas legadas `/device/events/*`
   (`event-preview/nuvem/worker.mjs`, via `sharedEdge`) × rotas dedicadas
   `/device/*?source=event` (`worker.js`). O segundo é o caminho HML atual;
   o primeiro só é usado quando `EVENT_SHARED_EDGE=true`.
5. **Dois executores candidatos:** unificado `flashwifi-edge`
   (`edge-eventos-hml.mjs`) × dedicado `fw80-eventos-hml`
   (`eventos-hml.mjs`). Ambos derivam do mesmo motor `executor-bancada.rsc`.
6. **Dois modelos de diário:** JSON em `address-list` (RouterOS) ×
   `event-journal-model.mjs` (modelo JS de referência/teste).
7. **Duas varreduras de expiração:** tag `flashwifi:` (Pago) × diário
   `fw80-journal-*` (Eventos).
8. **Dois agentes de expiração no Pago:** template nativo × `expire_accounts()`
   do `hotspot-agent.py`.
9. **Autenticação duplicada:** `authorized()` (token comercial) ×
   `authorizedEventDevice()` (tokens dedicados) — ambas com comparação em
   tempo constante, mas sem helper comum.
10. **Scripts auxiliares separados:** `flashwifi-manual.template.rsc` e
    `flashwifi-telemetry.template.rsc` repetem cabeçalho, guarda de relógio
    e padrão de fetch do template Pago.

---

## 6. Comparação dos dois candidatos de executor

| Critério | Unificado `flashwifi-edge` (`edge-eventos-hml.mjs`) | Dedicado `fw80-eventos-hml` (`eventos-hml.mjs`) |
|---|---|---|
| Escopo | Pago **e** Eventos no mesmo script | Somente Eventos |
| Ordem de ciclo | `paidCycle` primeiro, depois `guestCycle` (erros isolados) | Só Eventos; guarda e rollback separados |
| Leitura de modo | `mode` na resposta de `/device/queue` (sem fetch extra) | `GET /device/event-mode?source=event` antes da fila |
| Fetches por ciclo | 8 (inclui Pago) | 5 (só Eventos) |
| Credenciais | Token comercial + token de recuperação | `__EVENT_QUEUE_KEY__` + `__EVENT_RECOVERY_KEY__` |
| Namespaces | `event80-`, `flash-event:`, `fw80-journal-` | `evhml80-`, `flash-evhml:`, `fw80-hml-journal-` |
| Servidores Hotspot | `hotspot-flash` (Pago) + `hotspot-bancada` (Eventos) | Só `hotspot-bancada` |
| Guarda | Compartilha globais com o executor unificado | `fw80-eventos-hml-guard` próprio |
| Rollback | Não incluído (usa corte do próprio ciclo) | `fw80-eventos-hml-rollback` dedicado |
| Estado de homologação | Testado textualmente; **não instalado** | Testado textualmente; **não instalado** |
| Risco principal | Ciclo Pago lento atrasa Eventos; modo depende da resposta da fila | Dois schedulers; precisa de `FLASH_EVENT_EXECUTOR=dedicated` |

**Conclusão da comparação:** os dois candidatos são **derivados do mesmo
motor** (`executor-bancada.rsc`) e compartilham `applyGrant`, `cutJournal`,
`journalPut`, `present` e `permitGrant`. A diferença é de **embalagem e
escopo**, não de lógica de concessão.

---

## 7. Um único executor pode atender ambos?

**Sim — e já existe.** O candidato unificado (`buildEdgeHml`) executa o ciclo
Pago e, em seguida, o ciclo de Eventos, com helpers compartilhados
(`claimNext`, `sendAck`, `provision`) e leitura de modo a cada ciclo. O teste
`flashwifi-edge.test.mjs` verifica que o corpo Pago é preservado e que os
erros de um ciclo não derrubam o outro.

Condições para isso funcionar em produção:

- `FLASH_EVENT_EXECUTOR=dedicated` **não** deve ser exigido se o unificado
  for o escolhido (o dedicado é o outro caminho; os dois não coexistem
  com o mesmo `jobname`).
- O modo deve ser lido a cada ciclo (o unificado já faz isso via resposta
  da fila; o dedicado faz via `/device/event-mode`).
- A guarda offline deve continuar separada (sem rede) — ela não é parte do
  executor em nenhum dos candidatos.

---

## 8. O que precisa permanecer específico de Eventos

1. **Diário persistente** (`fw80-journal-*` / `fw80-hml-journal-*`) com fases
   `prepared → applied → confirmed → revoking → revoked` e tombstone.
2. **Permit de curta duração** (`permitEventGrant`, nonce, ≤ 4 s) antes do
   login — não existe no Pago.
3. **Prova de vínculo** `present()`: lease DHCP `bound` + host único
   (MAC/IP) antes de conceder.
4. **Recuperação por claim anterior** (`recoverEventJob`) e órfãos
   (`reconcileEventOrphan`) — o Pago não tem equivalente.
5. **Guarda offline** (`flashwifi-event-guard.rsc` / `fw80-eventos-hml-guard`)
   com heartbeat e quarentena.
6. **IP fixo de bancada** `10.88.80.20–99` e perfil `fw80-evento-final`.
7. **Fluxo de vínculo único** (`prepareSingle`, `fw80-vinculo`) — exclusivo do
   portal de Eventos.
8. **Tokens dedicados** de fila e recuperação, distintos dos comerciais.

---

## 9. Avaliação de CPU, memória, concorrência e risco na RB750r2

**Hardware (referência histórica, não reamostrada nesta auditoria):**
RB750r2 — MIPSBE 850 MHz, 1 núcleo, 64 MB RAM, 16 MB flash. Última leitura
registrada: 26,1 MiB RAM e 3,66 MiB flash livres.

| Aspecto | Avaliação |
|---|---|
| CPU | Ciclo ocioso ≈ 100 ms (Pago) + 100 ms (lookup) + 100 ms (binding) em simulação; com timeout de 5 s, um ciclo pode ocupar **2 intervalos** de 5 s e pular ticks. Simulações (`latencia-eventos.sim.mjs`, `orcamento-eventos.sim.mjs`) mostram até 10.250 ms em cenário de ACK duplo perdido. **Não medido em carga real.** |
| Memória | Script unificado ≈ 30.373 bytes (próximo do limite nominal de 30 mil caracteres do editor de scripts); lote dedicado ≈ 76.741 bytes no total. Sem medição de RAM por ciclo. |
| Concorrência | `:jobname` + contagem de jobs por nome; executor e guarda compartilham globais (`flashWifiEventPending`, `flashWifiEventGuardAccount`). Sem remoção explícita de entradas de `flashWifiEventPending` no corpo — crescimento não comprovado. |
| Limite de diário | Teto de 512 registros `fw80-(journal|deny)-` bloqueia novas concessões, preserva revogações. |
| Risco de sobreposição | Ciclos sequenciais podem exceder o intervalo de 5 s; a guarda (2 s) pode disputar a mesma conta — mitigado por `flashWifiEventPending` e `flashWifiEventGuardAccount`. |
| Risco de rede | TLS + `duration=3s`/`idle-timeout=5s`; falha de modo interrompe só a parte remota. |

**Parecer:** o desenho é defensivo e o custo ocioso é baixo, mas **nenhum
número de CPU/RAM foi medido com carga real** — apenas simulações virtuais.

---

## 10. Evidências e limitações

**Evidências (código e testes locais):**

- `flashwifi-edge.test.mjs`: 37 testes textuais — corpo Pago preservado,
  helpers compartilhados, diário antes do login, ACK com cabeçalho recebido.
- `eventos-hml.test.mjs`: 3 testes — 5 endpoints, escopo RB750r2/VLAN 80,
  hashes e equilíbrio de delimitadores.
- `fila.test.mjs`: 26 testes — lease, permit, recuperação, órfãos, expiração.
- `event-journal-model.test.mjs`: modelo de reboot/queda em cada fronteira.
- `worker.test.mjs`: 69 testes do coordenador.
- `hotspot-agent.test.py`: 2 testes do agente Python.

**Limitações:**

- Nenhum teste executa RouterOS real. Os testes verificam **texto, ordem e
  presença de trechos**, não sintaxe 7.21.4 nem comportamento de menus.
- `*.dry-run.rsc` é um invólucro inerte (`:if (false)`) — parser-only, sem
  execução. Não foi importado na RB nesta auditoria.
- `FLASH_EVENT_QUEUE_TOKEN` estava ausente da versão ativa do coordenador
  HML (checkpoint mestre) — a manutenção oficial não pode ser autenticada
  até provisionamento bilateral.
- Nenhuma medição de CPU/RAM/flash sob carga; números históricos apenas.
- `hotspot-agent.py` é alternativa host-based, não foi comparado em
  homologação física.

---

## 11. Riscos de regressão

1. **Unificar sem preservar o corpo Pago** — o teste de byte-equality do
   `paidCycle` protege isso; qualquer edição manual no template quebra a
   garantia.
2. **Trocar `FLASH_EVENT_EXECUTOR` sem trocar o script** — dedicado exige
   `fw80-eventos-hml`; unificado exige `flashwifi-edge`. Misturar os dois
   gera 404/409 silenciosos.
3. **ACK sem `strict`** — sem `FLASH_EVENT_RECOVERY_TOKEN`, o ACK de
   Eventos não exige `permit`; concessão pode ser confirmada sem janela.
4. **Permit expirado entre decisão e login** — janela de 4 s; se o login
   atrasar, a concessão é descartada (comportamento correto, mas sensível).
5. **Diário cheio (512)** — novas concessões bloqueadas; só revogações e
   contas existentes avançam.
6. **Modo `drain-*` incompleto** — transição bloqueada por `paid_ack_pending`
   ou `manual_access_open`; se o ACK comercial atrasar, o modo trava.
7. **Guarda desatualizada** — se o heartbeat parar, `guardReady` falha e
   grants são recusados (fail-closed).
8. **Token de fila ausente** — `authorizedEventDevice` retorna `false` para
   todos os polls; fila de Eventos fica vazia sem erro visível no portal.

---

## 12. Arquitetura recomendada (menor necessária)

```
Portal Pago ──► worker.js (coordenador) ──► D1 flashwifi-db-preview
Portal Eventos ─► worker.js ──► EVENTS_EDGE (EventEdge) ──► D1 Eventos HML
RB750r2 ──► UM executor unificado (flashwifi-edge, buildEdgeHml)
            ├─ paidCycle  → /device/queue, /device/ack (token comercial)
            └─ guestCycle → /device/*?source=event (tokens dedicados)
RB750r2 ──► guarda offline separada (sem rede)
RB750r2 ──► flashwifi-manual + flashwifi-telemetry (scripts independentes)
```

- **Um executor** (unificado) em vez de dois scripts de concessão.
- **Dois D1s mantidos** — `device_queue` e `event_cloud_sessions` têm
  semânticas diferentes; fundi-los é risco sem ganho.
- **Guarda separada** (offline) — não fundir com o executor.
- **Manual e telemetria** permanecem scripts independentes.
- **Não** usar `hotspot-agent.py` em produção: é alternativa de bancada,
  não nativa.

---

## 13. Divergências entre documentação e código atual

1. **`wrangler.homologacao.toml` é histórico** — declara
   `EVENT_DEVICE_ID=rb-eventos-hml-simulado` e `EVENT_SHARED_EDGE=false`;
   o perfil ativo (`previews-isolados/wrangler.hml.toml`) usa
   `FLASH_EVENT_EXECUTOR=dedicated` e `FLASH_DEVICE_ID_SOURCE=routerboard`.
2. **Contagem de testes** — checkpoints citam 267/268/269 testes Node;
   `package.json` lista 13 arquivos de teste; `worker.test.mjs` tem 69
   testes. Os números variam por rodada e não são um invariante.
3. **Rollback "reprovado"** — `RELATORIO_AUDITORIA_ETAPA2_EXECUTOR_HML.md`
   reprovou o rollback antigo; `eventos-hml.mjs` corrigiu (desabilita
   executor, aguarda jobs, preserva guarda), mas a versão corrigida ainda
   **não foi validada por parser**.
4. **`FLASH_EVENT_QUEUE_TOKEN` ausente** — o código exige o token
   (`authorizedEventDevice`); o checkpoint mestre registra sua ausência na
   versão ativa do coordenador HML.
5. **Dois despachos de Eventos** — docs recentes falam em rotas dedicadas
   `?source=event`; o código legado ainda mantém `/device/events/*` via
   `sharedEdge`, ativo só com `EVENT_SHARED_EDGE=true`.
6. **Intervalos 5 s / 2 s** — citados nos planos, mas **não estão no código
   RSC**; são configuração de scheduler, não verificada na RB.
7. **`hotspot-agent.py` vs template nativo** — docs tratam o agente Python
   como executor Pago; o código atual tem o template nativo como caminho
   principal e o Python como alternativa host-based.
8. **"Executor HML atual reprovado"** — o checkpoint mestre diz que o
   executor segue reprovado para importação; `eventos-hml.test.mjs` passa
   3/3 — mas só textualmente, sem parser RouterOS.

---

## 14. Próxima etapa sugerida

1. **Parser-only** dos três artefatos `*.dry-run.rsc` na RB750r2 (7.21.4),
   sem instalação e sem scheduler.
2. **Provisionar `FLASH_EVENT_QUEUE_TOKEN`** bilateralmente (coordenador HML
   + executor), sem expor valores.
3. **Uma chamada de manutenção** `POST /device/queue?source=event&maintenance=1`
   e confirmar a sessão histórica como `closed`.
4. **Homologação física** Android/iPhone: cadastro → autorização → navegação
   temporária → revogação, com WAN bloqueada.
5. Só então decidir: unificado (`flashwifi-edge`) como padrão, mantendo o
   dedicado como contingência.

---

## 15. Declaração final

**Nenhuma implementação ou alteração operacional foi realizada.** Esta
auditoria foi exclusivamente de leitura. Nenhum arquivo de implementação,
banco, secret, Production, MikroTik, firewall ou WAN foi alterado. A única
gravação persistente é este relatório.

**Não se presumiu que testes textuais comprovem funcionamento no
RouterOS.** Parser real, instalação e homologação física permanecem
pendentes.
