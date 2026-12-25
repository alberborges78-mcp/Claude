# Auditoria de continuidade FlashWiFi HML — 23/12/2026

## Escopo desta rodada
- Ferramenta principal: Desktop Commander, dispositivo Arte.
- Projeto: `C:\Users\Alecrim\Claude\Flashwifi`.
- Severino: estacionado conforme decisão operacional; pendência registrada em `PENDENCIA_SEVERINO_METADADOS_WORKERS_HML.md`.
- Produção: nenhuma alteração.
- Cloudflare remoto, D1 remoto, secrets e MikroTik: nenhuma alteração nesta rodada.

## Evidências novas

### 1. Inventário local
Confirmada a existência dos relatórios mestres, runbook de bancada, manifestos isolados e arquivo de pendência do Severino.

### 2. Manifestos HML
Coordenador `previews-isolados/wrangler.hml.toml`:
- Worker: `flashwifi-api-homologacao`.
- Entry point: `worker-hml.mjs`.
- D1 `DB`: `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`.
- Service bindings: `EVENTS_ADMIN`, `EVENTS_EDGE`, `EVENTS_GUEST` apontam para `flashwifi-eventos-hml-1214` e seus entrypoints privados.
- Cron: a cada minuto.
- Variáveis: `FLASH_MODE_CONTROL=exclusive`, `PAYMENT_PROVIDER=disabled`, `FLASH_GUEST_VERIFY_RECOVERY=v1`.
- Preview Base local declara D1 HML e os três services explicitamente.

Eventos `previews-isolados/wrangler.eventos.toml`:
- Worker: `flashwifi-eventos-hml-1214`.
- Entry point: `event-preview/nuvem/worker-web.mjs`.
- D1 `EVENT_DB`: `4eb5d268-6309-44c4-ab25-0fa270b08623`.
- `FLASH_MODE_CONTROL=exclusive`, `EVENT_SHARED_EDGE=true`, `EVENT_SINGLE_ENABLE=true`.
- Atenção: `EVENT_SINGLE_ENABLE_ZAPZAP=true` no ambiente persistente e `false` no bloco Preview.
- O bloco Preview declara D1 HML explicitamente, sem secrets de produção.

Production manifest continua separado e aponta para o D1 de produção `bd059dc4-7d8a-4a2a-b85c-e6a617c180a8`. Não foi alterado.

### 3. Achado de risco: EVENT_DEVICE_ID
O histórico de 23/12 registra que `EVENT_DEVICE_ID` já existia como variável de ambiente no Worker de Eventos. Uma tentativa de cadastrá-lo como secret retornou:
`Binding name 'EVENT_DEVICE_ID' already in use`.
Depois, o histórico registra uma atualização de secret `EVENT_DEVICE_ID` no Worker de Eventos e a listagem posterior mostra esse nome como `secret_text`.

O manifesto HML atual também declara `EVENT_DEVICE_ID` na lista `[secrets].required`, embora o código espere um identificador de dispositivo, e o inventário anterior mostrava valores simulados em variáveis. **Não presumir que o valor atualmente publicado é o ID correto da RB750r2.** Verificar o tipo e o valor efetivo sem expor segredo, e reconciliar com a identidade física autorizada. Não sobrescrever ou remover esse binding nesta etapa.

### 4. Achado de risco: ZapZap
O manifesto de Eventos habilita `EVENT_SINGLE_ENABLE_ZAPZAP=true` no ambiente persistente. Os secrets ZapZap existem nominalmente, mas presença não comprova validade, instância correta, consentimento ou envio seguro. A flag Preview está desligada. Não realizar teste que possa enviar WhatsApp real sem autorização separada, destinatário sintético consentido e confirmação do ambiente.

### 5. Rotas públicas
O código local de Eventos confirma que o handler público raiz retorna `404 private_only` quando `FLASH_MODE_CONTROL=exclusive` ou `EVENT_SHARED_EDGE=true`. Portanto, um 404 na raiz do Worker Eventos é comportamento esperado do modo privado, não prova de falha de publicação.

Rotas administrativas do coordenador exigem autenticação Basic. Os GETs anônimos anteriores retornaram `401 admin_unauthorized` e desafio Basic. Isso comprova proteção, não disponibilidade autenticada.

### 6. Testes locais
Executado `npm.cmd test` no workspace local.
- Node.js: 229 aprovados, 0 falhas.
- Agente Python: 2 aprovados.
- Perfis HML e isolamento: 2 + 9 aprovados.
- Total: **242 verificações aprovadas, 0 falhas**.
- Exit code: **0**.
- Duração reportada: 8,47 s.
- Um ResourceWarning de HTTPError simulado já conhecido apareceu no teste do agente; não causou falha.

Estes testes validam o código e simuladores locais. Não comprovam versão, bindings, D1, ZapZap ou concessão física atualmente publicados.

## Pendências reais para a próxima etapa

1. Usar a sessão Cloudflare já autenticada para inspecionar, somente leitura, os deployments e configurações dos três Workers.
2. Confirmar a versão ativa atual de `flashwifi-api-homologacao` e `flashwifi-eventos-hml-1214`, além dos bindings reais de cada uma.
3. Conferir Preview Base dos três Workers. Há histórico de D1 produtivo no Preview Base do coordenador e de ausência de D1 no Preview Base de Eventos. Os manifestos locais corrigidos não provam que o painel foi corrigido.
4. Conferir `EVENT_DEVICE_ID`: tipo efetivo, presença e correspondência com a identidade da RB750r2. Não imprimir o valor secreto no relatório.
5. Confirmar que o fluxo ZapZap real permanece bloqueado/desligado até autorização específica. Não enviar mensagem.
6. Somente depois, consultar o D1 HML de Eventos com SELECT read-only para o registro `d502b3eb-78a6-4298-acb3-90e470fcc99d`, sem revelar PII.
7. Validar o estado físico da RB750r2 e o executor somente após prova de isolamento e autorização de janela de bancada.

## Critério de aceite da homologação
- Configuração publicada e manifesto conciliados.
- Preview Base sem referência a Production.
- D1 e service bindings corretos e HML-only.
- Evento remoto identificado e estado conhecido sem alteração.
- ZapZap externo sob controle explícito.
- Executor único e identidade física confirmados.
- Concessão e revogação comprovadas na RB750r2.
- Evidências remotas e físicas registradas separadamente das simulações locais.

## Decisão
**Não fazer novo deploy, migração, rotação de secret, mudança de binding, escrita D1 ou alteração MikroTik até concluir a leitura da configuração publicada.** A suíte local está verde; o gargalo agora é conciliar estado remoto e identidade física, não criar mais código.

## Complemento — consulta remota de 23/12/2026

### Estado de versões via cadastro Severino
Consulta somente leitura concluída:
- Worker HML cadastrado `flashwifi-api-homologacao`: versão `00b1c2a8-8114-4c5f-9c1f-9fd7371f61ac`, 100%.
- Worker Production cadastrado `flashwifi-api`: versão `991d0e44-f501-4a81-a380-a65dcddf575c`, 100%.
- A consulta do Severino expõe somente a versão ativa e percentual; não expõe configuração, service bindings, D1 ou versão do Worker Eventos.

### Tentativa de consulta Wrangler
Executado `npx wrangler deployments list --name flashwifi-api-homologacao` localmente com Wrangler 4.177.0. A CLI recusou por ausência de `CLOUDFLARE_API_TOKEN` em ambiente não interativo. Nenhum token foi criado, solicitado ou armazenado. Nenhuma operação remota foi feita por CLI.

### Limite da inspeção do navegador
A aba Cloudflare está autenticada e aberta na página inicial. A interface de leitura disponível nesta sessão permite extrair o conteúdo da aba, mas não disponibiliza navegação/interação para abrir os detalhes dos Workers. Portanto, ainda não foi possível inspecionar os bindings e o Preview Base pelo painel nesta rodada.

### Conclusão
A versão HML coordenadora e a versão Production permanecem em 100%, mas isso não confirma configuração ou isolamento de bindings. A divergência de EVENT_DEVICE_ID, ZapZap e Preview Base continua pendente de leitura detalhada. Sessão Severino desta missão encerrada com sucesso. Nenhuma alteração remota, publicação, migração ou mudança de Production.

## Complemento — inspeção visual Cloudflare Preview Base (23/12/2026)

Capturas fornecidas pelo usuário e inspecionadas:

### Worker `flashwifi-eventos-hml-1214`
- Production / Bindings: `EVENT_DB` aponta para `flashwifi-eventos-hml-1214`.
- UUID aberto no painel: `4eb5d268-6309-44c4-ab25-0fa270b08623`, correspondente ao D1 HML esperado.
- Preview Base / Runtime variables and secrets: vazio.
- Preview Base / Bindings: painel mostra `No connected bindings`.

Interpretação: Preview Base de Eventos está isolado e sem recursos conectados. Preservar assim por enquanto. Não adicionar D1 nem secrets sem caso de uso de Preview explicitamente aprovado.

### Worker `flashwifi-api-homologacao`
- Production / Bindings: D1 `DB` aponta para `flashwifi-db-preview`, UUID confirmado `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`.
- Production / Service Bindings: `EVENTS_ADMIN`, `EVENTS_EDGE`, `EVENTS_GUEST` apontam para `flashwifi-eventos-hml-1214`, com entrypoints EventAdministration, EventEdge e EventGuest.
- Preview Base / Bindings observado nas capturas: D1 `DB` aponta para o mesmo D1 HML e `EVENTS_ADMIN` aponta para o Worker Eventos HML. Captura parcial não mostrou EVENTS_EDGE nem EVENTS_GUEST.
- O manifesto local declara os três Service Bindings no bloco de Preview, portanto existe divergência entre manifesto e painel, a confirmar com captura completa antes de qualquer correção.

### Decisão operacional
- Manter Preview Base do Worker Eventos sem bindings e secrets.
- Não adicionar bindings ausentes no Preview Base do Coordenador até decidir se esse ambiente será usado; a configuração vazia pode ser uma barreira de isolamento deliberada.
- O ambiente Production dos Workers com nomes HML é o ambiente de homologação operacional dedicado, não o Worker público principal `flashwifi-api`.
- Nenhuma alteração foi feita no painel durante esta inspeção.

### Coordenador HML — Runtime variables and secrets / Preview Base
- Captura de 23/12/2026 mostra `Previews Base` selecionado em Runtime variables and secrets.
- A lista está vazia: nenhum runtime variable ou secret configurado especificamente para Preview Base.
- Atenção: na mesma captura, a seção Bindings está com `Production` selecionado. Portanto, a captura não acrescenta evidência sobre os bindings do Preview Base; a evidência anterior permanece: D1 HML + EVENTS_ADMIN visíveis, EVENTS_EDGE e EVENTS_GUEST ainda não comprovados nessa modalidade.
- Decisão: manter Preview Base sem variáveis/secrets até haver necessidade de teste isolado e credenciais próprias.

### Coordenador HML — Bindings / Preview Base (captura completa 23/12/2026)
- D1 `DB` aponta para `flashwifi-db-preview`; UUID já confirmado como `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b` (D1 HML).
- Service Binding `EVENTS_ADMIN` aponta para `flashwifi-eventos-hml-1214`, entrypoint `EventAdministration`.
- `EVENTS_EDGE` ausente no Preview Base.
- `EVENTS_GUEST` ausente no Preview Base.
- Runtime variables/secrets do Preview Base permanecem vazios.
- Comparação: Production do Worker Coordenador HML tem DB + os três service bindings; Preview Base tem DB + somente EVENTS_ADMIN.
- Decisão técnica provisória: não adicionar os dois bindings faltantes até confirmar se Preview Base será usado para execução integrada. A ausência pode ser isolamento intencional. Se Preview Base for usado para os fluxos Edge/Guest, os bindings terão de ser adicionados apontando exclusivamente para o Worker Eventos HML, nunca Production principal.

### Worker principal `flashwifi-api` — Production / Bindings (captura 23/12/2026)
- Binding mTLS `BB_MTLS` aponta para `flashwifi-bb-2026`.
- Binding D1 `DB` aponta para `flashwifi-db`.
- Não aparecem bindings de serviço para os Workers HML na captura.
- Evidência visual indica separação nominal entre D1 principal `flashwifi-db` e D1 HML `flashwifi-db-preview`; UUID do banco principal ainda precisa ser confirmado para fechar a separação.
- Nenhuma alteração realizada.

### Worker principal `flashwifi-api` — UUID Production e Preview Base (capturas 23/12/2026)
- D1 principal `flashwifi-db`: UUID confirmado no painel `bd059dc4-7d8a-4a2a-b85c-e6a617c180a8`.
- Comparação com HML: coordenador `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`; Eventos `4eb5d268-6309-44c4-ab25-0fa270b08623`. Os três UUIDs são distintos.
- Worker principal `flashwifi-api` / Preview Base / Bindings: painel mostra `No connected bindings`.
- A captura parcial de Runtime variables/secrets mostra `MP_ACCESS_TOKEN` (valor criptografado) e `PAYMENT_PROVIDER=bb`; não é possível determinar pela captura se a lista está com Production ou Preview Base selecionado. Não inferir que esses itens estejam no Preview.
- Resultado: separação dos D1s comprovada por UUID; Preview Base do Worker principal sem bindings conectados. Nenhuma alteração feita.

## Complemento — revisão estática do código ativo e manifestos (23/12/2026)

### Identidade do dispositivo
- `event-preview/nuvem/fluxo-unico.mjs` valida `EVENT_DEVICE_ID` com padrão `rb750r2-[A-Za-z0-9]{6,32}` quando `FLASH_DEVICE_ID_SOURCE=routerboard`.
- O identificador apresentado anteriormente para a bancada foi `rb750r2-67D207CBAD75`, compatível com o padrão e com o serial informado para a RB750r2.
- `event-preview/nuvem/worker.mjs` e `shared-edge.mjs` usam `EVENT_DEVICE_ID` para particionar as operações D1 por dispositivo.
- A listagem do Worker Eventos HML mostrou `EVENT_DEVICE_ID` como secret_text após a atualização no painel. A lista do Coordenador HML também mostrou secret `EVENT_DEVICE_ID`. A presença do nome não permite ler/confirmar o valor armazenado.
- Portanto: formato e valor informado são compatíveis; igualdade do valor efetivo entre Workers ainda não comprovada sem rotação controlada ou teste autenticado sem revelar segredo.

### Fluxo ZapZap e risco de envio externo
- Código `zapzap-nuvem.mjs` consulta a instância e exige correspondência de ID, nome e estado CONNECTED antes de tentar enviar.
- Se as verificações passarem, o código envia uma mensagem real via endpoint ZapZap. Logo, `EVENT_SINGLE_ENABLE_ZAPZAP=true` no Worker Eventos HML Production não é uma flag inofensiva.
- Não fazer teste de envio com convidado real. Para homologação, usar número de teste controlado e autorização explícita, ou manter o caminho ZapZap desabilitado.
- O código do Preview Base de Eventos permanece sem variáveis, secrets e bindings, reduzindo risco de envio nesse ambiente.

### Manifesto versus painel
- Manifesto `wrangler.eventos.toml` marca `EVENT_SINGLE_ENABLE_ZAPZAP=true` na configuração HML persistente e `false` no bloco Preview.
- O painel confirmou Preview Base de Eventos sem variáveis, secrets ou bindings. O estado persistente HML tem secrets ZapZap cadastrados.
- Manifesto `wrangler.hml.toml` exige `EVENT_DEVICE_ID` como secret; a configuração Production do Coordenador HML já mostrou esse secret na listagem.
- Não executar deploy para reconciliar configurações: a reconciliação pode alterar flags e ativar/desativar fluxos externos.

### Estado após revisão
- Nenhuma alteração de código, deploy, D1, secret, binding ou MikroTik realizada.
- Próxima decisão operacional necessária: confirmar se o primeiro teste de integração deve ser sem WhatsApp (recomendado) ou se será autorizado teste ZapZap com número controlado.

## Complemento — autorização e pré-homologação sem ZapZap (23/12/2026)

### Autorização recebida
O usuário autorizou iniciar a primeira rodada de testes com ZapZap desabilitado. O escopo é HML, sem mensagens externas e sem tocar no Worker comercial `flashwifi-api`.

### Suíte local executada
Comando: `npm.cmd test` em `C:\Users\Alecrim\Claude\Flashwifi`.
Resultado:
- Node: 229 aprovados, 0 falhas.
- Agente: 2 aprovados.
- Perfis HML e isolamento: 2 + 9 aprovados.
- Total: **242 verificações aprovadas, 0 falhas**, exit code 0.
- Os testes ZapZap são simulados/mocados. Não enviaram WhatsApp real.
- Saída incluiu logs esperados de instância/transportes simulados e um ResourceWarning conhecido do teste Python; não houve falha.

### Bloqueio funcional identificado antes de mexer na configuração
Em `event-preview/nuvem/convidados.mjs`, o fluxo single:
- calcula `send` como `EVENT_SINGLE_ENABLE_ZAPZAP==='true' && zapConfigured(env)`, salvo modo de simulação não aplicável à RB física;
- quando `send=false`, retorna `bound_no_send` antes de aceitar cadastro/OTP;
- a criação e verificação do código de seis dígitos não prossegue, logo não há sessão que possa gerar concessão física.
Portanto, desligar ZapZap na configuração HML é seguro contra envio externo, mas **impede testar a concessão real pelo fluxo de convidado atual**. Não devemos fingir que o teste de grant foi possível.

### Próxima sequência recomendada
1. Desligar ZapZap somente no Worker Eventos HML persistente, mantendo Preview Base isolado e Production comercial intocado.
2. Fazer teste sem convidado: readiness autenticado, polling/claim sem job e comunicação edge↔RB, sem concessão.
3. Para validar concessão física sem WhatsApp, criar/usar um mecanismo de OTP de bancada, restrito ao evento de teste, a um número sintético controlado e com flag própria fail-closed. Não usar bypass genérico, não expor código em logs e não permitir em produção.
4. Testar grant e revoke na RB750r2 após revisão do mecanismo de teste e snapshot de estado.
5. Remover/desabilitar mecanismo de teste e registrar evidência final.

### Estado desta rodada
- Nenhuma configuração remota foi alterada.
- Nenhum deploy foi feito.
- Nenhuma mensagem ZapZap foi enviada.
- Nenhum comando foi enviado à RB750r2.
- Suíte local aprovada; homologação remota/física ainda não iniciada.
