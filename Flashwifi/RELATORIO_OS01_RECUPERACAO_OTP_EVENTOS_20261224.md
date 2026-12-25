# FlashWiFi — OS-01 · Recuperação do OTP WhatsApp no Modo Evento

Data: 2026-12-24 · Orquestrador: ChatGPT · Dono da obra: Proprietário · Especialista: Claude Code

## 1. Escopo executado

Somente a recuperação do OTP no cadastro atual de Eventos. Nenhum produto, portal ou cadastro novo foi criado. O fluxo sem OTP foi substituído por um fluxo em duas etapas no mesmo `registration()` de `event-preview/nuvem/convidados.mjs`, reutilizando `event_open_codes`, `sendPilotCode` (Zapzap) e as proteções já existentes. Nenhuma tabela nova foi criada.

## 2. Arquivos examinados

- `event-preview/nuvem/convidados.mjs` (inteiro)
- `event-preview/nuvem/convidados-portal.html`
- `event-preview/nuvem/zapzap-nuvem.mjs`
- `event-preview/nuvem/portal-nuvem.mjs`
- `event-preview/nuvem/recuperacao-eventos.mjs`
- `event-preview/nuvem/fila.mjs`
- `event-preview/nuvem/worker.mjs`
- `event-preview/nuvem/shared-edge.mjs`
- `guest-verify-protocol.mjs`
- `event-preview/nuvem/convidados.sql`, `convidados-sem-otp.sql`, `convidados-unicidade-003.sql`, `convidados-telefone-e164-004.sql`
- `event-preview/nuvem/convidados.test.mjs`
- `RELATORIO_COMPATIBILIZACAO_FINAL_PAGO_EVENTOS_20261224.md`
- `RELATORIO_AUDITORIA_COMPARATIVA_PAGO_EVENTOS_20261224.md`
- `EVOLUCAO_E_PLANO_FECHAMENTO_EVENTOS_2026-12-24.md`
- `CHECKPOINT_MESTRE_FLASHWIFI_EVENTOS_2026-12-24.md`

## 3. Arquivos alterados

| Arquivo | Alteração |
|---|---|
| `event-preview/nuvem/convidados.mjs` | OTP integrado ao `registration()`; telefone restrito ao Brasil |
| `event-preview/nuvem/convidados-portal.html` | Segunda etapa com campo de código, reenvio e estados |
| `event-preview/nuvem/convidados.test.mjs` | Testes adaptados ao fluxo em duas etapas + 2 testes OTP dedicados |

Nenhum outro arquivo foi alterado. `worker.js`, `zapzap-nuvem.mjs`, `fila.mjs`, `worker.mjs`, `shared-edge.mjs`, `portal-nuvem.mjs` e `recuperacao-eventos.mjs` não foram tocados.

## 4. Descrição das alterações

### 4.1 `convidados.mjs`

- **Telefone brasileiro apenas**: `normalizeRegistrationPhone` agora aceita somente `^55[1-9]\d9\d{8}$` (11 dígitos locais viram `+55…`). Removida a aceitação genérica de 8–15 dígitos e de códigos de país internacionais. `zapzap-nuvem.mjs` não foi alterado.
- **`request` reserva o código**: valida prova (VLAN 80, 300 s), formulário e unicidade (telefone, e-mail, MAC, IP, `event_open_codes` de outro aparelho), insere/atualiza `event_open_codes` com `state='sending'`, `attempts=5`, `sends=1`, `expires_at=MIN(event.ends_at, now+180)`, digest HMAC `['otp', requestId, sid, código]` e `form_tag` HMAC ligando `sid`, telefone, nome, e-mail e versão de termos. O `ON CONFLICT` respeita `sends<3`, intervalo mínimo de 60 s e estados `invalid`/`exhausted`/`review`/expirado.
- **Envio via Zapzap**: chama o `sender` existente (`sendPilotCode`). Resultado `sent`/`queued`/`review` gravado no código; retorno incerto vira `review` (digest zerado). Sem configuração do Zapzap, `sendPilotCode` retorna `review` e nenhum acesso é criado.
- **`verify` concede o acesso**: exige código de 6 dígitos, prova válida, IP/MAC, `phone_tag` e `form_tag` idênticos aos do `request`. Em lote atômico: marca o código `used`, insere a sessão `pending` e o registro (telefone cifrado AES-GCM, máscara, tags HMAC) com as mesmas travas de unicidade e janela do evento. Código errado decrementa `attempts` e esgota em 5 tentativas. Código expirado, reutilizado, de outro aparelho ou com telefone alterado após o envio é recusado.
- **`state` reflete o OTP**: retorna `verify` (com `expiresAt`, `attempts`, `requestId`), `sending`, `review`, `expired`, `exhausted`, `rebind`, `register` ou o estado da sessão já criada.
- Sem código válido, nenhum caminho cria `event_cloud_sessions`/`event_open_registrations`.

### 4.2 `convidados-portal.html`

- Segunda etapa: formulário de código (`inputmode="numeric"`, `autocomplete="one-time-code"`, 6 dígitos) e botão de reenvio, exibidos apenas nos estados de OTP.
- Mensagens para `verify`, `sending`, `review`, `expired`, `exhausted`, `invalid_code` e `different_registration`.
- O formulário original (nome, telefone, e-mail, termos) foi preservado; o telefone agora é descrito como brasileiro.

## 5. Fluxo anterior × novo fluxo

**Anterior (sem OTP):** portal → prova do aparelho (VLAN 80) → `request` com nome/telefone/e-mail/termos → sessão `pending` + registro criados imediatamente → fila → executor concede acesso.

**Novo (OS-01):** portal → prova do aparelho (VLAN 80) → `request` com nome/telefone brasileiro/e-mail/termos → código de 6 dígitos reservado e enviado pelo Zapzap → `verify` com o código recebido → somente após a validação, sessão `pending` + registro são criados → fila → executor concede acesso. Sem código válido, não há grant.

## 6. Testes executados e resultados

| Suíte | Resultado |
|---|---|
| `node --test event-preview/nuvem/convidados.test.mjs` | 70/70 (68 anteriores + 2 novos OTP) |
| `npm run test:node` (13 arquivos) | 273/273 |
| `npm run test:agent` | 2/2 |
| `npm run test:profiles` (perfis + isolamento) | 2 + 9 |

Cobertura dos 15 critérios obrigatórios:

1. Sem OTP, nenhum grant — teste OTP dedicado (`event_cloud_sessions` = 0 após `request`).
2. Código correto permite continuar — teste OTP dedicado e `cadastro coordenado`.
3. Código incorreto recusado — teste OTP dedicado (tentativas 5 → 4).
4. Código expirado recusado — teste OTP dedicado (`tick(181)` → 409).
5. Código reutilizado recusado — teste OTP dedicado (segunda verificação não duplica sessão).
6. Telefone alterado após envio recusado — `form_tag`/`phone_tag` divergentes → `different_registration` (403).
7. MAC/IP divergentes recusados — prova e `before.ip`/`before.mac` conferidos.
8. Limite de tentativas — `attempts` decrementa; `exhausted` em 5.
9. Limite de reenvios — `sends<3` e intervalo de 60 s no `ON CONFLICT`.
10. Zapzap indisponível sem acesso — `review` sem grant; teste OTP dedicado.
11. Dois convidados simultâneos isolados — `cadastros simultâneos` (phone e email).
12. Uma validação, um grant — teste OTP dedicado (contagem = 1).
13. Encerramento do evento revoga sessões — `cadastro coordenado` (claim/ack de revoke).
14. Cadastro, telefone cifrado e CSV funcionam — `cadastro coordenado`, `unicidade`, `migração`.
15. Regressão Pago — `Pago para Eventos preserva venda…`, `Eventos para Pago mantém ativo…`, `queda de Eventos não consome venda…`, `modalidade única…` e demais testes de `worker.test.mjs`.

Os testes são simulados (SQLite em memória, sender mock). Não comprovam operação física no RB750r2 nem envio real pelo Zapzap.

## 7. Evidência de preservação do Pago

- `worker.js` não foi alterado (fluxos de checkout, Pix, fila, ACK e acesso manual intactos).
- Nenhuma migration, secret, variável de ambiente ou configuração de Cloudflare foi alterada.
- Os testes de modalidade, Pix e ACK do `test:node` passam sem modificação.

## 8. Riscos e pendências

- **Homologação física pendente**: envio real pelo Zapzap, prova VLAN 80 e grant no RB750r2 ainda não validados nesta OS (testes simulados apenas).
- **Executor principal inconclusivo** (CPU 100% no dry-run, conforme `RELATORIO_VALIDACAO_EXECUTOR_HML_20261224.md`) — fora do escopo da OS-01.
- **LGPD pendente**: controlador, prazo de retenção e canal de direitos ainda não confirmados (já registrado anteriormente).
- **Reenvio**: o portal reenvia pelo mesmo `request`; o intervalo de 60 s e o limite de 3 envios são impostos pelo banco, não pela interface.
- `EVENT_OPEN_ENABLE_ZAPZAP` continua sendo flag de habilitação do cadastro; a obrigatoriedade do OTP é garantida pelo fluxo, não pela flag.

## 9. Hashes dos arquivos alterados (SHA-256)

- `event-preview/nuvem/convidados.mjs`: `9d7394be3d69afc9841405fc54411c53a89a3ed8b2b6b5747733e9258b4ba422`
- `event-preview/nuvem/convidados-portal.html`: `bfb6a2287fdcb0dd26f9ddc4b8cd2fcbce5d42be1f207601233136518c57fdc3`
- `event-preview/nuvem/convidados.test.mjs`: `b265ca29b19b42cbeda9c15092da20b46d35ff88020dfe7328f106405b52ae05`

## 10. Confirmação operacional

Nenhum deploy, nenhuma alteração de banco remoto, secrets, Cloudflare, schedulers, firewall/WAN, MikroTik ou produção foi feito. Nenhuma mensagem real foi enviada pelo Zapzap. Nenhum executor foi instalado ou ativado.

## 11. Classificação final

- **Já pronto**: OTP integrado ao cadastro atual, Zapzap com contrato preservado, apenas números brasileiros, sem grant sem OTP, proteções anteriores mantidas, testes automatizados verdes.
- **Precisa de correção**: nenhuma pendência de código identificada nesta OS.
- **Precisa de construção**: homologação física (Zapzap real + RB750r2) e decisão sobre o executor principal.
- **Próxima Ordem de Serviço**: aguardar autorização do ChatGPT. Não prossiga sem aprovação.

Caminho completo do relatório: `C:\Users\Alecrim\Claude\Flashwifi\RELATORIO_OS01_RECUPERACAO_OTP_EVENTOS_20261224.md`
