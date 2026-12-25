# Auditoria do executor FlashWiFi Eventos HML
**Data:** 24/12/2026  
**Host:** Arte  
**Projeto:** `C:\Users\Alecrim\Claude\Flashwifi`  
**Escopo:** auditoria local, sem alteração de implementação ou operação externa.

## 1. Resumo executivo

A auditoria local confirmou que o lote dedicado atual de Eventos HML foi gerado pelo builder `routeros/eventos-hml.mjs`, que os sete artefatos (três fontes, três arquivos inertes de parser e manifesto SHA-256) correspondem byte a byte ao resultado atual do builder e que os testes locais específicos executados passaram.

O candidato novo corrige duas falhas identificadas na versão anterior:
- O filtro de autorização do host usa `expectedHostAuthorization`, evitando colisão com o nome da propriedade `authorized` no `where` do RouterOS.
- O rollback desabilita primeiro o executor, aguarda seus jobs, processa cada conta com tratamento de erro e **mantém a guarda agendada** se houver falha, conta habilitada ou sessão ativa. Só desabilita a guarda após confirmar o corte local.

**Parecer:** avanço técnico relevante, mas o lote continua **NÃO HOMOLOGADO para importação ou ativação**. Os testes atuais são unitários/textuais e a validação sintática real do RouterOS 7.21.4, a instalação controlada e o ensaio de rollback ainda não foram executados.

## 2. Arquivos e evidências inspecionados

- `routeros/eventos-hml.mjs`: builder do executor, guarda, rollback e arquivos de parser.
- `routeros/eventos-hml.test.mjs`: três testes de contrato, escopo, integridade e equilíbrio sintático textual.
- `routeros/event-journal-model.mjs` e `routeros/event-journal-model.test.mjs`: modelo de persistência, reboot, concessão e revogação.
- `event-preview/nuvem/fila.mjs`, `event-preview/nuvem/fila.test.mjs` e `event-preview/nuvem/convidados.sql`: manutenção de fila, expiração e restrição de sobreposição.
- `worker.js`: despacho de endpoints de Eventos dedicados e autenticação/isolamento.
- `PLANO_EXECUTOR_EVENTOS_HML.md`, `PLANO_CONTINUIDADE_MODO_EVENTOS_CAPTIVE_EXECUTOR_HML.md`.
- `RELATORIO_AUDITORIA_ETAPA2_EXECUTOR_HML.md`: parecer anterior sobre o lote antigo.
- `CHECKPOINT_MESTRE_FLASHWIFI_EVENTOS_2026-12-24.md`.
- Lote atual: `.safety/codex-retomada-20261224-executor/`.

Não foram abertos arquivos de ambiente, credenciais ou valores de secrets.

## 3. Integridade do lote atual

Os sete artefatos da pasta `.safety/codex-retomada-20261224-executor/` foram comparados com a saída em memória do builder. Resultado: **todos IGUAIS**.

| Artefato | SHA-256 |
|---|---|
| fw80-eventos-hml.source.rsc | `a220aef9472be5c1fbe814b4bcfbbaadf6dd5ebdc37e392feaa9ffc1ade4517f` |
| fw80-eventos-hml.dry-run.rsc | `8a0dd1f5259f4d41de2754f1a501a24fc664b5b8bc856e8ba98a3092b98cae29` |
| fw80-eventos-hml-guard.source.rsc | `305564e78955704f7f3442a65ce3fdedcf5c8a6ea96ee72a12be3d8b976b69b2` |
| fw80-eventos-hml-guard.dry-run.rsc | `0faf4f3644248b841ab1560a808a3be14e749cb03df3329136247c851c403f7b` |
| fw80-eventos-hml-rollback.source.rsc | `c25f8af378850ebac30510cfd13689f00b7d63d390c045003cd84a38e1c246ab` |
| fw80-eventos-hml-rollback.dry-run.rsc | `031770133b3a46e8c86857388e891b8aa24de0012645200373f6f2c3674acc89` |

Atenção: existe outro lote antigo em `.safety/executor-eventos-hml/`. **Não misturar os lotes.** Os hashes e o rollback antigo são diferentes. Para uma futura homologação, usar exclusivamente o lote atual depois de nova revisão e autorização.

## 4. Achados técnicos

### Corrigidos no candidato atual, ainda sem prova no RouterOS
1. **Filtro de autorização:** o builder troca a variável local para `expectedHostAuthorization`; o RSC atual compara `authorized=$expectedHostAuthorization`. O lote antigo ainda contém `authorized=$authorized`.
2. **Rollback resiliente:** o candidato novo desabilita o executor e aguarda jobs; tenta desabilitar conta e remover sessão por convidado, captura falhas e verifica contas habilitadas/sessões remanescentes. Se houver falha, retorna erro e preserva a agenda da guarda. A guarda só é desabilitada após confirmação do corte.
3. **Isolamento:** executor, guarda e rollback verificam modelo RB750r2, VLAN 80, endereço da bancada, Hotspot e DHCP esperados; nomes de contas, comentários e listas são prefixados para Eventos HML. O executor usa os cinco endpoints exclusivos de Eventos e separa as credenciais de fila e recuperação por cabeçalhos distintos.
4. **Credenciais:** os arquivos de origem mantêm marcadores, não valores reais. Não houve geração, leitura, gravação ou provisionamento de tokens nesta auditoria.

### Riscos e pendências
- **Bloqueante:** não há evidência de parser real RouterOS 7.21.4. O arquivo `*.dry-run.rsc` é um invólucro inerte para parser, mas não foi importado na RB.
- **Bloqueante:** o rollback novo não tem ensaio de falha de escrita, permissão negada, flash insuficiente ou falha parcial no equipamento real. O teste textual confirma a ordem e a presença dos tratamentos, não o comportamento do RouterOS.
- **Alto:** permissões de scripts, acesso `sensitive`, propriedade comum entre executor/guarda, `/ip/hotspot/active/login`, política do perfil e cadência dos schedulers precisam ser validados na RB real.
- **Médio:** CPU, RAM, flash, duração dos ciclos, sobreposição de jobs, latência TLS e capacidade do diário/quarentena não foram medidos com carga real.
- **Operacional:** manter a WAN final bloqueada. Não criar schedulers ativos. Não importar o executor/guarda antes de aprovação independente do parser e do rollback.

## 5. Testes executados nesta auditoria

| Teste | Resultado | Limite |
|---|---:|---|
| `node --test routeros/eventos-hml.test.mjs routeros/event-journal-model.test.mjs` | 18 aprovados, 0 falhas | Testes locais, não parser RouterOS |
| Comparação dos sete artefatos gerados pelo builder com os arquivos em disco | 7/7 iguais | Confirma reprodutibilidade e integridade, não sintaxe RouterOS |
| Logs anteriores do lote | 269 Node + 2 agente + 2 perfis + 9 isolamento | Evidência histórica registrada em `.safety/codex-retomada-20261224-final-tests.log`, não reexecução integral nesta auditoria |
| Parser real RouterOS 7.21.4 | NÃO EXECUTADO | Pendente |
| Instalação sem scheduler e rollback físico | NÃO EXECUTADOS | Pendente |
| Teste Android/iPhone e WAN | NÃO EXECUTADOS | Pendente |

## 6. Recuperação da sessão histórica

O mecanismo oficial identificado no checkpoint é `POST /device/queue?source=event&maintenance=1`, autenticado por `FLASH_EVENT_QUEUE_TOKEN`. A rotina `expireJobs` fecha sessões `pending` vencidas como `closed`, preservando o registro histórico. A mesma chamada pode também reclamar uma revogação pendente; portanto, não deve ser repetida às cegas.

Antes da chamada, confirmar identidade do Router ID HML, modalidade, binding, estado da sessão alvo e fila. Depois, consultar o ID específico e verificar `closed` e histórico preservado. Não fazer UPDATE ou DELETE direto no D1.

A última decisão registrada permanece: provisionar credenciais distintas nos pontos oficiais, validar o executor e rollback antes de qualquer instalação, e só então executar uma manutenção autenticada única. O token de fila continua pendente conforme o checkpoint mestre.

## 7. Próxima sequência recomendada

1. Revisão independente final do RSC atual e do rollback, com foco em falhas parciais e permissões.
2. Em janela explicitamente autorizada, transferir somente os três arquivos inertes de parser para a RB750r2 dedicada e executar `/import ... verbose=yes dry-run` nos três, confirmando previamente que RouterOS 7.21.4 suporta a opção.
3. Conferir inventário antes/depois e comprovar que não houve alteração em scripts, schedulers, contas, firewall, VLAN, WAN ou sessões.
4. Somente após parser aprovado e aprovação técnica, planejar instalação dos scripts com schedulers desabilitados e ensaio de rollback.
5. Provisionar as credenciais de Eventos HML por interfaces oficiais, sem expor valores em terminal, logs ou relatório; confirmar apenas presença, separação e correspondência.
6. Executar uma única manutenção da fila e confirmar a sessão histórica como `closed`.
7. Criar nova cortesia com janela vigente e executar homologação física Android/iPhone com WAN ainda bloqueada; a liberação WAN exige autorização separada.

## 8. Integridade operacional e limites

- Nenhum arquivo de implementação, teste, configuração, manifesto ou backup foi alterado.
- Nenhum comando Git de escrita foi executado; o repositório pai contém alterações preexistentes de vários projetos e deve permanecer intocado.
- Nenhuma chamada Cloudflare, D1, R2, MikroTik ou WAN foi executada.
- Nenhum secret/token foi lido, criado, alterado ou instalado.
- Nenhum script RouterOS foi importado; nenhum scheduler foi criado ou ativado.
- A única gravação persistente desta entrega é este relatório. Os arquivos temporários de instrução criados durante a auditoria foram removidos ao final.

**Parecer final:** o candidato atual está melhor estruturado e passou na verificação local específica, mas ainda não está homologado no equipamento. O próximo passo técnico é a validação parser-only na RB750r2, em janela autorizada, sem instalação e sem ativação.


## 9. Tentativa de validação parser-only autorizada em 24/12/2026

A autorização foi recebida, mas a invocação no RouterOS **não foi realizada**.

Verificações preliminares no computador Arte:
- Interface de gestão local: `10.88.10.199`.
- Gateway `10.88.10.1`: portas TCP 22, 80 e 443 responderam; portas 8728/8729 não responderam.
- Isso demonstra conectividade TCP, mas **não comprova** que o gateway seja a RB750r2 alvo nem fornece autenticação RouterOS.
- Os três arquivos locais de parser foram conferidos novamente:
  - `fw80-eventos-hml.dry-run.rsc`: 30.458 bytes, SHA-256 `8a0dd1f5259f4d41de2754f1a501a24fc664b5b8bc856e8ba98a3092b98cae29`.
  - `fw80-eventos-hml-guard.dry-run.rsc`: 4.685 bytes, SHA-256 `0faf4f3644248b841ab1560a808a3be14e749cb03df3329136247c851c403f7b`.
  - `fw80-eventos-hml-rollback.dry-run.rsc`: 3.623 bytes, SHA-256 `031770133b3a46e8c86857388e891b8aa24de0012645200373f6f2c3674acc89`.

**Bloqueio operacional:** a reserva da obra FlashWiFi permanece ocupada pela sessão existente `Retomada provisionamento Eventos HML 24-12-2026`. A abertura de uma nova sessão foi recusada com `OBRA_RESERVADA`. O mecanismo de sessão não revela o token da sessão existente, e não foi tentada liberação forçada nem reutilização de credencial de outra sessão.

**Resultado:** nenhum arquivo foi transferido ao MikroTik; nenhum comando `/import` foi enviado; nenhum script, scheduler, firewall, VLAN, WAN, sessão de cliente ou configuração foi alterado. A autorização do usuário permanece válida, mas a execução depende da liberação regular da reserva e da confirmação autenticada da identidade RB750r2/RouterOS 7.21.4.

**Próxima ação:** liberar a sessão FlashWiFi anterior pelo fluxo oficial da própria conversa/instância que a abriu. Depois, abrir uma nova sessão desta conversa, confirmar identidade e firmware por leitura, conferir a ajuda de `/import` para `dry-run`, transferir apenas os três arquivos sanitizados com os hashes acima e executar um arquivo por vez. Se qualquer pré-condição falhar, parar sem importar.


## 10. Rechecagem da reserva após solicitação de continuidade

Nova consulta ao Severino confirmou que a reserva continua ativa e sem operações coordenadas em andamento:
- Sessão: `620aae82-f8bf-461a-b841-6632c0538fd9`.
- Instância: `9aed0773-4f55-4274-ae89-8fe30b8c1f19`.
- PID associado: `15556`.
- Processo Windows confirmado ativo e respondendo: `node.exe`, iniciado em 24/12/2026 às 09:29:24, executando `malhariaos-leitura.mjs --severino-work`.
- Processo Codex associado: PID `15648`, `codex app-server`.
- A API informa `expirada=false` e `operacoes=[]`.

A reserva, portanto, não pode ser classificada como um simples processo morto. O PID é o serviço gerenciado do Severino, não um processo isolado da sessão que possa ser encerrado sem impacto. A ferramenta de sessão disponível não oferece recuperação administrativa nem encerramento por ID; o encerramento normal exige o token original, que não está disponível nesta conversa.

**Decisão de segurança:** não matar o processo do Severino, não extrair token de memória/ambiente e não contornar a reserva por outro canal. A validação no RouterOS permanece suspensa. Nenhum comando foi enviado ao MikroTik.


## 11. Correção do diagnóstico e validação do mecanismo oficial de expiração

A revisão do núcleo `C:\downl\MalhariaOS-MCP\leitura\severino-sessoes-core.mjs`, do manual e do teste `multiseverino\sessoes.test.mjs` mostrou que **não é necessário implementar uma nova recuperação administrativa no Severino** para este caso.

O fluxo suportado já existe:
- `abrir()` aceita substituir o registro da sessão anterior quando `expiraEm <= agora`.
- A abertura adquire a trava de admissão e falha com `OPERACAO_EM_ANDAMENTO` se houver lock ativo, mesmo que a sessão tenha expirado.
- A abertura registra uma nova sessão e token, sem exigir o token da sessão antiga.
- Não há remoção manual de locks nem recuperação por PID/UUID.

O teste automatizado existente foi executado agora no host Arte:
`node --test .\multiseverino\sessoes.test.mjs`
Resultado: **10 aprovados, 0 falhas, 0 ignorados**, incluindo o teste “expiração nunca rouba operação ativa, mas sessão ociosa expirada pode ser substituída”.

Último status observado para a reserva FlashWiFi:
- UUID: `620aae82-f8bf-461a-b841-6632c0538fd9`.
- Instância: `9aed0773-4f55-4274-ae89-8fe30b8c1f19`.
- PID: `15556`.
- `operacoes: []`.
- `expirada=false`.
- `expiraEm=1798132568841`, equivalente a **24/12/2026 14:16:08.841 (UTC−03)**.
- Hora local consultada: **14:04:20 (UTC−03)**.

**Próximo passo suportado:** após 14:16:08.841 (UTC−03), consultar novamente `severino_sessao_status(obra=flashwifi)`. Se a mesma sessão estiver expirada e `operacoes=[]`, solicitar uma nova sessão própria com `severino_sessao_abrir`. Se o prazo tiver sido renovado, houver operação/lock ou a abertura for recusada, interromper e não tentar remoção manual.

Esta descoberta corrige a recomendação anterior de implementar uma ferramenta administrativa: não modificar o código do Severino. A autorização do usuário para parser-only continua válida; a validação no RouterOS aguarda a nova reserva própria.

Nenhum código, configuração, estado de sessão, lock, processo ou equipamento foi alterado por esta auditoria. O teste criou e removeu apenas seus diretórios temporários isolados.


## 12. Retomada após expiração da reserva — sessão própria aberta

Em 24/12/2026, o status do Severino confirmou a sessão antiga como `expirada=true`, com `operacoes=[]`. A nova sessão própria foi aberta pelo fluxo normal:
- Nova sessão: `b9a231ba-ebdd-40ee-ae67-82ad5ef8c540`.
- Instância: `9aed0773-4f55-4274-ae89-8fe30b8c1f19`.
- Rótulo: `Parser-only RouterOS Eventos HML 24-12-2026`.
- Último status: ativa, `expirada=false`, zero operações pendentes.
- Coordenador HML consultado novamente: `flashwifi-api-homologacao`, versão `7a9b0d99-a410-49b0-a679-072716bada6f`, 100%.

### Conectividade e preparo local
- `node TESTAR_ROUTEROS_BANCADA.mjs --tls` confirmou a cadeia/fingerprint TLS configurados e recebeu HTTP 401 sem autenticação, resposta esperada.
- `10.88.10.1:443` está acessível.
- Ponte local em `10.88.10.199:443`, PID 24036, identificada ativa.
- Foram criadas cópias locais dos três arquivos inertes em `routeros/parser-only-20261224/`; hashes e tamanhos foram recalculados e conferidos.
- Criado `COMANDOS_PARSER_ONLY_EVENTOS_HML_20261224.md` com roteiro de inventário, upload, confirmação de `dry-run`, três comandos e critérios de aceite.
- Criado `routeros/parser-only-20261224/INVENTARIO_PRE_PARSER_ROUTEROS.ps1`, que pede credencial somente leitura de forma oculta e executa coletores GET com TLS pinning. Nenhum valor de credencial é gravado no script ou relatório.

### Limite desta sessão
As variáveis de autenticação RouterOS não estão presentes no processo atual do Desktop Commander. A janela auxiliar não permaneceu acessível para digitação segura; foi encerrada sem executar inventário. O inventário autenticado, a transferência dos arquivos e os três imports ainda não foram executados. Nenhum comando de configuração foi enviado ao MikroTik.

**Próximo passo operacional:** Alber executa o script auxiliar no PowerShell interativo do Arte, digita a conta somente leitura diretamente no prompt local (não no chat) e, após a saída sanitizada ser gerada, a fiscalização lê o relatório. Depois, a transferência dos três arquivos poderá ser feita pelo Files do WinBox/WebFig e os três comandos dry-run executados individualmente. A autorização parser-only permanece válida.

**Estado:** reserva recuperada; TLS e arquivos locais verificados; parser real ainda pendente.
