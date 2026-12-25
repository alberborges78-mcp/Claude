# Ordem de Serviço — OS-20 · Código errado após expirar não decrementa tentativas

Data: 2026-12-25 · Planejador: Codex (ChatGPT) · Executor: Claude

## Contexto (leia antes de executar)

- A OS-19 (relato em `integracao/relatorio.md`) foi executada e confirmada:
  dois testes de código **correto** após expirar (`expired`), `convidados.test.mjs`
  109/109, `npm run test:node` 312/312, `test:agent` 2/2, `test:profiles` 2 + 9.
  Nenhum código de produção mudou. A OS-19 **não** é a OS desta ordem: não a
  repita nem a altere.
- A OS-15 prova que tentativas erradas decrementam `attempts` e a quinta
  esgota (`exhausted`). A OS-18 prova que o acerto depois do esgotamento não
  concede acesso. O que **ainda não foi afirmado em nenhum teste** é o que
  acontece quando um código **errado** chega **depois** da expiração
  (`expires_at <= now`): ele deve devolver `expired` (não `verify` com
  `invalid:true`), **sem** decremento de `attempts`, sem mudança de estado,
  sem `access_id` e sem criar sessão/registro.
- Esta OS é **somente de testes**. Não se espera mudança em código de
  produção. Se um teste falhar de forma que exija mudança de produção,
  **PARE, não altere produção** e registre o diagnóstico no relatório.

## Regras de segurança (obrigatórias)

1. Edite **somente** `event-preview/nuvem/convidados.test.mjs`
   (acrescentando os dois testes ao final do arquivo, no padrão OS-17/OS-18/OS-19)
   e reescreva `integracao/relatorio.md`. Não edite `integracao/ordem.md`
   nem `integracao/status.txt`.
2. Não toque em `.env`, `.wrangler/`, `.safety/`, `.chrome-debug/`,
   `.deploy-*/` nem em arquivos de backup (`.bak-*`, `*.before-*`).
3. Não faça deploy, push, reinício de serviços, navegador nem comando
   interativo. Não apague nenhum arquivo.
4. Não altere `convidados.mjs`, `convidados-portal.html`,
   `tela-fluxo-unico.js`, `worker.js`, `status()`, `otpStatus()`, a reserva,
   a contagem de tentativas, o envio nem o `verify`.

## Passos

1. **Confirme o ponto de partida:** leia o `verify` do registro
   (linhas 397–407 de `event-preview/nuvem/convidados.mjs`: após o
   `different_registration`, o código verifica `before.expires_at<=now`
   e devolve `json({status:'expired'},409)` **antes** de qualquer
   decremento de `attempts`) e o equivalente no fluxo único
   (linhas 664–700: o lote só decrementa quando `expires_at>now` e
   `state IN ('sent','queued')`; com o código expirado, nenhuma das
   três escritas casa e `verifyResponse()` devolve `status()` =
   `expired`). Confirme que o arquivo de teste termina com os dois
   testes OS-19 e que nenhum teste OS-20 existe ainda, e que o número
   74 ainda não foi usado (sem `91990000074`, `10.88.80.74` nem
   `00:00:74`).
2. **Adicione o teste OS-20 de registro: código errado após expirar não
   decrementa tentativas** (prefixo `OS-20`), seguindo o padrão OS-17/OS-18/OS-19:
   `f.env.EVENT_OPEN_ENABLE_REGISTRATION='true'`, `await f.create(id)`,
   `await f.admin('controle',{id,action:'publish'})`. Aparelho:
   `who=await binding(f,id,74)`, formulário
   `{name:'Pessoa OS-20 expirado',phone:'91990000074',email:'os20-expired-1@example.invalid',terms:true}`.
   O `request` com `proof:who.proof` deve devolver `status:'verify'`,
   `attempts:5`, com `requestId` e `expiresAt` presentes; confirme
   `sends` = 1, estado do código `sent` e código real em
   `f.inbox.get(otpKey(form.phone))`. **Avanço de tempo:** chame
   `f.tick(181)` (o código nasce com `expires_at = now+180`, limitado
   por `event.ends_at`; a prova do aparelho vale 300 s, então 181 s
   ainda a mantém válida). Depois do avanço, confirme que
   `first.expiresAt <= f.clock()`, e que no banco ainda estão
   `attempts` = 5, estado `sent`, `sends` = 1, `access_id` nulo/vazio
   e o código do `f.inbox` inalterado.
   Em seguida, `verify` com um código **errado** de 6 dígitos diferente
   do real (mesmo padrão OS-15/OS-18: `real==='999999'?'000000':'999999'`),
   com `proof:who.proof`: deve devolver HTTP 409 com corpo exatamente
   `{status:'expired'}` (não `verify`/`invalid`); confirme no banco
   estado ainda `sent`, `attempts` ainda 5 (sem decremento), `sends` = 1,
   `access_id` nulo/vazio, nenhuma linha em `event_cloud_sessions` e
   nenhuma em `event_open_registrations` para este evento, e o código do
   `f.inbox` inalterado. Por fim, `state` com `proof:who.proof` deve
   devolver `status:'expired'`.
3. **Adicione o teste OS-20 de fluxo único: código errado após expirar
   não decrementa tentativas** (prefixo `OS-20`), seguindo o padrão
   OS-17/OS-18/OS-19:
   `Object.assign(f.env,{EVENT_SINGLE_ORIGIN:f.hotspot,
   EVENT_SINGLE_ENABLE:'true', EVENT_SINGLE_ENABLE_ZAPZAP:'true',
   EVENT_OPEN_ENABLE_ZAPZAP:'false'})`, `f.create(id)` (status 201) e
   `f.admin('controle',{id,action:'publish'})` (status 200). Aparelho:
   `ip='10.88.80.74'`, `mac='02:00:00:00:00:74'`, telefone
   `91990000074`. Obtenha o `token` de `f.single(id+'/session',{ip})`,
   o `binding` de `f.native('claim')` e confirme com
   `f.native('prepared',{...binding,mac})` e
   `f.native('observed',{...binding,mac})` (status 200). O primeiro
   `request` deve devolver `status:'verify'`, `attempts:5`, com
   `requestId` e `expiresAt` presentes; confirme `sends` = 1, estado do
   código `sent` e código real em `f.inbox.get('55'+phone)`.
   **Avanço de tempo:** chame `f.tick(181)` (mesma justificativa do
   passo 2). Depois do avanço, confirme que `first.expiresAt <= f.clock()`,
   e que no banco ainda estão `attempts` = 5, estado `sent`,
   `sends` = 1, `access_id` nulo/vazio e o código do `f.inbox`
   inalterado.
   Em seguida, `verify` com um código **errado** de 6 dígitos diferente
   do real: deve devolver HTTP 200 com corpo exatamente
   `{status:'expired'}` (no fluxo único a resposta vem de
   `verifyResponse()`/`status()`, não de 409 — siga o padrão da OS-19).
   Confirme no banco estado ainda `sent`, `attempts` ainda 5 (sem
   decremento), `sends` = 1, `access_id` nulo/vazio, nenhuma linha em
   `event_cloud_sessions` e nenhuma em `event_open_guests` para este
   evento, e o código do `f.inbox` inalterado. Por fim, `state` deve
   devolver `status:'expired'`.
4. **Se algum passo divergir do esperado** (ex.: o código errado após
   expirar devolver `verify` com `invalid:true` ou `attempts` cair para 4),
   não mude o código de produção: ajuste apenas o cenário do teste para
   reproduzir o comportamento real observado e registre a adaptação no
   relatório. Se a divergência indicar bug de produção, pare e descreva-o
   no relatório sem corrigi-lo.
5. **Execute as verificações, nesta ordem:**
   - `node --test --test-name-pattern='OS-20' event-preview/nuvem/convidados.test.mjs`
   - `node --test event-preview/nuvem/convidados.test.mjs`
   - `npm run test:node`
   - `npm run test:agent`
   - `npm run test:profiles`
6. **Escreva `integracao/relatorio.md`** com: diagnóstico confirmado
   (linhas lidas), os dois testes adicionados (linhas), arquivos
   criados/modificados, tabela de resultados dos cinco comandos, hash
   SHA-256 de `event-preview/nuvem/convidados.test.mjs`, confirmações de
   segurança (sem deploy/push/navegador, sem tocar nos arquivos proibidos,
   nenhum arquivo apagado) e problemas encontrados (ou "Nenhum").

## Critérios de aceite

- [ ] Dois testes novos com prefixo `OS-20` no final de
      `event-preview/nuvem/convidados.test.mjs`: um no registro
      (número 74) e um no fluxo único (número 74), ambos provando que
      após `f.tick(181)` o código errado devolve `expired` (não
      `verify`/`invalid`), mantendo `attempts:5`, estado `sent`,
      `sends:1`, sem `access_id`, sem sessão/registro criado e código
      do `f.inbox` inalterado.
- [ ] `node --test --test-name-pattern='OS-20' ...` → 2 testes, 2 pass,
      0 fail.
- [ ] `node --test event-preview/nuvem/convidados.test.mjs` → 111 testes,
      111 pass, 0 fail (109 anteriores + 2 novos).
- [ ] `npm run test:node` → 314 testes, 314 pass, 0 fail.
- [ ] `npm run test:agent` → 2 testes, OK (2/2).
- [ ] `npm run test:profiles` → 2 testes OK + 9 testes OK (2 + 9).
- [ ] Nenhum arquivo de produção alterado; somente
      `event-preview/nuvem/convidados.test.mjs` e `integracao/relatorio.md`.
- [ ] `integracao/status.txt` permanece `EM_ANDAMENTO` (a OS-20 ainda
      não foi executada quando esta ordem foi escrita; o Codex só declara
      `CONCLUIDO` depois de ler o relatório da OS-20).
