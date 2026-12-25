# PLANO DE CONSTRUÇÃO — FLASHWIFI EVENTOS
## Implementação do módulo EVENTOS utilizando o motor existente do FLASHWIFI PAGO

**Projeto:** FlashWiFi  
**Diretório:** `C:\Users\Alecrim\Claude\Flashwifi`  
**Documento:** Diretriz principal de implementação do módulo EVENTOS  
**Prioridade:** Continuidade operacional e preservação do FlashWiFi Pago  
**Status:** Plano de implementação. Não representa implementação ou homologação concluída.

---

## 1. OBJETIVO INEGOCIÁVEL

Implementar o **FLASHWIFI EVENTOS** como uma segunda modalidade comercial dentro do FlashWiFi, **reutilizando o motor que já opera no FLASHWIFI PAGO**.

O FlashWiFi Pago já existe e está funcional. O trabalho atual é uma melhoria evolutiva: acrescentar o módulo EVENTOS sem reconstruir, substituir, duplicar ou desestabilizar o sistema existente.

> **REGRA CENTRAL: um único motor de conectividade, duas modalidades comerciais.**
>
> O Pago vende acesso individual. O Eventos vende um serviço de conectividade contratado por um organizador, permitindo que os convidados naveguem gratuitamente durante o período autorizado.

Não transformar esta iniciativa em um projeto de reconstrução, migração geral de infraestrutura, independência do PC, troca de provedor, novo motor ou reescrita de autenticação.

## 2. CONTEXTO DO NEGÓCIO

### 2.1 FLASHWIFI PAGO — modalidade existente

- A empresa leva a infraestrutura de conectividade aos locais de atendimento.
- O usuário final escolhe um plano e paga individualmente, por exemplo, via Pix.
- Após confirmação do pagamento, o sistema libera o acesso à internet pelo fluxo já existente.
- O acesso tem duração e regras definidas pelo plano.
- O financeiro registra vendas e pagamentos individuais.
- Este fluxo é a referência funcional e deve continuar operando como hoje.

### 2.2 FLASHWIFI EVENTOS — modalidade a implementar

- A empresa é contratada por um organizador para fornecer internet em um evento.
- O contratante paga um valor combinado pelo serviço. O valor pode variar conforme o evento.
- Pode existir evento cortesia, com valor zero ou condição de cortesia devidamente registrada.
- Os convidados não compram planos nem pagam individualmente para navegar.
- O convidado acessa o portal do evento, solicita um código pelo WhatsApp e informa o código recebido.
- Após a validação, o mesmo motor de conectividade utilizado pelo Pago libera a navegação.
- O painel acompanha o evento, participantes e sessões correspondentes.
- Ao encerrar o evento, o sistema revoga somente as sessões pertencentes àquele evento.
- O financeiro de Eventos registra contratos/recebimentos por evento, separado das vendas individuais do Pago.

### 2.3 Distinção comercial fundamental

| Aspecto | FlashWiFi Pago | FlashWiFi Eventos |
|---|---|---|
| Quem contrata/paga | Usuário que compra acesso | Organizador/contratante |
| Quem navega | Comprador do plano | Convidados autorizados |
| Forma de recebimento | Venda individual, normalmente Pix | Valor do contrato/evento e forma de pagamento acordada |
| Liberação | Confirmação do pagamento individual | Validação do código do convidado e autorização do evento |
| Duração | Conforme plano adquirido | Janela de funcionamento do evento |
| Financeiro | Venda por acesso/plano | Receita por contrato/evento |
| Infraestrutura de rede | Motor existente | Exatamente o mesmo motor |

## 3. ARQUITETURA-ALVO

A arquitetura deve manter os componentes compartilhados e separar apenas as regras de negócio que realmente diferem.

### 3.1 Núcleo compartilhado (não duplicar)

Reutilizar, após auditoria do código existente:

- Comunicação e integração com MikroTik.
- Autenticação entre dispositivos e Worker.
- Provisionamento/liberação de acesso.
- Controle de sessões.
- Revogação e expiração de sessões.
- Filas, processamento, ACK, idempotência e reprocessamento.
- Telemetria e identificação histórica dos clientes.
- Integração com infraestrutura de rede e APs.
- Infraestrutura Cloudflare/Worker e persistência já adotada.
- Mecanismos de logs, auditoria e tratamento de falhas.

Não criar segundo executor RouterOS, segundo agente de rede, segunda autenticação de dispositivos ou segundo mecanismo de telemetria para o módulo Eventos.

### 3.2 Camadas comerciais separadas

**Pago:** mantém planos, pedidos/vendas, pagamentos individuais, duração do acesso e relatórios financeiros atuais.

**Eventos:** adiciona cadastro e gestão de eventos, contratantes, contratos, recebimentos por evento, portal de convidados, validação de códigos, participantes e relatórios próprios.

A separação é lógica e financeira. Não implica duplicar o motor de conectividade ou criar uma infraestrutura paralela.

### 3.3 Identificação de origem

Cada concessão/sessão deverá carregar contexto suficiente para rastreabilidade, aproveitando o modelo existente e sem quebrar contratos atuais.

Conceitos necessários (adaptar aos nomes e padrões já existentes):

- `source_type` ou equivalente: modalidade de origem (`paid` ou `event`).
- `event_id`: identificador do evento, preenchido somente para sessões originadas por Eventos.
- Identificador da concessão/sessão já utilizado pelo motor.
- Identificador do convidado/participante, quando aplicável.
- Datas de autorização, expiração e encerramento.
- Motivo e origem da revogação.

Esses campos são requisitos conceituais, não autorização para criar colunas ou tabelas sem antes auditar o esquema atual. Preferir extensão compatível e migração aditiva, se realmente necessária.

**Nunca inferir que uma sessão pertence a um evento apenas pelo MAC, IP ou proximidade temporal.** A associação deve ser explícita, persistida e auditável.

## 4. FLUXO FUNCIONAL DO EVENTOS

### 4.1 Cadastro e preparação

1. Administrador acessa a área EVENTOS no painel existente.
2. Cadastra o evento e seus dados:
   - Nome/identificação do evento.
   - Contratante.
   - Local.
   - Data.
   - Hora de início e término.
   - Valor contratado.
   - Forma de pagamento.
   - Situação do recebimento.
   - Observações operacionais.
3. Define se é evento pago ou cortesia.
4. Sistema registra contrato/recibo conforme os modelos existentes e decisões já aprovadas.
5. Evento fica preparado para operar na janela autorizada.

### 4.2 Acesso do convidado

1. Convidado conecta-se à rede/SSID destinada ao evento.
2. Portal do convidado apresenta a identificação e instruções.
3. Convidado informa somente os dados mínimos aprovados para a operação.
4. Solicita código pelo WhatsApp.
5. Sistema aplica limites de envio, tentativas e expiração.
6. Convidado copia o código recebido e o informa no portal.
7. Backend valida código, evento, validade e regras de uso.
8. Após validação, solicita a liberação ao motor compartilhado.
9. Motor existente provisiona o acesso pelo fluxo compatível com o MikroTik.
10. Sistema registra participante e vínculo da sessão ao evento.
11. Portal informa claramente que o acesso foi autorizado.

### 4.3 Encerramento do evento

1. Administrador encerra o evento pelo painel.
2. Sistema identifica exclusivamente as sessões vinculadas àquele `event_id`.
3. Solicita revogação dessas sessões ao motor compartilhado.
4. Registra resultado individual, falhas e pendências.
5. Reprocessamento deve ser idempotente.
6. Evento passa para estado encerrado após as regras de conclusão definidas.

**Proteção crítica:** encerrar um evento jamais pode revogar sessões do FlashWiFi Pago, de outro evento ou de acessos manuais sem vínculo com aquele evento.

## 5. REGRAS DE NEGÓCIO E ISOLAMENTO

- Evento pago e evento cortesia devem ser suportados.
- Cortesia deve ser registrada explicitamente, não simulada como pagamento.
- Convidado não gera venda individual no financeiro do Pago.
- Receita de contrato deve ser contabilizada uma única vez no financeiro de Eventos.
- Participante validado deve estar associado ao evento correto.
- Código expirado, já consumido ou inválido não pode liberar acesso.
- Reenvio de código deve obedecer limites e controles existentes.
- Uma falha ou ACK incerto não pode gerar concessões duplicadas.
- Retentativas precisam manter idempotência.
- Evento encerrado não pode aceitar novas autorizações, salvo regra administrativa explícita e auditada.
- Datas e horários devem respeitar o fuso operacional configurado para o projeto.
- Eventos simultâneos precisam permanecer isolados.
- Revogação deve usar identificadores de sessão/concessão e vínculo explícito, nunca uma limpeza genérica por MAC.
- O sistema deve permitir consultar quem autorizou, quando autorizou e a qual evento pertence cada sessão.

## 6. PAINEL ADMINISTRATIVO

Implementar a área EVENTOS dentro do painel atual, reaproveitando autenticação, layout, componentes, navegação e padrões existentes.

Funcionalidades esperadas:

- Listar eventos.
- Criar e editar evento.
- Consultar dados do contratante.
- Registrar valor contratado.
- Registrar forma e situação de pagamento.
- Marcar evento como cortesia.
- Gerar/consultar contrato e recibo.
- Abrir acompanhamento do evento.
- Consultar participantes.
- Consultar sessões ativas e encerradas do evento.
- Encerrar evento.
- Ver falhas de autorização/revogação e permitir reprocessamento seguro.
- Consultar relatórios e financeiro exclusivos de Eventos.

Não criar um segundo painel administrativo se a estrutura atual comportar um módulo/aba.

## 7. FINANCEIRO: SEPARAÇÃO SEM DUPLICAÇÃO DO MOTOR

O financeiro deve distinguir claramente:

### Pago
- Vendas individuais.
- Planos vendidos.
- Valor por acesso.
- Pagamentos Pix individuais.
- Receita e indicadores da modalidade Pago.

### Eventos
- Contratante.
- Evento.
- Valor contratado.
- Forma de pagamento.
- Valores recebidos e pendentes.
- Cortesia.
- Receita por evento e período.

Não somar convidados como vendas individuais. O evento representa a receita contratada, independentemente da quantidade de participantes.

Se houver visão financeira consolidada, ela poderá somar as receitas das duas modalidades, mas deverá manter filtros e identificação de origem para evitar dupla contabilização.

## 8. PRESERVAÇÃO DO FLASHWIFI PAGO

Esta seção é obrigatória e prevalece sobre qualquer decisão de implementação que possa causar regressão.

Antes de alterar código:

1. Ler o relatório e checkpoint mais recentes.
2. Examinar o estado Git e backups.
3. Mapear as rotas, funções, tabelas, filas e contratos utilizados pelo Pago.
4. Identificar o que já existe do módulo Eventos.
5. Comparar a implementação proposta com o fluxo atual.
6. Criar testes de regressão para os comportamentos existentes.

Preservar:

- Compra e confirmação de pagamento individual.
- Provisionamento de acesso pago.
- Planos, duração e expiração.
- Acessos manuais.
- ACK, idempotência e reprocessamento.
- Sessões existentes.
- Histórico de vendas e acessos.
- Identidade histórica `client_key`/HMAC.
- Autenticação e tokens atuais.
- Integração com MikroTik e APs.
- Portal, painel e APIs já funcionais.

Não renomear nem alterar contratos públicos sem necessidade comprovada. Não substituir componentes estáveis por novas implementações.

## 9. AUDITORIA DO QUE JÁ EXISTE

Antes de desenvolver, localizar e classificar:

- Portal do convidado já implementado.
- Fluxo WhatsApp Code.
- Geração, envio, expiração e validação de códigos.
- Cadastro e encerramento de eventos.
- Gestão de participantes.
- Integração de sessões com MikroTik.
- Controle de banda no Grandstream.
- Contratos e recibos (`RECIBO-EVENTO` e `CONTRATO-CONTRATANTE`).
- Campo valor do evento e regra de cortesia.
- Rotas, tabelas e APIs já existentes.
- Pendências conhecidas do módulo Eventos.

Reaproveitar o que estiver correto. Corrigir somente lacunas ou defeitos comprovados. Não criar cópias de módulos que já existem.

## 10. ESTRATÉGIA DE IMPLEMENTAÇÃO

Executar em etapas pequenas, com validação a cada bloco:

**Fase A — Diagnóstico**
- Inventário de funcionalidades Pago e Eventos.
- Mapa de dependências e contratos.
- Identificação de pontos de integração.
- Relatório de reaproveitamento e lacunas.

**Fase B — Desenho técnico**
- Definir como o Eventos chama o motor compartilhado.
- Definir vínculo de evento/participante/concessão/sessão.
- Definir separação financeira.
- Definir encerramento isolado e idempotente.
- Documentar mudanças de esquema necessárias.

**Fase C — Implementação local**
- Implementar somente o módulo e integrações necessárias.
- Priorizar funções compartilhadas existentes.
- Fazer mudanças aditivas e compatíveis.
- Não alterar a lógica do Pago, exceto correções indispensáveis, justificadas e cobertas por testes.

**Fase D — Testes**
- Testes unitários.
- Testes de integração simulada.
- Testes de regressão do Pago.
- Testes de isolamento entre modalidades.
- Testes de eventos simultâneos.
- Testes de encerramento e revogação seletiva.
- Testes de falhas, ACK incerto e reprocessamento.
- Testes de financeiro e cortesia.

**Fase E — Homologação de bancada**
- Validar o fluxo completo do convidado.
- Validar WhatsApp Code.
- Validar liberação e revogação em ambiente controlado.
- Validar dois convidados e eventos simultâneos.
- Validar que Pago permanece intacto.

**Fase F — Preparação de produção**
- Preparar checklist, plano de deploy e rollback.
- Não executar publicação sem autorização explícita.

## 11. TESTES E CRITÉRIOS DE ACEITAÇÃO

A implementação somente será considerada pronta para homologação quando demonstrar:

1. FlashWiFi Pago continua comprando, recebendo confirmação e liberando acessos como antes.
2. Eventos permite cadastrar evento pago e evento cortesia.
3. Contratante e valor contratado ficam registrados corretamente.
4. Convidado solicita e valida código WhatsApp.
5. Código válido autoriza acesso usando o motor existente.
6. Concessão fica vinculada ao evento e ao participante.
7. Eventos simultâneos não misturam participantes ou sessões.
8. Encerrar evento revoga somente as sessões daquele evento.
9. Sessões do Pago permanecem ativas.
10. Financeiro do Pago não recebe lançamentos individuais dos convidados.
11. Financeiro de Eventos registra o contrato sem duplicidade.
12. Falhas de ACK e retentativas não duplicam concessões.
13. Telemetria e identidade histórica continuam íntegras.
14. Não foi criado executor de rede paralelo.

Distinguir claramente:
- Teste unitário.
- Simulação.
- Integração local.
- Homologação de bancada.
- Produção.

Não declarar homologação física ou produção com base em simulação.

## 12. LIMITES DE AUTORIZAÇÃO

Autorizado nesta etapa:
- Leitura e auditoria dos arquivos.
- Alterações locais reversíveis no código.
- Implementação do módulo Eventos.
- Testes e documentação.
- Criação de migrations locais, sem aplicá-las em produção.
- Preparação de scripts e checklists de homologação.

Não autorizado sem aprovação explícita:
- Deploy/publicação.
- Alteração de secrets ou credenciais.
- Migração ou alteração de banco de produção.
- Modificação dos scripts ativos do MikroTik.
- Alteração de regras de rede ou APs em produção.
- Cobranças reais.
- Exclusão de dados ou histórico.
- Encerramento de eventos reais ou revogação de sessões reais.

Se uma etapa depender de ação não autorizada, preparar o procedimento e registrar o bloqueio. Não tentar contornar a autorização.

## 13. RELATÓRIO E CONTINUIDADE

Criar o relatório:

`RELATORIO_CODEX_FLASHWIFI_EVENTOS.md`

Registrar:
- Estado inicial do Pago.
- Funcionalidades de Eventos já existentes.
- O que foi reaproveitado.
- O que foi implementado.
- Arquivos alterados.
- Mudanças de esquema propostas.
- Testes e resultados.
- Evidências de isolamento.
- Pendências e riscos.
- Plano de homologação.
- Plano de deploy e rollback ainda não executados.

Atualizar o checkpoint do projeto sem apagar histórico anterior.

## 14. DEFINIÇÃO DE PRONTO

O objetivo NÃO é criar um novo FlashWiFi.

O objetivo é entregar o módulo EVENTOS integrado ao FlashWiFi existente, utilizando o mesmo motor de conectividade do Pago, com regras comerciais e financeiras próprias.

**Uma infraestrutura. Um motor. Duas modalidades comerciais.**

O FlashWiFi Pago deve continuar funcionando sem regressões. O Eventos deve liberar convidados por código WhatsApp, controlar participantes e sessões por evento e registrar a receita do contratante separadamente.

Trabalhe até concluir todas as etapas locais permitidas. Seja cirúrgico: preserve o que funciona, reaproveite antes de criar e não amplie o escopo.
