# Explicação para o dono do projeto — OS-05 a OS-09

Data: 2026-12-25 · Fontes: `integracao/historico.log`, `integracao/ordem.md` (OS-09) e `integracao/relatorio.md` (OS-09), conferidos com os registros das rodadas anteriores.

## Resumo em uma frase

Em 5 rodadas, o Codex (planejador) e o Claude (executor) só provaram, com testes automatizados, que quando um convidado de evento já está dentro do sistema e pede um novo código, o sistema responde com o estado verdadeiro dele — sem reenviar código e sem bagunçar a sessão. **Nada foi publicado em produção.** O trabalho parou porque o limite de 5 rodadas foi atingido, não porque algo quebrou.

## 1) O que foi feito em cada OS

O tema de todas foi o mesmo: o código de acesso (OTP) dos convidados de eventos. A pergunta central era: depois que o convidado já entrou no fluxo, um novo pedido de código deve mostrar o estado real dele (esperando, ativo, encerrando, fechado etc.) em vez de um erro genérico (`limited`) ou de reenviar o código.

| OS | O que foi feito, em linguagem simples |
|---|---|
| **OS-05** | **A única correção de verdade no código.** No fluxo de registro, quando a reserva de código falhava, o sistema só reconhecia estados de código (verificar, enviando, revisão, expirado...). Se o convidado já estava admitido (esperando, ativo, encerrando ou fechado), ele recebia um erro genérico. A OS-05 corrigiu isso e provou com um teste que falha sem a correção e passa com ela. |
| **OS-06** | Só testes. Provou que, no fluxo de registro, os estados *waiting* (esperando), *active* (ativo) e *closing* (encerrando) já eram devolvidos corretamente por um atalho no código — sem precisar mexer em nada. |
| **OS-07** | Só testes. A mesma prova, mas no outro fluxo (o "fluxo único", usado pela tela do convidado): *waiting*, *active* e *closing* também já estavam corretos. Descobriu um detalhe: ao encerrar o evento, a sessão já vira `revoking` (encerrando) antes do corte final — o teste foi ajustado para esperar isso, sem mudar código. |
| **OS-08** | Só um teste, mas o mais completo: percorreu o ciclo inteiro de verdade, do pedido do código até o fechamento (`closed`), usando o trabalho real de revogação (`revoke`) do sistema — sem truques de banco de dados. Provou que, no fim, um novo pedido devolve `closed` sem reenviar código. |
| **OS-09** | Só testes. Provou os dois últimos estados do fluxo único que faltavam: *sending* (enviando) e *review* (revisão). Como o teste sempre simula o envio como "enviado", esses estados foram forçados diretamente no banco, como já havia sido feito antes. |

## 2) O que mudou no código (arquivos e linhas)

Quase tudo foi só teste. Só **um** arquivo de produção mudou, e em **uma** linha:

| Arquivo | Mudança |
|---|---|
| `event-preview/nuvem/convidados.mjs` | **OS-05, linha 388:** a lista de estados preservados no "fallback" do fluxo de registro ganhou `waiting`, `active`, `closing` e `closed` (mantendo os 6 estados de código já existentes). Nenhuma outra linha deste arquivo foi alterada em nenhuma OS. |
| `event-preview/nuvem/convidados.test.mjs` | **OS-05:** 1 teste na linha 2014. **OS-06:** 3 testes nas linhas 2038, 2060 e 2085. **OS-07:** 3 testes nas linhas 2111, 2136 e 2164. **OS-08:** 1 teste na linha 2196. **OS-09:** 2 testes nas linhas 2230 e 2251. Total: 10 testes novos. |
| `integracao/relatorio.md` | Reescrito a cada rodada com o resultado da OS executada (diagnóstico, linhas, testes e hash do arquivo de teste). |
| `integracao/ordem.md` | Reescrito a cada rodada pelo Codex com a próxima tarefa. |

**Não foram tocados:** `worker.js`, `convidados-portal.html`, `tela-fluxo-unico.js`, `status()`, `otpStatus()`, a reserva de código, a contagem de tentativas, o envio e o `verify`. Também não se tocou em `.env`, `.wrangler/`, `.safety/`, `.chrome-debug/`, `.deploy-*/` nem em arquivos de backup.

## 3) Estado atual do projeto

### Testes — todos verdes, crescendo a cada rodada

| Rodada | `convidados.test.mjs` | `npm run test:node` | `test:agent` | `test:profiles` |
|---|---|---|---|---|
| OS-05 | 80/80 | 283/283 | 2/2 | 2 + 9 (OK) |
| OS-06 | 83/83 | 286/286 | 2/2 | 2 + 9 (OK) |
| OS-07 | 86/86 | 289/289 | 2/2 | 2 + 9 (OK) |
| OS-08 | 87/87 | 290/290 | 2/2 | 2 + 9 (OK) |
| OS-09 | 89/89 | 292/292 | 2/2 | 2 + 9 (OK) |

Na OS-09, os 2 testes novos passaram isolados (2 pass, 0 fail) e a suíte completa passou (89/89). O hash SHA-256 do arquivo de teste na OS-09 é `b6b7530e117bacfa0450a14e082c8c52224e039c9b2ee70eef5b27a122292edc`.

### Deploy — nenhum

Em nenhuma das 5 rodadas houve deploy, push, reinício de serviço, navegador ou comando interativo. O que foi corrigido (OS-05) está só no código local, esperando aprovação para subir.

### Status — `EM_ANDAMENTO`

`integracao/status.txt` continua `EM_ANDAMENTO` porque o ciclo parou no limite de 5 rodadas sem que o Codex escrevesse `CONCLUIDO`. Não é um problema do código; é só o fim do turno de trabalho.

### Riscos e ressalvas honestas

- **Só a OS-05 mudou comportamento de verdade.** As outras 4 rodadas só provaram que o comportamento já estava certo. Se a OS-05 tiver algum efeito colateral, ele está concentrado na linha 388.
- **Os estados `sending` e `review` (OS-09) foram forçados no banco**, porque o envio simulado dos testes sempre responde "enviado". Ou seja: provamos que o sistema *responde* certo nesses estados, mas não provamos um envio real travando em `sending`/`review`.
- **O encerramento tem um passo a mais do que parecia** (OS-07/OS-08): ao encerrar o evento, a sessão vira `revoking` e só vira `closed` depois do trabalho `revoke` confirmar. Isso já estava certo, mas vale saber para não esperar `closed` imediatamente após encerrar.
- **Não dá para ver o diff no Git**: a raiz do Git é `C:/Users/Alecrim/Claude` e a pasta `Flashwifi` aparece como não rastreada (`?? ./`). A unicidade das edições foi controlada pela sessão de cada rodada, não pelo Git.

## 4) O que falta / qual seria a próxima OS

Não falta correção conhecida: todos os estados principais já foram provados nos dois fluxos. O que falta é **fechar o ciclo**:

1. **OS-10 (sugerida) — varredura final de fechamento:** confirmar, estado por estado, que os dois fluxos (registro e fluxo único) cobrem todos os estados — incluindo `sending` e `review` no fluxo de registro, que ainda não têm teste dedicado (só foram provados no fluxo único, na OS-09). Se algum estado faltar, criar só o teste dele; se nenhum faltar, não mudar código nenhum.
2. **Rodar as 4 suítes de novo** (`convidados`, `test:node`, `test:agent`, `test:profiles`) e, se tudo passar, o Codex escreve `CONCLUIDO` em `integracao/status.txt`.
3. **Só depois disso, com autorização do dono:** fazer o deploy da correção da OS-05 (linha 388) e, se fizer sentido, homologar fisicamente (Zapzap real, VLAN 80, RB750r2) — isso ficou fora de todas as OS-05 a OS-09.

Em resumo: o trabalho está **verde e contido**; a próxima rodada é de fechamento, não de correção.
