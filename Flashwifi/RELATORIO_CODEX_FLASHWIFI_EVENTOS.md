# FlashWiFi Eventos | Continuidade em 21/12/2026

**Estado** — integração local de homologação implementada e desativada por padrão. O funcionamento físico do candidato ainda precisa ser comprovado. Nenhum deploy, escrita remota, mudança em secrets, equipamento, configuração de produção ou banco real.

## Referências e ponto de retomada

1. DIAGNOSTICO_MODO_EVENTO.md encerrou o diagnóstico inicial. ETAPA_01_PRESERVACAO_INVENTARIO.md registrou preservação e isolamento. As etapas seguintes já cobriram painel, contratos, recebimentos e piloto de código. A separação financeira e a identificação explícita de convidados continuam válidas.
2. RELATORIO_HML_EVENTOS_EXECUTOR_NATIVO.md relata concessão e revogação reais para um aparelho já identificado, com active/applied e closed/removed. Essa evidência vale para o executor anterior. RELATORIO_HML_EVENTO_FLUXO_UNICO.md, de 15/12, registra o encaminhamento via host do Pago e pendências de pré-login na VLAN 80. Não comprova o fluxo integrado atual.
3. CHECKPOINT_FLASHWIFI_2026-12-15.md não apareceu na raiz pesquisada. IMPLEMENTACAO_CHECKPOINT_20261221.md e RELATORIO_CODEX_FLASHWIFI_MIGRACAO.md documentam o edge comercial nativo, ACK, autenticação e identidade histórica. A pasta permanece sem arquivos rastreados no Git do diretório pai, main sete commits à frente da referência local. Não há diff versionado confiável da obra.
4. PLANO_CONSTRUCAO_FLASHWIFI_EVENTOS.md e a orientação atual substituem a decisão antiga de manter um executor independente. O relatório específico de reaproveitamento não foi encontrado. A retomada foi a ligação da sessão já validada ao edge, preservando o portal e os registros anteriores.

## Arquitetura e comparação

O código validado em convidados.mjs já consome o desafio, cria uma sessão e associa event_open_guests.access_id a event_cloud_sessions.id em lote. A sessão tem evento, equipamento, IP, MAC e prazo. O edge recebe uma reserva autenticada. O portal aguarda o ACK para mostrar acesso ativo. O encerramento usa o vínculo com o evento para fechar pendências e solicitar o corte das concessões atingidas.

| Responsabilidade anterior | Destino no candidato |
|---|---|
| Script flashwifi-eventos, agenda própria e guarda de concorrência | Um flashwifi-edge com a guarda existente. Ciclo pago primeiro, depois Eventos, com tratamento de erros separado. Não instala agenda. |
| Origem de Eventos e EVENT_DEVICE_KEY no roteador | Origem de homologação do Pago e authorized do Worker com token atual ou anterior. O vínculo interno não recebe esse cabeçalho. |
| POST público de claim e ACK do executor antigo | Funções comuns claimNext e sendAck. O Pago conserva GET /device/queue e POST /device/ack. Eventos usa POST nas mesmas rotas com ?source=event. Esse POST de consulta evita consumir uma venda por acidente em versão anterior que só aceita GET. |
| Criação do usuário Hotspot | Função provision extraída do comando do Pago. Mantém servidor, perfil, senha, limite e marca do Pago. Eventos informa usuário por sessão, perfil final e IP fixo da bancada. |
| Prova pré-login | Preserva prepared, observed, claim de vínculo, guarda de firewall, credencial temporária e validação DHCP/host. Usa o mesmo canal com parâmetro binding. |
| Login e expiração | Venda conserva conta MAC, trial e prazo comercial. Convidado exige login ativo confirmado na VLAN 80, nunca além do vencimento do evento. Limpeza local por marca própria continua disponível sem resposta da nuvem. |
| Revogação | Preserva removeOwned e o filtro de sessão, servidor, IP, MAC e marca. Conta com nome coincidente e identidade divergente impede ACK de remoção. Não usar limpeza global por MAC. |
| ACK e perda de resposta | Transporte compartilhado. A resposta do Pago continua em recordAck. Eventos preserva acknowledgeEventJob e tenta reenviar o mesmo ACK uma vez no candidato. Reserva de concessão incerta vencida passa a revogação. Uma remoção sem ACK pode ser reentregue. |
| Portal, WhatsApp, cadastro, contratos e recebimentos | Módulos existentes mantidos. Sem venda, pagamento ou recibo comercial por convidado. Sem alteração do HMAC, client_key ou telemetria. |

### Por que manter os dois registros existentes

device_queue.order_id é obrigatório, único e referencia orders. A fila comercial expressa uma venda e seu resultado. event_cloud_sessions guarda a sessão e a operação pendente, incluindo corte, com reserva de 30 segundos. Não foi criada fila, tabela, migração ou cópia de sessão. O edge compartilha consulta, autenticação, provisionamento e envio do ACK, com consultas distintas e regras de negócio próprias. Os dois bancos não formam uma transação distribuída.

O identificador de equipamento de Eventos vem exclusivamente da configuração do serviço HML. Este candidato pressupõe um único edge autorizado para essa bancada. Os tokens anteriores aceitos pelo Pago compartilham as permissões do dispositivo. Confirmar o mapeamento físico antes de ativar. Não generalizar para várias unidades sem vínculo inequívoco entre equipamento e evento.

## Arquivos da intervenção

- worker.js e wrangler.preview.toml — entrada autenticada limitada à origem de homologação e ao serviço privado EVENTS_EDGE. Falha no serviço não desvia o pedido para a fila paga.
- event-preview/nuvem/worker-web.mjs e shared-edge.mjs — entrada privada EventEdge. O fetch público não expõe essa entrada.
- event-preview/nuvem/worker.mjs e fluxo-unico.mjs — reutilização dos handlers de reserva, ACK e vínculo. Com EVENT_SHARED_EDGE ativo, os caminhos públicos antigos de reserva, ACK e vínculo único ficam desativados. O modo legado permanece disponível para retorno.
- event-preview/nuvem/wrangler.homologacao.toml — EVENT_SHARED_EDGE definido localmente como string false.
- routeros/edge-eventos-hml.mjs — buildEdgeHml() compõe em memória um modelo sanitizado para revisão a partir de flashwifi-edge.template.rsc e executor-bancada.rsc. Ambos os originais foram preservados. Não executa comandos no roteador. Não importar diretamente.
- event-preview/nuvem/convidados.test.mjs — regressões e integração com os handlers reais em memória.

## Testes e evidências

Base anterior de 110 Node e 2 Python. Execução intermediária de npm.cmd test com 114 Node e 2 Python. Após o último caso e ajuste no gerador, execução direta dos nove arquivos Node da suíte do package.json com **115 aprovados, zero falhas e zero ignorados**. Agente Python com **2 aprovados**. Total final de 117 testes locais, cinco a mais que a base. Sintaxe do worker-web.mjs verificada com Node e vínculos TOML conferidos localmente.

- Integração local com SQLite em memória e simulação do binding Cloudflare. A entrada do portal passa pelo Worker Pago. Dois navegadores, prova de vínculo, código incorreto, código correto concorrente, participantes, consentimento, espera, concessão, ACK e encerramento. Nenhuma linha comercial criada para os convidados.
- Autenticação principal e anterior, negativa sem credencial válida, origem alheia, método errado, canal desligado e exclusão mútua dos consumidores HTTP.
- Dois eventos simultâneos na camada de sessões, inclusive ID de sessão igual ao ID de um item pago. Revogação seletiva, perda da reserva de remoção, ACK antigo rejeitado, repetição aceita. Segundo evento, acesso pago e manual preservados, pagamento inalterado e snapshot idêntico. A regra de publicação do portal aberto bloqueia sobreposição na mesma VLAN. O teste não habilita duas publicações concorrentes nessa VLAN.
- Perda do ACK de concessão e encerramento durante a reserva conduzem a corte, sem segunda concessão. A suíte existente cobre expiração, pausa, Pix, identidade, evento contratado, cortesia, repetição de recibo e saldo concorrente.
- Verificação estática do gerador RouterOS e dos templates. Sem interpretação RouterOS, SMS, WhatsApp real, cobrança, serviço Cloudflare real ou novo ensaio de bancada. O teste de financeiro contratado é independente do ensaio do portal de cortesia.

## Pendências e procedimento futuro sob autorização

1. Preservar configurações, versões, D1 e estados das reservas. Validar sintaxe RouterOS, passagem das funções locais, duração do ciclo e uso de memória no RB750r2 isolado. Medir atraso das vendas durante falhas do serviço de Eventos. Os dois ciclos usam a mesma execução e uma espera de rede pode atrasar a próxima consulta.
2. Conferir mapeamento do dispositivo HML, certificado, DNS, firewall, perfis, VLAN 80 e banda no Grandstream. Validar disponibilidade dos bindings privados com a chave de ativação desligada. A implantação local não habilita o portal nem o envio real.
3. Em janela aprovada, drenar reservas e sessões legadas. Suspender a agenda antiga antes de habilitar o candidato, pois a limpeza local ocorre mesmo sem acesso à API. Não apagar o executor. Coordenar troca para o edge candidato e EVENT_SHARED_EDGE ativo apenas na bancada. Não executar dois consumidores.
4. Provar pré-login em dois aparelhos sem PC, código simulado e depois WhatsApp autorizado. Testar evento contratado e cortesia, identidade do participante, internet efetiva, prazo, corte seletivo, falha de rede, reinício e retorno ao Pago. Conferir venda, manual, totais e telemetria antes e depois. Medir o tempo até a revogação. Se os dois envios de ACK falharem depois de uma gravação remota, conferir divergência entre sessão ativa no D1 e remoção preventiva local.
5. Para retorno, interromper novas admissões, reconciliar cada reserva e conta pela marca, confirmar cortes, retirar o candidato e restaurar o edge anterior. Desligar o modo compartilhado e só então retomar o executor antigo após verificar ausência de concorrência. Preservar bancos, histórico e contratos. Publicação e operação física permanecem fora desta etapa.

## 21/12/2026 — Revisão de prontidão para bancada compartilhada

**Apto para revisão humana em bancada isolada. Ativação bloqueada.** Procedimento, autorização, evidências e retorno em [RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md](RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md). Sem acesso ao equipamento, publicação, alteração de configuração, D1 remoto, cobrança ou envio. Nenhuma homologação física nesta rodada.

- buildEdgeHml() gerou 20.495 bytes UTF-8 em memória, seis pontos de fetch, sem scheduler. Acrescentei em routeros/flashwifi-edge.test.mjs comparação do corpo Pago com o template descontando as três chamadas extraídas e conferência da ordem dos ciclos com tratamento separado. O teste existente cobre trechos do executor sanitizado, TLS, vínculo, ACK e corte. Verificação textual não executa RouterOS.
- npm test passou com 116/116 Node (zero falhas, cancelados, ignorados ou todo) e 2/2 Python, total 118/118. Simulação local de bindings e SQLite inclui colisão de IDs, encerramento seletivo e perda de reserva. Código operacional, filas, HMAC histórico e client_key intactos. Git do pai mostra a obra como não rastreada e outras mudanças preexistentes, sem limpeza.
- wrangler.preview.toml aponta EVENTS_EDGE, EVENTS_GUEST e EVENTS_ADMIN para HML. EVENT_SHARED_EDGE="false" no TOML de Eventos, fluxo único e simulação sem habilitação declarada, envio desligado por padrão. Estado remoto desconhecido. O vínculo do RB depende do EVENT_DEVICE_ID fixo e da exclusividade de credenciais aceitas pelo Pago. A guarda HTTP não suspende limpezas locais legadas.
- Pago primeiro não garante intervalo de 5 s. Vínculo só é consultado quando não há job de sessão, com risco de espera sob carga. Medir atrasos, expiração, recursos e corte no RB. Reserva Eventos de 30 s, repetição única do ACK e possível divergência active sem conta após perda das duas respostas exigem conciliação. O comentário identifica a sessão, a prova do evento exige cruzamento no EVENT_DB. Duas publicações simultâneas na mesma VLAN continuam bloqueadas.
- Próxima decisão exclusiva do responsável pelo Pago e pela bancada é autorizar a janela descrita na seção 1 do roteiro, incluindo drenagem, suspensão legada, troca temporária do único edge isolado, modo compartilhado e código simulado em HML, com restauração. Sem pré-requisitos ou se depender de deploy ou secrets, parar. WhatsApp real depende de autorização separada.

## 21/12/2026 | Preparação final da bancada, sem ativação

**Decisão: manter desativado.** [Roteiro revisado](RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md) e [ficha para preenchimento físico](CHECKLIST_EQUIPAMENTOS_BANCADA_EVENTOS.md). A revisão preservou o motor e o gerador. Alterações restritas aos testes em routeros/flashwifi-edge.test.mjs e event-preview/nuvem/convidados.test.mjs e à documentação.

### Evidências locais

- npm.cmd test executou a suíte npm test com saída 0. Node 120/120, zero falhas, cancelados, ignorados ou pendentes. Python 2/2. Total 122/122 frente a 118/118 no último checkpoint, com quatro testes novos.
- buildEdgeHml() produziu 20.495 bytes UTF-8 em memória, um único host HTTPS de homologação, seis instruções fetch com validação de certificado e sem redirecionamento, sem agenda embutida ou endpoint do executor anterior. Conferidos delimitadores e chamadas posicionais das sete funções. claimNext recebe 3 argumentos, sendAck 4, provision 7 no Pago e 8 no convidado com IP, paidCycle e guestCycle 5 cada, removeOwned 2 e prepareSingle 3. A verificação é textual. Não foi localizado interpretador RouterOS local. Passagem de funções, tipos, execução, TLS real e compatibilidade com a versão do equipamento continuam sem prova.
- TOMLs locais confirmam três destinos D1 distintos para Pago HML, Eventos HML e Pago de produção. Os três vínculos HML apontam ao serviço de Eventos. Compartilhamento falso, sem habilitação declarada de fluxo único ou envio. O candidato gerado usa HML. **Os templates originais de manual e telemetria usam produção** e estão excluídos da instalação de bancada. Exigir versões HML verificadas. A configuração remota, consumidores físicos e certificados não foram consultados.
- Autenticação e client_key validados com valores sintéticos, inclusive lista anterior e equivalência do HMAC de fallback. Nenhum valor real foi lido ou alterado. A exclusividade foi provada apenas para caminhos HTTP simulados e reservas concorrentes, sem garantia sobre scripts locais do roteador, tarefas Windows ou outros clientes com autorização válida.
- Integração local em SQLite: indisponibilidade injetada no serviço Eventos resulta em 503, preserva a primeira tentativa da venda e permite dois ACKs comerciais com um só grant. Expiração impede nova admissão. ACK de remoção antigo recebe 409, mantém revoking e permite recuperação após 31 s. O teste existente manteve E2, venda, manual e snapshot intactos no encerramento de E1. A propriedade no RB foi verificada somente no texto do candidato. Nenhum corte físico foi executado.
- Em relógio virtual, ocupação por ciclo de 100 ms só Pago, 300 ms ocioso e 350 ms concedendo, com intervalo de 5 s. Sob timeout ou primeira resposta de ACK perdida, intervalo de 10 s. Com duas respostas perdidas, 15 s. Hipóteses e contagens no roteiro. Isto demonstra risco de atraso mesmo com Pago primeiro. Não é medição de rede nem limite máximo. Reprovar se a operação exigir 5 s invariáveis. A reserva comercial vencida volta após 2 min na próxima consulta até o limite de cinco tentativas. A reserva de concessão de Eventos vencida segue para corte após 30 s.

### Próximo ponto de decisão

Identificar unidade isolada, AP, clientes A/B e limites de atraso e corte. As referências RB750r2/hEX lite, 7.21.4 long-term e GWN7660E não comprovam disponibilidade nem versão atual. Validar origem HML de todos os serviços e capacidade de restaurar a configuração inicial. Solicitar autorização específica de janela para testes de dispositivo, pausa de agendas isoladas, troca, flags e retorno. Deploy, secrets, mudanças de rede, cobrança ou mensagem real ficam fora dessa janela. Se faltar autorização ou prova de isolamento, não ativar. Restaurar também em caso de sucesso, na ordem da seção 3 do roteiro.

## 21/12/2026 | Latência do edge compartilhado

**Decisão de engenharia** — manter buildEdgeHml() inalterado. A alternativa foi implementada somente como transformação transitória em memória e simulação em routeros/latencia-eventos.sim.mjs, importada pelos testes. Não é um script instalável ou homologado. Nenhum executor, scheduler, Worker, esquema, HMAC ou token foi alterado. Nenhuma chamada de dispositivo foi feita.

### Onde a espera ocorre

1. A guarda de flashwifi-edge retorna quando há outra execução do mesmo nome. O job anterior pode ainda estar no ciclo de convidados. O intervalo entre disparos do scheduler não equivale ao intervalo entre chamadas GET /device/queue.
2. O ciclo comercial roda primeiro, incluindo expiração, GET e possível provisionamento e ACK. Os dois blocos têm tratamento de erro separado. Ele contém exceções, mas uma operação síncrona precisa retornar antes de o bloco terminar.
3. O ciclo de Eventos verifica contas expiradas e vínculos temporários. Pode enviar várias confirmações observed de até 3 s antes mesmo de consultar a sessão. A versão atual interrompe novos envios no laço após uma falha, mas pode acumular várias respostas lentas bem-sucedidas.
4. A consulta POST /device/queue?source=event herda idle-timeout=5s. Se vier um job, o roteador aplica ou remove e envia o mesmo ACK até duas vezes, cada vez com idle-timeout=5s. Sem job, pode consultar o vínculo e enviar prepared, ambos com duration=3s. Os dois caminhos são alternativos. Consultar vínculo só quando ocioso já permite espera sob carga.
5. A [referência oficial de fetch](https://manual.mikrotik.com/docs/cli-reference/tool/fetch/) consultada identifica a versão 7.26 e distingue inatividade de duração total. O histórico local identifica 7.21.4 long-term no RB750r2. Há uso preexistente de duration no candidato de vínculo, mas isso não prova duração de 1 s, tratamento de resposta parcial ou comportamento de DNS/TLS na versão alvo. Sem interpretador local ou ensaio no RB, não promover a mudança.

### Menor alteração avaliada

Somente no ensaio, usar duration=1s nas cinco operações de Eventos (consulta, ACK, observed, claim de vínculo e prepared). Separar o limite de ACK de Eventos no helper comum sem tocar na instrução comercial. Permitir apenas uma tentativa de observed por ciclo, conservando as outras guardas para processamento posterior conforme a validade. A limpeza local não é interrompida. Manter os dois envios do mesmo ACK e a identificação exata da sessão.

Cada caminho soma até quatro esperas de rede de Eventos no modelo, incluindo uma observação, uma consulta e dois ACKs ou as duas operações de vínculo. O orçamento teórico de 4 s não inclui custo local, varreduras, execução de firewall, carga do RB ou operações do Pago. O protótipo não pressupõe concorrência, cancelamento assíncrono ou novo consumidor.

### Medições do modelo determinístico

Janela de 300 s por cenário repetido, 60 disparos possíveis, primeiro em t=0. Se o job termina exatamente no disparo, o modelo aceita o novo ciclo. Essa convenção não garante margem física. Cada célula antes → ensaio. Ocupação é tempo virtual de um ciclo inteiro, intervalo é o maior entre inícios comerciais. Não houve medição de rede real.

| Cenário | Ocupação em ms | Intervalo em s | Consultas Pago | Disparos perdidos |
|---|---:|---:|---:|---:|
| Ocioso | 300 → 300 | 5 → 5 | 60 → 60 | 0 → 0 |
| Concessão normal | 350 → 350 | 5 → 5 | 60 → 60 | 0 → 0 |
| Consulta de Eventos sem resposta | 5100 → 1100 | 10 → 5 | 30 → 60 | 30 → 0 |
| Primeira resposta de ACK perdida | 5350 → 1350 | 10 → 5 | 30 → 60 | 30 → 0 |
| Duas respostas de ACK perdidas | 10250 → 2250 | 15 → 5 | 20 → 60 | 40 → 0 |
| Resposta contínua de 18 s sem pausa de 5 s | 18200 → 1100 | 20 → 5 | 15 → 60 | 45 → 0 |
| Seis observações e vínculo | 8200 → 3700 | 10 → 5 | 30 → 60 | 30 → 0 |
| Pago em 4 s e timeout | 9000 → 5000 | 10 → 5 | 30 → 60 | 30 → 0 |
| Pago em 4,2 s e timeout | 9200 → 5200 | 10 → 10 | 30 → 30 | 30 → 30 |

Entradas usuais de 100 ms por consulta e ACK, 50 ms de aplicação, silêncio até o timeout nas perdas. No cenário de vínculos, 900 ms por operação e nova carga a cada ciclo. A melhora nessa linha adia cinco observações por ciclo. Não mede drenagem de backlog. Em ensaio separado de 600 s sem resposta e 60 s de recuperação, o total passou de 72 para 132 consultas, 60 para zero disparos perdidos e máximo de 10 para 5 s.

### Riscos e alternativa caso falte margem

- Uma consulta legítima de 1200 ms termina no modelo original e fica incerta no ensaio. Se a reserva já foi gravada, não autorizar novamente por iniciativa local. Aguardar o tratamento da reserva de 30 s e a revogação seletiva existente. A repetição de ACK após commit foi testada com SQLite tanto para grant quanto para revoke, conservando uma sessão. Se as duas respostas se perderem após commit, continua possível o banco indicar active após a remoção preventiva da conta. Reconciliar antes de prosseguir.
- Uma observação por disparo dá, no melhor caso, 12 por minuto. Conferir validade das guardas, risco de espera dos últimos vínculos e impacto de respostas lentas. Não aceitar ganho comercial acompanhado de falha de identificação ou corte. Um limite menor não elimina o custo de trabalho serial.
- Alternativa se o ensaio físico não tiver margem: reservar o início de cada ciclo ao Pago, medir tempo decorrido e admitir somente operações de Eventos que caibam no orçamento residual com margem de segurança. Reservar antecipadamente espaço para concluir os ACKs antes de retirar um job. Manter limpeza local e monitorar atraso de cortes. Não abandonar uma concessão iniciada. Essa alternativa depende de relógio e limites de fetch validados no firmware alvo e também não garante 5 s sob carga comercial arbitrária.
- Antes de qualquer promoção, validar em ambiente autorizado e isolado a sintaxe do candidato, timeout em DNS, conexão, TLS e resposta parcial, tempos p95/p99 de ACK e consulta, carga de vínculos, tempo de corte e pior intervalo comercial. Exigir limites aprovados e evidência de que a janela de 1 s é viável. Se periodicidade rígida de 5 s for condição de operação, manter a integração bloqueada até prova adequada. Retorno local consiste em continuar usando o gerador original, nunca o artefato transitório de teste.

### Resultado final da suíte de latência

npm.cmd test (npm test) retornou 0. Node 124/124, zero falhas, cancelados, ignorados ou pendentes. Python 2/2. **Total 126/126**, quatro testes a mais que a base 122/122. Três em routeros/flashwifi-edge.test.mjs verificam integridade do protótipo, matriz temporal e indisponibilidade prolongada. Um em event-preview/nuvem/convidados.test.mjs descarta a primeira resposta após commit e repete o ACK com o mesmo identificador e reserva. Nenhuma homologação de firmware foi executada.

## 21/12/2026 | Decisão vigente — modalidades exclusivas

O proprietário confirmou que Pago e Eventos nunca operam simultaneamente. Esta seção substitui as recomendações anteriores de polling simultâneo e a exigência de duas modalidades vendendo ou concedendo juntas. Uma sessão anterior pode continuar pelo prazo concedido. A troca não autoriza encerrar sessão, evento ou contrato.

**Recomendação:** manter um único flashwifi-edge. Não adotar duration=1s nem um orçamento dinâmico. A concorrência entre consultas que motivou esses experimentos deixou de ser requisito. Os modelos latencia-eventos.sim.mjs e orcamento-eventos.sim.mjs são históricos e não são usados pelo gerador. Os prazos de rede originais permanecem. Em paid, a parte de Eventos não faz fetch. O custo de verificação local e a leitura de modalidade ainda existem. Não há prova física de intervalo fixo de 5 s.

### Implementação local

- modalidade-hml.sql cria uma única linha em flash_mode no D1 Pago HML. mode aceita paid, event, drain-paid ou drain-event. A instalação inicial escolhe paid como padrão conservador, somente em bancada previamente drenada. Reaplicação preserva a decisão. revision impede confirmação concorrente ou atrasada. busy acompanha admissões e chamadas ao outro serviço. Não há migração executada em banco remoto.
- modalidade-hml.mjs e worker.js usam a autenticação administrativa existente em /admin/api/mode, restrita à origem HML. Uma solicitação inicia a drenagem. A confirmação é separada e exige a revisão atual. O destino anterior cancela a drenagem. Novas admissões são suspensas nos dois estados de transição. Início e fim não podem ocorrer com operação protegida em curso. A escolha não vem do cliente.
- Na fila comercial, o UPDATE da reserva confere novamente modalidade e revisão. Uma consulta que leu um estado antigo não pode reservar depois da troca. GET /device/queue serve também para descobrir o modo sem ping extra. Fora de paid devolve item nulo. Sessão de pagamento e criação de pedido permanecem bloqueadas fora de paid. Status, conciliação, webhook, ACK, manual e telemetria continuam disponíveis. Confirmações tardias podem deixar vendas pendentes para o próximo período Pago. Não há geração de pedidos financeiros por convidados.
- worker-web.mjs, shared-edge.mjs e fila.mjs de event-preview/nuvem preservam o banco de Eventos. EventGuest é a entrada privada do fluxo único. Na configuração exclusiva o host público de Eventos não pode contornar o coordenador. A configuração local de ambos os Workers HML indica FLASH_MODE_CONTROL=exclusive. O compartilhamento permanece desabilitado por padrão no arquivo de Eventos. Não publicar os arquivos isoladamente. Sem binding obrigatório, o coordenador recusa novas admissões. tela-fluxo-unico.js mostra pausa quando não existe evento elegível durante a modalidade event. A tela gerada e a página instalada precisam de conferência posterior.
- routeros/edge-eventos-hml.mjs mantém uma única guarda e consulta de decisão. O modo não fica salvo no roteador. A rotina local de expiração e limpeza segue executando mesmo com erro de consulta. Somente event aceita reservas de convidados. drain-event permite consultas de revogação, sem novos grants ou preparação de vínculo. O candidato local gerado tem 20.823 bytes. Não foi instalado, importado ou executado pelo RouterOS.

### Garantias da troca e limites

Pago → Eventos espera o ACK de toda venda já reservada. Vendas pendentes ficam preservadas. Uma venda ativa não é removida. Para recuperar um claim pago abandonado, cancelar a drenagem e reconciliar na modalidade original. Eventos → Pago aguarda a resolução de granting, active, revoking e de vínculos temporários já preparados ou reservados. Um evento com cliente ativo impede a conclusão até vencimento ou encerramento explícito. A fila em manutenção processa expiração e entrega somente revogações. Pendências sem reserva conservam a validade original. Reentrada futura pode processá-las se ainda forem elegíveis. O operador deve conferir o evento antes de reabrir.

A decisão é persistente. Não existe transação distribuída entre os dois D1 e o MikroTik. Em queda durante atualização do contador de operações, busy pode permanecer positivo. A troca fica bloqueada para reconciliação. Não zerar automaticamente nem supor que o roteador executou uma ação pelo simples fato de haver ACK no banco. A reversão exige leitura de estados e os passos da seção 2 do [runbook](RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md). Ao restaurar o legado, restaurar versões, flags e vínculos compatíveis sem rodar dois consumidores.

### Evidências de exclusividade

Os testes de convidados usam os handlers do Worker, dois SQLite em memória, relógio controlado e serviços simulados. Cobrem concorrência de comandos administrativos, revisão obsoleta, bloqueio de configuração incompleta, requisição em trânsito, venda reservada com ACK tardio, conta paga preservada, venda pendente sem incremento de tentativas, entrada de Eventos bloqueada em paid, sessão de convidado preservada em drenagem, revogação com retransmissão, encerramento durante reserva, retorno após indisponibilidade e cancelamento. O reinício é simulado com novas consultas sem estado local e reaplicação do esquema. O teste estático do edge confere a seleção de modo e as guardas anteriores aos fetches. A regressão de isolamento agora estabelece a sessão comercial antes da transição para Eventos. Não se presume operação simultânea.

**Condição para bancada:** validar em ambiente isolado a migração e a combinação de versões, exclusividade de consumidores, firmware, autenticação e retorno. Exigir zero reservas da modalidade inativa, zero concessões duplicadas, zero consultas de Eventos pelo edge em paid, nenhuma revogação disparada pela troca, integridade financeira e identidade histórica inalteradas. Não aprovar se houver trabalho incerto, bloqueio persistente ou cliente real. Sem deploy, alteração de secrets, produção, MikroTik, cobrança ou D1 remoto.

**Resultado final desta revisão:** npm.cmd test (npm test) com saída 0. Node 132/132, zero falhas, cancelados, ignorados ou pendentes. Python 2/2. Total 134/134, oito casos a mais que a base 126/126. Conferidos também os TOMLs locais, sintaxe JavaScript de worker-web.mjs e tela-fluxo-unico.js. Sem homologação física.


## 21/12/2026 | Parecer pré-bancada — ativação bloqueada

Parecer em APROVACAO_TECNICA_PRE_BANCADA_EVENTOS.md. Contratos locais alinhados, versões remotas desconhecidas. Corrigir a interpretação anterior de falha incerta. admitted libera busy em finally se a chamada rejeita, mesmo sem prova do resultado. Claims Pago vencidos não são reciclados em drain-paid. Readiness não cobre pending. A API não mantém histórico de transições. O código Pago contém destinos de produção condicionais. Consumidor único e parser alvo ainda sem prova. npm test 136/136 (134 Node e 2 Python).


## 21/12/2026 | Fechamento técnico pré-bancada

[Parecer consolidado em 15 seções](APROVACAO_TECNICA_PRE_BANCADA_EVENTOS.md). A versão anterior permanece no anexo. Validação local aceita com ressalvas. Ativação bloqueada. A execução atual de npm test retornou 0 com 134/134 Node e 2/2 Python, total 136/136. Testes complementares em SQLite em memória confirmaram a preservação do estado na reaplicação e a aceitação de revision negativa pelo esquema. Exigir conferência da faixa antes do uso. O candidato gerado em memória contém 20.823 bytes e seis pontos de fetch. Sem prova física.

O primeiro passo recomendado foi reduzido à autorização de leitura do D1 Pago HML. A aplicação do SQL exige outra decisão, somente se necessária. Não iniciar troca com EVENT_SHARED_EDGE=false. O Git do pai não rastreia arquivos nesta pasta. Preservar cópias controladas para retorno. Nesta rodada houve apenas atualização dos três documentos, sem alteração funcional ou remota.
