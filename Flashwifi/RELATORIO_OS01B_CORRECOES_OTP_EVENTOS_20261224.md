# FlashWiFi — OS-01B · Correções Complementares do OTP Eventos

Data: 2026-12-24 · Orquestrador: ChatGPT · Dono da obra: Proprietário · Especialista: Claude Code

## 1. Escopo executado

Correções de continuidade, mensagens/estados e fiscalização preventiva do OTP
recuperado na OS-01. Somente código local de Modo Evento. Nenhum módulo foi
reconstruído, nenhuma integração alterada, nenhum número internacional
implementado, nenhum fluxo do Pago alterado.

## 2. Diagnóstico

### A. Continuidade da autenticação
- `lastForm` existia apenas na memória do JavaScript. Recarregar a página
  durante a autenticação perdia nome/telefone/e-mail necessários para validar o
  OTP, embora a sessão (`saved.token`) persistisse em `sessionStorage`.
- Sem o formulário, o portal não conseguia reenviar o código nem validar após
  retorno do captive portal ou troca WhatsApp ↔ portal.

### B. Mensagens e estados
- O portal não exibia tentativas restantes nem validade do código.
- O envio de verificação chamava `api('request')` em vez de `api('verify')`.
- O rótulo do telefone não indicava DDD.
- Estados `sending`, `queued`, `review`, `expired`, `exhausted` não tinham
  polling de recuperação nem mensagens claras.

### C. Fiscalização preventiva
- Sessões legadas criadas sem OTP contornavam a autenticação: o retorno
  antecipado `if(existing)` e o caminho `byDevice` (por MAC) devolviam
  `waiting`/`active` sem código verificado.
- O retorno incerto do Zapzap já era tratado como `review` (sem confirmação
  de envio), preservado sem alteração.

## 3. Soluções e justificativas

### A. Continuidade
- O formulário é persistido em `sessionStorage` (`saved.form`) ao solicitar o
  código e restaurado ao carregar a página (`lastForm=saved.form||null`).
- O formulário é preenchido novamente nos estados `register`/`invalid_form`.
- Ao atingir `waiting`/`active`/`closing`/`closed`, o formulário é limpo
  (`delete saved.form`, `lastForm=null`) para não vazar dados.
- OTP, telefone e nome não ficam em armazenamento persistente além da
  sessão do navegador; a prova do aparelho (VLAN 80) continua obrigatória.
- Reenvio e verificação usam `lastForm||saved.form`, permitindo reenvio
  após expiração e recuperação da etapa de verificação após recarga.

### B. Mensagens e estados
- Rótulo alterado para **CELULAR COM DDD** (números brasileiros apenas).
- Mensagens exibem tentativas restantes e validade do código quando o
  servidor retorna `attempts`/`expiresAt`.
- Polling de 5 s nos estados de OTP (`verify`, `sending`, `review`,
  `expired`, `exhausted`, `invalid_code`, `different_registration`).
- `submit(button, body, action)` com ação explícita: verificação usa
  `api('verify')`; todos os botões são desabilitados durante requisições.
- `different_registration` agora inclui `attempts`, `expiresAt` e `requestId`.

### C. Fiscalização preventiva
- `existing` só retorna o estado da sessão se a sessão estiver `closed` ou
  houver código verificado (`event_open_codes.access_id`).
- `byDevice` (por MAC) só retorna a sessão se ela estiver `closed` ou houver
  código com `access_id` igual ao da sessão.
- Sessões legadas sem OTP caem no fluxo de OTP; nenhum caminho alternativo
  concede acesso sem código válido. Registros históricos não foram apagados.

## 4. Arquivos alterados

| Arquivo | Alteração |
|---|---|
| `event-preview/nuvem/convidados.mjs` | Gates de `existing`/`byDevice` por código verificado; `different_registration` com metadados |
| `event-preview/nuvem/convidados-portal.html` | Persistência do formulário, rótulo CELULAR COM DDD, tentativas/validade, polling, ação `verify` |
| `event-preview/nuvem/convidados.test.mjs` | 2 testes OS-01B (legado sem OTP; reenvio após expiração) |

`worker.js`, `zapzap-nuvem.mjs`, `fila.mjs`, `worker.mjs`, `shared-edge.mjs`,
`portal-nuvem.mjs` e `recuperacao-eventos.mjs` não foram tocados.

## 5. Testes executados e resultados

| Suíte | Resultado |
|---|---|
| `node --test --test-name-pattern="OS-01B" event-preview/nuvem/convidados.test.mjs` | 2/2 |
| `node --test event-preview/nuvem/convidados.test.mjs` | 72/72 |
| `npm run test:node` (13 arquivos) | 275/275 |
| `npm run test:agent` | 2/2 |
| `npm run test:profiles` (perfis + isolamento) | 2 + 9 |

Cobertura OS-01B:
- Sessão legada sem OTP não contorna a autenticação; `state` recupera a
  etapa de verificação (`register`); `request` cria o código.
- Reenvio após expiração respeita intervalo de 60 s e limite de 3 envios.
- Regressão completa da OS-01 preservada (70 → 72 testes em convidados).

Os testes são simulados (SQLite em memória, sender mock). Não comprovam
operação física no RB750r2 nem envio real pelo Zapzap. Testes de navegador
com simulação Android/iPhone não foram executados nesta OS (sem ambiente de
navegador local disponível no escopo).

## 6. Evidência de preservação do Pago

- `worker.js` não foi alterado (checkout, Pix, fila, ACK e acesso manual
  intactos).
- Nenhuma migration, secret, variável de ambiente ou configuração de
  Cloudflare foi alterada.
- Testes de modalidade, Pix e ACK do `test:node` passam sem modificação.

## 7. Riscos e pendências

- Homologação física pendente: envio real pelo Zapzap, prova VLAN 80 e
  grant no RB750r2 ainda não validados (testes simulados apenas).
- Executor principal inconclusivo (CPU 100% no dry-run, conforme
  `RELATORIO_VALIDACAO_EXECUTOR_HML_20261224.md`) — fora do escopo.
- LGPD pendente: controlador, prazo de retenção e canal de direitos.
- `EVENT_OPEN_ENABLE_ZAPZAP` continua flag de habilitação; a obrigatoriedade
  do OTP é garantida pelo fluxo, não pela flag.

## 8. Hashes dos arquivos alterados (SHA-256)

- `event-preview/nuvem/convidados.mjs`: `5a20370a20f8b8799af38a668dcf8825380e2cb2e47c12c40a986a7bed9594d5`
- `event-preview/nuvem/convidados-portal.html`: `c0fff0f4fed8ed12d80b53e4eab85130e5405eee51e6937b5fb87b7aa0bfa002`
- `event-preview/nuvem/convidados.test.mjs`: `61186243cbcad460c1078a2111f09d451cc1f9ef90bfc2ca61adece9bf68b539`

## 9. Confirmação operacional

Nenhum deploy, nenhuma alteração de banco remoto, secrets, Cloudflare,
schedulers, firewall/WAN, MikroTik ou produção foi feito. Nenhuma mensagem
real foi enviada pelo Zapzap. Nenhum executor foi instalado ou ativado.

## 10. Classificação final

- **Já pronto**: continuidade da autenticação, mensagens/estados, rótulo
  CELULAR COM DDD, sessões legadas sem contorno, testes verdes.
- **Precisa de correção**: nenhuma pendência de código identificada.
- **Precisa de construção**: homologação física (Zapzap real + RB750r2).
- **Próxima Ordem de Serviço**: aguardar autorização do ChatGPT. Não prossiga
  sem aprovação.

Caminho completo do relatório:
`C:\Users\Alecrim\Claude\Flashwifi\RELATORIO_OS01B_CORRECOES_OTP_EVENTOS_20261224.md`
