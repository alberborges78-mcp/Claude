# Relatório — OS-20 · Código errado após expirar não decrementa tentativas

Data: 2026-12-25 · Executor: Claude · Planejador: Codex (ChatGPT)

## O que foi feito

Somente testes. Adicionados ao final de `event-preview/nuvem/convidados.test.mjs`
dois testes com prefixo `OS-20`, seguindo o padrão OS-17/OS-18/OS-19:

1. **OS-20 registro** (linhas 2958–2993): aparelho 74
   (`91990000074`, `os20-expired-1@example.invalid`). Após `request` válido
   (`status:'verify'`, `attempts:5`, `sends:1`, estado `sent`), `f.tick(181)`
   expirou o código (`first.expiresAt <= f.clock()`). O `verify` com código
   errado de 6 dígitos diferente do real (`real==='999999'?'000000':'999999'`)
   devolveu HTTP 409 com corpo exatamente `{status:'expired'}` (não
   `verify`/`invalid`), mantendo `attempts:5`, estado `sent`, `sends:1`,
   `access_id` nulo/vazio, nenhuma linha em `event_cloud_sessions` nem em
   `event_open_registrations`, código do `f.inbox` inalterado, e `state`
   devolveu `status:'expired'`.
2. **OS-20 fluxo único** (linhas 2995–3034): aparelho 74
   (`10.88.80.74`, `02:00:00:00:00:74`, telefone `91990000074`). Mesmo
   cenário; o `verify` com código errado devolveu HTTP 200 com corpo
   exatamente `{status:'expired'}` (via `verifyResponse()`/`status()`, não
   409), mantendo `attempts:5`, estado `sent`, `sends:1`, `access_id`
   nulo/vazio, nenhuma linha em `event_cloud_sessions` nem em
   `event_open_guests`, código do `f.inbox` inalterado, e `state` devolveu
   `status:'expired'`.

Nenhuma divergência do comportamento esperado foi observada: não foi
necessário ajustar cenário nem corrigir código de produção.

## Diagnóstico confirmado (linhas lidas)

- `event-preview/nuvem/convidados.mjs:397-407` (`verify` do registro): após o
  `different_registration`, `before.expires_at<=now` devolve
  `json({status:'expired'},409)` **antes** de qualquer decremento de
  `attempts`.
- `event-preview/nuvem/convidados.mjs:664-700` (fluxo único): o lote só
  decrementa quando `expires_at>now` e `state IN ('sent','queued')`; com o
  código expirado, nenhuma das três escritas casa e `verifyResponse()`
  devolve `status()` = `expired`.
- O arquivo de teste terminava com os dois testes OS-19 (linhas 2882 e 2918);
  nenhum teste OS-20 existia e o número 74 ainda não era usado (sem
  `91990000074`, `10.88.80.74` nem `00:00:74`).

## Arquivos criados/modificados

- Modificado: `event-preview/nuvem/convidados.test.mjs` — apenas acréscimo
  dos dois testes OS-20 ao final (linhas 2958–3034; arquivo passou de
  2956 para 3034 linhas).
- Reescrito: `integracao/relatorio.md` (este arquivo).
- Nenhum outro arquivo criado ou modificado. Nenhum arquivo de produção
  alterado (`convidados.mjs`, `convidados-portal.html`,
  `tela-fluxo-unico.js`, `worker.js`, `status()`, `otpStatus()`, reserva,
  contagem de tentativas, envio e `verify` intactos).

## Resultados das verificações (ordem executada)

| Comando | Resultado |
|---|---|
| `node --test --test-name-pattern='OS-20' event-preview/nuvem/convidados.test.mjs` | 2 testes, 2 pass, 0 fail |
| `node --test event-preview/nuvem/convidados.test.mjs` | 111 testes, 111 pass, 0 fail (109 anteriores + 2 novos) |
| `npm run test:node` | 314 testes, 314 pass, 0 fail |
| `npm run test:agent` | 2 testes, OK (2/2) |
| `npm run test:profiles` | 2 testes OK + 9 testes OK (2 + 9) |

## Hash

- SHA-256 de `event-preview/nuvem/convidados.test.mjs`:
  `f7ef4c93dd8010be2c26b7b266f50559190e5e429dff6ab7f1ebad8084dac495`

## Confirmações de segurança

- Sem deploy, sem push, sem reinício de serviços, sem navegador e sem
  comando interativo.
- Não tocados: `.env`, `.wrangler/`, `.safety/`, `.chrome-debug/`,
  `.deploy-*/`, arquivos de backup (`.bak-*`, `*.before-*`),
  `integracao/ordem.md` e `integracao/status.txt` (permanece
  `EM_ANDAMENTO`).
- Nenhum arquivo apagado. Nenhum arquivo criado fora da raiz do projeto.

## Problemas encontrados

Nenhum.
