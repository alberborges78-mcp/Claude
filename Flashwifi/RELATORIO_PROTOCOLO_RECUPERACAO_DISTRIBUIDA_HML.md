# Recuperação distribuída Pago → Eventos em HML

22/12/2026 · Implementação e validação locais

O protocolo v1 cobre a verificação do código do convidado. A mesma transação no D1 Eventos deduplica o consumo de tentativa, a criação da sessão pendente e o registro do convidado. O D1 Pago mantém uma ocupação identificada até receber uma decisão do D1 Eventos. A habilitação depende de `FLASH_GUEST_VERIFY_RECOVERY=v1`, ausente dos manifestos. A homologação da troca coordenada e dos efeitos físicos continua pendente.

## Inventário e corte de implementação

| Caminho real | Última fronteira de mutação | Identidade e decisão |
| --- | --- | --- |
| `modalidade-hml.mjs` · `admitted`, `modeAdmin` | Ocupação legada por revisão e troca/auditoria no D1 Pago. O lote de troca exige `busy=0` e checa os claims Pago ao concluir a ida para Eventos. | O v1 usa o mesmo bloqueio com reserva individual no outbox. O `busy` anônimo continua bloqueante e a recuperação v1 só conclui linhas identificadas. A tentativa administrativa continua com seu próprio ID de auditoria. |
| `worker.js` · checkout, webhook MP, reconciliação MP/BB, cron e fila comercial | Criação/consulta da cobrança no provedor, confirmação e materialização da fila no D1 Pago. `GET /device/queue` efetua claim e `recordAck` fecha a fila, cria o grant e atualiza o pedido no Pago. | Pedido, referência do provedor, tarefa e token já correlacionam os registros. Seria compatível acrescentar ID em um contrato versionado de claim/ACK. O token rotativo do claim e a identidade física precisam de tratamento próprio. |
| `manual-access.mjs` · `manualAdmin`, `claimManual`, `acknowledgeManual` | Criação, reserva, encerramento e ACK em D1 Pago. O efeito da concessão/revogação pertence ao executor. | O ID manual identifica a entidade. O claim identifica a tentativa vigente. A criação poderia aceitar uma chave fornecida pelo originador. Claims de concessão continuaram no protocolo atual enquanto a recuperação física está pendente. |
| `worker.js`, `worker-web.mjs`, `fluxo-unico.mjs`, `convidados.mjs` · `session`, `request`, `verify`, `state` | `session` cria/recupera vínculo no D1 e pode devolver credenciais temporárias. `request` reserva `sending` no D1, entrega WhatsApp fora do D1 e persiste o resultado depois. `verify` consome código e cria sessão/convidado em D1. `state` consulta. | `verify-v1` recebe o ID antes do envio e vincula a tentativa ao código emitido. Vínculo requer proteção de credenciais, época e validade. Entrega de mensagem requer deduplicação ou evidência autoritativa do provedor. |
| `shared-edge.mjs`, `fila.mjs`, `fluxo-unico.mjs` · claim, manutenção, ACK, `prepared` e `observed` | Reservas, cortes, confirmação e reconhecimento de ACK em D1 Eventos. `prepared` registra o MAC da reserva válida e `observed` preserva a primeira confirmação enquanto as condições seguem válidas. | Um ID opcional seria compatível no fio. Reentregar uma instrução de grant ou credencial exige prova de vigência e proteção contra repetição física e execução atrasada. |
| `routeros/flashwifi-edge.template.rsc`, `routeros/edge-eventos-hml.mjs`, `event-preview/nuvem/executor-bancada.rsc` | Provisionamento, autenticação e remoção no roteador precedem ACK independente. Marcas locais ajudam a localizar contas existentes. O candidato repete o ACK em memória. | A pesquisa de uma conta existente pode evitar novo provisionamento enquanto a conta existe. Falta prova durável que sobreviva ao reinício, à remoção e à chegada atrasada. O contrato do executor ficou fora do v1. |

O trabalho D1 de grant começa em `pending` e o ACK de `applied` é posterior. O recibo v1 confirma o processamento da verificação no D1, inclusive um código incorreto ou uma tentativa cujo estado deixou de ser elegível no lote. A concessão física continua sujeita à fila, ao roteador e ao ACK.

## Protocolo v1

1. Ao anunciar `verifyProtocol: "v1"` em `atual`, o portal cria um UUID antes do primeiro `POST /fluxo-evento/<evento>/verify-v1`. Mantém o UUID e o ID do código emitido na sessão da aba, junto aos dados já usados pelo fluxo. Em caso de perda de resposta, consulta o estado. Uma reapresentação do mesmo código usa o mesmo ID e os mesmos dados do formulário. O OTP fica fora do armazenamento da recuperação. Um caller compatível envia `X-Operation-Id`, `X-Event-Session` e `request_id` no corpo. A rota `verify` continua disponível.
2. Para uma operação nova, o Pago faz uma pré-validação privada e de leitura da sessão e do código atual. Fixa o dispositivo do receptor e a identidade da instalação, gerada e persistida pelo schema Eventos. Em lote D1 Pago, insere a linha em `started` somente no modo Eventos da revisão lida no próprio INSERT. O gatilho incrementa `busy` nesse commit. O índice parcial admite uma operação aberta de verificação por dispositivo. A operação fica vinculada ao modo, revisão, tipo, dispositivo Pago, evento, receptor e dispositivo Eventos. SHA-256 cobre o texto do corpo em UTF-8, a origem e o token de sessão. Reutilização com conteúdo diferente retorna conflito. O protocolo não grava corpo, OTP ou token no outbox/inbox.
3. A aplicação usa um caminho privado versionado no binding `EVENTS_GUEST`. O receptor confere dispositivo, identidade da instalação e hash. A primeira inserção na inbox recebe um identificador de execução único e só esse identificador pode consumir o código ou reduzir sua contagem de tentativas no mesmo lote. Sessão e convidado derivam do `access_id` recém-gerado somente quando o código foi consumido. A migração é aditiva e os lotes legados continuam funcionando sem a inbox.
4. Um erro de transporte deixa o estado `uncertain`. Se o processo parar antes dessa escrita, `started` permanece. O cron lê a decisão do primário com `first-primary` quando disponível. Expiração de 60 segundos só habilita pedir uma decisão de cancelamento no receptor. O comando privado `seal` insere `canceled` se o ID está ausente ou devolve a decisão que já venceu a disputa. Aplicação e cancelamento concorrem pela mesma chave no D1 Eventos. Ausência em uma leitura, expiração ou indisponibilidade do receptor não liberam a ocupação.
5. Com `processed`, o Pago grava `confirmed`. Com `canceled`, grava `failed_terminal`. O gatilho libera a unidade correspondente na mesma transação. Respostas de verificação após confirmação usam leitura do estado atual e preservam a decisão durável. O protocolo nunca despacha grant ao reconciliar. Recibos e cancelamentos precisam permanecer disponíveis por todo o período em que requisições ou retries puderem chegar. Esta versão não inclui expurgo.

A proteção de revisão combina a reserva no Pago, que impede a mudança de revisão enquanto o ID estiver em aberto, e a decisão imutável no receptor para bloquear a chegada posterior do mesmo ID. A inbox também rejeita aplicar um ID de revisão anterior à última revisão processada para o dispositivo. Caso haja divergência de banco, dispositivo, revisão ou hash, o Pago mantém o bloqueio até obter decisão do receptor correto.

## Migrações e arquivos

| D1 | Migração local | SHA-256 |
| --- | --- | --- |
| Pago | `recuperacao-pago-001.sql`, após `modalidade-hml.sql` | `BE4A63CF12BEA80907CE8A745875CE1C8A1B70CEFAEB35EBD05C4F660483CECD` |
| Eventos | `event-preview/nuvem/recuperacao-eventos-001.sql`, após os schemas de convidados e fluxo único | `DCF2D4DFD6F88DF6E33ED8863F30E4C89159099794C8B9795C98972DA5EE59C6` |

| Arquivo | Alteração |
| --- | --- |
| `recuperacao-pago-001.sql` | Outbox, índices e gatilhos transacionais da ocupação. |
| `event-preview/nuvem/recuperacao-eventos-001.sql` | Identidade do receptor e inbox com decisões duráveis. |
| `guest-verify-protocol.mjs` | Identidade compartilhada, hash e limite do corpo do v1. |
| `recuperacao-pago.mjs` | Admissão, encaminhamento, leitura, cancelamento cercado e conciliação no Pago. |
| `worker.js` | Rota versionada, anúncio de suporte e execução pelo cron. |
| `event-preview/nuvem/recuperacao-eventos.mjs` | RPC privado do receptor e guardas no lote. |
| `event-preview/nuvem/worker-web.mjs` | Encaminhamento do RPC exclusivamente no entrypoint privado `EventGuest`. |
| `event-preview/nuvem/fluxo-unico.mjs` | Cabeçalho CORS aditivo e contexto privado da verificação. |
| `event-preview/nuvem/convidados.mjs` | ID de emissão na resposta, deduplicação da mutação e releitura de estado. |
| `event-preview/nuvem/tela-fluxo-unico.js` | Criação e reapresentação do UUID com o mesmo código antes do primeiro envio ao v1. |
| `event-preview/nuvem/convidados.test.mjs` | Ensaios integrados em SQLite do gateway, receptor, filas e drenagem. |
| `worker.test.mjs` | Resolução do módulo novo no carregamento do Worker nos testes. |
| `CHECKPOINT_FLASHWIFI_EVENTOS_20261222.md` | Estado atual da implementação e limitações. |
| `RELATORIO_PROTOCOLO_RECUPERACAO_DISTRIBUIDA_HML.md` | Inventário, evidências e plano de operação. |

## Rollout e rollback para etapa futura autorizada

1. Ensaiar a aplicação dos dois SQLs em cópias isoladas e correlacionadas. Verificar identidade do receptor, binding privado, permissões, schemas, versões e inventário da ocupação e dos efeitos físicos legados. Um ID do D1 copiado em clone/restauração via backup pode ser igual ao original. O plano precisa garantir que nenhum destino alternativo com a mesma identidade receba tráfego. A perda de histórico de inbox por restauração assimétrica invalida o protocolo.
2. Aplicar as migrações aditivas em HML autorizado. Instalar o receptor primeiro e o Pago depois, com o anúncio v1 desabilitado. Validar o contrato atual, BB, prontidão, PIX, ACK e manutenção em versões mistas. Uma versão antiga não atende ao RPC privado v1 e o gateway v1 precisa obter a pré-validação antes de reservar. O portal antigo continua usando a rota legada.
3. Em bancada isolada, distribuir o portal que entende a capacidade e ativar o anúncio v1 no Pago. Exercitar falhas dos dois lados e conferir `busy`, outbox e inbox. Examinar separadamente a fila e o hardware antes de avaliar a troca coordenada. As flags atuais de Eventos precisam de decisão própria na bancada autorizada.
4. Para voltar à versão anterior, usar `FLASH_GUEST_VERIFY_RECOVERY=drain`. O Pago retira o anúncio e recusa IDs novos, com retries de IDs existentes e cron disponíveis. Manter o receptor v1 até todas as linhas abertas receberem decisão. Se a origem do bloqueio for perda de evidência, manter a troca suspensa. Depois da drenagem, desativar o protocolo, remover o código v1 se necessário e conservar os schemas e recibos para suporte. Preservar o caminho de ACK e revogação. Um rollback unilateral de banco ou configuração não resolve operações abertas.

## Lacunas e procedimento de incidente

- **RouterOS.** Falta demonstrar prova de aplicação e de remoção por identidade de efeito persistente, vinculada à modalidade, revisão, sessão e prazo. A aplicação, a escrita da marca física e o ACK podem ser interrompidos em pontos diferentes. Ainda é necessário testar no firmware exato o reinício entre esses pontos, o replay de ACK válido, a troca de token da reserva, a remoção seguida de grant antigo e a unicidade real do consumidor. Até essa prova, o v1 não abrange claims, concessões, vínculos físicos ou revogações.
- **Provedores.** WhatsApp precisa de confirmação ou deduplicação no provedor para a entrega incerta. Pix segue preservado pela confirmação e pelo pedido no D1 Pago. Enfileiramento comercial continua condicionado à volta ao modo Pago.
- **Legado.** Com `busy` anônimo, registrar modo, revisão, auditoria e estados dos dois bancos. Correlacionar por horário e identidades de pedido, tarefa, código de ingresso, sessão e claim, confrontando apenas em etapa autorizada as evidências do provedor e executor. A ocupação continua bloqueante enquanto faltar evidência. Não há rotina automática para reconstruir ou remover unidades anônimas.
- **Recuperação assimétrica.** Se uma linha ficar incerta e a identidade do receptor mudar, restaurar primeiro o acesso ao receptor correto para leitura. Preservar os registros de ambos os lados. Um ponto de restauração dos dois D1 precisa ser correlacionado com o provedor e executor antes de retomar admissões.

## Validação

Os ensaios usam os schemas reais em SQLite e simulam somente transporte, provedor e dispositivo. A validação remota em D1/RouterOS fica pendente. Não houve publicação, chamada a serviços remotos, alteração de configuração publicada, leitura de secrets nem operação real de pagamento, mensagem ou acesso.

| Cenário solicitado | Evidência |
| --- | --- |
| 1–2 · Mesmo ID, conteúdo igual/diferente | Duas submissões concorrentes do mesmo código incorreto descontam uma tentativa. O código diferente com o mesmo ID retorna `operation_conflict`. |
| 3 · Timeout antes do commit | Falha no lote com rollback de código, sessão e inbox. A leitura sem recibo mantém a ocupação. O mesmo ID volta e confirma. |
| 4 · Timeout depois do commit | Resposta descartada após sessão e inbox persistidas. O Pago preserva `uncertain` e bloqueia a troca. |
| 5 · ACK perdido e repetido | Respostas descartadas após ACK de aplicação e de remoção. Repetição do mesmo token retorna sucesso. |
| 6 · Restart | Os dois bancos em arquivo são fechados e reabertos. O cron confirma tanto `started` quanto `uncertain`. |
| 7 · Lease vencido sem evidência | Receptor indisponível mantém ocupado. Em modo `drain`, o cron continua. Depois da volta do receptor correto, um cancelamento durável impede o despacho atrasado. |
| 8 · Confirmação sem repetir grant | Uma única chamada de aplicação de verificação, uma única sessão e uma reserva de grant. O cron confirma por recibo e a repetição do v1 lê o estado. |
| 9 · Legado sem ID | O encerramento do v1 diminui apenas a ocupação que adquiriu. A unidade anônima permanece e impede a troca. |
| 10 · Concorrência por dispositivo | Dois IDs legítimos competem e só um entra no outbox enquanto o primeiro estiver aberto. |
| 11 · Pix em Eventos e volta para Pago | Teste com recuperação habilitada confirma a venda em Eventos, reabre o D1 Pago e obtém uma única tarefa e um único grant D1 ao retornar. A suíte também cobre BB. |
| 12 · Revogação em drenagem | Após confirmar a operação, a drenagem permite a reserva de remoção e o ACK da sessão. |
| Destino, código, BB e readiness | Binding para outro banco mantém a ocupação. Um código substituído não perde tentativa por um despacho antigo. Os testes existentes de BB, perfis e readiness integram a suíte. |

`npm.cmd test` terminou com **186 aprovados**, **0 falhas** e código **0**. Foram 182 testes Node.js, 2 testes Python do agente e 2 testes Python dos perfis. Sete testes Node.js foram adicionados. O agente Python registrou o HTTP 400 simulado e o `ResourceWarning` já observado na rodada anterior. A checagem de sintaxe dos módulos alterados também passou.

`git diff --check -- .` retornou **0**. O Git do diretório pai lista o projeto como não rastreado, de modo que o comando não tem uma base versionada para estes arquivos. Uma checagem complementar com `--no-index --check`, respeitando CRLF, verificou os 14 arquivos. Os únicos avisos foram formatação preexistente em `worker.js`, `convidados.test.mjs` e nas três quebras de linha Markdown do cabeçalho do checkpoint. O trabalho foi feito na cópia local existente.

## Resultado final de validação independente — 22/12/2026

- Reexecução independente de `npm.cmd test` após os ajustes finais de whitespace: **186 testes aprovados**, sendo **182 Node.js + 2 testes do agente Python + 2 testes dos perfis HML**; **0 falhas**; processo finalizado com **exit code 0** em 6,98 segundos.
- Os 7 testes novos do `verify-v1` cobrem deduplicação concorrente, conflito de payload, rollback antes do commit, resposta perdida após commit, ACK repetido, restart dos dois bancos, lease incerto, receptor divergente e ocupação anônima. Eles não validam efeito físico RouterOS.
- `node --check` passou nos módulos JS alterados e no Worker carregado como módulo. `git diff --check -- .` retornou código 0. O workspace Flashwifi aparece como não rastreado no Git pai; portanto não há comparação de diff versionado confiável. A inspeção adicional de arquivos soltos apontou apenas hard line breaks Markdown preexistentes no checkpoint; removidos os dois artefatos reais de whitespace identificados no teste e no fim do worker.
- SHA-256 conferidos novamente: Pago `BE4A63CF12BEA80907CE8A745875CE1C8A1B70CEFAEB35EBD05C4F660483CECD`; Eventos `DCF2D4DFD6F88DF6E33ED8863F30E4C89159099794C8B9795C98972DA5EE59C6`.
- A implementação é **somente o primeiro recorte distribuído, `verify-v1` para confirmação de código de convidado**. Não é recuperação completa de todos os caminhos Pago/Eventos. Claims, provisionamento físico, revogação RouterOS, vínculos, envio WhatsApp e Pix seguem com seus mecanismos anteriores e precisam de protocolo próprio. `FLASH_GUEST_VERIFY_RECOVERY` não foi habilitada nos manifestos; a feature permanece opt-in e desligada.
- Nenhuma migration foi aplicada a Cloudflare/D1 remoto, nenhum deploy, alteração de secrets, pagamento, WhatsApp ou operação em MikroTik/Grandstream foi executada.
## Correção local do ACK incerto no executor de Eventos — 22/12/2026

### Diagnóstico
- O executor candidato `event-preview/nuvem/executor-bancada.rsc` removia a conta/sessão física no bloco `on-error` do POST de ACK `applied`. Um timeout após o D1 confirmar o ACK podia, portanto, deixar a sessão registrada como ativa no D1 e removida no RouterOS.
- A concessão também tratava qualquer conta já existente como erro. Se o grant já havia sido aplicado e o ACK não chegou ao D1, uma nova entrega do mesmo trabalho não conseguia reconhecer a sessão física existente e repetir somente o ACK.

### Alterações locais
- Em grant repetido, o executor agora aceita apenas a conta de propriedade exata, não desativada, com exatamente uma sessão ativa que corresponda a usuário, MAC, IP e servidor. Nesse caso, não executa novo `user/add` nem novo login: reenvia o ACK `applied` da reserva vigente.
- Se a conta existe sem sessão física comprovada, ou há divergência/duplicidade, o executor falha fechado e exige revisão. Não tenta reconstruir senha ou sessão por suposição.
- Se o POST de ACK `applied` falha ou fica incerto, a conta e a sessão são preservadas. O erro deixa explícito que o ACK deve ser repetido. A compensação de remoção continua somente para falha de login antes do envio do ACK.
- O builder `routeros/edge-eventos-hml.mjs` foi ajustado para compilar a nova estrutura de concessão no candidato combinado. Foi adicionado um teste de regressão em `routeros/flashwifi-edge.test.mjs`.

### Backup e rollback
- Backup byte-a-byte anterior à alteração: `event-preview/nuvem/executor-bancada.rsc.before-ack-recovery-20261222`.
- SHA-256 do backup: `5775F86B9274...` (o arquivo original foi preservado; hash completo disponível localmente via Get-FileHash).
- Para reverter somente este ajuste local, restaurar o backup sobre `event-preview/nuvem/executor-bancada.rsc` e reverter as alterações de `routeros/edge-eventos-hml.mjs` e `routeros/flashwifi-edge.test.mjs`. Não há rollback remoto porque nada foi publicado.

### Validação
- Teste focado `node --test routeros/flashwifi-edge.test.mjs`: **15 aprovados, 0 falhas**.
- Suíte completa `npm.cmd test`: **187 aprovados, 0 falhas** (183 Node.js + 2 testes do agente Python + 2 testes dos perfis HML), exit code 0, 6,94 s.
- `node --check` passou em `routeros/edge-eventos-hml.mjs` e `routeros/flashwifi-edge.test.mjs`; verificação de whitespace nos três arquivos alterados não encontrou espaços finais; `git diff --check -- .` retornou 0 (o projeto continua não rastreado pelo Git pai, portanto esse último comando não substitui comparação com baseline).

### Limites que permanecem
- Esta é uma correção conservadora para ACK incerto no executor candidato. Não prova idempotência física após reinício do RouterOS: se o equipamento reiniciar depois de criar a conta, mas antes do ACK, a sessão ativa pode desaparecer e o executor bloqueará a recuperação automática por não possuir a senha original. O estado requer reconciliação operacional.
- Não foram adicionados IDs duráveis de efeito no protocolo do claim/ACK, tombstones de revogação nem fencing distribuído de grant/revoke. A correção não cobre concorrência de múltiplos executores independentes nem restauração de backup do RouterOS.
- Não foi executado parser RouterOS nem teste no RB750r2. O arquivo editado é candidato local de HML, não o template comercial ativo. Não importar, instalar ou publicar sem ensaio em bancada e autorização específica.
- Nenhuma flag, migration, D1 remoto, secret, deploy, pagamento, WhatsApp ou equipamento foi alterado.
### Integridade dos arquivos da correção local
- Executor candidato modificado: `2AD2CBA02112A18AC316DAFD9D8772759636AF78196EC3503C8FE2A9AE3D5F2B`.
- Backup anterior: `5775F86B9274122EE94041F085BD160C397E76DEBEB3662A9F2AA10B16A2707F`.
- Builder HML: `35FEE070F30C5EA085EFDC19D8C25ADF88D2E254DDD97B9AD69C229EA6620A5F`.
- Testes do edge HML: `F7955C3772F61A13F36BA5FA963048347AD31CF2BBFA0AA09C22732ABD0920A4`.## Etapa 2 — contrato de recuperação pós-reinicialização — 22/12/2026

### Descoberta técnica
- A conta Hotspot local persiste no RouterOS e a propriedade `password` pode ser lida por script com permissão `sensitive`; não é necessário duplicar a senha em arquivo de texto. A leitura sensível exige confirmação da política do scheduler/script no firmware 7.21.4 antes da homologação.
- `limit-uptime` contabiliza o tempo total de login somando sessões. Portanto, uma retomada após reboot precisa zerar os contadores e definir o limite como `expires_at - now`. O vencimento absoluto continua sendo a autoridade final.
- A documentação oficial do RouterOS 7.26 descreve a leitura de senhas sensíveis, o reset dos contadores HotSpot e o uso de arquivos persistentes. A solução escolhida evita arquivo de senha e usa o próprio registro de usuário + diário de estado não secreto.

### Backend local implementado
- `event-preview/nuvem/fila.mjs`: nova função `recoverEventJob`.
- `event-preview/nuvem/worker.mjs`: nova rota autenticada `POST /device/events/recover`, body JSON limitado a 512 bytes.
- A recuperação aceita dois casos: (a) claim `granting` ainda válido, reapresentando o mesmo job; (b) sessão `active` já confirmada, emitindo um novo claim de recuperação, preservando o vencimento original.
- A recuperação só aceita claim atual/anterior conhecido, mesma sessão e dispositivo. A atualização condicional impede dois claims simultâneos.
- Eventos `active` e `paused` podem recuperar uma sessão que já estava ativa. Encerramento e expiração seguem para revogação. O ACK de grant foi ampliado para aceitar `paused`, pois a pausa preserva sessões já ativas; grants novos continuam bloqueados pela fila e pelo trigger.
- Se a resposta de `recover` se perder depois da reserva, repetir com o claim anterior devolve o mesmo claim. Depois do ACK, o claim anterior deixa de ser válido.

### Modelo local de diário físico
- Novos arquivos: `routeros/event-journal-model.mjs` e `routeros/event-journal-model.test.mjs`.
- O modelo representa diário persistente, conta HotSpot persistente e sessão ativa volátil (apagada no reboot).
- Fases: `prepared`, `applied`, `revoking`, `revoked`. Tombstone de revoke precede a remoção física e impede grant antigo.
- Senha não é gravada no diário: a recuperação reutiliza a senha guardada na própria conta HotSpot. O modelo simula esse acesso; não prova a política sensível do RouterOS.

### Testes
- `event-preview/nuvem/fila.test.mjs`: cobertura de reboot, novo claim, repetição de resposta perdida, pausa, encerramento, concorrência e expiração.
- `routeros/event-journal-model.test.mjs`: cobertura de falhas após prepare, criação de usuário, login, revoke e tombstone, além de conflito/corrupção.
- Teste focado após o último ajuste: **21 aprovados, 0 falhas** nos arquivos `fila.test.mjs` e `event-journal-model.test.mjs`.
- A suíte completa anterior à última alteração de sanitização do retorno do endpoint terminou com **192 Node.js aprovados, 0 falhas**, depois **2 testes Python do agente e 2 testes Python dos perfis HML aprovados**. A suíte completa será repetida após a integração final do executor RouterOS.
- `package.json` já inclui `routeros/event-journal-model.test.mjs` na suíte Node.

### Estado e limites
- Backend e modelo são alterações somente locais. Nenhuma migration remota, secret, deploy ou chamada a serviço remoto foi executada.
- O executor RSC ainda não consome `/device/events/recover` nem grava o diário persistente no RouterOS. Essa integração ficou especificada em `CODEX_RECUPERACAO_REINICIO_ROUTEROS.md`, com critérios de aceitação e limites.
- Não houve parser RouterOS, teste no RB750r2 ou alteração do scheduler. O hardware observado usa RouterOS 7.21.4 long-term; a documentação consultada é 7.26. Não presumir compatibilidade sem validar no firmware exato.
- Não há homologação física nem deploy. O fluxo atual permanece intacto até a etapa de integração e teste em bancada.


### Validação final independente da Etapa 2 — 22/12/2026
- Reexecução completa após sanitização do retorno do endpoint e inclusão do teste de recuperação após perda da resposta: `npm.cmd test` terminou com **193 testes Node.js aprovados, 0 falhas**, mais **2 testes Python do agente** e **2 testes Python dos perfis HML**, todos aprovados. Total: **197 verificações**, exit code **0**, 8,66 s.
- `node --check` passou em `fila.mjs`, `worker.mjs`, `event-journal-model.mjs` e `event-journal-model.test.mjs`.
- Verificação complementar dos sete arquivos alterados encontrou **zero espaços finais**. `git diff --check -- .` retornou 0; como já registrado, o workspace é não rastreado pelo Git pai, portanto esse comando não representa comparação completa com baseline.
- O teste do agente ainda registra o HTTP 400 simulado e um `ResourceWarning` de limpeza do urllib. Os dois testes Python terminam em `OK`; não são falhas.
- O backend e os testes continuam exclusivamente locais. O executor RSC não foi integrado ao endpoint, não houve parser RouterOS, teste físico, migration remota ou deploy.
