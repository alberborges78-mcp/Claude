# FlashWiFi | Checkpoint de implementação

**Data:** 21/12/2026  
**Computador:** Arte  
**Diretório:** `C:\Users\Alecrim\Claude\Flashwifi`

## 1. Proteção e escopo

- Criado backup seletivo antes das alterações: `.safety/pre-implementacao-20261221-110426.zip` (53.948 bytes).
- O backup contém fontes selecionados do Worker, testes, agente, configuração Wrangler e partes do portal/eventos. Não inclui `.env`, DPAPI, certificados, credenciais ou dependências.
- A raiz Git continua sendo `C:\Users\Alecrim\Claude`, compartilhada com outros projetos e com alterações pendentes. Nenhum reset, clean, checkout, commit ou deploy foi executado.
- O acesso ao Desktop Commander permanece limitado à pasta FlashWiFi.

## 2. Correção de arquitetura baseada em evidência

A hipótese anterior de que o provisionamento pago ainda dependia do agente Python no Windows estava incorreta.

Consulta somente de leitura ao RB750r2 confirmou:
- RouterOS 7.21.4 long-term, hEX lite / RB750r2.
- Hotspot comercial `hotspot-flash`, perfil `perfil-flash`.
- `flashwifi-edge` habilitado a cada 5 segundos.
- `flashwifi-manual` habilitado a cada 10 segundos.
- `flashwifi-telemetry` habilitado a cada 30 segundos.
- `flashwifi-eventos` e `fw-hml-native-observe` estavam desabilitados.
- Perfil comercial inclui login MAC e trial de 2 minutos com reinício em 10 minutos.

Conclusão: o executor comercial já é nativo no MikroTik. Não será feita migração Python → RouterOS. A estratégia correta é auditar e fortalecer o executor existente, preservando seus contratos com o Worker.

As consultas foram GET. Nenhum script, scheduler, perfil, usuário, sessão, regra ou configuração foi alterado no roteador.

## 3. Implementações locais

- `package.json`: criado `npm test`, com alvos `test:node` e `test:agent`.
- `routeros/flashwifi-edge.template.rsc`: captura sanitizada do executor comercial.
- `routeros/flashwifi-manual.template.rsc`: captura sanitizada do executor de acessos manuais.
- `routeros/flashwifi-telemetry.template.rsc`: captura sanitizada do coletor.
- `routeros/flashwifi-edge.test.mjs`: sete verificações de invariantes e ausência de segredos nos templates.
- `routeros/README.md`: inventário, segurança e sequência de homologação.

Os três templates foram lidos do equipamento e tiveram o token Bearer substituído por placeholder. Os scripts edge e manual também tiveram a senha MAC substituída por placeholder. A captura não foi importada no roteador.

## 4. Testes

Execução final por `npm.cmd test`:

- Node.js: **93 aprovados, 0 falhas**.
- Python: **2 aprovados, 0 falhas**.
- Total: **95 testes aprovados**.

A suíte Python emite um HTTP 400 simulado e um ResourceWarning de limpeza de HTTPError durante o teste de falha; os dois testes terminam em OK. Isso não foi tratado como falha de produção.

Os testes do RouterOS são verificações textuais do template, não um parser RouterOS nem uma prova de execução física.

## 5. Risco de segurança prioritário

A inspeção encontrou credenciais operacionais embutidas em texto nos três scripts nativos ativos: token Bearer do Worker. Os scripts edge e manual também contêm a senha de autenticação MAC.

Não incluir os valores em documentação, commit ou mensagens. Recomenda-se rotação coordenada:
1. Preparar novo token no Worker.
2. Atualizar edge, manual e telemetria no MikroTik.
3. Confirmar autenticação e funcionamento das três rotas.
4. Revogar o token anterior.
5. Trocar a senha MAC no perfil Hotspot e nos dois scripts que a utilizam.
6. Homologar login, trial, compra, expiração e acesso manual.

A rotação não foi executada, pois pode interromper operação e exige janela autorizada. Não realizar atualização parcial.

## 6. Pendências técnicas da próxima etapa

1. Auditar o tratamento de ACK incerto e repetição da fila comercial.
2. Verificar criação parcial de usuário, conflito de identidade, cookie MAC e remoção após expiração.
3. Comparar os templates sanitizados com o estado ativo antes de qualquer alteração.
4. Criar simulações de fila, perda de resposta, repetição, vencimento e corte.
5. Corrigir primeiro o template local e testar; depois preparar atualização atômica com rollback.
6. Realizar homologação física com MAC de bancada e verificar preservação de sessões manuais e pagas.
7. Rotacionar as credenciais em janela autorizada.

## 7. Estado da obra

| Item | Estado |
|---|---|
| Desktop Commander | Conectado |
| Backup seletivo | Criado |
| Inventário RouterOS | Consultado somente leitura |
| Executor comercial nativo | Confirmado ativo |
| Templates sanitizados | Criados |
| Testes automatizados | 95 aprovados |
| Alterações no MikroTik | Nenhuma |
| Deploy Cloudflare/Vercel | Nenhum |
| Rotação de segredos | Pendente de autorização |
| Homologação física das correções | Pendente |

**Checkpoint:** base local de auditoria e testes criada. Próxima execução deve começar pela revisão de idempotência/ACK e segurança dos três scripts nativos, sem importar templates ou alterar produção antes da aprovação.

## 8. Preparação da rotação de credenciais (continuação)

- Sessão Severino aberta nesta conversa para a obra `flashwifi`.
- Worker de produção confirmado: `flashwifi-api`, versão ativa `08f3fc39-e56b-4904-9963-b5a918ef0354` a 100%.
- Inventário de secrets Cloudflare confirmou a existência de `FLASH_DEVICE_TOKEN`; nenhum valor foi exibido.
- `hotspot/login.html` apenas redireciona ao portal por MAC e não contém senha MAC embutida.
- `wrangler.production.toml` aponta para o Worker `flashwifi-api` e banco de produção esperado.
- Wrangler 4.176.1 autenticado na conta Cloudflare esperada.
- Preparada alteração local em `worker.js`: aceitar `FLASH_DEVICE_TOKEN` atual e, temporariamente, `FLASH_DEVICE_TOKEN_PREVIOUS`, sem aceitar credencial vazia ou duplicada.
- Adicionado teste de regressão: token atual e anterior autorizam durante a janela; token errado e ausente recebem 401.
- Execução final após alteração: Node.js **94 aprovados, 0 falhas**; Python **2 aprovados, 0 falhas**.
- `wrangler deploy --dry-run --config wrangler.production.toml` passou: bundle 155.91 KiB, gzip 42.41 KiB, D1 e assets reconhecidos.
- A validação pelo fluxo Severino retornou `VALIDACAO_WRANGLER_FALHOU`, embora o dry-run direto do Wrangler tenha passado. A causa precisa ser reconciliada antes de publicar pelo fluxo gerenciado.
- A publicação gerenciada exige um ID de autorização externa. Esse ID ainda não foi emitido/fornecido nesta etapa.
- **Nenhuma secret Cloudflare foi alterada; nenhum token novo foi gerado; nenhum script foi atualizado no MikroTik; nenhuma publicação foi feita.** A credencial antiga continua ativa e a operação permanece inalterada.

### Próxima ação obrigatória

Obter o ID de autorização externa para publicar o Worker de transição. Depois:
1. Definir `FLASH_DEVICE_TOKEN_PREVIOUS` com a credencial atual, preservando `FLASH_DEVICE_TOKEN`.
2. Publicar a versão que aceita ambas as credenciais.
3. Gerar nova credencial aleatória e definir `FLASH_DEVICE_TOKEN` na Cloudflare e no arquivo local protegido.
4. Atualizar edge, manual e telemetria no RouterOS com a nova credencial, sem tocar nos schedulers.
5. Validar ping, fila comercial, ACK, fila manual, ACK manual e telemetria.
6. Remover `FLASH_DEVICE_TOKEN_PREVIOUS` e confirmar rejeição do token antigo.
7. Rotacionar a senha MAC em mudança coordenada separada, após validar compatibilidade e política de senha dos usuários já provisionados.

## 9. Continuação da rotação: preservar identidade da telemetria

- A versão de transição do Worker foi publicada em produção pelo lançador local: `8f9eb625-1299-4f0d-8f8e-603173d64f24` a 100%; healthz e 47 testes do pacote de publicação passaram.
- A transição inclui suporte opcional a `FLASH_DEVICE_TOKEN_PREVIOUS`, mas esse secret ainda não foi cadastrado. Portanto, a credencial antiga continua sendo a única ativa no Worker.
- A auditoria detectou que `ingestTelemetry` derivava `client_key` diretamente de `FLASH_DEVICE_TOKEN`. Uma troca simples do token mudaria os identificadores HMAC históricos.
- Alteração local implementada em `worker.js`: telemetria agora prioriza `FLASH_TELEMETRY_HMAC_KEY` e mantém fallback temporário para `FLASH_DEVICE_TOKEN`.
- Teste de regressão adicionado em `worker.test.mjs`: envio de telemetria autenticado com token antigo e novo mantém o mesmo `client_key` quando a chave HMAC estável é configurada.
- `hotspot-agent.env.example` e `routeros/README.md` documentam a chave HMAC estável e a ordem segura da migração.
- Teste focal do Worker: **48 aprovados, 0 falhas**.
- Suíte completa `npm.cmd test`: **95 testes Node + 2 testes Python = 97 aprovados, 0 falhas**.
- Validação gerenciada Severino: `validado: true`, pacote de 21 arquivos, destino `flashwifi-api`, hash de origem `d5336dc8d512038991d2038bbb781851d4999009eda944a3cb0ae51c7315ad6d`.
- **A alteração HMAC ainda não foi publicada.** O Worker em produção permanece na versão `8f9eb625-1299-4f0d-8f8e-603173d64f24`, sem a nova separação da chave.
- Nenhum secret Cloudflare foi alterado. Nenhum script ou perfil do MikroTik foi modificado. Nenhuma senha MAC foi rotacionada.

### Próxima sequência obrigatória

1. Publicar a versão que usa `FLASH_TELEMETRY_HMAC_KEY`, após autorização externa de uso único.
2. Definir `FLASH_TELEMETRY_HMAC_KEY` com a chave HMAC atual (a mesma usada antes da rotação), sem exibir o valor.
3. Cadastrar o token antigo como `FLASH_DEVICE_TOKEN_PREVIOUS`.
4. Gerar e cadastrar o novo `FLASH_DEVICE_TOKEN`.
5. Atualizar os três scripts nativos do RouterOS e testar somente `/device/ping` antes de remover a chave anterior.
6. Remover o secret temporário e comprovar que a credencial antiga recebe 401.
7. Tratar a senha MAC em uma segunda alteração coordenada, após mapear usuários ativos, perfil e cookies; não trocar perfil global sem compatibilidade comprovada.
## 10. Endurecimento da validação dos templates RouterOS

- Criado `routeros/flashwifi-templates.test.mjs` com sete verificações novas:
  - endpoint Worker consistente nos três templates;
  - placeholder único de token e ausência de Bearer literal;
  - senha MAC somente nos executores comercial e manual;
  - contrato da fila comercial e ACK;
  - contrato independente da fila manual para concessão/revogação;
  - telemetria sem dependência das filas de venda;
  - templates sem comandos de instalação/alteração de schedulers.
- Incluído o novo arquivo no script `test:node` do `package.json`.
- Suíte completa executada após a inclusão:
  - Node.js: **102 aprovados, 0 falhas**.
  - Python: **2 aprovados, 0 falhas**.
  - Total: **104 aprovados, 0 falhas**.
- Os testes são estáticos/simulados sobre os templates sanitizados. Não representam parser RouterOS, execução física ou homologação de rede.
- O Worker HMAC foi publicado pelo lançador local na versão `10538ccd-ea58-4c41-b7f5-830673e6cb0b` a 100%, com 48 testes e health check aprovados (resultado informado pelo operador).
- Não foi possível concluir a verificação autenticada do token ativo do MikroTik: a chamada foi bloqueada pelo controle de segurança do Desktop Commander. Nenhuma tentativa alternativa foi feita para contornar esse bloqueio.
- A consulta anterior confirmou que os três scripts ativos estão habilitados e que a senha MAC configurada no perfil corresponde à configuração local. Os valores secretos não foram exibidos.
- O token definido no arquivo `.env` local não corresponde literalmente ao conteúdo dos três scripts ativos. Esse arquivo também configura o agente Python local e não deve ser usado como fonte de verdade para a credencial RouterOS sem uma reconciliação autorizada.
- **Nenhuma credencial foi rotacionada; nenhum script/scheduler/perfil foi alterado no MikroTik; nenhum secret foi modificado nesta etapa.**

### Estado e próxima ação

A validação de código local está mais forte e verde (104/104). A rotação operacional continua bloqueada até existir um caminho autorizado para reconciliar a credencial realmente ativa nos três scripts, configurar a chave HMAC estável no Worker e testar `/device/ping` sem expor o token. Não publicar templates sanitizados diretamente e não atualizar apenas um ou dois scripts.

## 11. Auditoria de credenciais e compatibilidade multi-token

- Consulta somente leitura ao Cloudflare confirmou o Worker `flashwifi-api` em produção na versão `10538ccd-ea58-4c41-b7f5-830673e6cb0b`, com 100% do tráfego.
- A sessão gerenciada Severino da obra `flashwifi` estava reservada por outra conversa (`OBRA_RESERVADA`). Não foi tentado roubo de lock nem uso de sessão alheia.
- Criado `routeros/auditar-credenciais.py`: consulta somente GET os três scripts no RouterOS, calcula fingerprints SHA-256 abreviados em memória e compara com a variável local sem imprimir valores secretos nem chamar o Worker.
- Resultado da auditoria: os fingerprints dos tokens dos três scripts ativos são diferentes entre si; o token do `.env` local também não corresponde ao token dos scripts. Nenhum segredo foi exibido. Operações no roteador: GET somente.
- Essa descoberta corrige a suposição anterior de que os três scripts compartilhavam o mesmo token. Não assumir que todos os três estão autenticando no Worker atual.
- `worker.js` local foi ajustado para aceitar múltiplos tokens legados em `FLASH_DEVICE_TOKEN_PREVIOUS`, separados por vírgulas, mantendo o token atual em `FLASH_DEVICE_TOKEN`. Comparação de Authorization usa `constantTimeEqual`; espaços e itens vazios são ignorados.
- `worker.test.mjs` passou a cobrir três credenciais legadas distintas, espaços, itens vazios, duplicação do token atual, token desconhecido e ausência de token.
- Suíte completa após a alteração: Node.js **102/102** e Python **2/2**, total **104/104**, sem falhas.
- `routeros/README.md` recebeu instruções de migração multi-token e registro da divergência encontrada.
- O novo suporte multi-token está **somente no código local**. Não houve deploy, alteração de secret, gravação no MikroTik ou mudança de scheduler/perfil.

### Próxima sequência segura

1. Validar o Worker local com Wrangler dry-run.
2. Publicar o suporte multi-token somente com autorização externa válida e sessão própria da obra.
3. Cadastrar em `FLASH_DEVICE_TOKEN_PREVIOUS` os três tokens legados obtidos pela auditoria, sem registrá-los em arquivo ou relatório.
4. Gerar um token novo e definir `FLASH_DEVICE_TOKEN` no Worker.
5. Atualizar edge, manual e telemetria para o token novo em operação coordenada; validar autenticação das rotas de cada script.
6. Remover `FLASH_DEVICE_TOKEN_PREVIOUS` somente após confirmar a migração e a telemetria estável.
7. Rotacionar a senha MAC em mudança separada, preservando compatibilidade com os acessos já provisionados.

## 12. Pré-validação de publicação

- Wrangler 4.176.1 executado com `wrangler deploy --dry-run --config wrangler.production.toml` após a alteração multi-token.
- Resultado: **exit code 0**; 16 arquivos de assets reconhecidos; bundle 156.17 KiB (gzip 42.48 KiB); bindings D1, Assets, variáveis e certificado mTLS reconhecidos.
- Consulta posterior de status confirmou que a versão ativa de produção continua `10538ccd-ea58-4c41-b7f5-830673e6cb0b` a 100%. Portanto, o código multi-token permanece local e não foi publicado.
- `hotspot-agent.env.example` agora esclarece que `FLASH_DEVICE_TOKEN` nesse arquivo pertence ao agente Python local e não deve ser presumido igual às credenciais dos scripts RouterOS.
- A sessão Severino permanece reservada por outra conversa; nenhum lock foi tomado ou contornado.
- Não houve deploy, alteração de secrets, alteração física no MikroTik, commit ou publicação.
## 12. Fiscalização após deploy multi-token

- Consulta Severino confirmou Worker `flashwifi-api`, versão `5d456c12-8d23-447c-a38b-56b9cbc51eb1`, tráfego 100%.
- Auditoria RouterOS repetida em modo GET: tokens dos scripts `flashwifi-edge`, `flashwifi-manual` e `flashwifi-telemetry` continuam distintos (fingerprints SHA-256 abreviados: `871bc016417f`, `4330b6c6f3f7`, `55ed73e45b9b`). Valores secretos não foram exibidos.
- `wrangler secret list` confirmou nomes presentes e ausentes. Presentes: `BB_APP_KEY`, `BB_CLIENT_ID`, `BB_CLIENT_SECRET`, `BB_RELAY_SECRET`, `FLASH_ADMIN_PASSWORD`, `FLASH_DEVICE_TOKEN`, `MP_ACCESS_TOKEN`. Ausentes: `FLASH_DEVICE_TOKEN_PREVIOUS`, `FLASH_TELEMETRY_HMAC_KEY`.
- Consequência: a versão publicada tem suporte a lista multi-token, mas a lista de tokens RouterOS ainda não foi cadastrada; não presumir que os três scripts autenticam no Worker atual.
- `worker.js` usa `FLASH_TELEMETRY_HMAC_KEY || FLASH_DEVICE_TOKEN` para derivar `client_key`. Como a chave estável ainda não existe, trocar `FLASH_DEVICE_TOKEN` sem fixar primeiro a chave HMAC pode mudar os identificadores históricos de clientes.
- Suíte repetida: Node.js 102/102 e agente Python 2/2; total 104 aprovados, 0 falhas, exit code 0.
- `routeros/README.md` atualizado com a versão realmente publicada, lista de secrets observada e bloqueios de migração.
- Nenhum secret foi alterado e nenhum script, scheduler, perfil ou regra do MikroTik foi escrito.

### Bloqueio para a rotação

Antes da próxima escrita em produção, obter autorização explícita para configurar secrets. Preparar operação segura que leia os três tokens diretamente do RouterOS, monte `FLASH_DEVICE_TOKEN_PREVIOUS` em memória e envie ao Wrangler sem imprimir ou persistir valores. Preservar a chave HMAC atualmente efetiva de `FLASH_DEVICE_TOKEN` como `FLASH_TELEMETRY_HMAC_KEY` antes de trocar o token principal. Só depois gerar token novo, atualizar os três scripts em sequência coordenada e testar ping, fila comercial, fila manual e telemetria. Não executar rotação parcial.

## Continuidade operacional - 21/12/2026

- Desktop Commander Arte permaneceu online e foi usado como alternativa ao Severino.
- Suíte repetida: 102 testes Node.js + 2 testes Python; 104 aprovados, 0 falhas, exit code 0.
- Auditoria somente leitura RouterOS executada por `routeros/auditar-credenciais.py`: scripts `flashwifi-edge`, `flashwifi-manual` e `flashwifi-telemetry` têm tokens distintos (fingerprints abreviados `871bc016417f`, `4330b6c6f3f7`, `55ed73e45b9b`). Operações RouterOS GET only; nenhuma chamada ao Worker durante a auditoria.
- Token `FLASH_DEVICE_TOKEN` do `.env` local foi validado contra `/device/ping` do Worker e recebeu HTTP 401. Portanto não é o token principal de produção e não pode ser usado para inferir/preservar a chave HMAC ativa.
- Lista de secrets de produção consultada apenas por nome: `FLASH_DEVICE_TOKEN_PREVIOUS` e `FLASH_TELEMETRY_HMAC_KEY` ausentes.
- Worker de produção confirmado anteriormente na versão `5d456c12-8d23-447c-a38b-56b9cbc51eb1`, 100% do tráfego; compatibilidade multi-token no código está publicada, mas ainda sem a lista de tokens legados no secret.
- `routeros/README.md` corrigido para remover a afirmação desatualizada de que a compatibilidade multi-token ainda não havia sido publicada.
- Nenhum secret foi escrito, nenhum token foi exibido, nenhum script/scheduler/perfil foi alterado no MikroTik e nenhum novo deploy foi feito nesta etapa.

### Bloqueio técnico atual

A migração permanece bloqueada até existir um método aprovado para provisionar `FLASH_DEVICE_TOKEN_PREVIOUS` com os três tokens legados e preservar a chave HMAC atualmente efetiva do Worker. O token local do agente não é válido (HTTP 401); não presumir que corresponde ao secret de produção. Não fazer rotação parcial nem substituir o token principal antes de preservar a chave HMAC.

## Atualização de fiscalização - secret de compatibilidade (21/12/2026)

- Via Desktop Commander, `wrangler secret list --config wrangler.production.toml` confirmou que `FLASH_DEVICE_TOKEN_PREVIOUS` agora consta entre os secrets de produção. O comando lista somente nomes/tipos; nenhum valor secreto foi lido ou exibido.
- `FLASH_TELEMETRY_HMAC_KEY` continua ausente da lista. O código ativo de `dashboard.mjs` deriva `client_key` usando o argumento `deviceToken`; o Worker escolhe `env.FLASH_TELEMETRY_HMAC_KEY || env.FLASH_DEVICE_TOKEN` para esse argumento. Portanto a identidade histórica permanece vinculada ao token principal atual enquanto a chave HMAC dedicada não for criada.
- Auditoria RouterOS somente leitura repetida: os três scripts existem e mantêm fingerprints distintos: edge `871bc016417f`, manual `4330b6c6f3f7`, telemetry `55ed73e45b9b`. O script de auditoria não chama o Worker e não revela tokens.
- A existência do secret `FLASH_DEVICE_TOKEN_PREVIOUS` não prova que seu conteúdo contém os três tokens corretos. A validação individual de autenticação ainda está pendente.
- O token `.env` local não corresponde aos tokens do RouterOS e anteriormente recebeu HTTP 401 em `/device/ping`; não usar como chave HMAC.
- `routeros/README.md` atualizado para refletir a existência observada do secret, sem afirmar que os valores foram homologados.
- Nenhum secret foi escrito nesta etapa, nenhum deploy foi feito e nenhum script, scheduler, perfil, usuário ou regra do MikroTik foi alterado.

### Próximos bloqueios

1. Homologar os três tokens legados contra `/device/ping` sem revelar seus valores; se a ferramenta impedir o transporte credencial, fazer a verificação por mecanismo local autorizado, sem contornar a proteção.
2. Preservar a chave HMAC atual antes de qualquer troca do token principal. `FLASH_TELEMETRY_HMAC_KEY` ainda não está configurada.
3. Somente após ambos os pontos, planejar a rotação coordenada dos três scripts e a senha MAC.

## Homologação operacional após configuração manual do secret - 21/12/2026

- O operador informou que configurou FLASH_DEVICE_TOKEN_PREVIOUS pelo painel Cloudflare. A consulta Wrangler confirmou a presença do nome em produção; o conteúdo não foi lido nem exposto.
- Consulta RouterOS REST somente leitura: os scripts flashwifi-edge, flashwifi-manual e flashwifi-telemetry existem; os três schedulers estão habilitados. Intervalos: edge 5s, manual 10s, telemetria 30s.
- Contadores observados: edge run-count 5973 (scheduler 5961); manual 3000 (scheduler 2981); telemetria 1130 (scheduler 993). Últimas execuções observadas em 21/12/2026 entre 17:34:49 e 17:35:10.
- Consulta RouterOS REST somente leitura em /rest/log: 1001 linhas retornadas; 994 registros relevantes; 622 fetch,info e 372 script,info; zero registros error ou warning. Mensagens recentes incluem downloads concluídos de flashwifi-api.alberborges78.workers.dev e FlashWiFi fila nativa OK.
- Evidência: os três fluxos nativos estão executando e o RouterOS registra requisições fetch concluídas sem erros/avisos no recorte consultado. É evidência operacional forte de conectividade e autorização dos fluxos ativos, mas não equivale a teste isolado de cada Bearer nem comprova por leitura o conteúdo do secret.
- FLASH_TELEMETRY_HMAC_KEY continua ausente. Não alterar FLASH_DEVICE_TOKEN antes de preservar a chave HMAC efetiva atual. A identidade histórica permanece vinculada ao token principal enquanto o fallback atual estiver em uso.
- Nenhum token foi exibido. Nenhum secret foi escrito nesta verificação. Nenhum script, scheduler, perfil, usuário ou regra do MikroTik foi alterado. Nenhuma chamada de escrita foi feita ao Worker.

### Conclusão e próximos testes

- Status: HOMOLOGAÇÃO OPERACIONAL PARCIALMENTE POSITIVA. Os três schedulers ativos e as requisições fetch concluídas sem erros dão evidência de que os fluxos continuam comunicando com o Worker.
- Antes da rotação do token principal, preservar FLASH_TELEMETRY_HMAC_KEY com o valor efetivo atual por procedimento aprovado. Não fazer rotação parcial.

## Auditoria de equivalência ativa vs templates - 21/12/2026

- Desktop Commander Arte confirmado online.
- Comparação executada diretamente contra RouterOS REST, somente GET, para `flashwifi-edge`, `flashwifi-manual` e `flashwifi-telemetry`.
- Cada fonte ativa foi comparada com seu template sanitizado local após normalizar exclusivamente os campos secretos Bearer e senha MAC e ignorar comentários/linhas em branco.
- Resultado: equivalência exata da lógica nos três scripts. SHA-256 abreviado da lógica normalizada: edge `dc363ae2ce375b62`; manual `e6671747c887be91`; telemetry `381144eaf9a46363`. Os hashes ativo/template coincidiram em cada par.
- Diferenças brutas observadas antes da normalização: somente comentários de cabeçalho/documentação; nenhuma diferença funcional remanescente após normalização. Nenhum segredo foi impresso.
- Templates continuam sanitizados e NÃO devem ser importados diretamente.
- Nenhuma escrita no RouterOS, nenhum secret alterado, nenhum deploy e nenhum teste de tráfego executado nesta auditoria.
- A auditoria de equivalência elimina a incerteza de divergência funcional entre scripts ativos e templates. Permanecem pendentes: conferir a configuração real do secret multi-token sem revelar valor, homologar individualmente a autenticação de cada token, preservar a chave HMAC histórica antes de qualquer troca do token principal, e então planejar migração coordenada.
- Atenção documental: `routeros/README.md` contém registros históricos contraditórios sobre a presença de `FLASH_DEVICE_TOKEN_PREVIOUS`. Consultar sempre `wrangler secret list` para o estado atual, sem inferir presença/ausência a partir de notas antigas.

## 21/12/2026 — Eventos integrado localmente ao edge de homologação

Continuidade registrada em RELATORIO_CODEX_FLASHWIFI_EVENTOS.md. O plano de construção e a decisão atual orientaram o reaproveitamento do edge comercial. CHECKPOINT_FLASHWIFI_2026-12-15.md não estava na raiz. Permanecem preservados o executor antigo e os modelos sanitizados.

- Worker Pago autentica e encaminha as operações de sessão e vínculo para EventEdge em HML. EVENT_SHARED_EDGE segue desligado. O gerador routeros/edge-eventos-hml.mjs reúne consulta, provisionamento e ACK no mesmo edge, com regras de identificação e corte da VLAN 80. Sem nova fila, migração ou pedido comercial de convidado.
- Testes locais finais por execução direta da suíte da raiz, 115 Node e 2 Python aprovados. Simulação de dois navegadores e isolamento de sessões simultâneas. A publicação concorrente na mesma VLAN continua bloqueada. Sem prova física do candidato.
- Próximo passo sob autorização: validar o modelo no RouterOS isolado, confirmar bindings e pré-login, drenar o legado antes da transição e medir impacto no ciclo comercial. Não houve deploy, alteração remota ou uso de credenciais reais.

## 21/12/2026 — Continuidade local da bancada Eventos

Revisão registrada em RELATORIO_CODEX_FLASHWIFI_EVENTOS.md e RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md. Única alteração de teste em routeros/flashwifi-edge.test.mjs para comparar o corpo Pago e a sequência dos ciclos. npm test 118/118 (116 Node e 2 Python). Sem mudança operacional, acesso físico ou ativação. EVENT_SHARED_EDGE permanece "false" no arquivo HML. Pendentes parser e recursos RouterOS, latência, exclusividade, conciliação de ACK, prova A/B no Grandstream e entrega real. Retomar na aprovação da seção 1 do roteiro para janela isolada com código simulado e retorno ao legado. Envio real fora dessa autorização.

## 21/12/2026 — Preparação final de Eventos | Aguardando bancada isolada

npm test 122/122, com 120 Node e 2 Python. Quatro novos testes de contrato estático, relógio virtual, indisponibilidade e expiração com remoção incerta. Pago, gerador, scripts ativos e produção intactos. Sem acesso a equipamentos ou alteração de secrets. Simulação indicou intervalos de 5 s em cenário normal, 10 s em timeout ou uma perda de resposta e 15 s em duas perdas. Não garante periodicidade física.

Retomar pelo CHECKLIST_EQUIPAMENTOS_BANCADA_EVENTOS.md e pela seção 1 de RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md. Confirmar unidades dedicadas e limites de atraso, parser RouterOS, DNS/TLS, consumidores e configuração efetiva. Os templates originais de manual e telemetria usam produção. Bloquear cópia para bancada e exigir destinos HML exclusivos. Aguardar autorização de janela inclusive para pausas de agenda e restauração. Nenhuma ativação realizada. Evidências em RELATORIO_CODEX_FLASHWIFI_EVENTOS.md.

## 21/12/2026 — Latência comercial do edge | Ensaio local sem promoção

Lidos o relatório e o runbook. Evidências completas na seção Latência do edge compartilhado de RELATORIO_CODEX_FLASHWIFI_EVENTOS.md. Adicionado routeros/latencia-eventos.sim.mjs, usado somente pelos testes. Nenhuma alteração em buildEdgeHml(), executores ativos, Worker, D1, secrets, contratos ou agenda. npm test 126/126, sendo 124 Node e 2 Python. Sem falhas.

Hipótese de duration=1s apenas em Eventos e uma confirmação observed por ciclo. Na simulação, timeout ou primeira perda de ACK passaram de 10 para 5 s e duas perdas de 15 para 5 s. Em 660 s com dez minutos de falha, 72 → 132 consultas. Pago de 4,2 s com timeout ainda resulta em 10 s. Respostas válidas acima de 1 s podem tornar a reserva incerta. Não instalar o protótipo. Versão histórica 7.21.4, manual consultado 7.26. Compatibilidade e latência física não comprovadas. Próxima etapa sob autorização de bancada isolada: validar limites, margem, filas de vínculo, ACK e revogação antes de decidir se o gerador pode mudar.

## 21/12/2026 — Modalidades exclusivas | Decisão vigente do proprietário

O FlashWiFi admite uma modalidade por vez. Substitui a premissa de operação simultânea e encerra a proposta de adotar duration=1s ou orçamento dinâmico para disputa entre modalidades. Preservar experimentos anteriores como histórico. A troca não derruba sessão ativa.

Implementação HML local em modalidade-hml.sql, modalidade-hml.mjs, Worker Pago, entrada privada EventGuest, fila de manutenção e gerador do único flashwifi-edge. Mode persistido no D1 Pago HML com revisão e proteção contra operações em voo. GET /device/queue comunica o modo. Pago não consulta Eventos. Troca em duas etapas por /admin/api/mode: paid → drain-paid → event e event → drain-event → paid. Concluir somente sem reservas incompatíveis ou sessões de Eventos que ainda exijam manutenção. ACKs e expiração preservados. Falhas de configuração ou operação incerta bloqueiam avanço. EVENT_SHARED_EDGE segue false no TOML. Não aplicar esquema em remoto sem autorização.

npm test saída 0, 132/132 Node e 2/2 Python, total 134/134. Consultar decisão vigente no RELATORIO_CODEX_FLASHWIFI_EVENTOS.md e seções 1 e 2 de RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md. Próxima etapa sob autorização específica: bancada isolada com versões coordenadas e prova sequencial. Sem deploy, equipamento alterado, banco remoto, cobrança ou secret modificado.


## 21/12/2026 | Parecer pré-bancada — ativação bloqueada

Retomar por APROVACAO_TECNICA_PRE_BANCADA_EVENTOS.md. Aguardar aprovação exclusiva do D1 Pago HML. Sem publicação, operação remota ou física. Dois testes locais adicionados em event-preview/nuvem/convidados.test.mjs para SQL e origem administrativa. npm test 134/134 Node e 2/2 Python. Produção, flags, secrets e agendas intactos. Bloqueios e rollback no parecer e no runbook.


## 21/12/2026 | Retomada após parecer consolidado

Ler as seções 14 e 15 de [APROVACAO_TECNICA_PRE_BANCADA_EVENTOS.md](APROVACAO_TECNICA_PRE_BANCADA_EVENTOS.md) antes de prosseguir. Aguardar autorização somente para leitura da conta e do D1 Pago HML flashwifi-db-preview. Não aplicar SQL, publicar, habilitar flags, iniciar transição ou acessar equipamentos nesta etapa. O texto de autorização mais amplo no anexo é histórico.

npm test confirmado com saída 0, 134 Node e 2 Python aprovados, 136/136. SQL local idempotente no cenário testado, com revision negativa aceita pelo esquema. Conferir identidade, isolamento, estrutura, revisão, ocupação, reservas e recuperação antes de propor escrita. Permanecem bloqueios de prontidão, resultados incertos, consumidor único e firmware. Nenhuma homologação física concluída.


## 21/12/2026 — Preparação do D1 HML para modalidade exclusiva
- Confirmada conta Cloudflare e identidade do D1 `flashwifi-db-preview` (UUID `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`).
- Exportação remota somente leitura concluída: `backups/flashwifi-db-preview-before-mode-20261221.sql`, 22.506 bytes, SHA-256 `FF0BC6632AE2E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`; importação em SQLite em memória e `PRAGMA integrity_check=ok`.
- Consultas remotas sem escrita: tabela `flash_mode` ausente; 6 grants status active mas temporalmente expirados; 6 orders access_active; 12 orders/payments pending expirados; 20 checkout windows expiradas; 6 device_queue completed; manual_access 0. Nenhuma limpeza ou revogação.
- Smoke test da migração `modalidade-hml.sql` em D1 local isolado: default paid/revision 0/busy 0; reaplicação preservou mode event/revision 7/busy 0. Temporário removido.
- Relatório detalhado: `RELATORIO_PREPARACAO_MIGRACAO_HML_20261221.md`.
- Bloqueios antes da migração remota: conciliar grants/sessões com MikroTik e logs; entender registros expirados; revisar autorização da rota administrativa; definir janela de manutenção e recuperação.
- D1 remoto não foi alterado; SQL remoto não aplicado; sem deploy, sem secrets, sem alterações no MikroTik/produção.

## 21/12/2026 — Conciliação HML e revisão administrativa em leitura

- D1 `flashwifi-db-preview` (`5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`), somente SELECT, com `changes=0`, `rows_written=0` e `changed_db=false`. `flash_mode` ausente. Seis cadeias 1:1 pedido/grant/tarefa comercial, com pagamento confirmado e ACK histórico de provisionamento com expiração em todas. Projeção idêntica ao backup. Zero tarefas pendentes ou reivindicadas e zero grants ainda válidos na leitura. Doze pedidos/pagamentos pendentes vencidos e vinte janelas vencidas permanecem no histórico.
- Backup existente com 22.506 bytes. SHA-256 medido por PowerShell e Python `FF0BC6632AE0E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B`. O SHA-256 histórico `FF0BC6632AE2E0EDB1C79C5E7E73F82CF6929A2FD0602ED33140B85C7C60A84B` diverge em um dígito. Reconciliar com referência independente da exportação antes de liberar a recuperação. SQLite em memória retornou `integrity_check=ok`. Sem nova exportação.
- O ACK comprova provisionamento reportado. O executor de origem, o login e o estado físico seguem sem evidência independente por pedido. Em etapa separada, conferir o RB/Hotspot HML, conta pelo comentário do pedido, sessão em Hotspot Active, host/cookie residuais e logs retidos com hora UTC, classificando cada um dos seis UUIDs do relatório sem divulgar identificadores de clientes.
- `GET|POST /admin/api/mode` é HML com autenticação Basic e papel compartilhado `admin`. POST exige Origin exata, Fetch Metadata same-origin e revisão atual. A auditoria local mapeou todas as chamadas e as exceções de leitura, reconciliação, ACK e manutenção. Definir registro de operador e transição. O coordenador e a fila Pago compartilham `DB`. Os efeitos de Eventos dependem do `EVENT_DB` separado, sem transação conjunta.
- `EVENT_SHARED_EDGE="false"` no TOML Eventos bloqueia `/readiness`. Antes de trocar, conferir versões/flags/bindings, consumidor único e firmware em bancada e reconciliar ACK incerto, contador `busy` e filas residuais. A janela, o responsável e o destino isolado de recuperação seguem pendentes. O TOML BB alternativo tem o mesmo alvo Pago HML sem o coordenador.
- Testes focados com 24 aprovações. `npm.cmd test` com 136 aprovações, 134 Node e 2 Python, saída 0. Apenas os dois documentos foram atualizados. Nenhuma migração, alteração de modo, escrita D1, revogação, término de sessão, deploy, acesso a equipamentos ou alteração de produção/secrets.
- UUIDs operacionais, horários, rotas e bloqueios em [RELATORIO_PREPARACAO_MIGRACAO_HML_20261221.md](RELATORIO_PREPARACAO_MIGRACAO_HML_20261221.md).
