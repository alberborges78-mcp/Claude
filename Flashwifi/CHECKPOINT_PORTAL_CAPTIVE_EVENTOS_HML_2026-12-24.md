# CHECKPOINT DE EVOLUÇÃO — FLASHWIFI EVENTOS HML
## Portal Captive, carrossel Cloudflare e próximos passos

**Data:** 24/12/2026  
**Projeto:** C:\Users\Alecrim\Claude\Flashwifi  
**Frente retomada:** Portal Captive / Portal do Convidado — Eventos HML  
**Coordenador:** flashwifi-api-homologacao  
**Worker público HML:** flashwifi-eventos-hml-1214  
**Evento visualmente homologado:** HML Evento São João 175924  
**ID do evento:** d2d67b68-47f6-4a92-a650-cd003e901aed

---

## 1. Objetivo desta frente

Concluir e homologar o Portal Captive de Eventos, incluindo configuração por evento, cadastro/entrada de convidados, entrega de mídia via Cloudflare, carrossel público e integração posterior com autorização/revogação no MikroTik.

A arquitetura de mídia é Cloudflare First:
- D1 HML guarda metadados das mídias.
- R2 HML guarda os arquivos.
- Worker HML entrega as mídias ao captive portal.
- RB750r2 permanece responsável pela rede/Hotspot, sem processamento de mídia.

## 2. Estado homologado nesta retomada

### 2.1 Carrossel público

O usuário confirmou expressamente: **“visualizacao homologada”**.

Considerar a apresentação visual do carrossel homologada para o evento HML acima.

Evidências técnicas complementares:
- GET público do captive portal respondeu HTTP 200.
- HTML público contém event-carousel.
- Três referências de mídia estão presentes.
- Intervalo público observado: data-interval="2000" (2 segundos).
- Formulário de cadastro continua presente no HTML.
- As três URLs públicas de mídia responderam HTTP 200.
- Arquivos entregues:
  - JPEG: 18.968 bytes.
  - WebP: 40.120 bytes.
  - WebP: 27.096 bytes.
- Editor administrativo HML apresentou três imagens cadastradas:
  - 03dceef5-4b4a-4574-973b-f778bad7c609 — JPEG, aproximadamente 19 KB.
  - e5b832e1-3fb6-44a5-9545-8972e73b87ad — WebP, aproximadamente 40 KB.
  - b732a381-5bf9-44da-b8b8-699ff1f4d9ab — WebP, aproximadamente 27 KB.
- O usuário verificou a página no navegador e homologou a visualização.

**Não reabrir a homologação visual do carrossel sem motivo concreto ou regressão.**

### 2.2 Integração de mídia Cloudflare HML já comprovada tecnicamente

Registros anteriores no relatório técnico confirmam:
- Migration portal-assets.sql aplicada no D1 HML flashwifi-eventos-hml-1214, UUID 4eb5d268-6309-44c4-ab25-0fa270b08623.
- Tabelas event_portal_assets e event_portal_asset_orphans criadas.
- Worker HML publicado com bindings D1 EVENT_DB e R2 EVENT_MEDIA.
- Bucket: flashwifi-eventos-media-hml.
- Reconciliação de órfãos configurada no Worker HML em cron de 15 minutos.
- Fluxo de teste R2 → D1 → Worker → captive portal comprovado com mídia real de teste 960×320.
- GET público da imagem retornou HTTP 200 e SHA-256 do arquivo servido conferiu com o original.
- Mídia temporária de teste removida; consulta final anterior confirmou zero assets e zero órfãos naquele teste.
- Credencial dedicada R2 foi identificada como a correta para operações Wrangler; wrapper local criado em scripts/wrangler-r2.ps1. Não expor tokens.

### 2.3 Implementação e regressão local

- Carrossel público integrado em event-preview/nuvem/convidados.mjs e convidados-portal.html.
- Até três mídias por evento, ordenadas por posição.
- Intervalo configurado no evento, atualmente observado em 2.000 ms.
- Fonte implementa alternância automática, suspensão quando a aba fica oculta e retomada ao voltar.
- Recursos de acessibilidade/redução de movimento e controles foram implementados em versão anterior; a inspeção HTML mais recente observou o estado público atual com três slides e intervalo de 2.000 ms.
- Suíte combinada anterior: 267/267 testes Node, 2/2 testes do agente, 2/2 testes de perfis e 9/9 testes de isolamento aprovados.
- Relatório técnico também registra hardening de upload: arquivo individual até 150 KB, corpo multipart até 180 KiB, journal D1 para reconciliação segura e exclusão com desativação antes da remoção R2.

## 3. Última atividade desta conversa

1. Recuperada a sessão própria do Severino após expiração da reserva anterior.
2. Identificado que a prioridade da conversa era Portal Captive e carrossel, não a instalação do executor RouterOS.
3. Inspecionado o painel administrativo HML e identificadas três imagens cadastradas.
4. Realizada leitura HTTP do portal público e das três mídias.
5. Confirmado intervalo de 2 segundos e presença do formulário.
6. Aberta a URL pública em nova aba do Chrome no computador Arte.
7. Usuário confirmou homologação visual.
8. Registro da homologação incluído nos relatórios de carrossel e checkpoint.

## 4. Próximos passos — prioridade da frente Portal Captive

A sequência abaixo é o plano de continuidade. Não considerar etapas ainda não testadas como concluídas.

### Etapa A — Fiscalizar o formulário e o fluxo de entrada do convidado

1. Inspecionar o formulário real do Portal Captive no evento HML homologado.
2. Conferir campos, obrigatoriedade, validações, consentimento e mensagens de erro/sucesso.
3. Verificar envio e persistência do cadastro no D1 HML.
4. Confirmar comportamento para MAC/IP já cadastrado e para novo dispositivo.
5. Testar falha de conexão, reenvio e atualização da página sem criar duplicidade.
6. Confirmar que a coleta de dados segue a decisão de minimização de dados já aprovada para Eventos.

**Critério de aceite:** cadastro válido gera um participante no evento correto, com dados mínimos e estado coerente; entradas inválidas não criam registros parciais/duplicados.

### Etapa B — Fiscalizar a tela de autorização/sucesso

1. Conferir mensagem apresentada após cadastro/validação.
2. Confirmar o estado de autorização real, sem confundir “cadastro recebido” com “internet liberada”.
3. Validar instrução de fechar a janela/continuar navegando, se aplicável ao fluxo final.
4. Conferir comportamento em Android e iPhone.
5. Verificar que o portal não informa sucesso antes da confirmação do mecanismo de acesso.

**Critério de aceite:** texto e estado visual correspondem ao estado real da sessão e da autorização.

### Etapa C — Confirmar integração de participantes e sessões no painel

1. Abrir o painel administrativo de Eventos HML.
2. Criar/validar um participante de teste autorizado.
3. Confirmar que aparece no evento correto.
4. Comparar participantes, sessões ativas e dispositivos com o estado do MikroTik/ponte.
5. Validar atualização após recarregar o painel.
6. Conferir encerramento/revogação e histórico.

**Critério de aceite:** painel reflete o estado real, sem contar cadastro como sessão ativa e sem perder histórico.

### Etapa D — Upload operacional pelo editor de mídias

O pipeline técnico R2/D1/Worker foi comprovado com teste controlado, e três mídias aparecem no editor. Ainda deve ser validado o fluxo operacional completo do próprio editor autenticado.

1. Usar uma imagem de teste autorizada, 960×320 e até 150 KB.
2. Enviar pelo editor do evento HML.
3. Confirmar feedback do upload e persistência do metadado no D1.
4. Confirmar objeto no bucket R2 HML e entrega pública HTTP 200.
5. Testar exclusão pelo editor.
6. Confirmar desativação do metadado, remoção do objeto e ausência de órfão.
7. Testar falha/repetição sem duplicar mídia.

**Critério de aceite:** upload, listagem, publicação e exclusão pelo editor funcionam ponta a ponta. Não usar mídia de produção nem bucket de produção.

### Etapa E — Testes responsivos e de aparelhos

- Desktop: proporção, espaçamento, formulário e carrossel.
- Android: abertura do captive portal, rolagem, imagens e formulário.
- iPhone: abertura do captive portal, rolagem, imagens e formulário.
- Testar diferentes larguras/orientações.
- Verificar imagens sem distorção, corte indevido ou overflow.
- Registrar evidências e defeitos antes de alterar CSS.

A visualização atual do carrossel está homologada pelo usuário; esta etapa avalia o portal completo em dispositivos e não reabre a aprovação já concedida sem regressão.

### Etapa F — Integração de autorização e revogação

Esta etapa depende do executor/ponte e das credenciais HML:
1. Concluir parser real do executor, guarda e rollback na RB750r2.
2. Fazer instalação controlada somente após aprovação específica.
3. Provisionar FLASH_EVENT_QUEUE_TOKEN e FLASH_EVENT_RECOVERY_TOKEN distintos e exclusivos de HML, por interface oficial.
4. Reconciliar a sessão histórica pending pela manutenção oficial, preservando histórico.
5. Criar nova janela de cortesia vigente, sem apagar o evento anterior.
6. Testar autorização, navegação e revogação em aparelhos reais.

**Não antecipar liberação WAN.** A autorização parser-only concedida anteriormente cobre apenas o teste sintático; instalação, ativação, credenciais, manutenção de fila e WAN precisam respeitar aprovações próprias.

## 5. Frente executor MikroTik — preservada, não é a prioridade imediata do portal

Equipamento: RB750r2 (hEX lite), RouterOS 7.21.4 Long-term, mipsbe.

- Inventário autenticado somente leitura realizado e relatório salvo em RELATORIO_INVENTARIO_PRE_PARSER_ROUTEROS_20261224.txt.
- Três arquivos dry-run do lote novo estão em routeros/parser-only-20261224/.
- Hashes confirmados:
  - fw80-eventos-hml.dry-run.rsc: 8a0dd1f5259f4d41de2754f1a501a24fc664b5b8bc856e8ba98a3092b98cae29
  - fw80-eventos-hml-guard.dry-run.rsc: 0faf4f3644248b841ab1560a808a3be14e749cb03df3329136247c851c403f7b
  - fw80-eventos-hml-rollback.dry-run.rsc: 031770133b3a46e8c86857388e891b8aa24de0012645200373f6f2c3674acc89
- Ainda não foi executado /import ... verbose=yes dry-run na RB.
- Roteiro detalhado: COMANDOS_PARSER_ONLY_EVENTOS_HML_20261224.md.
- A autorização parser-only já foi concedida, mas não autoriza instalação ou ativação.

**Importante:** não desviar a próxima sessão do trabalho do Portal Captive para a instalação do executor, a menos que uma dependência real do teste do portal exija isso.

## 6. Proteções e limites

- Modo Pago permanece integralmente inalterado.
- Não modificar portal Pago, autenticação Pago, Pix, planos ou sessões comerciais.
- Não alterar Workers, D1, R2 ou domínio de Production.
- Não fazer deploy de Production.
- Usar apenas recursos HML e conferir IDs/nomes antes de qualquer escrita.
- Não apagar evento, participante ou sessão histórica para “limpar” teste.
- Não executar SQL destrutivo direto para corrigir fila/sessão.
- Não liberar WAN sem homologação e autorização específica.
- Não expor tokens, senhas ou conteúdo de secrets em logs/relatórios.
- Para qualquer ação de escrita em Cloudflare, banco, MikroTik ou deploy, confirmar escopo e impacto antes da execução.

## 7. Arquivos de referência

- RELATORIO_CARROSSEL_EVENTOS_CLOUDFLARE_20261224.md — histórico técnico detalhado de R2, D1, Worker, carrossel, testes e homologação.
- CHECKPOINT_CARROSSEL_EVENTOS_CLOUDFLARE_2026-12-24.md — checkpoint da frente do carrossel.
- CHECKPOINT_COMPLETO_EVENTOS_HML_2026-12-24.md — histórico geral Eventos HML e executor.
- RELATORIO_AUDITORIA_EXECUTOR_EVENTOS_HML_20261224.md — auditoria do executor e hashes.
- RELATORIO_INVENTARIO_PRE_PARSER_ROUTEROS_20261224.txt — inventário somente leitura da RB.
- COMANDOS_PARSER_ONLY_EVENTOS_HML_20261224.md — procedimento parser-only.
- event-preview/nuvem/convidados.mjs e convidados-portal.html — portal público.
- event-preview/nuvem/media-api.mjs — API de mídia.
- event-preview/nuvem/admin-eventos.mjs — administração de Eventos.
- event-preview/nuvem/portal-assets.sql — schema D1 de mídia.

## 8. Instrução exata para retomada

Na próxima conversa:
1. Ler este checkpoint e o relatório técnico do carrossel.
2. Manter a frente Portal Captive / Eventos HML.
3. Não repetir o teste visual do carrossel, já homologado pelo usuário.
4. Começar pela Etapa A: fiscalização do formulário e do fluxo de entrada do convidado, somente leitura inicialmente.
5. Antes de qualquer teste que crie participante, sessão, mídia ou altere estado, usar registros de teste identificados e procedimento reversível, sem apagar histórico.
6. Registrar resultados, evidências, falhas e próximos passos neste checkpoint e no relatório de execução.

**Estado ao salvar:** carrossel do Captive Portal HML visualmente homologado; integração de mídia tecnicamente comprovada; próxima atividade é fiscalizar o formulário e o fluxo de entrada do convidado. Executor RouterOS permanece separado e pendente de parser-only.


## Auditoria do formulário Captive — 24/12/2026

- Criado relatório: RELATORIO_AUDITORIA_FORMULARIO_CAPTIVE_HML_20261224.md.
- Evento HML Evento São João 175924 (d2d67b68-47f6-4a92-a650-cd003e901aed) tem janela futura: 15/01/2027 20:00 a 16/01/2027 01:00.
- GET público HTTP 200; formulário tem Nome, Celular com DDD, E-mail e aceite obrigatório de uso de dados. Não há campo de marketing no formulário público atual; marketing_consent fica 0 por padrão.
- POST coordenado de sessão retornou HTTP 200 {"status":"scheduled"}, confirmando que não é possível enviar cadastro nesse evento antes da janela. Nenhum cadastro ou sessão foi criado.
- Teste local executado: node --test .\event-preview\nuvem\convidados.test.mjs — 67/67 aprovados.
- Código valida nome, celular BR, e-mail, aceite, prova criptográfica vinculada ao aparelho/sessão, expiração, origem e duplicidade. O acesso só muda para active após ACK; cadastro pendente não é apresentado como internet liberada.
- Endpoint de listagem administrativa retorna telefone/e-mail mascarados, distingue registros de cadastro e legado e pagina até 50 por chamada. Inspeção visual runtime do painel de convidados não concluída por indisponibilidade de créditos da ferramenta de navegador.
- Bloqueio para uso público: o aviso informa que controlador, prazo de retenção e canal LGPD ainda estão pendentes de confirmação. Não inventar dados; preencher antes do lançamento público.
- Próxima ação para teste funcional: autorização para criar um evento HML temporário e isolado com janela curta, sem tocar nos eventos existentes, para validar submissão, D1, ACK e painel. Não foi criado evento nesta auditoria.
- Sem alterações em eventos, banco, mídias, Workers, Production, Modo Pago, MikroTik, firewall ou WAN.
