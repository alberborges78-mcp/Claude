# FlashWiFi · Auditoria da recuperação pós-reboot

**Parecer — REPROVADO PARA INSTALAÇÃO EM BANCADA nesta rodada.**

As correções passaram na verificação local. Os três parsers aprovados pelo operador eram do lote anterior. O lote revisado exige validação de sintaxe em 7.21.4, comprovação de isolamento do HML e teste físico de concorrência e primeiro pacote. A alteração de comportamento do lease também exige que o Worker HML use a versão correspondente ao lote revisado.

## Fluxo constatado

1. A guarda inicia com o indicador de boot verdadeiro até o primeiro ciclo saudável. Ela desabilita as contas de Evento identificáveis e remove a sessão exata. Diário ausente, ilegível, divergente, duplicado ou com tombstone mantém quarentena. NTP indisponível impede a recuperação. Esse comportamento foi preservado. [Guarda](routeros/flashwifi-event-guard.rsc)
2. O executor percorre as entradas locais após a guarda publicar heartbeat. Para conta e sessão gerenciadas, confere identidade, vínculo DHCP/Hotspot e prazo. Se há sessão válida, reenvia ACK sem login ou reset. Se a sessão está ausente, pede recuperação com o claim do diário e verifica a identidade completa da resposta. [Executor comum](event-preview/nuvem/executor-bancada.rsc)
3. A reabilitação já existia no executor. A função applyGrant identifica a conta existente mesmo desabilitada, lê a credencial com política sensitive, obtém o permit e tenta enable e login nativo. O edge integra o mesmo corpo e traduz as rotas; o standalone o usa diretamente. A guarda fica offline. [Builder do edge](routeros/edge-eventos-hml.mjs)
4. O D1 libera somente a sessão elegível para aquele dispositivo. Concessão nova e recuperação têm reservas de 30 s. O permit vincula ID, claim, nonce e prazo de até 4 s. Um corte pendente tem prioridade. O ACK aplicado é idempotente no mesmo claim. [Fila D1](event-preview/nuvem/fila.mjs)

## Defeitos confirmados e efeito da correção

| Cenário | Antes | Correção |
|---|---|---|
| Diário no limiar de 512 | Aceitava ACK, mas bloqueava /recover para todas as sessões ausentes, mesmo com conta e diário íntegros. | No teto, a fila comum permanece em manutenção. A recuperação só pode relogar uma conta existente com diário existente, sem criar novo usuário ou entrada. |
| Comunicação interrompida antes do permit | O lease expirado convertia qualquer recuperação em revogação terminal, mesmo sem autorização física emitida. O executor também podia substituir o claim persistido pelo novo antes de receber o permit. | Se a sessão já fora aplicada, ainda está no prazo e nenhum permit foi emitido para o claim abandonado, D1 volta a active com o último claim aplicado preservado. O executor conserva a referência anterior até receber o permit. O caso com permit emitido, inclusive resposta perdida, continua pelo corte conservador. Uma primeira concessão abandonada também continua pelo corte. |
| Disputa com a guarda | Entre ler o diário e desabilitar a conta, a guarda podia agir sobre uma fotografia anterior ao relogin. | A guarda marca a conta antes de ler seu estado. O executor publica a pendência antes do enable e verifica se a guarda ainda trata a mesma conta. Se houver disputa, adia o login. A guarda continua verificando prazo, relógio e terminalidade. |
| Diário perdido durante o ciclo ou gravação applied com falha | Uma transição podia recriar a linha após o desaparecimento. Falha ao gravar applied após o login ocorria fora da limpeza de erro. | Exige linha anterior unitária para recuperação e para avançar as fases de uma concessão já preparada. Se a guarda ou o prazo falhar após o login ou applied não puder ser persistido, o mesmo caminho desativa a conta e corta a sessão exata. |

A Sqlite confirmou que a expiração em D1 de uma reserva anterior com permit continua indo para revoking. Quando o retry foi autorizado após abandono sem permit, o claim anterior expirado foi rejeitado e expires_at permaneceu idêntico. Tombstones locais e a barreira fw80-deny impedem avanço de fase para grant. O edge exige a autenticação HML dedicada nas rotas sensíveis. O standalone permanece um artefato para validação.

## Regressões executadas

| Cenário pedido | Evidência local |
|---|---|
| Reboot válido e expirado | Modelo de quarentena verifica conta desativada após boot, reabilitação sob permit e bloqueio no prazo vencido. |
| Revogação, diário ausente, corrompido e divergente | Modelo verifica fases revoking/revoked e as falhas de identidade. Teste textual verifica exigência de linha existente nas variantes. |
| ACK perdido e recuperação repetida | Modelo limita a uma sessão e preserva contadores numa repetição ativa. Testes SQL anteriores verificam reentrega do claim e ACK idempotente. |
| Dois convidados | Modelo verifica isolamento físico simulado entre convidados. SQLite executa o fluxo de claims concorrentes, serialização por dispositivo e prazos diferentes. |
| Backend, relógio e concorrência | Modelo simula indisponibilidade do permit, relógio incorreto e guarda no mesmo usuário. SQLite cobre perda de resposta antes e após emissão da autorização. Testes textuais conferem ordem de publicação e checagem nos RSC. |

A rodada direcionada executou 68 testes com zero falhas. A suíte completa npm.cmd test terminou com código 0. São **227 Node.js, 2 agente Python e 2 perfis HML, total 231/231**. Preservei o log da primeira rodada, que apontou uma expectativa textual antiga sobre a contagem de consultas a jobs. A nova checagem de concorrência acrescentou uma consulta e a expectativa passou a exigir explicitamente a guarda. O agente Python manteve o ResourceWarning preexistente de HTTPError fictício. Os testes textuais e o modelo não interpretam o firmware. Cada SHA-256 permite conferir os bytes usados no ensaio contra o manifesto local.

## Condições para mudar o parecer

Validar por parser **os três arquivos novos** e registrar versão, nome, SHA-256 e saída. Comprovar Worker e D1 descartáveis com o comportamento revisado, NTP sincronizado e contenção física desde a energização. Usar os casos da [correção e critérios de aceite](CORRECAO_GUARDA_REBOOT.md). Qualquer acesso prematuro, relógio divergente, reabertura de revogação, sessão duplicada ou interferência com outro modo mantém a reprovação.

Não houve acesso de escrita ao MikroTik, importação, deploy, alteração de secrets ou alteração de D1 remoto. Os arquivos originais de parser e as cópias anteriores à mudança estão preservados. [Lote revisado](routeros/bancada-recuperacao-reboot) · [Log completo](RELATORIO_TESTES_RECUPERACAO_REBOOT.log)
