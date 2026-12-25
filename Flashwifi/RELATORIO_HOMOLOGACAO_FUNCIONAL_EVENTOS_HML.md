# Homologação funcional de Eventos HML

**Ensaio local aprovado. Homologação do evento remoto pendente.**

Evento solicitado **HML Cortesia 175924**, ID `d502b3eb-78a6-4298-acb3-90e470fcc99d`. O ensaio reproduziu o ID e o nome em um registro sintético de cortesia, com horário e demais dados fictícios. O registro existente da Cloudflare não foi modificado.

## Identificação do ambiente

| Componente | Destino esperado em HML | Evidência nesta execução |
| --- | --- | --- |
| Coordenador | `https://flashwifi-api-homologacao.alberborges78.workers.dev`, Worker `flashwifi-api-homologacao`, D1 `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b` | O perfil HML cadastrado e o TOML identificam o alvo. O Severino confirmou a versão `b8b02a02-b828-4672-ac19-f53ebeb6f2c9` com 100% do tráfego. O D1 da versão ativa não pôde ser consultado. |
| Eventos | `https://flashwifi-eventos-hml-1214.alberborges78.workers.dev`, Worker `flashwifi-eventos-hml-1214`, D1 `4eb5d268-6309-44c4-ab25-0fa270b08623` | O TOML e os service bindings esperam esse destino. A versão ativa, seus bindings e o registro do evento no D1 ficaram sem confirmação nesta execução. |

A consulta de deployments pelo Wrangler falhou para os dois Workers por falta de credencial Cloudflare no modo não interativo. Também não havia sessão de navegador acessível nesta execução. Como a confirmação de URL, Worker e D1 é pré-requisito para testar a API publicada, não houve chamadas ao aplicativo remoto para cadastrar, publicar, gerar códigos, conceder acesso ou encerrar o evento. O encerramento do evento existente poderia retirar sessões reais e, por isso, foi ensaiado somente no ambiente descartável.

## Rotas e contratos auditados

| Operação | Rota e contrato no código |
| --- | --- |
| Cadastro e consulta administrativa | `GET /admin/events/cadastro/` para a tela. `GET /admin/events/cadastro/dados` para dados. `POST .../dados` recebe ID, nome, local, horário, indicação de cortesia e demais campos. O coordenador autentica o operador, valida a origem dos POSTs e encaminha a `EVENTS_ADMIN → EventAdministration`. |
| Administração dos convidados | `GET /admin/events/convidados/` e `GET .../dados` exibem a tela e o inventário. `POST .../controle` recebe `{id, action}` e admite `publish`, `pause`, `resume` e `end`. Publicar exige janela válida de até 24 horas. |
| Portal coordenado do convidado | No coordenador, `POST /fluxo-evento/atual` e `POST /fluxo-evento/<id>/{session,state,request,verify,verify-v1}`. Usa origem configurada, sessão do navegador e vínculo validado. `request` exige formulário e aceite. `verify` exige código de seis dígitos, vinculado ao cadastro e à sessão. A revisão `verify-v1` usa também identificador de operação. O preflight usa `OPTIONS`. |
| Portal direto de Eventos | `GET /convidados/` e `GET /convidados/<id>` servem o fluxo legado quando habilitado. As ações `session`, `state`, `request` e `verify` são POST. No modo compartilhado/exclusivo, o código atual bloqueia a entrada pública direta e usa o coordenador. |
| Concessão e revogação | A integração do dispositivo acessa a fila e confirma resultados por meio de `EVENTS_EDGE → EventEdge`. O painel só exibe encerramento confirmado após o ACK de remoção. As chamadas e os ACKs do ensaio foram simulados. |

Referências locais [coordenador](worker.js), [roteamento Eventos](event-preview/nuvem/worker-web.mjs), [administração](event-preview/nuvem/admin-eventos.mjs), [convidados](event-preview/nuvem/convidados.mjs) e [fluxo único](event-preview/nuvem/fluxo-unico.mjs).

## Testes executados e resultados individuais

| Teste | Resultado e evidência |
| --- | --- |
| Administração de cortesia | **Aprovado localmente.** Cadastro pela API retornou HTTP 201, publicação local retornou HTTP 200 e a consulta administrativa retornou o mesmo ID e nome. Após reabrir o banco, o total da cortesia continuava zero. |
| Origem, sessão e formulário | **Aprovado localmente.** Origem incorreta retornou 404, preflight autorizado retornou 204, sessão inválida e prova cruzada retornaram 403, e formulário sem aceite retornou 400 nos testes do módulo. |
| Dois convidados fictícios | **Aprovado localmente.** Duas sessões de navegador e dois dispositivos fictícios registraram dois convidados. O simulador recebeu dois códigos e a chamada de rede externa permaneceu bloqueada, com zero tentativas observadas no cenário identificado. |
| Código incorreto, repetição e expiração | **Aprovado localmente.** Código incorreto não liberou acesso. Reenvio concorrente da mesma verificação não duplicou convidados ou concessões. A suíte também confirmou expiração e invalidação por suspensão. |
| Duas sessões simultâneas | **Aprovado localmente.** Duas concessões independentes receberam ACKs simulados e foram confirmadas ao mesmo tempo no SQL no estado `active`. |
| Encerramento e revogação | **Aprovado localmente.** O comando local retornou HTTP 200. A fila produziu duas revogações e aceitou dois ACKs de remoção. O portal retornou `closed`, o painel reportou zero ativas e zero pendentes e a fila ficou vazia. A suíte também cobriu a ausência de ACK, que mantém a situação em revisão. |
| Persistência após reabrir o banco | **Aprovado em SQLite descartável.** Persistiram dois convidados, duas sessões fechadas e dois códigos usados com digest removido. `PRAGMA integrity_check` retornou `ok`. |
| Persistência remota no D1 do evento existente | **Pendente.** A consulta remota requer acesso de leitura habilitado para HML. A persistência comprovada acima ocorreu no banco local de ensaio. |
| Produção e efeitos externos | **Sem efeitos da execução.** As consultas de infraestrutura foram dirigidas a HML. Nenhum endpoint ou credencial de Production foi usado. O cenário local deixou vazias as tabelas de pagamentos, pedidos, fila e concessões de Pago. Nenhuma mensagem real, ativação física, exclusão de registro remoto, deploy ou alteração de bindings ocorreu. |

A suíte existente passou com **79 de 79** testes. O cenário adicional com o ID e nome solicitados passou com **1 de 1**. [Evidência da suíte](.wrangler/codex-hml-funcional-testes.tap) · [evidência do cenário identificado](.wrangler/codex-hml-funcional-evento.tap).

## Falhas e próximo passo

A falha observada foi de acesso à verificação remota de metadados, e não uma falha funcional demonstrada da API publicada. O estado, a janela e as sessões do evento existente no D1 ainda precisam ser confirmados.

Restabelecer um canal de leitura autorizado em HML e confirmar as versões dos dois Workers, seus bindings, o D1 de Eventos e a linha do evento pelo ID. Conferir os controles de WhatsApp e do executor antes de qualquer escrita. Se o evento estiver expirado, tiver sessões operacionais ou exigir executor físico ou envio real, manter o evento intacto e registrar o bloqueio. Só repetir o fluxo remotamente quando houver prova de isolamento e modo simulado autorizado.
