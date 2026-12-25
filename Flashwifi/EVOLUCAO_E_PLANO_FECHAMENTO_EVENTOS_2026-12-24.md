# FlashWiFi Eventos — Evolução e Plano de Fechamento
**Data:** 24/12/2026  
**Projeto:** `C:\Users\Alecrim\Claude\Flashwifi`  
**Natureza deste registro:** consolidação de planejamento e fiscalização. Não autoriza alterações técnicas, publicação ou operação em produção.

## 1. Decisão estratégica

**Diretriz: NÃO RECONSTRUIR. FINALIZAR.**

O FlashWiFi Pago já é um produto funcional. O Modo Evento deve ser uma expansão do produto existente, reaproveitando o motor de conectividade, a infraestrutura, os serviços e os padrões já aprovados. Eventos deve acrescentar a experiência administrativa e comercial necessária ao evento, sem criar um segundo produto de rede independente.

A avaliação atual recomenda fechar as integrações e homologar a operação física, em vez de recomeçar painéis, portais, bancos ou motores que já possuem implementação.

## 2. Escopo e princípios preservados

- Reutilizar o motor de conectividade do FlashWiFi Pago.
- Manter as modalidades Pago e Eventos mutuamente exclusivas: apenas uma modalidade ativa por vez.
- Manter separação financeira e rastreabilidade dos eventos.
- Preservar integralmente o Modo Pago: portal, autenticação, Pix, planos, sessões, banco, APIs, Workers e regras comerciais.
- Isolar mudanças de Eventos em homologação até aprovação específica.
- Não alterar Production, não publicar e não liberar WAN sem autorização própria.
- Não apagar sessões históricas diretamente no banco; usar mecanismos oficiais de reconciliação.
- Não instalar ou ativar executor RouterOS sem validação de sintaxe, consumo, instalação e rollback.
- Registrar evidências e produzir relatório Markdown ao final de cada rodada do Codex.

## 3. O que já existe e possui evidências

A classificação abaixo considera os relatórios existentes no projeto, especialmente os registros de 23 e 24/12/2026. “Implementado/testado em HML” não significa homologação física nem prontidão de produção.

### 3.1 Administração e financeiro de Eventos

- Painel administrativo de Eventos em homologação.
- Cadastro de evento com nome, contratante, local, início e fim.
- Modalidades de cortesia e evento com valor contratado.
- Forma de pagamento para eventos com valor.
- Registro de recebimentos e cálculo de saldo.
- Geração de contrato e recibo em PDF.
- Persistência no D1 exclusivo de Eventos HML.
- Testes de recuperação de registros, navegação e responsividade.
- Controles administrativos protegidos por autenticação.

Relatório de referência: `RELATORIO_HML_EVENTOS_ADMIN.md`.

### 3.2 Portal e experiência do convidado

- Portal de convidados implementado em homologação.
- Carrossel e configuração visual testados.
- Cadastro público e regras de privacidade evoluídos.
- Ajustes solicitados para telefone internacional e remoção da opção de marketing do formulário público.
- Dados de contato armazenados para consulta/exportação administrativa, sem uso promocional automático por padrão.
- Fluxos simulados de desafio, expiração, reenvio, tentativas, concorrência e resultados incertos.

Atenção: a existência desses fluxos e testes não comprova entrega real de WhatsApp nem autenticação física completa.

### 3.3 Integração e isolamento

- Coordenador HML identificado como `flashwifi-api-homologacao`.
- Worker de Eventos HML e D1 dedicado identificados nos relatórios.
- Vínculos privados entre serviços testados em runtime local/workerd.
- Controle de modalidade e separação Pago/Eventos implementados em HML.
- Testes automatizados de isolamento e regressão realizados.
- Produção e o banco comercial foram preservados nas rodadas documentadas.

### 3.4 MikroTik e executor

- Bancada identificada: RB750r2 (hEX lite), RouterOS 7.21.4 long-term, arquitetura mipsbe.
- Hotspot Pago e Hotspot de bancada Eventos identificados separadamente.
- Executor dedicado de Eventos possui candidato gerado e auditado.
- Correções foram feitas no filtro de autorização e na sequência de rollback.
- Integridade dos artefatos gerados pelo builder foi conferida.
- Testes locais específicos passaram.

**Limite:** o executor permanece NÃO HOMOLOGADO para importação/ativação. Faltam parser real integral no RouterOS, instalação controlada e ensaio físico de rollback. Relatório de referência: `RELATORIO_AUDITORIA_EXECUTOR_EVENTOS_HML_20261224.md`.

## 4. Pendências reais para concluir

### P0 — Bloqueios de homologação

1. **Reconciliação da fila/sessão histórica HML**
   - Investigar e encerrar a sessão pendente pelo mecanismo oficial.
   - Preservar histórico e trilha de auditoria.
   - Não executar exclusão direta no D1.
   - Confirmar fila consistente antes de nova publicação de evento.

2. **Executor RouterOS**
   - Reduzir/adequar o candidato aos limites da RB750r2.
   - Validar parser real no RouterOS 7.21.4 em partes pequenas.
   - Medir CPU, memória, flash e duração.
   - Validar concessão, confirmação, repetição idempotente e revogação.
   - Testar rollback sob falha, mantendo a guarda até confirmar corte seguro.
   - Não instalar/ativar antes de todos os critérios passarem.

3. **Captive portal e independência do PC**
   - Resolver arquitetura definitiva da ponte HTTPS sem dependência do PC Arte.
   - Confirmar host permanente e caminho de rede de ida e volta.
   - Validar DNS, certificado, cadeia TLS e abertura automática CAPPORT.
   - Confirmar DHCP, Hotspot e vínculo inequívoco do IP/MAC observado.
   - Testar Android e iPhone na VLAN 80, com dados móveis desligados.
   - Manter navegação geral bloqueada durante os testes de pré-login.

4. **Navegação e revogação**
   - Comprovar autorização e navegação após o fluxo de autenticação.
   - Comprovar suspensão, retomada, encerramento antecipado e encerramento programado.
   - Comprovar revogação com celular conectado e em cenários de falha/reinício.
   - Confirmar fila vazia e zero sessões de teste ao final.

### P1 — Integração funcional

5. **ZAPZAP real**
   - Confirmar identidade e estado CONNECTED da instância HML.
   - Confirmar autorização do provedor para o fluxo pretendido e seus custos.
   - Validar envio real de código somente em janela autorizada e para destinatários autorizados.
   - Confirmar recebimento em Android/iPhone, retorno ao portal, validação, expiração e reenvio.
   - Tratar resultado incerto sem repetição automática ou concessão duplicada.
   - Não registrar telefones completos, códigos, chaves ou conteúdo sensível nos logs.

6. **Teste integrado com múltiplos convidados**
   - Testar pelo menos dois aparelhos simultaneamente.
   - Verificar isolamento por evento e por dispositivo.
   - Verificar cadastro, autorização, sessões, suspensão, retomada e encerramento.
   - Confirmar que um evento não encerra nem altera a sessão de outro.
   - Executar regressão do Modo Pago em HML.

7. **Revisão administrativa e documental**
   - Conferir cadastro, contratos, recibos, recebimentos e saldo.
   - Conferir exportação dos contatos e política de retenção.
   - Completar e validar o aviso de privacidade.
   - Revisar relatórios e auditoria para operação cotidiana.

### P2 — Capacidade e entrega

8. **Capacidade**
   - Dimensionar o limite real de convidados considerando RB750r2, AP, banda Starlink e perfil de uso.
   - Não prometer suporte a 500 convidados antes de teste de carga e medição.
   - Definir limites comerciais e operacionais realistas.

9. **Entrega**
   - Backup verificável dos componentes HML.
   - Plano de reversão ensaiado.
   - Checklist operacional simples para abrir, acompanhar e encerrar evento.
   - Aprovação específica para piloto e, posteriormente, produção.

## 5. Plano de execução recomendado

### Etapa A — Auditoria consolidada de fechamento (somente leitura)

O Codex deve confrontar código atual, migrações, D1 HML, versões e bindings dos Workers, relatórios históricos e estado da bancada. Deve produzir matriz com:

- Pronto e comprovado.
- Implementado, mas não homologado.
- Parcialmente implementado.
- Não implementado.
- Bloqueado por dependência.
- Redundante ou desnecessário.

Deve também identificar divergências entre relatórios antigos e o estado atual. Nenhuma alteração em código, banco, secrets, equipamento, Worker ou produção nesta etapa.

### Etapa B — Resolver consistência HML

Executar apenas o procedimento oficial de reconciliação da sessão/fila, depois de confirmar backups, identidade do evento e estado atual. Preservar histórico. Registrar antes/depois.

### Etapa C — Homologar executor em escala controlada

Parser-only primeiro; depois ensaio de instalação e rollback em janela separada. Medir recursos. Não liberar WAN nesta etapa.

### Etapa D — Fechar portal e vínculo físico

Resolver dependência do PC, validar DNS/TLS/CAPPORT e provar Android/iPhone na VLAN 80, mantendo WAN bloqueada até autorização própria.

### Etapa E — Integrar WhatsApp e validar ponta a ponta

Somente após vínculo e executor aprovados. Usar destinatários autorizados, sem disparos em massa. Testar dois aparelhos e todos os ciclos de sessão.

### Etapa F — Homologação final, capacidade e decisão de piloto

Executar checklist integrado, regressão Pago, backup e rollback. Apresentar evidências e riscos residuais para decisão de piloto.

## 6. O que NÃO fazer agora

- Não reconstruir painel administrativo.
- Não refazer portal ou carrossel.
- Não criar outro cadastro de eventos, contratos ou financeiro.
- Não criar outro motor de conectividade.
- Não migrar novamente os bancos sem diagnóstico.
- Não trocar Cloudflare ou infraestrutura sem necessidade demonstrada.
- Não alterar Pix, planos ou fluxo comercial do Pago.
- Não modificar scripts comerciais ativos do MikroTik.
- Não instalar/ativar o executor atual antes da homologação.
- Não liberar WAN nem publicar em produção nesta fase.

## 7. Critérios de aceite para considerar Eventos concluído

- Modalidade Evento ativa desativa Pago de forma consistente, e vice-versa.
- Dados financeiros e sessões permanecem segregados.
- Evento cortesia e evento pago percorrem o fluxo administrativo completo.
- Portal abre automaticamente em Android e iPhone.
- Vínculo do convidado é comprovado pelo roteador, não por IP/MAC declarados pelo navegador.
- WhatsApp real entrega e valida o código sem duplicidade.
- Executor concede e revoga sessões de forma confiável.
- Dois ou mais convidados operam simultaneamente sem cruzamento de estado.
- Encerramento do evento revoga todos os acessos correspondentes.
- Reinício e falhas de comunicação não deixam sessões órfãs.
- Modo Pago passa na regressão sem alterações de comportamento.
- Backup e rollback são verificáveis.
- Capacidade comercial é declarada com base em medição, não estimativa otimista.

## 8. Estado de segurança e autorização

Este documento é um plano e registro de evolução, não uma autorização operacional.

Qualquer publicação, alteração de secrets, migração remota, instalação/ativação RouterOS, mudança de firewall, liberação WAN, envio real de WhatsApp ou alteração em produção exige avaliação do escopo e autorização específica quando aplicável.

## 9. Relatórios de referência consultados

- `RELATORIO_ETAPA0_ESTADO_ATUAL.md`
- `RELATORIO_HOMOLOGACAO_INTEGRADA_FINAL.md`
- `RELATORIO_AUDITORIA_EXECUTOR_EVENTOS_HML_20261224.md`
- `RELATORIO_HML_PORTAL_SEM_PC.md`
- `RELATORIO_HML_PROVA_VINCULO_NATIVO.md`
- `RELATORIO_HML_EVENTOS_ADMIN.md`
- `RELATORIO_HML_EVENTO_FLUXO_UNICO.md`
- `ETAPA_07A_RESULTADO.md`
- `ETAPA_07_DIAGNOSTICO_ZAPZAP.md`

## 10. Próximo passo imediato

Executar a **Etapa A: Auditoria consolidada de fechamento, somente leitura**, com o Codex CLI/Desktop. Exigir relatório Markdown na raiz do projeto, com evidências, arquivos consultados, comandos executados, divergências, riscos, pendências e recomendação do próximo passo. Não permitir que o Codex implemente correções durante essa auditoria.

---
**Checkpoint:** FlashWiFi Eventos está em fase de fechamento de integração e homologação. A diretriz é reaproveitar o produto existente e concluir apenas o que falta, preservando integralmente o Modo Pago e Production.

## 11. Atualização de continuidade — decisão arquitetural e uso do Claude Code

**Data da atualização:** 24/12/2026

### 11.1 Direção reafirmada pelo Dono da Obra

O objetivo original do Modo Evento foi reafirmado: adicionar ao FlashWiFi existente uma modalidade operacional acionada por um botão/opção “EVENTO”, sem transformar isso em um segundo produto ou em outro sistema de conectividade.

A intenção funcional original inclui:
- Ativar Eventos quando a operação não estiver usando o Modo Pago.
- Cadastrar evento, responsável/contratante, data e hora de início/fim, valor e forma de pagamento.
- Administrar convidados e seus acessos temporários.
- Ter uma pequena contabilidade por evento: valor contratado, recebimentos e saldo.
- Reaproveitar o máximo possível do FlashWiFi Pago já funcional.

### 11.2 Decisão de arquitetura

Diretriz: **expandir o produto existente, não reconstruir nem duplicar o motor.**

- Pago e Eventos continuam sendo modalidades mutuamente exclusivas, conforme a decisão de negócio já registrada.
- O motor de conectividade do Pago é a referência primária para a auditoria de reaproveitamento.
- Eventos pode ter regras próprias de origem da autorização, cadastro, validade e contabilização, mas deve compartilhar o máximo possível dos serviços de sessão, provisionamento, confirmação, revogação e monitoramento.
- A separação financeira entre Pago e Eventos permanece.
- Não assumir que um executor separado é necessário. Isso precisa ser demonstrado por evidência técnica, não por conveniência da implementação atual.
- Não apagar nem refatorar agora os componentes de Eventos já construídos. Primeiro identificar o que é útil, redundante, incompleto ou incompatível.
- A solução deve ser simples de operar, adequada ao baixo grau de complexidade da operação e compatível com os recursos da RB750r2.

### 11.3 Avaliação das ferramentas

Foi discutida a utilização do Claude Code como especialista adicional, sem alterar a governança da obra.

Divisão de responsabilidades proposta:
- **ChatGPT — Orquestrador:** manter contexto, conduzir decisões arquiteturais, formular ordens de serviço, fiscalizar evidências e submeter decisões ao Dono da Obra.
- **Claude Code — auditor/especialista:** análise independente do repositório, rastreamento de dependências, comparação entre os fluxos Pago e Eventos, identificação de duplicações e recomendações técnicas.
- **Codex CLI/Desktop — executor técnico:** executar tarefas específicas que tenham sido planejadas e autorizadas, rodar testes, produzir evidências e relatório Markdown.

Essa divisão é uma proposta de trabalho, não uma autorização para ferramentas modificarem o projeto. Nenhuma auditoria do Claude Code foi executada nesta etapa.

### 11.4 Próxima atividade aprovada para planejamento: auditoria comparativa somente leitura

A primeira missão técnica recomendada é comparar o FlashWiFi Pago com o FlashWiFi Eventos, sem alterar arquivos, bancos, secrets, Workers, MikroTik, firewall ou produção.

A auditoria deve responder:
1. Qual é o fluxo real de autorização do Modo Pago, desde a origem do pedido até a concessão no MikroTik?
2. Quais scripts, filas, endpoints, bindings, tabelas e mecanismos de ACK/revogação o Pago utiliza?
3. Qual parte desse fluxo já foi reaproveitada por Eventos?
4. Quais componentes de Eventos duplicam funcionalidades existentes?
5. Quais diferenças de regra de negócio justificam código específico para Eventos?
6. É tecnicamente possível compartilhar o executor e o ciclo de vida das sessões?
7. Se houver necessidade de um executor separado, qual limitação concreta impede o reaproveitamento? Apresentar evidências.
8. Quais são os riscos de regressão para o Pago e como testá-los?
9. Qual é a menor mudança arquitetural necessária para concluir Eventos?

**Entregável obrigatório:** relatório Markdown na raiz do projeto, contendo arquivos e funções examinados, fluxos mapeados, evidências, testes apenas de leitura/execução segura, duplicações, riscos, recomendação e próximos passos. Deve declarar expressamente que nenhuma alteração foi realizada.

### 11.5 Governança e retomada em novo chat

A retomada deve seguir a Constituição DEV encontrada em:
`C:\Users\Alecrim\Claude\CONSTITUICAO_DEV`

Foi identificada uma ressalva documental: o START_HERE central aponta para a Constituição v0.3, enquanto o próprio documento constitucional mantém uma ressalva sobre seu status de candidata/simulação. Essa divergência deve ser respeitada e esclarecida na governança, sem declarar a versão formalmente vigente além do que os documentos sustentam.

Na pasta Flashwifi ainda não foram localizados os documentos de entrada/governança `START_HERE.md`, `MANDATO_OBRA.md` e `ESTADO_EXECUCAO.md`. A criação ou atualização desses documentos deve ser planejada conforme a Constituição, sem substituir nem apagar os relatórios históricos.

### 11.6 Instrução de retomada

Ao abrir novo chat:
- Ler este arquivo integralmente.
- Ler a Constituição e seu START_HERE em `C:\Users\Alecrim\Claude\CONSTITUICAO_DEV`.
- Ler os checkpoints e relatórios citados nas seções anteriores.
- Não iniciar programação nem emitir comandos de alteração.
- Conduzir primeiro a auditoria comparativa Pago versus Eventos, preferencialmente com Claude Code em modo somente leitura e Codex apenas se necessário para inventário/testes não mutáveis.
- Apresentar os achados ao Dono da Obra e aguardar decisão sobre a arquitetura antes de qualquer implementação.

**Estado ao encerrar esta conversa:** planejamento e direção arquitetural reafirmados; nenhuma alteração de código, banco, secrets, Worker, MikroTik, firewall ou produção foi autorizada ou executada nesta atualização.

**Princípio central:** temos um produto funcionando. O trabalho é expandi-lo com reaproveitamento máximo, simplicidade operacional e proteção integral do Modo Pago.
