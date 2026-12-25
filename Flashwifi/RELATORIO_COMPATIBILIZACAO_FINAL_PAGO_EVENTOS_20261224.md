# RELATÓRIO FINAL — COMPATIBILIZAÇÃO ARQUITETURAL PAGO × EVENTOS

**Projeto:** FlashWiFi  
**Data:** 24/12/2026  
**Papel:** Especialista técnico (auditoria)  
**Orquestrador:** ChatGPT · **Dono da obra:** proprietário  
**Modo:** SOMENTE LEITURA — **NÃO PROGRAMAR NESTA ETAPA**

> **Declaração expressa:** nenhuma implementação ou alteração operacional foi
> realizada nesta missão. Não foram editados ou criados arquivos de
> implementação, não houve alteração de banco, SQL remoto, secrets, Cloudflare,
> deploy, comandos no MikroTik, instalação/ativação de scripts, schedulers,
> firewall ou WAN, nem envio de mensagens reais pelo Zapzap. A única gravação
> persistente é este relatório. Testes textuais, de modelo e de simulação
> **não** comprovam funcionamento no RouterOS.

---

## 1. Estado atual consolidado

O FlashWiFi já possui **dois motores completos e independentes**, ligados por um
coordenador comum, e **não** é um projeto novo:

| Camada | Pago | Eventos |
|---|---|---|
| Coordenador | `worker.js` (1.632 linhas) + `worker-hml.mjs` | `worker.js` via service bindings `EVENTS_ADMIN` / `EVENTS_EDGE` / `EVENTS_GUEST` → `flashwifi-eventos-hml-1214` |
| Banco | D1 `flashwifi-db-preview` (HML) / `flashwifi-db` (Production) | D1 `flashwifi-eventos-hml-1214` (`EVENT_DB`) + R2 `flashwifi-eventos-media-hml` |
| Controle de modo | `flash_mode` (id=1): `paid` / `event` / `drain-paid` / `drain-event` | `modalidade-hml.mjs`: `usesModeControl`, `currentMode`, `admitted`, `modeAdmin` |
| Fila / concessão | `device_queue` (pending → claimed → completed/failed), `recordAck()` | `event_cloud_sessions` (pending → granting → active → revoking → closed), `fila.mjs` |
| Executor RouterOS | `routeros/flashwifi-edge.template.rsc` (nativo) ou `hotspot-agent.py` (host) | `event-preview/nuvem/executor-bancada.rsc` (motor) → candidatos unificado (`edge-eventos-hml.mjs`) e dedicado (`eventos-hml.mjs`) |
| Portal | Portal Pago (Pix BB / Mercado Pago) | Portal de convidados (`convidados.mjs`) + fluxo único OTP (`single()`) + cadastro sem OTP (`registration()`) |
| Identidade do aparelho | `FLASH_DEVICE_TOKEN` (Bearer) | `FLASH_EVENT_QUEUE_TOKEN` / `FLASH_EVENT_RECOVERY_TOKEN` (distintos) + `EVENT_DEVICE_ID` = serial RB750r2 |

**Estado operacional HML (evidência documental + código):**

- Coordenador HML `flashwifi-api-homologacao` versão `7a9b0d99-a410-49b0-a679-072716bada6f` a 100%; modo `event`, revisão 2, `busy=0` (Codex retomada §1).
- Worker Eventos HML `flashwifi-eventos-hml-1214` versão `395f7dfc-c4bc-433a-a796-5674332370bc` a 100%.
- RB750r2 (serial `rb750r2-67D207CBAD75`), RouterOS 7.21.4 long-term, mipsbe, 64 MB RAM, 16 MB flash; VLAN 80 `10.88.80.1/24`, `hotspot-bancada`, `dhcp-bancada`, perfil `fw80-evento-final`.
- Sessão histórica `1d513aa0-1d94-4346-bc08-063c6344aa33` (evento `31a89529-…`) **encerrada** pelo fluxo oficial (`updateEvent` + trigger `event_open_close_admissions`); evento `ended`, sessão `closed` (CHECKPOINT_COMPLETO §332–340).
- Evento temporário `cd0fcccd-ce8e-4f96-9bc2-d7d02c1718c9` (15:10–16:10 Belém) confirmado `active`, mas **sem cadastro real** (`event_open_registrations=0`).
- Executor dedicado: guarda e rollback **parser-aceitos** via REST; executor principal **inconclusivo** (CPU 100%, limite REST 60 s) — `RELATORIO_VALIDACAO_EXECUTOR_HML_20261224.md`.
- `FLASH_EVENT_QUEUE_TOKEN` **ausente** da versão ativa do coordenador HML (Codex retomada §14) — bloqueio para manutenção oficial da fila.
- Ponte HTTPS de vínculo (`vinculo-bancada.mjs`) em `10.88.10.199:443`, PID 24036, TLS válido até 14/03/2027; dependência do PC Arte ainda não eliminada.
- WAN de Eventos **bloqueada**. Production e Modo Pago **intactos**.

## 2. Funcionalidades existentes e evidências

### 2.1 Pago — PRONTO (com prova física parcial)

| Funcionalidade | Evidência | Tipo de prova |
|---|---|---|
| Checkout Pix (BB + Mercado Pago) | `worker.js`: `openCheckout`, `createOrResumePayment`, `bbAccessToken`, `mpRequest`, `processOrderWebhook` | Local (Node) + HML |
| Fila de dispositivo + ACK | `worker.js`: `/device/queue` (claim com `paidGuard` por revisão), `recordAck()` (batch: `device_queue` → completed/failed, `access_grants`, `orders` → `access_active`) | Local + HML |
| Executor nativo | `routeros/flashwifi-edge.template.rsc`: varredura de expiração, `GET /device/queue`, validação MAC/UUID/duração, `/ip/hotspot/user/add` com `limit-uptime`, `POST /device/ack` | Textual (37 testes) + simulação de latência |
| Agente host alternativo | `hotspot-agent.py`: loop 5 s, `check_router()` (trial 2 min / reset 10 min), `provision` via REST, `worker_ack` | Local (2 testes) |
| Acesso manual | `routeros/flashwifi-manual.template.rsc`, `/device/manual-queue`, `/device/manual-ack` | Local |
| Telemetria | `routeros/flashwifi-telemetry.template.rsc`, `ingestTelemetry` em `dashboard.mjs` | Local |
| Cron de reconciliação | `scheduled`: `resumeConfirmedPayments`, `reconcilePendingPayments`, `reconcileGuestVerifications` (`* * * * *`) | Local + HML |

### 2.2 Eventos — PARCIAL (núcleo pronto, homologação física pendente)

| Funcionalidade | Evidência | Tipo de prova |
|---|---|---|
| Cadastro de evento / contrato / recibo | `event-preview/nuvem/admin-eventos.mjs`: `/admin/events/cadastro/` (GET template, POST dados com UUID, `INSERT … ON CONFLICT DO NOTHING`), PDF | Local + HML (HTTP 200) |
| Carrossel de mídia (R2) | `media-api.mjs`, `portal-assets.mjs`, `event_portal_assets`; 3 imagens 960×320, intervalo 2 s | HML remoto (HTTP 200) + emulação |
| Fila de concessão | `fila.mjs`: `createEvent`, `updateEvent`, `enqueueVerified` (IP `10.88.80.20–99`), `claimEventJob` (lease 30 s), `permitEventGrant` (nonce, validade ≤ 4 s), `acknowledgeEventJob` (checa permit estrito), `expireJobs` | Local (suíte fila) |
| Executor (motor) | `executor-bancada.rsc` (489 linhas): journal em `/ip/firewall/address-list` (`fw80-journal-*`, `fw80-deny-*`), fases prepared/applied/confirmed/revoking/revoked, `present()` (DHCP bound + host), `permitGrant`, `cutJournal`, guarda offline com heartbeat | Textual + modelo JS |
| Guarda offline | `routeros/flashwifi-event-guard.rsc`: NTP sincronizado, contas `event80-` em `hotspot-bancada`, publica `flashWifiEventGuardTick` / `flashWifiEventGuardHealthy` | Parser REST aceito (guarda) |
| Portal de convidados | `convidados.mjs`: `registration()` (sem OTP), `single()` (OTP), `admin()` (lista, CSV, publish/pause/resume/end) | Local (117/117) + HML (GET 200) |
| Vínculo de aparelho | `vinculo-bancada.mjs` (ponte HTTPS, DHCP + Hotspot via REST), `fluxo-unico.mjs` (`browserBinding`, `singleDevice`), `vinculo-nativo.mjs` (prova nativa `vn80-`) | Local + HML parcial |
| Recuperação de verificação | `recuperacao-eventos.mjs` (`privateGuestFetch`), `guest-verify-protocol.mjs` | Local |
| Controle de modo | `modalidade-hml.mjs` + `event-mode-page.mjs` (botão EVENTO) | Local + HML |

### 2.3 Testes (distinção obrigatória)

- **Simulados / modelo:** `routeros/event-journal-model.mjs`, `routeros/orcamento-eventos.sim.mjs`, `routeros/latencia-eventos.sim.mjs` (tick 5 s, deadline 4,5 s, reserva local 150 ms; cenários normal, pagoLento, indisponível, ackPerdido, perdaDupla, parcial, variavel, convidados, saturacao, sobrecarga, pagoAcima).
- **Locais (Node):** 269 testes (`npm test`) + 2 agente + 2 perfis + 9 isolamento (Codex retomada §10); 117/117 `convidados.test.mjs`; 45/45 + 26/26 auditoria executor; 37 `flashwifi-edge.test.mjs`; 3 `eventos-hml.test.mjs`.
- **Remotos HML:** HTTP 200 portal/mídia, D1 backups com `integrity_check=ok`, dry-run guarda/rollback REST `ret=true`.
- **Físicos:** **pendentes** — Android/iPhone reais, ACK do RB, revogação, CSV com dado real. Nenhum cadastro real foi inserido no D1 remoto.

## 3. Divergências documentação × código

| # | Documentação afirma | Código atual | Classificação |
|---|---|---|---|
| D1 | "Autenticação WhatsApp obrigatória" (decisão do Dono) | `wrangler.eventos.toml`: `EVENT_SINGLE_ENABLE_ZAPZAP=false`, `EVENT_OPEN_ENABLE_ZAPZAP=false`, `EVENT_OPEN_ENABLE_REGISTRATION=true` → `single()` retorna `bound_no_send`; `registration()` **não chama Zapzap** | **DIVERGENTE** |
| D2 | Cadastro sem OTP é a simplificação de Eventos | `RELATORIO_IMPLEMENTACAO_CADASTRO_EVENTOS_SEM_OTP.md` e `convidados.mjs` confirmam; mas o fluxo OTP (`single()`) permanece no código e é o único com prova de posse | **DIVERGENTE** (decisão do Dono prevalece: OTP obrigatório) |
| D3 | `FLASH_EVENT_QUEUE_TOKEN` provisionado | Ausente na versão ativa do coordenador HML (Codex §14); `authorizedEventDevice` exige as duas credenciais distintas | **PENDENTE** |
| D4 | Executor dedicado "instalado" | Nenhum scheduler de Eventos apareceu no inventário; guarda/rollback parser-aceitos, executor principal inconclusivo | **PARCIAL** |
| D5 | `EVENT_SINGLE_ENABLE=true` (topo do manifesto) | `[previews.vars]` tem `EVENT_SINGLE_ENABLE=false` — preview base desligado | **DIVERGENTE** (menor) |
| D6 | Telefone cifrado | `phone_ciphertext` AES-GCM só para **novos** cadastros; e-mail em **texto claro** (`email`); legados exportam máscara | **PARCIAL** |
| D7 | `START_HERE.md` / `MANDATO_OBRA.md` / `ESTADO_EXECUCAO.md` na raiz | Não existem na raiz de Flashwifi; só templates em `../CONSTITUICAO_DEV/templates/`; Constituição v0.3 é **candidata** | **DIVERGENTE** |
| D8 | "Cadastro físico confirmado" (CHECKPOINT_COMPLETO §344) | `event_open_registrations=0` no evento temporário; cadastro real pendente de celular na VLAN 80 | **PARCIAL** |
| D9 | `EVENT_OPEN_ENABLE_ZAPZAP` | Flag existe no manifesto, mas **não é lida** por nenhum módulo (só `EVENT_SINGLE_ENABLE_ZAPZAP` e `EVENT_OPEN_ENABLE_REGISTRATION`) | **DIVERGENTE** (flag morta) |
| D10 | Executor unificado como alternativa | `buildEdgeHml()` existe e compila, mas `FLASH_EVENT_EXECUTOR=dedicated` no HML; unificado nunca parser-testado | **PENDENTE** |

## 4. Auditoria completa da autenticação WhatsApp

### 4.1 Três fluxos coexistem no código

**A. Piloto legado — `portal-nuvem.mjs` (`eventPortal`)**

- Tabela `event_cloud_guest_codes`; convidados fixos (`EVENT_PILOT_GUESTS`, máx. 2), identificados por hash SHA-256 do número, IP e MAC fixos.
- `/request`: gera código 6 dígitos (`code()` em `portal-nuvem.mjs`), digest HMAC `[id, sid, value]`, `expires_at = MIN(ends_at, now+180)`, `ON CONFLICT DO NOTHING` (uma tentativa por convidado/sessão).
- `/verify`: exige `received=true`, código 6 dígitos, digest igual, estado `sent`/`queued`, evento ativo; cria `event_cloud_sessions` `pending` com `expires_at = MIN(ends_at, now+240)`; decrementa `attempts` (5 → `exhausted`).
- Estado `sending` → `sent`/`queued`/`review` conforme retorno de `sendPilotCode`.

**B. Fluxo único — `convidados.mjs` `single()` (o fluxo OTP atual)**

- Rota `/fluxo-evento/<evento>/{session,state,request,verify}` via `worker.js` → `EVENTS_GUEST` → `privateGuestFetch` → `singleBrowser` → `guests.single`.
- `session`: exige `singleEnabled()` (HMAC forte, origem, `EVENT_SHARED_EDGE` ou `EVENT_DEVICE_KEY`, `EVENT_DEVICE_ID` `rb750r2-…`); cria token de sessão (validade `86700 s` = 24 h + 300 s) e `browserBinding` (IP da VLAN 80, lease DHCP + Hotspot).
- `request`: exige `send = simulated || (EVENT_SINGLE_ENABLE_ZAPZAP==='true' && zapConfigured(env))`; gera código 6 dígitos; reserva em `event_open_codes` com `attempts=5`, `sends` incrementado, `expires_at = MIN(ends_at, now+180)`, `ON CONFLICT(event,mac) DO UPDATE … WHERE sends<3 AND sent_at<=now-60` (reenvio mínimo 60 s, máx. 3 envios); `digest` HMAC `['otp', requestId, sid, challenge]`; `form_tag` HMAC `[sid, phone, name, contact, termsVersion]`; `phone_tag` HMAC `['phone', phone]`.
- `verify`: exige `body.code` 6 dígitos, `ip`/`mac` iguais aos da reserva, `form_tag` igual, `request_id` igual; batch atômico: marca `used`, insere `event_cloud_sessions` `pending` (`expires_at = ends_at`) e `event_open_guests`; decrementa `attempts` em caso de erro.
- **Proteção contra reuso:** digest zerado ao usar/errado, `state='used'`, `access_id` único, `request_id` único, `sid` + `mac` + `ip` vinculados, `form_tag` impede troca de telefone/nome após envio.

**C. Cadastro sem OTP — `convidados.mjs` `registration()` (fluxo ativo no HML)**

- Rota `/convidados/<evento>` + `/fluxo-evento/<evento>/{session,state,request}`; exige `EVENT_OPEN_ENABLE_REGISTRATION==='true'`, `EVENT_OPEN_BIND_KEY` e `EVENT_PORTAL_HMAC` fortes e distintos, `bindOrigin` = origem da ponte.
- **Não envia código nenhum.** Prova de posse do aparelho via desafio de 90 s (`challenge`) → ponte HTTPS (`vinculo-bancada.mjs`) lê IP direto da VLAN 80, consulta DHCP bound + Hotspot via REST do MikroTik, chama `/device/events/bind` com `EVENT_OPEN_BIND_KEY` → prova AES-GCM (`sealBinding`) válida 300 s.
- Cadastro atômico: insere `event_cloud_sessions` `pending` + `event_open_registrations` em um batch; `openWindow` impede sobreposição de eventos no mesmo dispositivo; unicidade por `sid`, `device_mac`, `email_tag`, `phone_tag`.
- Telefone: `normalizeRegistrationPhone` aceita E.164 (8–15 dígitos, `+` opcional) e normaliza 11 dígitos BR → `+55`; `+55` exige celular `55[1-9]\d9\d{8}`. Armazenamento: `phone_ciphertext` AES-GCM (chave derivada por evento de `EVENT_PORTAL_HMAC`), `phone_mask` (últimos 4), `phone_tag` HMAC. E-mail em texto claro.
- **Conclusão:** o fluxo ativo no HML **não autentica o número** — apenas registra o número informado. A prova é do **aparelho**, não do **telefone**.

### 4.2 Zapzap — `zapzap-nuvem.mjs` (`sendPilotCode`)

- Endpoint `https://api.zapzapapi.com/api/v1`; headers `x-api-key` / `x-api-secret`.
- Pré-checagem: `GET /instances/{id}` (timeout 8 s) exige `id`, `name` (`ZAPZAP_INSTANCE_NAME` se `FLASH_DEVICE_ID_SOURCE==='routerboard'`, senão `VENDAS-PRINCIPAL`) e `status==='CONNECTED'`; caso contrário retorna `'review'` (sem envio).
- Envio: `POST /{id}/send/text` (timeout 15 s), corpo `{number, text, digitando:false}`; texto: *"FlashWiFi · Código de acesso ao evento {code}. Válido por até 3 minutos. Não compartilhe. Teste de acesso FlashWiFi."*
- Retornos: `sent` (HTTP ok + `messageId` + status `sent|delivered|read`), `queued` (HTTP 408/5xx ou exceção — "a requisição já saiu, sem repetir o envio"), `review` (instância não confirmada, HTTP erro, `success===false` ou status `failed|error|rejected|undeliverable`).
- **Restrição crítica:** `!/^55\d{11}$/.test(number)` → `'review'`. **Somente números brasileiros de 11 dígitos.** Números E.164 internacionais **não são aceitos** por `sendPilotCode`.
- `zapConfigured(env)`: exige `ZAPZAP_INSTANCE_ID` UUID, nome de instância, `ZAPZAP_API_KEY` e `ZAPZAP_API_SECRET`.
- **Nenhuma mensagem real foi enviada** nesta missão (proibição). Evidência de envio real: apenas piloto histórico (1173, `RELATORIO_HML_CADASTRO_CONVIDADOS.md`).

### 4.3 Expiração, reenvio e associação

| Aspecto | Piloto | Fluxo único OTP | Cadastro sem OTP |
|---|---|---|---|
| Expiração do código | 180 s (`now+180`) | 180 s (`now+180`) | N/A (prova 300 s, desafio 90 s) |
| Tentativas | 5 (`attempts`) | 5 (`attempts`) | N/A |
| Reenvios | 1 por convidado/sessão (`ON CONFLICT DO NOTHING`) | Máx. 3 (`sends<3`), intervalo ≥ 60 s (`sent_at<=now-60`) | N/A |
| Telefone ↔ aparelho | IP/MAC fixos por convidado | `mac` + `ip` na reserva; `verify` exige igualdade | IP/MAC da ponte (DHCP + Hotspot) |
| Telefone ↔ sessão | `guest.hash` (SHA-256) | `phone_tag` HMAC + `form_tag` | `phone_tag` HMAC + `phone_ciphertext` |
| Reuso | digest zerado ao usar | digest zerado ao usar/errado; `state='used'` | prova de uso único (300 s) |
| Isolamento de convidados | por `guest.hash` + `sid` | por `event` + `mac` + `sid` + `request_id` | por `event` + `epoch` + `sid` + `device_mac` |
| Persistência do telefone | hash (piloto) / `contact_phone` claro se opt-in | `contact_phone` claro se `contact=true` | `phone_ciphertext` AES-GCM + máscara + HMAC; e-mail claro |

### 4.4 O que foi removido, preservado ou simplificado

- **Removido (do fluxo ativo):** envio de código WhatsApp, validação de código, `event_cloud_guest_codes` (piloto) e `event_open_codes` (fluxo único) — substituídos por prova de aparelho + formulário direto. Marketing removido do portal e do servidor (`marketing_consent=0` por padrão; colunas legadas preservadas).
- **Preservado:** motor de concessão (`fila.mjs`), journal/permit/ACK, `openWindow`, unicidade por HMAC, máscara de telefone, `sendPilotCode` e `zapConfigured` (ainda importados por `convidados.mjs` e `portal-nuvem.mjs`).
- **Simplificado:** cadastro sem OTP eliminou dependência de Zapzap na prontidão (`shared-edge.mjs` aceita `registrationConfigured` sem Zapzap); e-mail não verificado não bloqueia navegação; `issueGuestEmailToken`/`confirmGuestEmail` implementados mas **sem rota pública nem provedor** (15 min, uso único, máx. 3/hora, intervalo 60 s).

### 4.5 Recomendação — recuperar a autenticação obrigatória sem perder melhorias

1. **Não voltar ao piloto fixo.** Manter `registration()` como base (prova de aparelho + E.164 + AES-GCM + CSV).
2. **Adicionar etapa OTP obrigatória após a prova de aparelho e antes da inserção da sessão:** reutilizar `event_open_codes` + `single()` (já testados: 180 s, 5 tentativas, 3 envios, 60 s, digest, `form_tag`, `phone_tag`) — **não criar tabela nova**.
3. **Estender `sendPilotCode` para E.164:** aceitar `^\+[1-9]\d{7,14}$` (mesma normalização de `normalizeRegistrationPhone`), mantendo a checagem `CONNECTED` e os retornos `sent`/`queued`/`review`. Hoje o envio rejeita qualquer número não-BR.
4. **Manter `EVENT_SINGLE_ENABLE_ZAPZAP=true` + `zapConfigured`** como pré-condição de prontidão quando o modo for Eventos (reverter a simplificação que dispensou Zapzap).
5. **Preservar:** `phone_ciphertext`, máscara, HMAC, `openWindow`, unicidade, CSV, ausência de marketing, prova da ponte. O OTP passa a ser **portão**, não substituto da prova de aparelho.
6. **Decidir (Dono):** se o número internacional precisa de validação de operadora ou apenas posse (código). Recomendação: posse via código é suficiente e compatível com o requisito.

## 5. Matriz de reutilização Pago × Eventos

| Funcionalidade | Pago | Eventos | Estado |
|---|---|---|---|
| Coordenador `worker.js` | origem | bindings `EVENTS_*` | **PRONTO** |
| Controle de modo `flash_mode` / `admitted` / `modeAdmin` | origem | origem (compartilhado) | **PRONTO** |
| Fila `device_queue` + claim/ACK | origem | modelo espelhado em `event_cloud_sessions` | **PRONTO** (duplicação intencional, semânticas distintas) |
| `recordAck` / `access_grants` | origem | `acknowledgeEventJob` (permit estrito) | **PRONTO** |
| Executor RouterOS | `flashwifi-edge.template.rsc` | motor `executor-bancada.rsc` | **PARCIAL** (ver §8) |
| `hotspot-agent.py` | origem | não usado | **PRONTO** (alternativa host) |
| Acesso manual | origem | não usado | **PRONTO** |
| Telemetria | origem | `sendObservations` só em modo Eventos (unificado) | **PARCIAL** |
| Cron `* * * * *` | origem | `*/15` no Worker Eventos (mídia) | **PRONTO** |
| Portal / carrossel R2 | portal Pago | `media-api.mjs` + `portal-assets.mjs` | **PRONTO** (HML) |
| Autenticação de aparelho | token dispositivo | `EVENT_DEVICE_KEY` / `FLASH_EVENT_*_TOKEN` | **PRONTO** |
| Zapzap / OTP | — | `zapzap-nuvem.mjs` + `portal-nuvem.mjs` + `single()` | **PARCIAL** (desligado no HML) |
| Ponte de vínculo | — | `vinculo-bancada.mjs` (PC Arte) | **PARCIAL** (dependência física) |
| Painel admin | `dashboard.mjs` | `admin-eventos.mjs` + `convidados.mjs` `admin()` | **PRONTO** (HML) |
| CSV de convidados | — | `admin()` `export=csv` | **PRONTO** (sem dado real) |
| Guarda offline | — | `flashwifi-event-guard.rsc` | **PARCIAL** (parser ok, não instalado) |

**Exclusivo de Eventos (não duplicar):** `event_cloud_events`, `event_cloud_sessions`, `event_cloud_otp`/`event_cloud_guest_codes`, `event_open_codes`, `event_open_registrations`, `event_open_guests`, `event_cloud_grant_permits`, `event_single_bindings`, `event_native_probe`, journal `fw80-journal-*`, perfil `fw80-evento-final`, VLAN 80, `prepareSingle`/`fw80-vinculo`, `permitEventGrant` (nonce ≤ 4 s), `reconcileEventOrphan`, `eventQueueReady`.

## 6. Arquitetura recomendada

**Menor complexidade, menor risco, maior reutilização — sem reconstruir:**

1. **Um coordenador** (`worker.js` + `worker-hml.mjs`) para Pago e Eventos, com `flash_mode` exclusivo. Nenhum segundo Worker de coordenação.
2. **Um Worker de Eventos** (`flashwifi-eventos-hml-1214`) com três entrypoints privados (`EventGuest`, `EventEdge`, `EventAdministration`) — já existente.
3. **Um motor de concessão** (`executor-bancada.rsc`) como fonte única; executores RouterOS gerados por builders (`eventos-hml.mjs` dedicado; `edge-eventos-hml.mjs` unificado como candidato de evolução).
4. **Um fluxo de convidado** = prova de aparelho (ponte) **+ OTP WhatsApp obrigatório** (fluxo único) **+ cadastro** (`registration()`), em uma única tela, sem bifurcação de portal.
5. **Um botão EVENTO** no painel existente (`eventModePage` → `/admin/api/mode`), sem novas telas.
6. **RB750r2 como aplicador de rede apenas** (Hotspot/DHCP/journal), sem lógica de negócio; toda decisão de concessão/ACK na nuvem.
7. **Ponte de vínculo** como componente transitório de bancada; evolução: prova nativa (`vinculo-nativo.mjs`) ou executor com `prepareSingle`, eliminando o PC Arte.

## 7. Proposta de integração do botão EVENTO

**Já existe — não reconstruir:**

- `event-preview/nuvem/event-mode-page.mjs`: página "Modo Evento · FlashWiFi" com botão único (`Iniciar ativação do modo Eventos` / `Iniciar retorno ao modo Pago`), estados `paid`/`event`/`drain-paid`/`drain-event`, botão Cancelar em transição, Atualizar; chama `POST /admin/api/mode` com `{mode, revision}`.
- `worker.js` `admin()`: link "Modo Evento" quando `EVENTS_ADMIN` presente; `/admin/api/mode` → `modeAdmin` (auditoria `flash_mode_audit`, `busy` guard, `drain-*`, checagem de `device_queue` claimed + `manual_access` granting/revoking, readiness via `EVENTS_EDGE`).
- `modalidade-hml.mjs` `modeAdmin`: transições atômicas em batch D1; `admitted()` serializa início de operações por modo.

**Integração proposta (sem novas telas):**

1. **Botão EVENTO** = `eventModePage` (já implementado) servido por `EventAdministration` quando `FLASH_MODE_CONTROL=exclusive && EVENT_SHARED_EDGE=true`. Em Production, ligar o mesmo entrypoint — sem duplicar painel.
2. **Regra "apenas um modo ativo":** `flash_mode` id=1 + `admitted()` + `drain-*` (já implementados). Ativar Eventos desativa Pago via `drain-paid` → `event`; retorno via `drain-event` → `paid`.
3. **Cadastro/admin:** `admin-eventos.mjs` (cadastro, contrato, recibo) + `convidados.mjs` `admin()` (lista, CSV, publish/pause/resume/end) — já existentes.
4. **Portal do convidado:** `/convidados/<evento>` (prova de aparelho) → OTP WhatsApp → sessão `pending` → executor concede → ACK. Em modo Pago, `/fluxo-evento/atual` retorna `paid` e o portal Pago assume.
5. **Participantes/sessões:** painel lista `event_open_registrations` + `event_cloud_sessions` (mascarado, paginado, CSV) — já implementado.
6. **Encerramento:** `updateEvent` → `ended` + trigger fecha admissões; `expireJobs` fecha `pending` vencidos; executor revoga (`revoking` → `closed`); retorno seguro a Pago via `drain-event` (exige `eventQueueReady`).
7. **Sem rebuild:** nenhuma tela nova; apenas ligar flags/secrets e homologar o fluxo existente.

## 8. Comparação dos executores

| Critério | Unificado `flashwifi-edge` (`edge-eventos-hml.mjs`) | Dedicado `fw80-eventos-hml` (`eventos-hml.mjs`) |
|---|---|---|
| Fonte | `flashwifi-edge.template.rsc` (Pago) + `executor-bancada.rsc` (Eventos) | `executor-bancada.rsc` apenas |
| Estrutura | `paidCycle` primeiro, depois `guestCycle`; helpers compartilhados `claimNext`/`sendAck`/`provision`; modo lido da resposta da fila (`modeRead`) | Script único de Eventos + guarda + rollback separados |
| Endpoints | `/device/queue` + `/device/queue?source=event`, `/device/ack` + `?source=event` | 5 endpoints: `queue`/`ack`/`event-mode`/`recover`/`permit` (`?source=event`) |
| Credenciais | `FLASH_DEVICE_TOKEN` + `FLASH_EVENT_RECOVERY_TOKEN` | `FLASH_EVENT_QUEUE_TOKEN` + `FLASH_EVENT_RECOVERY_TOKEN` |
| Escopo | Sem checagem de modelo/VLAN (confia na fila) | Checagem RB750r2, VLAN 80, `10.88.80.1/24`, `hotspot-bancada`, `dhcp-bancada` |
| Namespaces | `event80-` / `flash-event:` / `fw80-journal-` | `evhml80-` / `flash-evhml:` / `fw80-hml-journal-` / `fw80-hml-deny-` |
| Guarda/rollback | Não incluídos (reusa guarda do motor) | `fw80-eventos-hml-guard` + `fw80-eventos-hml-rollback` |
| Testes | 37 (`flashwifi-edge.test.mjs`) + simulações de latência | 3 (`eventos-hml.test.mjs`) + modelo journal |
| Parser real | **Nunca testado** | Guarda e rollback **aceitos**; executor principal **inconclusivo** (CPU 100%, 30.458 bytes, REST 60 s) |
| Risco RB750r2 | Pago pode atrasar Eventos (sequencial) | Isolado, mas custo de compilação alto |

**Viabilidade de um único executor:** tecnicamente viável (mesmo motor, helpers compartilhados), mas **não comprovada** na RB. O unificado depende de `paidCycle` não saturar o ciclo de 5 s; o dedicado depende de reduzir o corpo de 30,4 KB. **Recomendação:** manter o dedicado como candidato HML (já parser-validado em guarda/rollback), reduzir/modularizar o corpo antes de instalar; avaliar o unificado só após prova de CPU do dedicado. Não ativar nenhum até medir CPU/RAM com carga real.

## 9. Riscos e dependências

| Risco | Impacto | Evidência |
|---|---|---|
| `FLASH_EVENT_QUEUE_TOKEN` ausente | Manutenção oficial da fila bloqueada; `authorizedEventDevice` recusa | Codex §14; `worker.js` `authorizedEventDevice` |
| OTP desligado no HML | Requisito obrigatório do Dono não atendido | `wrangler.eventos.toml` |
| `sendPilotCode` só aceita `55\d{11}` | Internacional + OTP incompatíveis | `zapzap-nuvem.mjs` |
| Executor principal satura RB (CPU 100%) | Ciclo de 5 s perdido; Pago afetado | `RELATORIO_VALIDACAO_EXECUTOR_HML_20261224.md` |
| Ponte depende do PC Arte (`10.88.10.199:443`) | Sem PC, sem prova de aparelho | `vinculo-bancada.mjs`; Codex §12 |
| LGPD pendente | Não abrir ao público | `RELATORIO_AJUSTES_TELEFONE_EXPORT_HML_20261224.md` §4 |
| E-mail em texto claro | Privacidade | `convidados.mjs` `registration()` |
| `EVENT_OPEN_ENABLE_ZAPZAP` morta | Confusão de configuração | grep: flag não lida |
| Sessão histórica reconciliada, mas janela expirou | Novo evento vigente necessário | CHECKPOINT_COMPLETO §332–340 |
| Production não tocada | Sem regressão comercial | Todos os relatórios |

## 10. Lista objetiva do que realmente falta

1. Provisionar `FLASH_EVENT_QUEUE_TOKEN` (distinto) no coordenador HML e confirmar presença (sem expor valor).
2. Ligar OTP obrigatório: `EVENT_SINGLE_ENABLE_ZAPZAP=true` + `zapConfigured` + `sendPilotCode` estendido para E.164.
3. Reduzir/modularizar executor dedicado (30,4 KB) e provar CPU/RAM na RB; parser integral do executor principal.
4. Instalar executor + guarda com schedulers desabilitados; ensaio de rollback físico.
5. Homologação física: Android + iPhone (prova de aparelho, OTP, ACK, navegação, revogação, CSV real).
6. Preencher LGPD (razão social/CNPJ, canal, retenção) e decidir criptografia de e-mail.
7. Criar nova janela de evento vigente (a de 15:10–16:10 expirou).
8. Eliminar ou documentar dependência do PC Arte (ponte) — prova nativa ou `prepareSingle`.
9. Decidir: unificado vs dedicado como executor final (após prova de CPU).
10. Publicar botão EVENTO em Production (mesmo `eventModePage`, sem nova tela).

## 11. Sequência de execução recomendada

1. **Ordem de Serviço 1 (nuvem, sem RB):** provisionar `FLASH_EVENT_QUEUE_TOKEN`; ligar `EVENT_SINGLE_ENABLE_ZAPZAP=true`; estender `sendPilotCode` para E.164; testes locais (269+).
2. **Ordem de Serviço 2 (executor):** reduzir/modularizar `fw80-eventos-hml`; parser em partes + integral na RB; medir CPU/RAM; instalar com schedulers desabilitados.
3. **Ordem de Serviço 3 (física):** celular na VLAN 80 → prova de aparelho → OTP → ACK → navegação → revogação → CSV.
4. **Ordem de Serviço 4 (fechamento):** LGPD, nova janela, botão EVENTO em Production, liberação WAN com autorização específica.

## 12. Critérios de aceitação e homologação

- [ ] `FLASH_EVENT_QUEUE_TOKEN` presente, distinto, sem exposição de valor.
- [ ] OTP obrigatório: sem código válido, nenhuma sessão `pending`/`active` é criada.
- [ ] Código expira em 180 s; máx. 5 tentativas; máx. 3 envios; intervalo ≥ 60 s.
- [ ] Número internacional (E.164) recebe código e valida; brasileiro continua válido.
- [ ] Prova de aparelho (DHCP bound + Hotspot) precede o OTP; troca de IP/MAC invalida a reserva.
- [ ] Executor: parser integral aceito; CPU < 80% em ciclo de 5 s; guarda saudável; rollback físico comprovado.
- [ ] Android e iPhone: cadastro → OTP → ACK → navegação → revogação pelo painel → corte no MikroTik.
- [ ] CSV exporta telefone decifrado, máscara na lista, sem IP/MAC/tags; e-mail conforme decisão.
- [ ] Modo Pago inalterado: checkout Pix, fila, ACK, manual, telemetria sem regressão.
- [ ] WAN liberada somente após todos os itens acima + autorização específica.

---

## Classificação final

### Já pronto (PRONTO)

- Coordenador + controle de modo (`flash_mode`, `admitted`, `modeAdmin`, `drain-*`).
- Fila Pago + `recordAck` + executor Pago + agente host + acesso manual + telemetria.
- Motor de Eventos (`fila.mjs`, `worker.mjs`, `executor-bancada.rsc`, journal/permit/ACK).
- Painel de Eventos (cadastro, contrato, recibo, carrossel R2, lista de convidados, CSV).
- Botão EVENTO (`eventModePage` → `/admin/api/mode`) — em HML.
- Ponte de vínculo (DHCP + Hotspot via REST) — em HML.

### Precisa de correção (PARCIAL / DIVERGENTE)

- **Autenticação WhatsApp obrigatória:** ligar `EVENT_SINGLE_ENABLE_ZAPZAP`, estender `sendPilotCode` para E.164, remover flag morta `EVENT_OPEN_ENABLE_ZAPZAP`.
- **Executor dedicado:** reduzir/modularizar (CPU 100%, 30,4 KB); parser integral pendente.
- **Credencial:** provisionar `FLASH_EVENT_QUEUE_TOKEN`.
- **Privacidade:** e-mail em texto claro; LGPD pendente (controlador, retenção, canal).
- **Dependência:** ponte no PC Arte; `EVENT_SINGLE_ENABLE` divergente entre topo e `[previews.vars]`.

### Precisa construir (PENDENTE / BLOQUEADO)

- Homologação física Android/iPhone (prova, OTP, ACK, revogação, CSV real).
- Nova janela de evento vigente (a anterior expirou).
- Decisão final unificado vs dedicado (após prova de CPU).
- Botão EVENTO em Production (mesma página, sem nova tela).
- Liberação WAN (bloqueada até homologação completa).

### Próxima Ordem de Serviço

**OS-01 — Autenticação WhatsApp obrigatória (nuvem, sem RB):** provisionar `FLASH_EVENT_QUEUE_TOKEN`; ligar `EVENT_SINGLE_ENABLE_ZAPZAP=true`; estender `sendPilotCode` para E.164 (manter checagem `CONNECTED`, retornos `sent`/`queued`/`review`); manter `registration()` + prova de aparelho como base; testes locais completos. **Sem deploy, sem RB, sem mensagem real** até aprovação do ChatGPT.

> **Declaração final:** nenhuma implementação ou alteração operacional foi feita nesta missão. O relatório foi entregue ao ChatGPT para fiscalização antes de qualquer programação.
