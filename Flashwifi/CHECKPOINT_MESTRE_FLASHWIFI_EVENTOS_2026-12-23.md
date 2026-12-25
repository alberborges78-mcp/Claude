# FLASHWIFI — CHECKPOINT MESTRE DA OBRA: MODO EVENTOS HML

**Data de fechamento:** 23/12/2026 (horário de Macapá/Belém, UTC−03)   
**Projeto:** `C:\Users\Alecrim\Claude\Flashwifi`  
**Dispositivo de trabalho:** Arte, via Desktop Commander  
**Ambiente:** homologação (HML), RouterBOARD RB750r2, VLAN 80  
**Estado:** portal configurável publicado e captive portal candidato ativado; teste físico e executor HML ainda pendentes.  
**Diretriz:** modo SUPER ECONÔMICO, autonomia em tarefas reversíveis, aprovação explícita para produção ou mudanças críticas.

> **Ponto de retomada principal:** reconectar um celular à rede **FLASHWIFI BANCADA**, verificar o novo captive portal e comprovar a identificação do aparelho. A navegação final está bloqueada intencionalmente. Não declarar homologação completa.

---

## 1. Objetivo e regras consolidadas

- Reusar a infraestrutura e os mecanismos de autorização já construídos para FlashWiFi, sem duplicar desnecessariamente o motor.
- Modos **Pago** e **Eventos** mutuamente exclusivos na homologação: somente um modo operacional ativo por vez, com transições protegidas e auditadas.
- No modo Eventos, eliminar OTP e ZapZap do fluxo de cadastro. O convidado informa nome, celular com DDD, e-mail e aceite obrigatório para acesso. Marketing é opcional e desmarcado por padrão.
- Confirmação de e-mail posterior, sem impedir acesso; nenhum MAC/IP informado pelo navegador é aceito como prova de identidade sem validação no MikroTik.
- Portal configurável por evento, com identidade visual e informações definidas no painel.
- Administração, contratos, recibos, cortesia e participantes mantidos; não alterar regras financeiras do modo Pago.
- Preservar integralmente o ambiente real: portal Pago, Pix Banco do Brasil, planos, sessões, banco de produção, Workers, integrações, perfil-flash e executores de produção.
- Banda permanece sob controle Grandstream; não introduzir QoS no MikroTik.
- Não armazenar credenciais, chaves, tokens, senhas ou dados de convidados neste documento.

## 2. Evolução anterior e arquitetura

### 2.1. Fundação do Hotspot e do módulo Eventos

O sistema Pago já conta com portal cativo, cobrança Pix, gestão de planos e acessos, integração ao MikroTik e painel administrativo. O módulo Eventos evoluiu de autenticação por código WhatsApp para cadastro simplificado sem OTP, preservando o restante da arquitetura.

Nas provas anteriores de bancada foram observados: VLAN 80 e DHCP operacionais, identificação MAC/IP, dois aparelhos navegando em testes do fluxo legado e encerramento/revogação confirmados. Essas provas antigas **não equivalem** à homologação do novo fluxo sem OTP e portal configurável.

### 2.2. Recuperação e isolamento

- Etapa 10A: artefatos RouterOS sanitizados, migração 002 e rollback testados localmente; arquivos candidatos de recuperação e auditorias preservados.
- Etapa 10B: inventário, isolamento Cloudflare e dry-run iniciados. Não considerar o novo executor homologado na RB.
- Preview Base do Worker de produção teve o binding indevido ao D1 de produção removido. A configuração de Preview HML foi ajustada na continuidade anterior.
- A separação efetiva dos D1 e service bindings foi revalidada remotamente nesta obra.
- Migração aditiva `convidados-sem-otp.sql` aplicada ao D1 Eventos HML, com tabelas de registros e confirmação de e-mail verificadas.
- Ponte HTTPS de bancada implementada em `event-preview/nuvem/vinculo-bancada.mjs`, com usuário RouterOS de leitura exclusiva, TLS válido e chave de vínculo sincronizada previamente. O serviço estava ativo no PC Arte, IP 10.88.10.199, porta 443, PID observado 24888. Verificar novamente na retomada.

### 2.3. Mapa de ambientes

| Ambiente | Worker | Banco |
|---|---|---|
| Produção Pago (intocado) | flashwifi-api | flashwifi-db — bd059dc4-7d8a-4a2a-b85c-e6a617c180a8 |
| HML coordenador | flashwifi-api-homologacao | flashwifi-db-preview — 5ab15dac-6a0d-49a3-9d99-8b2d6e66167b |
| HML Eventos | flashwifi-eventos-hml-1214 | D1 de Eventos — 4eb5d268-6309-44c4-ab25-0fa270b08623 |

O coordenador HML possui os service bindings `EVENTS_ADMIN` (EventAdministration), `EVENTS_EDGE` (EventEdge) e `EVENTS_GUEST` (EventGuest), todos apontando para o Worker Eventos HML. O ambiente real não recebeu deploy nesta evolução.

## 3. Evolução realizada em 23/12/2026

### 3.1. Portal configurável por evento — implementado

Foi criado o editor **Modo Evento → Meus eventos → Configurar portal**, integrado ao painel administrativo existente, com persistência individual por evento.

- Título, marca/anfitrião e mensagem de boas-vindas.
- Tema claro/escuro, cor principal e cor do botão.
- Logomarca por URL HTTPS de origem controlada (PNG/JPG/WebP); upload de arquivo ainda não existe.
- Texto do botão, informação adicional de privacidade e contato/controlador.
- Pré-visualização responsiva, salvar e restaurar padrão.
- Validação de valores, limite de tamanho dos campos, escape de HTML, rejeição de URLs/cores indevidas, CSP e contraste do botão.
- Campos obrigatórios nome, celular, e-mail e aceite para acesso preservados. Marketing opcional.

Arquivos principais:
- `event-preview/nuvem/portal-settings.mjs` e `portal-settings.sql`
- `event-preview/nuvem/admin-eventos.mjs` e `admin-eventos.html`
- `event-preview/nuvem/convidados.mjs` e `convidados-portal.html`
- `event-preview/nuvem/convidados.test.mjs`

A tabela aditiva `event_portal_settings` foi criada e verificada exclusivamente no D1 Eventos HML. O cadastro comercial e os demais módulos não precisaram de alteração estrutural.

### 3.2. Publicação HML — concluída

- Preflight autenticado: D1 e service bindings corretos, secrets obrigatórios presentes e 12 sessões anteriores fechadas.
- Backup dos dois bancos HML exportado e restaurado em SQLite em memória; comparação de tabelas da aplicação aprovada (exclusão somente da tabela interna de serviço `_cf_KV`).
- Dry-run de Eventos aprovado. Migração aditiva aplicada apenas ao D1 Eventos HML.
- Worker Eventos HML publicado, versão intermediária `a600b576-f7ce-43a2-b835-8a27550ce872`.
- Diagnóstico posterior de HTTP 403: a origem de vínculo antiga divergia da origem do fluxo configurado. `EVENT_OPEN_BIND_ORIGIN` foi ajustada exclusivamente em Eventos HML ao endereço público da ponte de bancada. A chave de vínculo e o HMAC permaneceram inalterados.
- GET raiz do portal retornou HTTP 307 para o evento vigente; GET direto do evento retornou HTTP 200 com textos personalizados.
- O controle de Eventos ainda apontava ao piloto anterior, causando `pilot_unconfigured`. Criado `event-mode-page.mjs` e integrado em `worker-web.mjs` apenas no contexto exclusivo HML com cadastro sem OTP.
- O novo controle usa a API existente `/admin/api/mode`, revisão e transição em dois estágios, com proteção contra operações pendentes; sem acesso direto ou atualização manual da modalidade no D1.
- Versão final publicada nesta sequência do Worker Eventos HML: **c71bf680-f03b-4f2b-9cc1-4d20e6ce0ac7**.
- Coordenador HML mantido na versão **00b1c2a8-8114-4c5f-9c1f-9fd7371f61ac**; healthz HTTP 200 e endpoint administrativo anônimo HTTP 401. Não houve deploy do coordenador nesta etapa.

Manifestos utilizados: `previews-isolados/wrangler.eventos.toml` (base) e `previews-isolados/wrangler.eventos.portal-config.toml` (publicação preservando a origem de vínculo como secret).

### 3.3. Evento real de teste e ativação da modalidade

| Item | Estado registrado |
|---|---|
| Evento cortesia | HML FLASHWIFI BANCADA 23-12 |
| ID | 762afda1-f9ef-4a70-89ea-f9025ea165d1 |
| Período | 23/12/2026, 18:00–21:00 (UTC−03) |
| Local | Bancada VLAN 80 |
| Título do portal | FLASHWIFI BANCADA |
| Marca | FLASH WiFi |
| Botão | CONECTAR À INTERNET |
| Modalidade HML | event (revision 2, busy 0), via painel |
| Sessões do evento | 0 no último SELECT |

O evento foi cadastrado, personalizado e disponibilizado no painel autenticado. Transição HML realizada de paid → drain-paid → event, com resposta do painel “Modo Eventos ativo”.

**Atenção:** o evento tem prazo de término. Na próxima sessão, não reutilizar automaticamente um evento expirado. Conferir estado, encerrar o teste antigo de forma auditada e cadastrar/publicar um novo evento cortesia vigente se necessário.

## 4. MikroTik e captive portal — estado real

| Item | Estado no fechamento |
|---|---|
| Hardware | RB750r2 (hEX lite), RouterOS 7.21.4 long-term |
| Rede de teste | FLASHWIFI BANCADA |
| VLAN/interface | vlan80-bancada |
| Hotspot | hotspot-bancada |
| Gateway | 10.88.80.1 |
| Perfil anterior | perfil-bancada |
| Perfil ativo novo | perfil-eventos-config-hml |
| Pasta nova | flash/hotspot-eventos-config-hml |
| Ponte HTTPS | bancada-flashwifi.sevenservicos-ap.com.br → 10.88.10.199:443 |
| Sessões no Hotspot | 0 na última consulta |
| Hosts | 0 na última consulta |
| WAN final | bloqueada de propósito |

Arquivos instalados e conferidos por leitura de volta:
- `login.html` (379 bytes), `rlogin.html` (480 bytes) e `api.json` (183 bytes).
- Redirecionamento candidato para `https://bancada-flashwifi.sevenservicos-ap.com.br/convidados/`.

Mudanças autorizadas, exclusivamente VLAN 80:
1. Adicionado perfil dedicado, mantendo os demais Hotspots e suas atribuições inalterados.
2. `login-by` vazio mantido nesta etapa de teste visual, sem habilitar login MAC automático nem autenticação indevida.
3. Walled garden restrito à ponte HTTPS, regras de ida/retorno TCP 443 limitadas ao host e conexão estabelecida.
4. Regras HML API/SNI candidatas ativadas no escopo VLAN 80.
5. Adicionadas duas regras de isolamento para impedir a utilização de antigas exceções amplas dos pilotos. As regras antigas foram preservadas, sem exclusão.
6. Regras de WAN final autenticada permaneceram desativadas; não é possível considerar navegação liberada.
7. Worker, D1 e perfil de produção `perfil-flash` preservados.

### Dependência crítica: executor nativo

Inspeção dos scripts reais na RB confirmou:
- `flashwifi-edge`, `flashwifi-manual` e `flashwifi-telemetry` ativos apontando para **produção**.
- `flashwifi-eventos` legado desabilitado; observador nativo HML desabilitado.
- Nenhum executor nativo HML ativo identificado.

**Não substituir, repontar ou desativar os três executores de produção.** O candidato compartilhado `routeros/edge-eventos-hml.mjs` inclui rotinas comerciais e Eventos; não pode ser instalado ao lado dos executores reais sem auditoria de concorrência, isolamento, nomenclatura e escopo.

## 5. Testes e evidências

| Verificação | Resultado |
|---|---|
| Regressão Node (npm test) | 234 aprovados, 0 falhas |
| Regressão Python | 13 aprovados, 0 falhas |
| Teste dedicado novo controle de modalidade | 1 aprovado, 0 falhas |
| Editor local desktop 1366px e celular 390px | Aprovado com API simulada |
| Isolamento das configurações de eventos A/B | Aprovado em teste |
| Escapes, cores/URLs inválidas, CSRF e restauração de padrão | Aprovados em teste |
| Backup e restauração local dos bancos HML | Aprovados |
| Build/dry-run HML Eventos | Aprovado |
| Edição e persistência no painel HML real | Confirmadas |
| Portal público HML | HTTP 307 na raiz e 200 no evento |
| Mudança de modalidade HML | Confirmada no painel e D1 |
| Upload dos arquivos e perfil VLAN80 | Conferidos via RouterOS REST |
| Teste físico em celular com o novo portal | PENDENTE |
| Cadastro sem OTP, prova MAC/IP e sessão real pós-cadastro | PENDENTES de homologação integrada física |
| Internet autorizada, corte e encerramento do novo fluxo | PENDENTES |
| Operação final sem PC Arte | PENDENTE |

Total de testes automatizados reportados neste fechamento: 247 da suíte de regressão e 1 teste dedicado adicional. Não confundir testes simulados com homologação física.

## 6. Ordem exata de retomada

### P0 — segurança e estado
- [ ] Abrir **nova sessão própria** da obra FlashWiFi (Severino); não reaproveitar token de conversa anterior.
- [ ] Verificar se houve mudanças após o checkpoint, incluindo modalidade, evento vigente, sessões, disponibilidade da ponte e perfil da VLAN80.
- [ ] Conferir saúde da produção em somente leitura e confirmar que nenhum Worker, D1, perfil ou script Pago foi modificado.
- [ ] Não reexecutar automaticamente migrações, deploys ou o script de ativação: os resultados já foram aplicados.
- [ ] Se houver risco operacional, deixar a VLAN80 em bloqueio seguro, preservando a produção.

### P1 — homologação visual e vínculo
- [ ] Confirmar evento cortesia vigente e disponível na HML. Se expirado, criar novo evento de teste pelo painel e manter as transições auditadas.
- [ ] Reconectar celular na rede FLASHWIFI BANCADA. Desabilitar dados móveis durante a prova real de Wi-Fi.
- [ ] Verificar abertura automática do captive portal, título FLASHWIFI BANCADA, boas-vindas, campos do cadastro e botão.
- [ ] Conferir DNS, DHCP, host MAC/IP no MikroTik, TLS da ponte e contadores das regras específicas VLAN80. Não registrar dados pessoais.
- [ ] Testar comunicação com API HML e prova do aparelho. Caso o portal mostre erro, verificar primeiro a ponte e o caminho restrito SNI; não liberar toda a rede para contornar falha.
- [ ] Confirmar formulário, aceite de acesso obrigatório e marketing opcional; não enviar OTP nem WhatsApp.
- [ ] Testar logo antes da autenticação; se bloqueada, estudar entrega por origem controlada sem ampliar desnecessariamente walled garden. Upload de logo pode ser implementado depois.

### P2 — executor HML dedicado (bloqueio principal)
- [ ] Projetar executor exclusivo de Eventos, restrito a `hotspot-bancada` e VLAN80, com nome e scheduler próprios, convivendo sem colisão com produção.
- [ ] Reaproveitar rotinas existentes de concessão, revogação, prova DHCP/Hotspot, recuperação distribuída, permits, journal e guard; não duplicar o motor inteiro.
- [ ] Auth e rotas HML: `/device/queue?source=event`, `/device/ack?source=event`, recovery/permit com credenciais HML isoladas. Nunca usar GET comercial /device/queue para sondagem de modo no executor dedicado, pois pode reivindicar tarefa paga.
- [ ] Escolher consulta de modalidade segura, somente leitura, sem efeitos sobre fila comercial. Implementar apenas o necessário, revisando regressões.
- [ ] Verificar capacidade RAM/flash da RB e concorrência, certificados, NTP e tokens. Não expor valores nem reutilizar credenciais de produção.
- [ ] Gerar candidato e rollback; testar sintaxe, dry-run e simulação (duplicidade, expiração, ACK perdido, reboot, revogação, isolamento do Pago).
- [ ] Solicitar aprovação explícita antes de importar/habilitar executor nativo na RB, e registrar o resultado.
- [ ] Somente depois do executor HML validado, habilitar WAN final restrita a convidados autenticados e à lista de endereços de evento. Não habilitar WAN genérica.

### P3 — homologação integrada final
- [ ] Dois celulares distintos, Android e iPhone, cadastro sem OTP, comprovação independente MAC/IP, concessão e sessão real confirmada.
- [ ] Validar status após autorização, fechamento do captive portal e navegação. Tratar limitações do sistema operacional sem prometer fechamento universal.
- [ ] Validar banda pelo Grandstream, suspensão de novas entradas, encerramento e revogação de sessões.
- [ ] Confirmar zero sessões e filas pendentes após encerramento; retorno auditado ao modo Pago **da HML**, sem mudança da produção.
- [ ] Repetir regressões e evidências de Pix/acesso manual/produção em leitura.
- [ ] Validar operação sem PC Arte (ponte permanente/alternativa), segurança do tratamento e retenção de dados de convidados.
- [ ] Preparar plano de rollout de produção somente após homologação física e autorização específica.

## 7. Caminhos, evidências e rollback

**Painel HML:** https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/cadastro/  
**Controles HML:** https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/  
**Portal público de Eventos HML:** https://flashwifi-eventos-hml-1214.alberborges78.workers.dev/convidados/  
**Ponte de bancada:** https://bancada-flashwifi.sevenservicos-ap.com.br/convidados/

Arquivos de retomada já existentes no projeto:
- `CHECKPOINT_ATIVACAO_HML_20261223.md`
- `PLANO_PORTAL_EVENTOS_CONFIGURAVEL_HML.md`
- `CHECKPOINT_PORTAL_EVENTOS_CONFIGURAVEL_HML_20261223.md`
- `CHECKPOINT_IMPLANTACAO_PORTAL_EVENTOS_HML_20261223.md`
- `CHECKPOINT_PORTAL_EVENTOS_ATIVO_VLAN80_20261223.md`
- `CHECKPOINT_10B2_HML.md`, planos/relatórios 10A e 10B conforme necessidade.
- `RELATORIO_HML_PROVA_VINCULO_NATIVO.md` e `RELATORIO_HML_EVENTOS_EXECUTOR_NATIVO.md`.

Backups e logs:
- `backups/portal-config-local-1798059058486/` — originais locais, capturas de prévia e arquivo anterior do Worker.
- `backups/portal-config-regressao-final-20261223.log`
- `backups/portal-controles-hml-regressao-20261223.log`
- `C:\Users\Alecrim\FlashWiFi-HML-Backups\portal-config-1798059532925\` — dumps dos dois D1 HML e hashes em preflight.json.
- `backups/portal-vlan80-antes-1798060456156.json` — inventário antes das mudanças.
- `backups/portal-vlan80-rollback-1798060456156.json` — IDs exatos dos objetos criados/ativados e referência do perfil anterior.
- `previews-isolados/ativar-portal-config-vlan80.mjs` — script aplicado; NÃO repetir indiscriminadamente.
- `routeros/bancada-recuperacao-reboot/` — candidatos anteriores de dry-run; ainda não são um executor HML dedicado aprovado.

Para reverter VLAN80, conferir o manifesto de rollback e estado atual antes de agir: restaurar somente o perfil anterior de hotspot-bancada, reverter apenas as regras HML ativadas nesta intervenção e remover somente as regras/perfil especificamente criados, mantendo os demais elementos intocados. Não executar rollback de banco, apagar dados ou alterar produção sem nova autorização. Não usar links assinados ou logs contendo segredos.

## 8. Fechamento da sessão

- Último estado registrado: HML em Eventos; perfil dedicado e regras restritas ativos na VLAN80; nenhum host/sessão observado; navegação final não habilitada.
- Solicitação de reconectar celular feita ao operador; resposta física ainda não registrada.
- Reserva da obra encerrada pelo Severino, com confirmação de liberação.
- Este documento consolida as evidências do trabalho realizado até 23/12/2026; não representa nova inspeção ao vivo após o fechamento.

**Próxima ação, em uma frase:** validar a nova página no celular e construir/homologar o executor nativo de Eventos HML isolado, sem tocar nos executores Pago de produção.
