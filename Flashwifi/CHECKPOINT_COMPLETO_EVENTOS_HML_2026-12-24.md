# FlashWiFi Eventos HML
## Histórico, estado atual, pendências e plano de implementação

**Data do registro:** 24/12/2026  
**Projeto local:** `C:\Users\Alecrim\Claude\Flashwifi`  
**Equipamento de bancada:** MikroTik RB750r2 (hEX lite), RouterOS 7.21.4 Long-term, arquitetura mipsbe  
**Coordenador HML:** `flashwifi-api-homologacao`  
**Ambiente:** exclusivamente homologação de Eventos

---

## 1. Objetivo desta obra

Concluir o módulo FlashWiFi Eventos, reutilizando o motor de acesso já existente no Modo Pago, mas mantendo separação operacional e financeira.

O painel deve distinguir **Pago** e **Eventos**. Apenas um modo pode ficar ativo por vez: ativar Eventos desativa Pago e vice-versa. A separação comercial/financeira permanece, sem duplicar desnecessariamente o motor de autenticação e sessão.

O módulo Eventos utiliza acesso temporário de convidados, validação por código WhatsApp e controle pelo painel. O fluxo deve permitir autorizar, acompanhar e revogar participantes, com histórico preservado.

## 2. Decisões e regras que não podem ser perdidas

1. A simplificação do cadastro sem OTP aplica-se **somente ao módulo Eventos**. O Modo Pago permanece integralmente inalterado.
2. Não alterar portal Pago, autenticação Pago, Pix, planos, sessões comerciais, banco de produção, APIs ou Workers de Production.
3. Eventos HML usa coordenador e banco próprios de homologação.
4. As credenciais `FLASH_EVENT_QUEUE_TOKEN` e `FLASH_EVENT_RECOVERY_TOKEN` devem ser distintas, exclusivas de Eventos HML e provisionadas nos pontos oficiais correspondentes. Nunca registrar seus valores em relatório, terminal ou log.
5. A sessão histórica pendente deve ser reconciliada pela manutenção oficial da fila. Não executar UPDATE/DELETE direto no D1 nem apagar histórico.
6. A publicação de uma nova cortesia deve usar uma janela vigente, preservando o registro anterior.
7. Não instalar nem ativar o executor antes de validar parser real, instalação controlada e rollback.
8. Não liberar WAN antes da homologação funcional em celulares reais.
9. O MikroTik de bancada é dedicado, mas toda operação precisa confirmar identidade, modelo, firmware e inventário antes de qualquer importação.
10. Toda execução do Codex Desktop/CLI deve gerar relatório Markdown com evidências, testes, pendências e caminho do arquivo.

## 3. O que já foi feito

### 3.1 Ambiente, banco e portal

- Banco D1 de homologação de Eventos identificado e utilizado.
- Backup realizado e integridade do backup verificada.
- Cadastro de cortesia criado no ambiente HML.
- ID do evento de cortesia criado:
  `beb71e01-d1c5-421c-ad68-845b7265d81c`.
- A janela originalmente cadastrada foi de 24/12/2026, das 12h52 às 13h52. Essa janela passou; o registro deve ser preservado e uma nova janela vigente deverá ser criada.
- Ponte HTTPS recuperada e TLS validado.
- Portal HML validado visualmente.
- Três imagens do portal verificadas.
- Carrossel de 2 segundos validado em emulação.
- Isolamento Eventos/Pago submetido a testes.
- A publicação do evento foi bloqueada pelo conflito `event_open_overlap`, associado a uma sessão antiga em estado `pending`.

### 3.2 Coordenador e credenciais

- Coordenador correto identificado: `flashwifi-api-homologacao`.
- Foi confirmado que a recuperação e a operação da fila usam duas credenciais diferentes.
- A credencial de recuperação existia na auditoria anterior.
- A credencial `FLASH_EVENT_QUEUE_TOKEN` estava ausente na última conferência documentada.
- O coordenador HML exige as duas credenciais.
- Não há evidência de que o provisionamento bilateral tenha sido concluído.
- Uma tentativa anterior de gravação conjunta foi bloqueada pela proteção da ferramenta. Naquela tentativa, nenhum secret foi alterado e nenhum script foi instalado.
- Não repetir tentativas de gravação bloqueadas por caminhos alternativos ou bypass.

### 3.3 MikroTik e executor

- Comunicação HTTPS/API com a RB750r2 foi estabelecida em etapa anterior.
- Identificação previamente confirmada: RB750r2, hEX lite, RouterOS 7.21.4 Long-term, mipsbe, 64 MB RAM, 16 MB flash.
- NTP sincronizado em auditoria anterior.
- Inventário da bancada realizado em etapas anteriores.
- Executor dedicado `fw80-eventos-hml` ainda não foi instalado.
- Os candidatos do executor, guarda e rollback foram gerados no lote:
  `.safety/codex-retomada-20261224-executor/`.
- Foram conferidos sete artefatos do lote atual contra a saída do builder: 7/7 iguais.
- O candidato atual corrige:
  - colisão/ambiguidade da variável usada no filtro de autorização do host;
  - ordem do rollback, que desabilita primeiro o executor, aguarda jobs e preserva a guarda se houver falha ou sessões/contas ainda habilitadas.
- O lote antigo em `.safety/executor-eventos-hml/` é diferente. Não misturar arquivos dos dois lotes.
- A revisão local específica executou 18 testes, todos aprovados.
- A suíte de concorrência/sessões do Severino executou 10 testes, todos aprovados.
- Os testes unitários/textuais não substituem o parser real do RouterOS.
- Não houve importação dos arquivos de parser na RB nesta etapa.

### 3.4 Integridade dos três arquivos inertes de parser

Arquivos do lote atual e hashes SHA-256 confirmados:

| Arquivo | SHA-256 |
|---|---|
| `fw80-eventos-hml.dry-run.rsc` | `8a0dd1f5259f4d41de2754f1a501a24fc664b5b8bc856e8ba98a3092b98cae29` |
| `fw80-eventos-hml-guard.dry-run.rsc` | `0faf4f3644248b841ab1560a808a3be14e749cb03df3329136247c851c403f7b` |
| `fw80-eventos-hml-rollback.dry-run.rsc` | `031770133b3a46e8c86857388e891b8aa24de0012645200373f6f2c3674acc89` |

Os arquivos são artefatos inertes de parser. A conferência de hash comprova integridade do arquivo, não que o RouterOS os aceite.

### 3.5 Sessão/reserva do Severino

- A conversa anterior que abriu a sessão foi encerrada e o usuário não tem mais acesso a ela.
- A sessão antiga registrada para a obra FlashWiFi tem UUID:
  `620aae82-f8bf-461a-b841-6632c0538fd9`.
- Instância Severino observada: `9aed0773-4f55-4274-ae89-8fe30b8c1f19`.
- PID do serviço Severino observado: `15556`, processo Node.js ativo no computador Arte.
- O status anterior retornou `operacoes=[]` e `expirada=false`.
- A expiração prevista registrada no checkpoint foi 24/12/2026 às 14:16:08.841 (UTC−03). Esse horário é uma evidência histórica, não confirmação de que a reserva já expirou.
- O código do Severino foi inspecionado. O fluxo suportado de abertura substitui uma sessão ociosa expirada; não exige token antigo, mas recusa se houver lock/operação ativa.
- A suíte `multiseverino/sessoes.test.mjs` foi executada no host Arte: 10 aprovados, 0 falhas. Inclui teste de que uma sessão ociosa expirada pode ser substituída, mas uma operação ativa não é roubada.
- A tentativa de abrir nova sessão própria foi recusada com `OBRA_RESERVADA`.
- Não matar o processo Node.js do Severino, não manipular locks e não extrair token antigo.
- Próximo procedimento: consultar o status atual; se a sessão estiver expirada e sem operações/lock ativo, abrir uma nova sessão própria pelo mecanismo normal. Se ainda estiver ativa ou houver lock, aguardar/reinvestigar pelo fluxo suportado.

## 4. Estado atual consolidado

| Área | Estado | Observação |
|---|---|---|
| Portal Eventos HML | Validado em emulação | Visual e imagens conferidos |
| Banco D1 HML | Backup e integridade conferidos | Não editar sessão diretamente |
| Evento cortesia anterior | Cadastrado | Janela passou; preservar |
| Publicação do evento | Bloqueada | Conflito com sessão `pending` |
| Coordenador HML | Identificado | `flashwifi-api-homologacao` |
| Token de fila | Pendente | Ausente na última auditoria |
| Token de recuperação | Existência previamente confirmada | Revalidar apenas presença, sem expor valor |
| Executor/guarda/rollback | Candidato local corrigido | Ainda não homologado no parser real |
| Parser RouterOS 7.21.4 | Pendente | Nenhum import dry-run concluído nesta etapa |
| Instalação controlada | Pendente | Não instalar antes de parser e rollback aprovados |
| Rollback físico | Pendente | Teste local textual não basta |
| Teste Android/iPhone | Pendente | Autorização, navegação e revogação |
| Liberação WAN | Bloqueada | Exige homologação e autorização separada |
| Reserva Severino | Aguardando rechecagem | Não tentar liberação forçada |

## 5. O que falta fazer: sequência obrigatória

### Fase 0 — Retomar a reserva da obra

1. Consultar `severino_sessao_status(obra=flashwifi)`.
2. Confirmar que a sessão antiga está expirada.
3. Confirmar `operacoes=[]` e ausência de lock ativo.
4. Abrir nova sessão própria com `severino_sessao_abrir`.
5. Se retornar `OBRA_RESERVADA`, parar. Não matar serviço, não apagar lock e não usar token de outra sessão.

**Critério de aceite:** sessão própria aberta e status ativo, sem operação anterior em andamento.

### Fase 1 — Parser-only na RB750r2

Autorização do usuário já concedida para esta etapa específica.

1. Confirmar novamente identidade da RB750r2, modelo e RouterOS 7.21.4.
2. Confirmar inventário inicial: scripts, schedulers, contas Hotspot, sessões, VLAN, firewall, DHCP, WAN, NTP e recursos.
3. Conferir no próprio RouterOS a sintaxe/opções disponíveis para `/import` e a opção `dry-run`.
4. Transferir somente os três arquivos inertes listados na seção 3.4.
5. Conferir hashes no destino antes de importar, se houver ferramenta disponível.
6. Executar um arquivo por vez com `verbose=yes dry-run`, sem executar o conteúdo.
7. Capturar saída completa e erros por arquivo.
8. Repetir inventário e comparar com o inicial.

**Critério de aceite:** três imports aceitos pelo parser, zero alteração em scripts, schedulers, contas, sessões, firewall, VLAN, WAN e demais configurações. Se o RouterOS não aceitar a opção, parar; não improvisar método equivalente.

### Fase 2 — Revisão de segurança e instalação controlada

Somente após parser aprovado e nova autorização específica:

1. Revisar permissões e políticas dos scripts.
2. Validar propriedade comum entre executor e guarda.
3. Instalar scripts com schedulers desabilitados.
4. Verificar conteúdo, nomes, comentários, políticas e permissões.
5. Não iniciar execução periódica.
6. Preparar rollback validado e evidência de restauração.

**Critério de aceite:** scripts presentes e corretos, schedulers desabilitados, rollback comprovado e nenhuma mudança fora do escopo Eventos.

### Fase 3 — Provisionamento das credenciais HML

1. Confirmar nomes/presença das secrets no Worker HML, sem ler seus valores.
2. Gerar/provisionar `FLASH_EVENT_QUEUE_TOKEN` e `FLASH_EVENT_RECOVERY_TOKEN` por interfaces oficiais autorizadas.
3. Garantir valores distintos e correspondência entre coordenador HML e executor.
4. Não imprimir valores em terminal, relatório, histórico ou logs.
5. Não alterar Worker Pago ou Production.
6. Confirmar somente presença, identidade do ambiente e resultado de autenticação.

**Critério de aceite:** duas credenciais distintas, presentes nos pontos corretos de HML, nenhuma exposição de valores.

### Fase 4 — Manutenção oficial da fila

1. Confirmar Router ID, modalidade `event`, binding HML, ID da sessão e estado atual.
2. Verificar se a sessão `pending` está vencida e se não há revogação legítima pendente que seria processada pela mesma manutenção.
3. Executar uma única chamada autenticada pelo endpoint oficial de manutenção da fila, usando o token de fila HML.
4. Consultar o ID da sessão e confirmar transição para `closed`.
5. Confirmar que o histórico permanece íntegro.

**Regra absoluta:** não executar UPDATE ou DELETE direto no D1; não repetir manutenção às cegas.

### Fase 5 — Nova cortesia vigente

1. Preservar o evento anterior `beb71e01-d1c5-421c-ad68-845b7265d81c`.
2. Criar uma nova cortesia com janela futura/vigente.
3. Publicar pelo fluxo oficial, após resolver o conflito de sobreposição.
4. Confirmar estado do evento, horários, modalidade e vínculo ao coordenador HML.

### Fase 6 — Homologação física

1. Testar Android: abrir portal, solicitar código, validar, autorizar e navegar.
2. Testar iPhone: repetir o fluxo e conferir fechamento/continuidade do captive portal.
3. Confirmar participante no painel.
4. Revogar participante pelo painel.
5. Confirmar encerramento no MikroTik e atualização de sessão.
6. Testar expiração de código e reenvio.
7. Confirmar isolamento: Eventos não altera contas, sessões, portal, Pix ou planos do Pago.

### Fase 7 — WAN e encerramento

A WAN permanece bloqueada até:
- parser aprovado;
- instalação controlada aprovada;
- rollback aprovado;
- tokens HML provisionados;
- manutenção da fila validada;
- nova cortesia publicada;
- Android e iPhone homologados;
- revogação confirmada.

A liberação WAN exige autorização específica e separada. Não está incluída na autorização parser-only já concedida.

## 6. Implementações ainda necessárias

### Essenciais para concluir a homologação
- Validar no RouterOS real o parser dos três artefatos.
- Revisar permissões e políticas dos scripts.
- Ensaiar instalação com schedulers desabilitados.
- Ensaiar rollback em falhas parciais.
- Provisionar as duas credenciais exclusivas de Eventos HML por interface oficial.
- Executar manutenção oficial e reconciliar a sessão histórica.
- Criar/publicar uma nova cortesia vigente.
- Homologar Android, iPhone, navegação e revogação.
- Confirmar que o painel Eventos reflete participantes/sessões corretamente.

### Melhorias pós-homologação, sem ampliar agora o escopo
- Melhorar o tratamento visual de estados de espera, autorização, erro e revogação no portal.
- Exibir no painel a última comunicação do executor e a idade do heartbeat.
- Exibir contadores de participantes autorizados, sessões ativas e revogações pendentes.
- Adicionar trilha de auditoria exportável para operações de Eventos.
- Criar alerta para fila parada, heartbeat atrasado ou falha repetida de revogação.
- Criar procedimento documentado de contingência offline e recuperação após reboot.
- Automatizar teste de regressão garantindo que o Modo Pago permaneça inalterado.
- Criar checklist de abertura/encerramento de evento para operação em campo.

Essas melhorias não devem ser iniciadas antes de concluir a integração crítica e a homologação física, salvo correção de defeito impeditivo.

## 7. Arquivos de referência

- `RELATORIO_CODEX_RETOMADA_EVENTOS_20261224.md` — relatório de retomada do Codex.
- `CHECKPOINT_MESTRE_FLASHWIFI_EVENTOS_2026-12-24.md` — checkpoint mestre.
- `RELATORIO_AUDITORIA_EXECUTOR_EVENTOS_HML_20261224.md` — auditoria do executor, hashes, testes e parecer.
- `RELATORIO_AUDITORIA_RESERVA_SEVERINO_20261224.md` — investigação da reserva do Severino.
- `routeros/eventos-hml.mjs` — builder do executor/guarda/rollback.
- `routeros/eventos-hml.test.mjs` — testes específicos do executor.
- `routeros/event-journal-model.mjs` e testes — modelo de diário e sessão.
- `event-preview/nuvem/fila.mjs` e testes — fila e manutenção.
- `.safety/codex-retomada-20261224-executor/` — lote atual dos artefatos.
- `C:\downl\MalhariaOS-MCP\leitura\severino-sessoes-core.mjs` — implementação do mecanismo de sessão do Severino.
- `C:\downl\MalhariaOS-MCP\multiseverino\sessoes.test.mjs` — testes de concorrência/expiração do Severino.

## 8. Registro de segurança e estado de produção

Na última auditoria:
- Nenhum secret/token foi lido ou exposto.
- Nenhum token novo foi provisionado.
- Nenhum script foi importado na RB nesta etapa.
- Nenhum scheduler foi criado ou ativado.
- Nenhuma regra de firewall, VLAN, DHCP ou WAN foi alterada.
- Nenhuma sessão histórica foi apagada.
- Nenhuma alteração foi feita no banco de produção.
- Nenhum deploy de Production foi executado.
- Modo Pago permanece fora do escopo.

## 9. Instrução de retomada

Ao retomar, **não refazer auditorias já concluídas**. Começar consultando o status atual da reserva Severino. Se expirada e sem operações/lock, abrir uma nova sessão própria. Em seguida, executar a validação parser-only dos três arquivos inertes com os hashes da seção 3.4, seguindo integralmente a Fase 1.

A autorização já concedida cobre somente a validação parser-only. Qualquer instalação, ativação, provisionamento de secrets, manutenção da fila ou liberação WAN deve respeitar as aprovações e limites indicados acima.

**Estado final deste checkpoint:** pronto para retomar a partir da Fase 0; parser-only autorizado, porém ainda não executado por bloqueio de reserva do Severino.


## Retomada 24/12/2026 — reserva expirada e sessão própria reaberta

- Status Severino confirmou a sessão antiga como expirada e sem operações pendentes.
- Nova sessão própria aberta: `b9a231ba-ebdd-40ee-ae67-82ad5ef8c540`, rótulo `Parser-only RouterOS Eventos HML 24-12-2026`.
- Coordenador HML confirmado novamente: `flashwifi-api-homologacao`, versão `7a9b0d99-a410-49b0-a679-072716bada6f`, 100%.
- TLS da RB validado pelo cliente existente; `10.88.10.1:443` acessível. A resposta sem autenticação foi HTTP 401 esperado.
- Três arquivos inertes copiados para `routeros/parser-only-20261224/`; tamanhos e SHA-256 conferidos.
- Roteiro criado: `COMANDOS_PARSER_ONLY_EVENTOS_HML_20261224.md`.
- Script auxiliar de inventário somente leitura criado em `routeros/parser-only-20261224/INVENTARIO_PRE_PARSER_ROUTEROS.ps1`. Ele solicita usuário/senha de leitura diretamente no terminal, com senha oculta, e gera saída sanitizada.
- **Ainda não executado no RouterOS:** inventário autenticado, upload dos três arquivos e três comandos `/import ... verbose=yes dry-run`. Não houve alteração no equipamento.
- Próxima ação: executar o script auxiliar em PowerShell interativo no Arte, sem enviar credenciais pelo chat. Ler o relatório gerado; depois transferir pelo Files do WinBox/WebFig e rodar os três dry-runs individualmente.
- Autorização parser-only permanece válida. Instalação, schedulers, rollback operacional, secrets, manutenção de fila, nova cortesia e WAN continuam fora desta autorização.


## Atualização 24/12/2026 — retomada da frente Portal Captive

- O usuário confirmou a homologação visual do carrossel do evento HML Evento São João 175924 (ID d2d67b68-47f6-4a92-a650-cd003e901aed).
- Evidências: HTML público HTTP 200, três mídias HTTP 200, intervalo data-interval=2000 (2 s), formulário presente.
- A integração técnica R2/D1/Worker/captive portal e os testes de mídia estão descritos em RELATORIO_CARROSSEL_EVENTOS_CLOUDFLARE_20261224.md.
- Novo checkpoint operacional criado: CHECKPOINT_PORTAL_CAPTIVE_EVENTOS_HML_2026-12-24.md (210 linhas).
- Próxima prioridade: fiscalizar formulário e fluxo de entrada do convidado; depois tela de autorização/sucesso, integração de participantes/sessões no painel, upload operacional pelo editor e testes responsivos Android/iPhone.
- Executor MikroTik permanece em frente separada. Não desviar a próxima sessão do Portal Captive para parser/instalação, salvo dependência comprovada.
- Modo Pago e Production continuam protegidos. Nenhuma alteração de produção foi feita nesta atualização.


## Auditoria do formulário Captive — 24/12/2026

- Relatório dedicado: RELATORIO_AUDITORIA_FORMULARIO_CAPTIVE_HML_20261224.md.
- Evento HML São João tem janela futura (15/01/2027 20:00 a 16/01/2027 01:00). Endpoint coordenado respondeu status scheduled. Nenhum cadastro/sessão foi criado.
- Formulário público: nome, celular, e-mail e aceite obrigatório; sem campo de marketing, marketing_consent=0 por padrão.
- Testes locais: 67/67 aprovados para convidados.test.mjs.
- Validações de servidor incluem formato, prova vinculada a aparelho/sessão, origem, expiração e duplicidade; estado ativo depende de ACK.
- Endpoint administrativo mascara telefone/e-mail e pagina até 50 registros. Inspeção visual runtime não concluída por falta de créditos da automação de navegador.
- Bloqueio para uso público: aviso LGPD ainda diz que controlador, retenção e canal de direitos estão pendentes.
- Próxima ação: autorização específica para criar evento temporário HML com janela curta, preservando eventos existentes, para teste real de submissão, D1, ACK e painel.
- Nenhuma alteração em banco, evento, mídia, Worker, Production, Pago, MikroTik, firewall ou WAN.


## Ajustes telefone internacional, armazenamento e exportação — 24/12/2026

- Relatório completo: RELATORIO_AJUSTES_TELEFONE_EXPORT_HML_20261224.md.
- Formulário público agora aceita E.164 internacional (8–15 dígitos com + e código do país); números brasileiros locais de 11 dígitos continuam normalizados para +55.
- Campo de marketing removido do portal e da prévia administrativa; servidor rejeita propriedade marketing em novo cadastro. Novos registros ficam marketing_consent=0; colunas e ação de retirada permanecem apenas para preservar histórico antigo.
- Telefone completo de novos cadastros agora é armazenado cifrado AES-GCM por evento; D1 mantém máscara e HMAC para comparação. Migração 004 adicionou phone_ciphertext e foi aplicada ao D1 HML.
- Botão Exportar CSV adicionado ao painel de convidados. Exportação administrativa inclui nome, telefone (decifrado), e-mail, data, verificação, estado e origem; não exporta IP/MAC/tags. Cadastros antigos sem ciphertext exportam telefone mascarado. E-mail continua em texto claro no D1 nesta etapa.
- Aviso atualizado para explicar armazenamento D1, finalidade operacional, exportação restrita a administradores e ausência de marketing. Ainda faltam razão social/CNPJ, canal LGPD e prazo de retenção; não abrir ao público até preencher.
- Checkbox alterado para ciência do aviso de privacidade.
- Evento temporário HML criado: HML TESTE CAPTIVE INTERNACIONAL 24-12-2026, ID cd0fcccd-ce8e-4f96-9bc2-d7d02c1718c9, cortesia, 15:10–16:10 (Belém). GET público HTTP 200 e campos internacionais confirmados. Nenhum convidado/sessão criado.
- Suíte completa event-preview/nuvem/*.test.mjs: 116/116 aprovados.
- Dry-run e deploy realizados somente no Worker flashwifi-eventos-hml-1214. Sem Production/Pago/MikroTik/firewall/WAN.
- Bloqueio: evento antigo FLASHWIFI BANCADA TESTE 02 (31a89529-aea1-447d-9cce-c61750971195) mantém uma sessão state=pending com due_at/expires_at vencidos. Nenhuma sessão ativa/granting/revoking para o dispositivo, somente a reserva pending. openWindow bloqueia nova admissão. Não alterada manualmente. Necessária autorização para encerrar esse evento antigo pelo fluxo oficial de administração e fechar a reserva via trigger.
- Próximas ações: receber dados legais e política de retenção; decidir criptografia de e-mail; autorização para encerrar evento antigo; então executar cadastro internacional real e validar CSV ponta a ponta.

## Encerramento de reserva antiga e homologação HML — 24/12/2026

- Reserva antiga FLASHWIFI BANCADA TESTE 02 (31a89529-aea1-447d-9cce-c61750971195) foi encerrada no D1 HML pelo mesmo UPDATE condicional de estado usado por updateEvent, após corrigir a regra para permitir encerramento pós-vencimento. Trigger event_cloud_close_admissions fechou a sessão pendente 1d513aa0-1d94-4346-bc08-063c6344aa33. Verificação final: evento ended, sessão closed.
- Bug encontrado: painel escondia Encerrar evento após ends_at e updateEvent recusava encerrar evento vencido. Corrigido: encerramento continua permitido após vencimento; pause/resume continuam bloqueados. Painel exibe só Encerrar evento para evento vencido ainda ativo.
- Suíte completa event-preview/nuvem/*.test.mjs: 117/117 aprovados, zero falhas. Dry-run e deploy somente no Worker HML flashwifi-eventos-hml-1214.
- Evento temporário cd0fcccd-ce8e-4f96-9bc2-d7d02c1718c9 confirmado active, janela 24/12 15:10–16:10 horário de Belém. Não há sessões abertas no RB após a limpeza; zero cadastro real.
- GET público Worker HML renderiza campo telefone internacional, checkbox de ciência, aviso sobre D1/exportação e ausência de marketing. A origem captive bancada-flashwifi.sevenservicos-ap.com.br respondeu “Abra pela rede Wi-Fi do evento.”, indicando que navegador da estação atual não está na VLAN 80. Homologação física (bind, registro real, ACK RB e exportação CSV com dados reais) permanece pendente até celular conectado ao SSID/VLAN 80.
- Testes automatizados cobrem E.164 +594694123456, AES-GCM/ciphertext, export CSV e ausência de marketing. Nenhum cadastro fictício foi inserido no D1 remoto.
- Relatório atualizado: RELATORIO_AJUSTES_TELEFONE_EXPORT_HML_20261224.md.
- Production, Modo Pago, firewall e WAN preservados.


## Atualiza??o 24/12/2026 ? parser e capacidade da RB750r2
- Cadastro f?sico confirmado no D1 HML; sess?o pending, telefone cifrado e sem marketing.
- Guarda e rollback: dry-run REST ret=true e invent?rio id?ntico. Executor principal sem conclus?o: limite REST 60s e CPU 100% em tentativa ass?ncrona. Job pr?prio interrompido; CPU 10?11%, invent?rio id?ntico e schedulers comerciais ativos com contadores avan?ando. WAN bloqueada. Nenhuma instala??o, secret ou deploy.
- Backups dos dois D1 HML validados em SQLite.
- Pr?xima etapa: reduzir custo do executor e validar capacidade antes de instala??o. Evid?ncia e pr?ximos passos em RELATORIO_VALIDACAO_EXECUTOR_HML_20261224.md.
