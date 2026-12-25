# Correções de consistência D1 e perfil BB

22/12/2026 · FlashWiFi · Revisão e execução locais

**Resultado.** Os dois perfis HML Pago passam pela mesma validação obrigatória de modalidade. A prontidão de Eventos passou a incluir sessões pendentes, trabalho de fila, vínculos e códigos elegíveis. A implementação da recuperação distribuída foi interrompida na revisão estrutural, conforme a condição da ordem técnica. A ativação coordenada continua pendente de recuperação distribuída e homologação.

## 1. Diagnóstico e arquivos examinados

- Os dois manifestos Pago apontavam para `flashwifi-api-homologacao` e o D1 `flashwifi-db-preview` (`5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`). O manifesto BB omitia as declarações que colocam roteamento, Pix, fila e acesso manual sob o coordenador. A documentação de HML registra publicação direta por Wrangler com `wrangler.preview.toml`. O script `preparar-bb-certificado.ps1` referencia `wrangler.bb.preview.toml` para cadastro de certificado. A busca nos scripts e no `package.json` localizou o runner de testes e a referência ao cadastro, sem pipeline de publicação centralizado no escopo examinado. [Checkpoint](CHECKPOINT_FLASHWIFI_EVENTOS_20261222.md) · [Auditoria](RELATORIO_AUDITORIA_CONSISTENCIA_D1_E_PERFIS_HML.md) · [Histórico de HML](Flashwifi_Homologacao.md) · [Integração BB](BB_Integracao_Homologacao.md)
- Revisão do Pago em `worker.js`, `modalidade-hml.mjs`, `modalidade-hml.sql`, `schema-preview.sql`, `manual-access.mjs`, `manual-access.sql`, `worker.test.mjs`, `package.json` e nos manifestos Wrangler. A confirmação Pix e a evidência do recebimento persistem no D1 Pago. A fila comercial tem unicidade por pedido e a materialização no coordenado exige modo Pago. O ACK comercial atualiza fila, concessão e pedido em lote. O acesso manual tem estados próprios, incluindo trabalho em trânsito e revogação.
- Revisão de `event-preview/nuvem/worker-web.mjs`, `shared-edge.mjs`, `worker.mjs`, `fila.mjs`, `convidados.mjs`, `fluxo-unico.mjs`, `eventos.sql`, `convidados.sql`, `admin-eventos.sql`, `fluxo-unico.sql`, `portal.sql`, `vinculo-nativo.sql`, `wrangler.homologacao.toml` e testes correspondentes. O D1 `flashwifi-eventos-hml-1214` (`4eb5d268-6309-44c4-ab25-0fa270b08623`) usa um índice parcial único por dispositivo/MAC para sessões abertas, `claim` único, índices de fila por dispositivo/estado e gatilhos de pausa/encerramento. O lote de `verify` consome o código e grava sessão e convidado juntos. A reserva e a confirmação do executor têm commits próprios.
- Revisão da aplicação e dos ACKs em `routeros/edge-eventos-hml.mjs`, `routeros/flashwifi-edge.template.rsc` e `event-preview/nuvem/executor-bancada.rsc`. As rotinas usam identificadores, prazo e marcas locais para recuperar efeitos. A emissão de ACK é separada da alteração no roteador. O candidato tenta retransmitir o ACK em memória na mesma execução, com lacuna em caso de queda ou reinício.

## 2. Arquivos alterados e decisões

| Arquivo | Alteração |
| --- | --- |
| `wrangler.preview.toml` | Seleciona o ponto de entrada obrigatório do Pago coordenado. |
| `wrangler.bb.preview.toml` | Usa o mesmo ponto de entrada. Declara `FLASH_MODE_CONTROL=exclusive` e os três bindings Eventos com os entrypoints corretos. Preserva `PAYMENT_PROVIDER=bb`, `BB_PIX_ENV=sandbox`, `BB_TRANSPORT=relay`, `BB_RELAY_URL`, `BB_MTLS`, assets, cron e D1. |
| `worker-hml.mjs`, `worker.js` | O ponto de entrada HML valida flag, interface do D1 e interfaces dos três Service Bindings antes de despachar qualquer HTTP ou cron. O perfil BB também exige `BB_MTLS`. A guarda retorna HTTP 503 ou rejeita o cron e registra os nomes das declarações inválidas, sem registrar valores. O motor, a seleção de provedor e o contrato Pago seguem compartilhados. |
| `event-preview/nuvem/fila.mjs`, `shared-edge.mjs` | A prontidão lê uma única instrução `SELECT` com `EXISTS`, limitada ao dispositivo, com o mesmo instante para todas as comparações. O endpoint privado responde sem cache e retorna indisponibilidade diante de falha de consulta. `worker-web.mjs` já delega ao handler privado correto. |
| `worker.test.mjs`, `event-preview/nuvem/convidados.test.mjs` | Cobrem a entrada usada em HML, relay BB simulado, confirmação durante drenagem, indisponibilidade por configuração, pendências separadas e combinadas, recuperação da prontidão pela manutenção e falha real de consulta em SQLite. |
| `perfis-hml.test.py`, `package.json` | Analisam os TOMLs com `tomllib`, validam o destino, entrypoints, variáveis e bindings e executam a validação em `npm test`. O runner de configuração requer Python 3.11 ou posterior. |
| `CHECKPOINT_FLASHWIFI_EVENTOS_20261222.md` | Registra os resultados locais, a interrupção da recuperação e os requisitos de retomada. |

O entrypoint HML torna a verificação obrigatória mesmo quando a flag e os três bindings somem juntos. Os testes dos manifestos detectam a volta acidental ao entrypoint legado nos dois arquivos conhecidos. Um operador com privilégios de deploy pode substituir manifestos ou versões e contornar controles locais. O teste da configuração efetiva e das versões usadas na reversão pertence à homologação. Uma configuração incompleta bloqueia inclusive ACKs e confirmação por cron até ser corrigida. Por isso a validação dos manifestos é relevante antes de qualquer publicação.

### Estados de Eventos e efeito na troca

| Registro | Estados e tratamento |
| --- | --- |
| Sessão e fila compartilhada | `pending` é admissão gravada ainda sem concessão. `granting` é concessão reservada. `active` tem ACK de aplicação. `revoking` aguarda remoção ou o ACK correspondente. Todos bloqueiam a conclusão da troca, mesmo vencidos, até a manutenção ajustar o estado. `closed` libera esse bloqueio. |
| Claims de sessão | Token e prazo em `granting` ou `revoking` representam trabalho em andamento. A prontidão cobre também concessão de resultado incerto após vencer o claim e revogações sem claim. `last_claim` e `last_result` preservam reenvio de ACK compatível com o estado vigente. |
| Vínculo | `claim_until=0` sem preparo, claim reservado, preparo (`prepared_mac`) sem confirmação e confirmação (`confirmed_at`) são representações da mesma linha. Todo vínculo válido pode sustentar trabalho residual e bloqueia. Uma reserva ainda vigente bloqueia mesmo se `expires_at` tiver sido atingido. Após o fim dos dois prazos, a linha perde elegibilidade e o estado físico fica sujeito à conferência operacional. |
| Código de ingresso compartilhado | `sending`, `sent` e `queued` bloqueiam enquanto o código estiver válido. `review`, `invalid` e `exhausted` exigem nova tentativa ou perderam validade lógica. `used` transfere a pendência à sessão, criada no mesmo lote. Código expirado perde elegibilidade de verificação. |
| Calendário e caminhos legados | Eventos `active`, `paused` e `ended` controlam janelas. O calendário por si só não é trabalho de fila. Provas nativas e códigos das rotas públicas legadas estão fora do ingress compartilhado exclusivo. Se algum desses fluxos antigos já materializou uma sessão para o dispositivo, ela entra na mesma verificação da fila. |

Em `drain-event`, a manutenção continua fechando pendências vencidas e reservando revogações. ACKs e callbacks de finalização continuam com suas guardas de identidade e validade. Uma sessão `pending` ainda válida pode manter a troca em drenagem até vencer ou até um encerramento de evento já autorizado pela regra existente. A leitura evita cancelar ou promover trabalho como efeito colateral da prontidão.

## 3. Recuperação distribuída e motivo da interrupção

O código de `admitted` reserva uma unidade de `busy` por revisão, sem identificar a operação. Um crash antes do `finally` pode prender a unidade. Uma falha no retorno do binding pode executar o `finally` e liberar a unidade, apesar de o D1 Eventos ter gravado o trabalho. Uma ausência momentânea no receptor tampouco prova que uma requisição em trânsito ficou sem efeito. O Pago consegue auditar transições administrativas, mas não associar uma unidade histórica de `busy` à mutação que a originou.

O receiver atual executa efeitos em pontos diferentes. `verify` usa um lote no D1, claim usa outro lote, vínculo usa atualização com reserva local e envio de código inclui uma chamada ao provedor após reservar `sending`. O MikroTik tem efeito fora dos dois D1. Gravar uma inbox fora dos lotes existentes deixa uma nova janela de perda. Repetir uma operação sem identidade estável pode emitir outra sessão, reserva ou concessão. Persistir apenas a resposta inicial também permitiria entregar uma concessão com lease vencido ou de uma revisão anterior.

Foi interrompida a alteração estrutural antes de escrever SQL ou mudar contratos. A recuperação exige versionar conjuntamente o gateway, os handlers de Eventos e o executor, além de definir tratamento de reservas anônimas preexistentes. Alterar só o coordenador para segurar `busy` diante de erro trocaria uma liberação insegura por bloqueio permanente sem resolução. A estrutura implementada nesta etapa é a proteção de configuração e a leitura de prontidão. O protocolo abaixo é a proposta para a etapa distribuída.

### Proposta para implementação em bancada isolada

1. **Identidade estável.** O originador cria e conserva `operation_id` antes do primeiro envio. O Pago vincula o identificador a tipo, origem lógica, dispositivo, revisão e identidade da entidade. Reuso com conteúdo incompatível recebe conflito. O navegador precisa propagar identidade para mutações que hoje começam sem ID de retry. O executor precisa repetir o ID do claim/ACK e manter o identificador estável do efeito físico separado do token temporário de reserva.
2. **Outbox no Pago.** Em lote único, comparar modo e revisão, inserir a operação `started` e reservar ocupação para aquela operação. Um retry reaproveita a linha original e nunca incrementa novamente a ocupação. A verificação de troca precisa bloquear diante de operações `started` e `uncertain`, além de ocupações anônimas do legado. Registrar mudanças e resultado no mesmo lote da atualização. Manter o commit de confirmação Pix e o histórico de pedidos no Pago independentes do processamento de Eventos.
3. **Inbox em Eventos.** Persistir a identidade, revisão e o resultado lógico no mesmo lote da mutação no D1 receptor. O protocolo deve recusar revisão antiga e requisição com conteúdo incompatível. Uma resposta repetida de claim só pode oferecer a instrução de aplicação enquanto token, prazo e revisão forem válidos. Prova de que uma operação não produziu efeito requer uma decisão terminal no receptor que também impeça o despacho atrasado com o mesmo ID. Usar consulta autoritativa no primário durante a reconciliação.
4. **Timeout e retomada.** Registrar `uncertain` após erro de transporte, inclusive quando o destino pode ter cometido. Após um reinício, retomar a partir das linhas duráveis `started` e `uncertain`. Consultar o resultado no receptor antes de decidir por reenvio controlado com o mesmo ID ou por exclusão definitiva do efeito. Medir idade e tentativas para alertas, sem usar prazo como autorização para liberar ocupação. Marcar `confirmed` com resultado explícito e liberar a ocupação da mesma operação em lote único após obter evidência terminal. Manter trilha de tentativas e transições com horários, IDs e códigos de resultado sanitizados. Evitar armazenar OTP, senha de vínculo, token de dispositivo ou PII bruta em auditoria.
5. **Efeito físico e ACK.** Manter resultado do commit de Eventos separado de aplicação no roteador. Preservar ACK original em armazenamento que sobreviva ao reinício ou reconstruí-lo a partir de prova verificável do efeito. Antes de qualquer repetição de concessão, conferir a marca persistida com ID, prazo e identidade no executor. Diante de efeito incerto, reconciliar fisicamente ou priorizar revogação conhecida. Versionar a guarda de revisão, preservar revogação e ACK durante drenagem e demonstrar que uma execução antiga não aplica nova concessão após mudança de modalidade. O provedor de mensagens precisa de conciliação independente para resultado de entrega incerto.
6. **Compatibilidade de migração.** Preparar migrações aditivas para os D1 em separado e ensaiar instalação e reversão com versões antigas e novas em ambos os lados. Tratar `busy` anterior ao novo protocolo como incidente legado, com inspeção dos dois bancos e do executor. A falta de ID histórico impede uma reconstrução automática segura. Ensaiar restauração correlacionada sem perder confirmações posteriores do provedor. Critério de entrega é deduplicação demonstrada nas fronteiras ensaiadas, com limites explicitados para efeitos externos.

## 4. Procedimento de recuperação e pendências

1. Manter a troca suspensa diante de resposta perdida, ocupação presa ou revisão divergente. Registrar horário, modo, revisão, `busy`, auditoria e as identidades disponíveis de pedido, Pix, tarefa, evento, sessão, vínculo e claim. Guardar evidências sanitizadas e evitar polling de fila como leitura de diagnóstico, porque reservaria trabalho.
2. Correlacionar pagamentos já confirmados no Pago, os estados e ACKs no D1 Eventos e a evidência de aplicação ou remoção física obtida pelo operador em janela autorizada. Quando houver prova e o contrato aceitar, reapresentar o mesmo ACK. Manter ocupação inconclusiva em investigação, sem zerar contadores ou forçar revisões.
3. Preservar revogações elegíveis no modo de drenagem. Depois de resolver as ocupações e efeitos, concluir ou cancelar a drenagem pela operação normal e com a revisão atual. Acompanhar o trabalho pendente das modalidades quando voltarem a abrir.
4. Para futura homologação, verificar os três destinos de Service Bindings, schemas efetivos, configuração compatível com referências Pix dos dois provedores, cópia correlacionada dos dois D1, unicidade e identidade do consumidor e sintaxe no RouterOS da bancada. Ensaiar a aplicação física e a recuperação antes da ativação.

## 5. Testes e limites

Os testes de estado e integração local usam SQLite com schemas reais, constraints, índices e transações da fixture. Simulações ficam nas fronteiras de transporte, provedor e dispositivo. O resultado desses testes cobre o estado dos bancos locais e o contrato de fila. Falta evidência do comportamento no D1 remoto e de efeitos no equipamento.

| Cenário de recuperação | Evidência local nesta etapa |
| --- | --- |
| Timeout antes do commit remoto com `operation_id` | Pendente do protocolo proposto e da prova de cancelamento no receptor. |
| Timeout depois do commit e ACK perdido | Existem testes de resposta descartada após commit de ACK Eventos, repetição de ACK Pago/Eventos e rollback do ACK Pago em falha de gravação. A perda após commit de uma chamada admitida entre os D1 permanece pendente. |
| Repetição da operação | Repetição de cobrança BB com o mesmo txid, confirmação e materialização de uma tarefa por pedido, reenvio de ACK compatível. Deduplicação fim a fim pelo outbox/inbox está pendente. |
| Worker reiniciado | Teste reabre banco Pago em arquivo, preserva confirmação e retoma a fila. Recuperação automática de operação distribuída após crash está pendente. |
| `busy` preso e operação incerta | Os testes existentes cobrem bloqueio durante requisição em andamento. Resolução por identidade e reconciliação continuam pendentes. |
| Pix confirmado e revogação durante drenagem | Cobertura do BB coordenado para confirmação sem fila durante `drain-paid`, retomada e uma tarefa em `paid`. Cobertura de manutenção e revogação em `drain-event`, inclusive com ACK perdido e reserva vencida. |
| Concessões duplicadas | A suíte local verifica ausência de nova concessão lógica durante reserva incerta em Eventos e unicidade de fila/grant Pago. A garantia de um efeito físico por identidade permanece sem validação. |

`npm.cmd test` concluiu com código de saída **0** e **179 testes aprovados**. Node.js aprovou 175, a suíte Python do agente aprovou 2 e o teste Python dos perfis aprovou 2. Falhas: **0**. O agente reproduziu um HTTP 400 simulado e emitiu `ResourceWarning` na limpeza Hotspot, com resultado `OK`. A checagem de sintaxe dos módulos alterados também passou. A suíte de navegador configurada para homologação remota ficou fora da execução local.

`git diff --check -- .` retornou código 0, mas o Git do diretório pai lista `Flashwifi` como não rastreado. Esse comando não dispõe de uma base versionada para os arquivos trabalhados.

## 6. Migrações e limites operacionais

Migrações criadas nesta etapa: **0**. SHA-256 de novas migrações: **não aplicável**. A etapa foi executada no workspace local, sem deploy, operações em Cloudflare ou D1 remoto, leitura de secrets, mudanças em equipamentos, habilitação de flags de Eventos ou transações e mensagens reais.
