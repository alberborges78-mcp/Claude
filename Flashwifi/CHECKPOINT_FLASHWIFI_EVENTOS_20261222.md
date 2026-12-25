# Checkpoint de continuidade — FlashWiFi Eventos
**Data:** 22/12/2026  
**Projeto:** Implementar o modo EVENTOS utilizando o motor compartilhado do FLASHWIFI PAGO.  
**Ambiente:** HML/local.  
**Regra de negócio confirmada:** Pago e Eventos são modalidades mutuamente exclusivas. Somente uma modalidade pode estar ativa por vez.

## 1. Objetivo e arquitetura
- Preservar integralmente o FlashWiFi Pago já funcional.
- Implementar Eventos reutilizando o mesmo motor `flashwifi-edge`, sem criar executor paralelo.
- Alternar entre Pago e Eventos por coordenador de modalidade, com drenagem, revisão, ACKs e preservação de sessões.
- Nunca admitir novas concessões da modalidade inativa.
- Não derrubar automaticamente sessões já concedidas apenas pela troca de modalidade.

## 2. Correções locais concluídas nesta etapa
O Codex implementou e documentou:
- Fila de acessos manuais: criação e claim de novas concessões condicionados atomicamente ao modo Pago no HML coordenado. Revogações, expiração e encerramentos permanecem processáveis.
- Pix: confirmação do pagamento é preservada mesmo durante Eventos; a materialização da tarefa comercial só ocorre quando Pago estiver ativo. Cron/reconciliação recuperam confirmações pendentes, com idempotência e proteção contra concessões duplicadas.
- Auditoria persistente: tabela `flash_mode_audit`, com tentativas administrativas, revisões, resultados e transição aplicada na mesma transação D1 do coordenador.
- Prontidão: antes de iniciar a drenagem Pago → Eventos, a rota consulta `/readiness`; indisponibilidade ou resposta inválida impede início e preserva Pago.
- Operações manuais em trânsito e ACKs são considerados na conclusão da drenagem.
- A falta do binding Eventos permite consulta/auditoria/cancelamento de drenagem existente, mas impede novas admissões e conclusão da ativação.
- A configuração `EVENT_SHARED_EDGE` permanece desligada por padrão.

## 3. Validação independente executada em 22/12
Execução de `npm.cmd test` diretamente no computador Arte:
- Node.js: **146 aprovados**
- Python: **2 aprovados**
- Total: **148 aprovados**
- Falhas: **0**
- Código de saída: **0**
A saída incluiu avisos HTTP 400 e ResourceWarning no teste simulado de limpeza Hotspot; a suíte Python terminou com OK. Os logs de erro de provedores e ZapZap são cenários negativos esperados dos testes, não falhas da suíte.

## 4. Arquivos e relatórios
Relatório principal desta correção:
- `RELATORIO_CODEX_CORRECOES_COORDENADOR_HML.md`

Relatório de preparação D1:
- `RELATORIO_PREPARACAO_MIGRACAO_HML_20261221.md`

Parecer pré-bancada:
- `APROVACAO_TECNICA_PRE_BANCADA_EVENTOS.md`

Runbook:
- `RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md`

Auditoria de consistência e perfis HML:
- [RELATORIO_AUDITORIA_CONSISTENCIA_D1_E_PERFIS_HML.md](RELATORIO_AUDITORIA_CONSISTENCIA_D1_E_PERFIS_HML.md)

Backup HML:
- `backups/flashwifi-db-preview-before-mode-20261221.sql`
- Tamanho registrado: 22.506 bytes
- SHA-256 registrado: `FF0BC6632AE2E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`
- SHA-256 medido novamente em 22/12: `FF0BC6632AE0E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`. A divergência histórica segue sem referência independente da exportação.
- Importado em SQLite em memória com `PRAGMA integrity_check=ok`.

Arquivos locais alterados pela implementação Codex:
- `worker.js`
- `manual-access.mjs`
- `modalidade-hml.mjs`
- `modalidade-hml.sql`
- `worker.test.mjs`
- `event-preview/nuvem/convidados.test.mjs`
- relatórios/checkpoints correspondentes.

## 5. Estado do D1 HML
Banco Pago HML identificado:
- Nome: `flashwifi-db-preview`
- UUID: `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`
- Binding local: `DB` em `wrangler.preview.toml`.

Na leitura remota anterior:
- Tabela `flash_mode` ainda não existia.
- 6 concessões com status `active`, embora temporalmente expiradas.
- 6 pedidos `access_active`.
- 12 pedidos/pagamentos pendentes expirados.
- 20 checkout windows expiradas.
- 6 operações comerciais concluídas na fila.
- Nenhum registro foi apagado ou alterado.
Os ACKs históricos não comprovam o estado físico atual das sessões no MikroTik.

O SQL `modalidade-hml.sql` foi testado localmente em D1 isolado: primeira aplicação definiu `paid/revision 0/busy 0`; reaplicação preservou estado de teste `event/revision 7`. Não foi aplicado no D1 remoto.

## 6. Pendências técnicas importantes
1. Auditoria local concluída. Antes da ativação, ensaiar recuperação de ocupação `busy` presa, efeito confirmado apenas no D1 Eventos e resposta perdida após commit. A auditoria do Pago registra a troca, sem um diário por operação entre os dois D1.
2. Revisão local de `wrangler.bb.preview.toml` concluída. Mesmo Worker e UUID Pago, sem o controle e os três bindings. O perfil permite checkout, enfileiramento e nova concessão manual pelo fluxo legado, independentemente do modo persistido. Impedir seu uso no destino coordenado. Se BB for necessário ali, preservar o contrato de modalidade e validar a reconciliação das referências dos dois provedores.
3. Conferir no ambiente efetivo os bindings e serviços HML mapeados localmente:
   - `EVENTS_EDGE → EventEdge`
   - `EVENTS_GUEST → EventGuest`
   - `EVENTS_ADMIN → EventAdministration`
   - serviço Eventos `flashwifi-eventos-hml-1214`
   - D1 Eventos UUID `4eb5d268-6309-44c4-ab25-0fa270b08623`
   - conferir `EVENT_DB`, `EVENT_DEVICE_ID` e a identidade do roteador simulado/físico.
4. `EVENT_SHARED_EDGE=true` será necessário numa etapa HML autorizada para prontidão e integração. O TOML continua com `false`.
5. Revisar `EVENT_SINGLE_ENABLE`, origem, HMAC e credenciais via procedimento seguro, sem imprimir secrets.
6. Verificar consumidores RouterOS: comprovar um único consumidor real, inclusive processos/schedulers com nomes diferentes.
7. Validar sintaxe do candidato RouterOS no firmware exato da bancada.
8. Confrontar os seis grants/pedidos históricos com sessões, logs e ACKs do MikroTik antes de qualquer limpeza ou revogação.
9. Conciliar sessões `pending` e vínculos sem reserva, confirmados ou vencidos, que o readiness atual não conta. Definir a destinação do trabalho residual antes de reabrir a modalidade e conferir a remoção física em etapa própria.
10. Fazer ensaio de recuperação/rollback entre serviços, incluindo falha após efeito remoto e antes de persistir confirmação.

## 7. Limites e ações não realizadas
Até este checkpoint:
- Nenhuma migração SQL remota aplicada.
- Nenhum deploy/publicação de Worker.
- Nenhum secret lido ou alterado nesta etapa.
- Nenhuma alteração em produção.
- Nenhuma conexão ou escrita no MikroTik/Grandstream.
- `EVENT_SHARED_EDGE` não habilitado.
- Nenhum Pix real, envio WhatsApp real ou concessão física executados.
- Backup remoto foi exportado anteriormente para arquivo local; a exportação pode causar indisponibilidade temporária, mas não houve alteração lógica intencional dos registros.

## 8. Próxima sequência recomendada
1. Usar a [auditoria concluída](RELATORIO_AUDITORIA_CONSISTENCIA_D1_E_PERFIS_HML.md) para definir a proteção do perfil coordenado e o tratamento de operações com efeito remoto incerto.
2. Em etapa separada, corrigir as lacunas priorizadas e criar testes focados em perda de resposta, reinício e troca de perfil.
3. Executar novamente `npm.cmd test` e `git diff --check` limitado aos arquivos Flashwifi.
4. Confirmar a proveniência do backup Pago, estabelecer ponto de recuperação correlacionado do D1 Eventos e ensaiar a restauração do par em destinos isolados.
5. Apresentar relatório final de prontidão e pedir autorização específica para aplicar `modalidade-hml.sql` somente no D1 HML identificado.
6. Após migração autorizada, validar endpoints/admin HML e então preparar ativação controlada do edge compartilhado.
7. Homologar em bancada com dois aparelhos, Pago/Eventos alternados, ACK perdido, revogação, expiração, reinicialização, retorno ao Pago e validação RouterOS/Grandstream.
8. Deploy somente após homologação e autorização específica.

## 9. Instrução de retomada para o Codex
Leia este checkpoint e a [auditoria de consistência e perfis HML](RELATORIO_AUDITORIA_CONSISTENCIA_D1_E_PERFIS_HML.md) antes de retomar. A auditoria de 22/12 analisou apenas configuração e código locais e atualizou estes dois documentos. O parecer mantém a ativação bloqueada. A próxima etapa deve seguir as pendências da seção 6 e o plano de recuperação, sem repetir a auditoria. Migração remota, deploy, flags, secrets, equipamentos, troca de modalidade, Pix e WhatsApp reais permanecem fora da autorização desta etapa.


## Auditoria D1 distribuído e perfis HML — 22/12/2026
- Relatório: `RELATORIO_AUDITORIA_CONSISTENCIA_D1_E_PERFIS_HML.md`.
- Achado crítico: `wrangler.bb.preview.toml` tem o mesmo Worker name `flashwifi-api-homologacao` e mesmo D1 Pago HML, mas não declara `FLASH_MODE_CONTROL=exclusive` nem `EVENTS_ADMIN/EVENTS_GUEST/EVENTS_EDGE`. Como `usesModeControl` depende da flag ou de `EVENTS_EDGE`, esse perfil cai no caminho legado para checkout, webhook/reconciliação, cron, fila comercial e manual. Não publicar o Worker compartilhado usando esse perfil.
- Pago HML D1: `flashwifi-db-preview`, UUID `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`. Eventos HML D1: `flashwifi-eventos-hml-1214`, UUID `4eb5d268-6309-44c4-ab25-0fa270b08623`. Sem transação distribuída entre os D1.
- `flash_mode` e auditoria são atômicos somente no D1 Pago. `admitted` usa busy no Pago e chama Eventos separadamente; falha de resposta após commit remoto pode deixar resultado incerto. Crash antes do finally pode prender busy; resposta perdida com finally pode liberar busy apesar do efeito remoto.
- `/readiness` não cobre todos os estados: inclui sessões granting/active/revoking e alguns vínculos não confirmados, mas pode deixar sessões pending e vínculos não reservados. Outbox/inbox distribuído não foi encontrado.
- Rotas guest de sessão/request/verify e claim Eventos são coordenadas pelo Worker Pago no perfil correto; ACKs e callbacks prepared/observed são caminhos de finalização de operações em trânsito. Worker Eventos público retorna private_only quando exclusivo; os entrypoints privados confiam nos Service Bindings.
- Recomendações: bloquear publicação do perfil BB no Worker compartilhado; unificar configuração por ambiente ou fail-closed; ampliar readiness; criar recuperação distribuída com IDs/idempotência/outbox-inbox; reconciliar busy e efeitos incertos antes de troca.
- Hash local do backup confirmado: `FF0BC6632AE0E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`, 22.506 bytes. O valor antigo no checkpoint contém divergência documental; relatório registra o valor medido. Nenhuma nova exportação.
- Auditoria foi local/read-only: sem npm test nesta auditoria (nenhum código de aplicação alterado), sem SELECT remoto, sem D1 remoto, deploy, secrets, produção ou equipamentos.
- Próxima etapa: correção local do perfil BB (fail-closed/paridade) e readiness para estados pendentes, seguida de testes e revisão. Migração remota continua não autorizada.

## Correções locais de perfil BB e prontidão — 22/12/2026

- Ambos os manifestos Pago HML usam `worker-hml.mjs` e exigem `FLASH_MODE_CONTROL=exclusive`, `DB`, `EVENTS_EDGE`, `EVENTS_GUEST` e `EVENTS_ADMIN` antes das rotas ou do cron. O perfil BB também exige `BB_MTLS` e mantém o relay sandbox. Uma configuração incompleta retorna HTTP 503 ou rejeita o cron com registro do motivo. Os testes dos manifestos verificam a paridade e o destino compartilhado.
- A prontidão de Eventos usa uma única leitura por dispositivo. Inclui sessões `pending`, `granting`, `active` e `revoking`, vínculos com validade ou reserva vigente e códigos `sending`, `sent` ou `queued` ainda válidos. Encerramento, processamento de revogação e ACK continuam disponíveis com a configuração completa durante a drenagem.
- A recuperação distribuída foi interrompida antes de mudanças estruturais. `busy` segue sem identidade por operação e o commit de Eventos pode sobreviver à perda da resposta. A adoção de outbox/inbox exige idempotência no mesmo lote dos efeitos locais, controle de revisão no receptor e reconciliação com o efeito físico e os ACKs do executor. O relatório contém a proposta, os testes já disponíveis e os ensaios ainda necessários.
- Ativação e homologação pendentes. Migrações criadas nesta etapa: zero. Execução restrita ao workspace local, com flags de Eventos preservadas.
- Validação desta etapa: `npm.cmd test` com **179 testes aprovados** (175 Node.js, 2 agente Python, 2 configuração Python), **0 falhas** e código de saída **0**.
- Entrega: [RELATORIO_CORRECOES_CONSISTENCIA_D1_BB.md](RELATORIO_CORRECOES_CONSISTENCIA_D1_BB.md).

## Recuperação distribuída v1 para verificação de convidados

- Implementação local opt-in do `verify-v1` com ID estável no portal, outbox no D1 Pago, inbox no D1 Eventos e confirmação/cancelamento pelo cron. O lote receptor inclui a mutação de código, sessão e convidado. A troca continua bloqueada durante operações abertas e diante de ocupações legadas anônimas.
- Migrações locais `recuperacao-pago-001.sql` e `event-preview/nuvem/recuperacao-eventos-001.sql`. O relatório registra os SHA-256 e a sequência de rollout e rollback. Os manifestos locais mantêm o protocolo v1 desabilitado.
- A prova de deduplicação limita-se ao D1 da verificação. Homologação de estados físicos após queda do RouterOS, claims e vínculos versionados, WhatsApp e conciliação manual de registros legados continuam pendentes antes da ativação coordenada.
- `npm.cmd test` concluiu com **186 aprovados** (182 Node.js, 2 Python do agente e 2 Python de perfis), **0 falhas** e código **0**. `git diff --check -- .` retornou 0, com a limitação de o diretório do projeto estar não rastreado no Git pai.
- Nenhuma publicação ou conexão a D1 remoto, provedores ou equipamentos nesta rodada. [Relatório do protocolo](RELATORIO_PROTOCOLO_RECUPERACAO_DISTRIBUIDA_HML.md)

## Validação final do protocolo v1 — 22/12/2026
- Relatório: `RELATORIO_PROTOCOLO_RECUPERACAO_DISTRIBUIDA_HML.md`.
- Reexecução independente de `npm.cmd test`: **186 aprovados** (182 Node.js, 2 agente Python, 2 perfis HML), 0 falhas, exit code 0, 6,98 s. `node --check` passou nos módulos JS e Worker; `git diff --check -- .` retornou 0.
- Migrações locais e hashes conferidos: Pago `BE4A63CF12BEA80907CE8A745875CE1C8A1B70CEFAEB35EBD05C4F660483CECD`; Eventos `DCF2D4DFD6F88DF6E33ED8863F30E4C89159099794C8B9795C98972DA5EE59C6`.
- Ajustes de whitespace: removido espaço final isolado em `event-preview/nuvem/convidados.test.mjs` e excesso de linhas vazias no EOF de `worker.js`.
- Limite importante: recuperação distribuída implementada somente para a verificação de código do convidado (`verify-v1`), opt-in e desligada por padrão. Não abrange concessão/ACK físico, claims RouterOS, revogação física, vínculos, WhatsApp ou todo o fluxo Pix. Não declarar recuperação distribuída completa nem homologação.
- Nenhuma migration remota, deploy, secret, Cloudflare publicado, pagamento real, WhatsApp real ou equipamento foi alterado.
- Próxima etapa: revisão independente do protocolo v1, preparar ensaio isolado com as duas migrações e receptor/gateway compatíveis, depois especificar identidade durável e recuperação para claim/grant/revoke RouterOS antes de ampliar o escopo. Não habilitar flag nem publicar sem autorização específica.
## Correção local do ACK incerto do executor — 22/12/2026
- Diagnóstico: o candidato `event-preview/nuvem/executor-bancada.rsc` removia uma conta após falha/timeout do ACK `applied`, embora o D1 pudesse já ter confirmado a sessão. Também não reconhecia um grant já aplicado ao receber a mesma reserva novamente.
- Correção local: grant repetido reconhece apenas conta de propriedade exata e sessão ativa comprovada, não cria usuário nem faz novo login e repete apenas o ACK. Conta existente sem sessão comprovada/divergente permanece bloqueada para revisão. Falha incerta no ACK preserva a conta e a sessão. A remoção compensatória permanece restrita a falha de login anterior ao ACK.
- Builder ajustado: `routeros/edge-eventos-hml.mjs`. Teste novo: `routeros/flashwifi-edge.test.mjs`. Backup byte-a-byte: `event-preview/nuvem/executor-bancada.rsc.before-ack-recovery-20261222`.
- Validação: 15 testes focados do edge HML aprovados; suíte completa **187 aprovados, 0 falhas** (183 Node, 2 agente Python, 2 perfis HML), exit code 0. `node --check` e verificação de whitespace passaram. `git diff --check -- .` retornou 0, com a ressalva do workspace não rastreado pelo Git pai.
- Limite: não resolve reinício após criação de conta e antes do ACK, quando a sessão ativa desaparece e a senha aleatória não é recuperável. Não implementa fencing distribuído, ID durável de efeito ou tombstone de revogação. Sem parser RouterOS ou teste físico; somente candidato local HML. Não instalar/publicar.
- Nenhuma alteração remota, flag, migration, secret, deploy, pagamento, WhatsApp ou equipamento.
- SHA-256 executor candidato: `2AD2CBA02112A18AC316DAFD9D8772759636AF78196EC3503C8FE2A9AE3D5F2B`; backup: `5775F86B9274122EE94041F085BD160C397E76DEBEB3662A9F2AA10B16A2707F`.


## Etapa 2 — recuperação pós-reinicialização (22/12/2026)
- Backend local: `fila.mjs` e `worker.mjs` agora expõem `POST /device/events/recover`, autenticado, com body limitado, recuperação de claim em andamento, novo claim para sessão ativa após reboot, lease único e vencimento original preservado. Repetição após resposta perdida usa o claim anterior para recuperar o mesmo novo claim.
- ACK de grant aceita sessão em evento `active/paused`; o trigger existente revoga grants em trânsito ao pausar/encerrar e revoga sessões ativas ao encerrar.
- Modelo RouterOS local: `routeros/event-journal-model.mjs` e `.test.mjs`; diário sem senha, conta persistente, sessão volátil, reset de contador/limite restante simulado, tombstone antes do corte e bloqueio de grant atrasado.
- Testes focados: 21/21 aprovados. Suíte completa anterior ao último ajuste do retorno sanitizado: 192 Node + 2 agente Python + 2 perfis HML aprovados. Repetir suíte completa antes de fechar a etapa.
- Próxima implementação longa documentada em `CODEX_RECUPERACAO_REINICIO_ROUTEROS.md`: integrar diário e endpoint ao executor RSC, sem alterar Pago ou templates ativos. Requer política `sensitive` no scheduler/script para ler a senha do Hotspot; validar no RouterOS 7.21.4.
- Nenhuma alteração remota, migration, secret, deploy ou alteração no RB750r2. Sem parser RouterOS e sem homologação física.

- Validação final da Etapa 2: **193 testes Node + 2 agente Python + 2 perfis HML = 197 verificações aprovadas**, 0 falhas, exit code 0 (8,66 s). `node --check` nos quatro módulos JS alterados passou; sete arquivos verificados sem espaços finais. Sem deploy ou teste físico.
