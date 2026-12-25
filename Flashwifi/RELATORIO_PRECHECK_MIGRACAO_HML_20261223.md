


## Correção do cadastro do D1 e plano hash-vinculado — 23/12/2026

A causa do erro anterior foi identificada: o perfil administrativo Cloudflare do FlashWiFi HML continha somente o banco `coordenador` (flashwifi-db-preview). O D1 Eventos HML não estava cadastrado no mapa `bancos`; além disso, o planejador espera a CHAVE do mapa, não o nome físico do banco.

### Ajuste administrativo efetuado
- Backup administrativo: `backups/cloudflare-admin-before-eventos-d1-20261223.json`.
- SHA-256 do backup: `66D60E7E02B9B1BB6FB14348B4221F8843B7FA820283B58BC3C27BC1458F5B17`.
- Foi adicionado somente `bancos.eventos` ao perfil `flashwifi/homologacao`, apontando para o D1 `flashwifi-eventos-hml-1214`, UUID `4eb5d268-6309-44c4-ab25-0fa270b08623`.
- Perfil Worker coordenador preservado: `flashwifi-api-homologacao`.
- `escritasHabilitadas` já estava true; nenhum outro campo foi alterado intencionalmente.

### Plano D1 gerado com sucesso
- Tipo: `cloudflare_d1_migration`.
- Destino: conta `25d568322ce00fab6da4e52ba223f66f` / D1 Eventos UUID acima.
- Origem (hash do snapshot): `f7bcf83ff65bb35d0c4fe953ea06d5057fb5fb4249dc839aad8aff0f305bb75f`.
- Arquivo: `event-preview/nuvem/convidados-unicidade-003.sql`.
- SHA-256 do SQL: `b80c0a4c80a29c177846010eae1e755fbce6d91e7492c2235753397e1ff77f19`.
- Chave do banco no perfil: `eventos`.
- Plano salvo em `PLANO_AUTORIZACAO_MIGRACAO_003_EVENTOS_HML.json`.

### Limite de autorização
O script `C:\\downl\\MalhariaOS-MCP\\emitir-autorizacao-local.mjs` declara explicitamente que é exclusivo para aprovação humana local e não deve ser chamado pelo modelo. Portanto, não gerei nem simulei autorização. A migração remota ainda NÃO foi aplicada.

### Próxima ação humana
No terminal local do computador, executar o emissor de autorização com o plano salvo. Após o script devolver o ID de 16 caracteres, fornecê-lo ao ChatGPT para consumir a autorização na ferramenta controlada de migração D1. Não editar o JSON do plano, pois qualquer alteração invalida o vínculo hash.

### Estado
- Perfil administrativo HML: atualizado com backup.
- Plano hash-vinculado: gerado.
- Migração remota: pendente de autorização humana local.
- Worker Eventos HML: não publicado nesta etapa.
- Produção, Pago e MikroTik: não alterados.



## Migração 003 aplicada no D1 Eventos HML — 24/12/2026

**Autorização externa consumida:** `d17d1960aca09dee` (uso único).

### Resultado
- Severino confirmou `aplicado: true`.
- Plano hash-vinculado preservado:
  - Destino: conta `25d568322ce00fab6da4e52ba223f66f` / D1 `4eb5d268-6309-44c4-ab25-0fa270b08623`.
  - Banco lógico: `eventos`.
  - Arquivo: `event-preview/nuvem/convidados-unicidade-003.sql`.
  - SHA-256: `b80c0a4c80a29c177846010eae1e755fbce6d91e7492c2235753397e1ff77f19`.

### Verificação remota somente leitura
Consulta via Wrangler 4.177.0, config `previews-isolados/wrangler.eventos.toml`, alvo identificado como preview database `flashwifi-eventos-hml-1214`:
- Índice único parcial `event_open_reg_event_phone(event,phone_tag)` presente.
- Índice único `event_open_reg_event_email(event,email_tag)` presente.
- Índice único parcial `event_open_reg_event_mac(event,device_mac)` presente.
- Trigger `event_open_reg_require_identity` presente, exigindo phone_tag, device_mac e correspondência de MAC com sessão do mesmo evento.
- Registros existentes: 1.
- Registros históricos sem phone_tag: 1.
- Registros sem device_mac: 0.
- A consulta apresentou `rows_written: 0`, `changes: 0`, `changed_db: false`.

O registro histórico sem phone_tag foi preservado pela condição parcial do índice. Novos inserts ficam sujeitos à trigger e aos índices.

### Estado de implantação
- Migração D1 Eventos HML: **APLICADA E VERIFICADA**.
- Worker Eventos HML: **NÃO PUBLICADO nesta etapa**.
- Teste de cadastro real com as novas regras: **PENDENTE**.
- Homologação física: **PENDENTE**.
- Nenhuma operação no MikroTik.
- Worker Pago, banco de produção e executores comerciais: não alterados.

### Próxima etapa
Antes de publicar, auditar o secret HMAC usado para gerar `phone_tag` no Worker Eventos HML, confirmar que existe no ambiente HML sem exibir seu valor e executar dry-run do bundle. Em seguida, preparar plano e autorização próprios para deploy exclusivo de `flashwifi-eventos-hml-1214`. A autorização da migração não autoriza deploy.



## Auditoria e dry-run do Worker Eventos HML — 24/12/2026

### Secrets
Consulta `wrangler secret list --config previews-isolados/wrangler.eventos.toml` confirmou a presença dos nomes:
- `EVENT_DEVICE_ID`
- `EVENT_OPEN_BIND_KEY`
- `EVENT_PORTAL_HMAC`

Nenhum valor de secret foi lido ou exibido. Os três nomes requeridos pelo TOML estão presentes.

### Dry-run
Comando: `npx wrangler deploy --dry-run --config previews-isolados/wrangler.eventos.toml`.
- Exit code: 0.
- Bundle: 238,29 KiB (67,93 KiB gzip).
- Binding D1: `EVENT_DB` -> `flashwifi-eventos-hml-1214`, UUID `4eb5d268-6309-44c4-ab25-0fa270b08623`.
- Variáveis exibidas correspondem à configuração do Worker Eventos HML.
- Dry-run sem publicação.

### Versão atualmente publicada
Consulta `wrangler deployments list --config previews-isolados/wrangler.eventos.toml` confirmou que a versão atualmente com 100% do tráfego do Worker `flashwifi-eventos-hml-1214` é `dd139cf9-5366-4eca-94d3-42c6a44fd73f`, criada em 24/12/2026 01:13:22 UTC. Essa é a versão anterior à implementação local da unicidade 003.

### Limitação do publicador Severino
A ferramenta genérica `severino_cloudflare_status/publicar` consulta o perfil Cloudflare registrado para a obra `flashwifi`, cujo Worker é `flashwifi-api-homologacao` (coordenador), e não o Worker Eventos. Não a utilizei para publicar, pois isso atingiria o Worker errado.

Para publicar com governança, é necessário cadastrar um perfil separado e explícito para `flashwifi-eventos-hml-1214` no Severino (com conta, Wrangler verificado, config e lista de arquivos permitidos) ou adicionar suporte a alvo Worker explícito ao publicador. Essa alteração de configuração administrativa deve ter backup e aprovação própria. A autorização d17d1960aca09dee foi consumida exclusivamente pela migração D1 e não autoriza deploy.

### Estado
- Secrets requeridos: presentes.
- Dry-run: aprovado.
- Versão publicada anterior: confirmada.
- Deploy da versão com unicidade 003: pendente de registro de alvo correto no Severino e autorização específica de deploy.
- Nenhuma publicação feita nesta etapa.
- Nenhuma alteração no Worker Pago/coordenador, banco de produção ou MikroTik.


## Perfil isolado do Worker Eventos HML — 24/12/2026

### Registro administrativo
- Criado perfil separado `flashwifi-eventos-hml` no Severino.
- Worker vinculado: `flashwifi-eventos-hml-1214`.
- Ambiente: `homologacao`.
- Conta: `25d568322ce00fab6da4e52ba223f66f`.
- Config Wrangler: `previews-isolados/wrangler.eventos.toml`.
- Hash SHA-256 da config: `aa19ad9e1816569167f725e8a68b91198d8f8e7df221f6347970306268feb445`.
- Wrangler binário verificado pelo hash já aprovado no perfil HML existente.
- Allowlist de 25 arquivos locais, incluindo entrypoint, módulos importados e templates HTML.
- Token Cloudflare reutiliza o secret store existente; nenhum valor foi exposto.
- Perfil principal `flashwifi` e Worker coordenador `flashwifi-api-homologacao` preservados.

### Isolamento e backup
- Backup dos arquivos administrativos criado em `backups/severino-eventos-profile-20261224` antes das alterações e antes da correção de estrutura.
- Adicionado alias de obra `flashwifi-eventos-hml` apontando para a pasta Flashwifi, sem modificar o alias original `flashwifi`.
- Estrutura do perfil validada: `obras.flashwifi-eventos-hml.homologacao.worker`.

### Validação pelo publicador Severino
- `severino_cloudflare_status` confirmou versão atual `dd139cf9-5366-4eca-94d3-42c6a44fd73f` com 100% do tráfego.
- `severino_cloudflare_validar` concluiu com `validado: true`.
- Snapshot: 26 arquivos (25 allowlist + config).
- Plano de deploy: `cloudflare_worker_deploy`.
- Destino: `25d568322ce00fab6da4e52ba223f66f/flashwifi-eventos-hml-1214`.
- Origem hash: `3de6e3d027e76101212d4334b7bc665e286acc3a0e4a14980dac575f00f85e88`.

### Autorização e deploy
- Plano salvo em `PLANO_AUTORIZACAO_DEPLOY_EVENTOS_HML_20261224.json`.
- Autorização de deploy ainda não emitida. O emissor é exclusivo do operador local e não foi executado pelo modelo.
- Nenhum deploy executado.
- Nenhuma alteração no Worker Pago, Worker coordenador, banco de produção ou MikroTik.

### Próximo passo
O operador deve emitir autorização local para o plano salvo e fornecer o ID de 16 caracteres. A autorização será consumida uma única vez pelo publicador do perfil isolado Eventos HML.
