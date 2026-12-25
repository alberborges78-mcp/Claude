# FlashWiFi — diagnóstico técnico do Modo Evento

**12/12/2026, 20h57, horário de Brasília (UTC−03)**  
Diretório confirmado em `C:\Users\Alecrim\Claude\Flashwifi`.

**Parecer — viável com condições.** A infraestrutura local oferece portal, API, persistência e provisionamento por MAC. Antes de liberar um piloto, é preciso provar que o participante recebe o código sem dados móveis, que o roteador encerra o acesso no horário mesmo com o agente indisponível e que o evento não interfere em vendas. O Grandstream será o único responsável pela banda.

## 1. Escopo e Git

Inspeção estática local. A única escrita autorizada é este relatório. Nenhum script operacional, teste, consulta ao D1, acesso a equipamento, envio de mensagem ou deploy foi executado. Não encontrei AGENTS.md na pasta do projeto nem na raiz Git.

A raiz Git é `C:\Users\Alecrim\Claude`. A branch main aparece sete commits à frente da referência local origin/main, sem atualização remota. Há arquivos modificados, exclusão e itens não rastreados em projetos vizinhos. Flashwifi aparece como diretório não rastreado (`?? ./`), com zero arquivos listados por git ls-files no escopo. O Git avisou que não pôde ler o ignore global. Não há base versionada local para comparar a pasta com a publicação ou reverter mudanças pelo Git. Não adicionar a árvore inteira, que contém material sensível e cópias históricas.

## 2. Arquitetura e evidência de produção

O manifesto identifica o conjunto destinado à produção. O histórico de 07/12 registra homologação do painel Starlink em produção. Esses indícios não comprovam igualdade entre os arquivos atuais e o pacote remoto. Não foi possível determinar a versão ativa do agente, do HTML instalado no Hotspot ou do esquema remoto apenas por leitura local.

| Componente | Arquivos e função |
|---|---|
| Cloudflare | `wrangler.production.toml` seleciona flashwifi-api, entrada `worker.js`, ativos `./portal` via ASSETS com Worker primeiro, D1 flashwifi-db via DB, mTLS para BB e agendamento a cada minuto para reconciliação. |
| Portal | `portal/index.html`, `portal/portal.js`, `portal/qr.js` e `portal/carousel-public.js` compõem a experiência de planos, Pix e consulta de acesso. `portal/site/` atende o site institucional em host dedicado. Preservar a separação dos hosts. |
| Administração | `worker.js` atende /admin/, /admin/plans e APIs. `dashboard.mjs` consulta indicadores, vendas, exportações e telemetria. `dashboard-page.mjs` monta a interface e importa `starlink-ui.mjs`. `starlink-costs.mjs`, `manual-access.mjs` e `portal/carousel-admin.js` cobrem custos, acessos manuais e carrossel. |
| Pagamentos | O manifesto escolhe Banco do Brasil. O Worker contém também Mercado Pago. `webhook-relay/api/bb-pix.mjs`, `mercadopago.ts` na mesma pasta e `webhook-relay/vercel.json` indicam um relay separado. Confirmar assinaturas de notificações e destino efetivo em etapa autorizada. |
| Rede | `iniciar-hotspot-producao.py` referencia `hotspot-agent.py`. O agente consulta o Worker e opera o Hotspot pela API REST do MikroTik. `hotspot/login.html` local redireciona para homologação e envia MAC no fragmento. Não tratá-lo como cópia instalada. `MikroTik_Config_Guia.md` e `mikrotik-setup.py` são referências de configuração. |
| Evidências | `HISTORICO_COMPLETO_FLASHWIFI_STARLINK_2026-12-07.md` documenta o painel e a migração Starlink. Os checkpoints de novembro descrevem etapas anteriores. |

Fora da seleção direta do manifesto estão `wrangler.preview.toml`, `wrangler.bb.preview.toml`, `dashboard-stage/`, `bb-producao-candidato/`, `*-candidate/`, `portal-before-*/`, `before-*/`, `*.before-*`, `worker.before-bb-relay.js`, `hotspot-agent.trial-candidate.py`, `portal-cativo-backup-*/` e `BACKUP_EVOLUCAO_STARLINK_*/`. Não misturar essas cópias com os fontes principais. Arquivos de teste, caches e scripts de ajuste também não demonstram execução em produção.

## 3. D1 — modelo reconstruído dos arquivos

| Fonte | Estrutura observada |
|---|---|
| `schema-preview.sql` | plans → orders → payments, device_queue e access_grants. Cada uma das três últimas tabelas exige pedido único. webhook_events deduplica eventos do provedor. A fila usa pending, claimed, completed e failed. |
| `checkout-windows.sql`, `order-contacts.sql` | checkout_windows controla a janela por cliente. order_contacts associa e-mail do pagador e nome do plano ao pedido. |
| `payment-reconciliation.sql`, `plan-admin.sql` | Adições de provider_checked_at a payments e description a plans. |
| `manual-access.sql` | manual_access guarda equipamento, MAC, IP, nome, justificativa, operador, duração de 60 a 86.400 segundos, estado e datas. Índice único por equipamento e MAC enquanto aberto. |
| `dashboard-telemetry.sql`, `dashboard-asset-names.sql`, `portal-carousel.sql` | dashboard_telemetry, dashboard_asset_names e portal_carousel. |
| `starlink-costs.sql` | starlink_settings, starlink_cycles e operational_expenses. |

O esquema de preview é uma referência parcial. Conferir posteriormente catálogo, índices, formatos de datas e migrações aplicadas antes de propor SQL definitivo. Não reaplicar scripts históricos. Não foram identificadas tabelas específicas de eventos ou de verificação por WhatsApp nesses arquivos.

## 4. Autenticação e liberação atuais

1. O portal lê o MAC informado no fragmento ou recupera o identificador local. Consulta /plans. O MAC informado pelo navegador é uma indicação do dispositivo e pode ser alterado. Não comprova identidade pessoal.
2. /payments/session valida formato do MAC e identificador de sessão. O Worker abre uma janela normal de dois minutos com nova tentativa prevista em dez minutos, com exceções para expiração do pedido e bancada. Essa janela controla o checkout.
3. /payments/orders cria ou retoma o Pix. Ao copiar o código, o portal tenta abrir o login local com usuário de trial derivado do MAC e retorno ao portal. Há opção de liberação manual pelo link quando a cópia falha. O contador do navegador pode usar até 120 segundos. A concessão real depende do Hotspot. A validação do agente exige login MAC e aceita trial desabilitado ou configurado para 2 minutos com reinício em 10 minutos. Confirmar a configuração efetiva.
4. O portal consulta /payments/status e pode pedir /payments/reconcile. Notificações e reconciliação periódica permitem confirmar o pagamento e enfileirar o pedido. O Worker reserva trabalho para o dispositivo, controla tentativas e recupera reservas vencidas. A seleção comercial exclui MACs com acesso manual em concessão, ativo ou em revogação.
5. O agente usa autenticação Bearer no Worker e Basic na API local. Consulta /device/queue em ciclo com pausa de cinco segundos. Valida MAC, pedido e duração de até 24 horas. Cria usuário vinculado ao MAC com limit-uptime e vencimento absoluto no comentário, remove o trial correspondente e renova o host quando aplicável. Reconhece repetição do mesmo pedido e recusa conta conflitante. /device/ack informa o resultado. O portal deriva a validade da concessão e de ends_at.
6. O agente verifica vencimentos e remove sessões e contas expiradas. Tempo acumulado de uso e prazo de calendário são diferentes. O ACK de provisionamento não comprova tráfego, conexão efetiva ou desconexão.
7. O painel usa HTTP Basic sobre HTTPS em produção. A identificação compartilhada limita a atribuição individual. Há /portal/manual-status, /device/manual-queue, /device/manual-ack e /device/telemetry no Worker. O laço principal do agente analisado só consome a fila comercial. Identificar eventual outro serviço antes de depender dessas rotas.

Referências de leitura em `portal/portal.js` (25–64, 205–212, 320–377, 433 em diante), `worker.js` (294–327, 502–682, 1024–1060, 1117 em diante) e `hotspot-agent.py` (46–173 e laço principal).

## 5. Proposta de Modo Evento

**Isolamento.** Manter comercial como padrão e preservar seus contratos, cron, preços, relatórios, filas e regras de trial. Criar uma rota /evento e APIs /events/*, com administração protegida em /admin/api/events. Preferir SSID/VLAN e contexto Hotspot próprios, mapeados no servidor para equipamento e evento. Um parâmetro de URL não deve ativar gratuidade na rede comercial. Sem contexto confiável, negar apenas a concessão de evento. Não criar pedidos de valor zero.

**Participação.** Exibir evento, horário de término, aviso de privacidade, nome completo e WhatsApp normalizado em formato internacional. Oferecer opção comercial separada, desmarcada e dispensável. Registrar escolha e versão do texto. Permitir retirada posterior sem encerrar a internet. A verificação comprova acesso ao número naquele momento, sem validar o nome civil.

**Vínculo de rede.** Um componente confiável local deve confirmar o host observado no MikroTik e associar equipamento, rede, MAC e IP a um desafio curto de uso único. Validar esse vínculo no servidor antes de provisionar. Revalidar em troca de dispositivo. Não autorizar por MAC, IP ou armazenamento do navegador isoladamente.

**Persistência nova e aditiva.** Propor events (rede, início, fim, fuso, estado e política), event_participants (nome, telefone protegido e índice por HMAC para deduplicação), event_challenges (validade, tentativas, consumo), event_consents (histórico de escolhas e versões), event_sessions (participante, dispositivo, prazo e estado), event_jobs (conceder ou revogar com chave idempotente) e event_audit (histórico cronológico). Usar identificadores opacos, horários UTC e índices por evento, estado e vencimento. Garantir atomicamente consumo único e uma concessão aberta por dispositivo no escopo definido.

**Execução.** Consumidor isolado com permissões próprias e contas identificadas por evento. Verificar conflito com acesso pago ou manual na criação e na execução. Em colisão preservar o acesso existente e registrar recusa. Se o mesmo Hotspot for compartilhado, exigir arbitragem que proteja também compras iniciadas durante o evento. Não reutilizar rotinas que removam sessões comerciais. Separar métricas de participação das vendas e dos custos por acesso pago.

**Encerramento.** Calcular vencimento como o menor entre fim do evento e início mais duração permitida. Rejeitar trabalhos atrasados. Impor vencimento absoluto local independente da nuvem, validando em bancada mecanismo compatível com o RouterOS instalado, inclusive após reinício. Complementar com reconciliação periódica e encerramento administrativo. Bloquear novas entradas, desconectar apenas sessões do evento e remover suas contas. Repetir falhas, alertar e distinguir revogação solicitada de confirmação física. Não aprovar piloto sem comprovação desse corte.

**Banda.** Exclusivamente Grandstream. Não criar limites de velocidade no Worker, no agente, em filas de tráfego ou em perfis MikroTik. Validar no Grandstream a associação do SSID à política desejada e a ausência de limitação concorrente no caminho do evento.

## 6. Integração ZAPZAP

Viabilidade condicional. Não foi identificado cliente ZAPZAP nos componentes principais examinados. A disponibilidade de API, suporte a códigos de autenticação, limites, custos, ambiente de testes e garantias de entrega permanecem desconhecidos.

- Integrar por adaptador no servidor. Confirmar contrato, autenticação, remetente, modelo de mensagem, idempotência, resposta de entrega, validação de callbacks e tratamento de indisponibilidade. Se o serviço for privado, avaliar consumidor local com conexão de saída. Não expor o serviço diretamente no portal.
- Gerar código aleatório criptograficamente seguro, guardar apenas verificador HMAC ligado ao desafio e usar comparação segura. Como parâmetros iniciais para bancada, testar validade de 3 minutos, 5 tentativas e reenvio após 60 segundos. Invalidar o código anterior. Limitar por número, dispositivo, evento e origem, considerando NAT compartilhado.
- Entrega da mensagem não autoriza acesso. Exigir confirmação do código no servidor. Não registrar código, conteúdo da mensagem ou telefone completo nos logs. Separar mensagens de autenticação de campanhas.
- **Dependência crítica** — sem dados móveis o WhatsApp pode ficar inacessível antes do login. Testar conectividade temporária exclusiva do evento, limitada no tempo e resistente a repetição, sem alterar o trial Pix. Avaliar em bancada se acesso restrito é suficiente. Testar retorno do WhatsApp ao portal cativo e retomada do desafio. Se a entrega falhar, manter o acesso completo bloqueado e oferecer nova tentativa controlada.

## 7. Rastreabilidade e riscos

Correlacionar evento, participante, desafio, sessão, trabalho e identificador observado no roteador. Registrar solicitação, envio, verificação, consentimento, concessão, primeira conexão observada, reconexões, último contato, revogação e desconexão observada. Para cada transição guardar horário UTC, origem, ator individual quando disponível, resultado e motivo. Conservar MAC e IP apenas pelo prazo definido, com acesso restrito. Diferenciar horário observado de estimado e sinalizar lacunas de coleta. Uma associação Wi-Fi não identifica por si só a pessoa que realizou uma atividade externa.

| Risco | Tratamento e evidência exigida |
|---|---|
| Alto — gratuidade indevida ou interrupção de venda | Segregar rede e contas, validar contexto confiável, simular corrida com compra e acesso manual. |
| Alto — sessão persistente após o fim | Relógio sincronizado, corte local, reconciliação e teste sem nuvem, com agente parado e reinício. |
| Alto — abuso de envio ou reutilização de código | Limites, orçamento de envios, resposta uniforme, consumo único e testes concorrentes. |
| Alto — exposição de dados e atribuição insuficiente | Proteção dos campos, permissões por função, identificação individual, auditoria de consultas e exportações, retenção e descarte definidos antes da coleta. Validar com responsável por privacidade as finalidades e o aviso aplicável. |
| Alto — divergência de versões e arquivos sensíveis locais | Inventariar versões, excluir segredos e backups do versionamento e do pacote público, preparar restauração testável. |
| Médio a alto — pico de entradas | Medir latência D1, capacidade do provedor e roteador. Um item por ciclo de cinco segundos no agente atual limita a vazão teórica a cerca de 12 por minuto antes da latência. Dimensionar consumidor separado. |

## 8. Plano após aprovação

1. **Inventário e referência.** Confirmar versões publicadas, esquema D1, serviços ativos, topologia, horários e configuração de trial. Preparar base versionada segura e ambiente de homologação isolado. Registrar comportamento comercial de referência.
2. **Provas de viabilidade.** Demonstrar vínculo de rede, WhatsApp sem dados móveis, retorno ao portal, corte local e isolamento Grandstream/MikroTik. Interromper o avanço se algum controle crítico falhar.
3. **Dados e API.** Criar migrações aditivas em homologação, rotas desativadas por padrão, adaptador simulado, verificação, consentimento, auditoria e fila independente.
4. **Portal e painel.** Implementar cadastro, retomada, acessibilidade, gestão de horários, encerramento, sessões e consulta restrita. Integrar o ZAPZAP de teste.
5. **Agente e rede.** Implementar concessão e revogação isoladas, observação de sessões, reconciliação e alertas. Testar conflitos e falhas.
6. **Homologação e piloto.** Validar a matriz abaixo, aprovar capacidade e prazos, realizar piloto em rede separada somente com autorização. Para reversão, fechar entradas, revogar contas do evento, confirmar ausência de sessões e desativar componentes exclusivos, preservando auditoria e comercial.

## 9. Testes e critérios de homologação

Matriz proposta, ainda não executada. Partir de `worker.test.mjs`, `portal.test.cjs` e `hotspot-agent.test.py` após conferir o isolamento dos testes.

| Cenário | Critério de aceite |
|---|---|
| Comercial com evento desligado e simultâneo | Planos, Pix, trial, expiração, reconciliação, ACK, acesso manual, painel e exportações mantêm o resultado de referência. Zero pedidos ou receita gerados pelo evento. |
| Cadastro e privacidade | Participantes com e sem aceite recebem o mesmo acesso. Recusa e retirada excluem o contato de campanhas. Logs e respostas não expõem dados sensíveis. |
| Código e vínculo | Código incorreto, vencido, repetido, de outro dispositivo ou evento e MAC adulterado não concedem acesso. Duas confirmações simultâneas geram no máximo uma concessão. |
| Portal cativo | Android e iOS recebem e validam o código sem dados móveis e retomam a sessão ao voltar do WhatsApp. Falha do provedor não libera acesso definitivo. |
| Encerramento e recuperação | Testar fim programado, antecipado, reconexão, perda de ACK, agente parado, falha de nuvem e reinício. Nenhuma nova concessão vencida. Confirmar corte no equipamento dentro da tolerância aprovada e nenhuma sessão comercial afetada. |
| Auditoria | Reconstruir uma conexão do desafio até a desconexão, demonstrando diferenças entre provisionamento e uso real. Falhas de coleta permanecem explícitas. |
| Carga e banda | Simular pico previsto com vendas simultâneas, medir fila e percentil 95 de latência contra metas aprovadas. Confirmar controle de banda exclusivamente no Grandstream. |

## 10. Decisões pendentes

- Identificar rede, equipamentos, versões, agente efetivo, serviço de telemetria e responsável pelo Grandstream.
- Definir calendário, fuso, duração individual, tolerância de corte, reconexão, quantidade de aparelhos por número e regra para MAC aleatório.
- Obter documentação do ZAPZAP, volume esperado, orçamento, metas de latência e política para indisponibilidade ou participantes sem WhatsApp.
- Definir responsáveis por dados, prazo de retenção, escopo da auditoria, texto de consentimento, retirada, acesso administrativo e exportações.
- Aprovar estratégia de versionamento, ambiente de bancada, critérios quantitativos e autorização separada para piloto.

**Situação final — diagnóstico local concluído. Implementação pendente de aprovação.**
