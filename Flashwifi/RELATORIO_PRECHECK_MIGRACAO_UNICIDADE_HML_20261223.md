# FlashWiFi — pré-checagem da migração de unicidade por evento (HML)

Data: 23/12/2026 (UTC−03)
Projeto: `C:\Users\Alecrim\Claude\Flashwifi`
Escopo autorizado pelo operador: preparar e avançar a migração 003 somente no D1 Eventos HML. Produção, Modo Pago e MikroTik fora do escopo.

## Resultado desta etapa

**Backup remoto criado e verificado. Migração remota NÃO aplicada.**

### Alvo conferido
- Worker Eventos HML: `flashwifi-eventos-hml-1214`
- D1 Eventos HML: `flashwifi-eventos-hml-1214`
- UUID: `4eb5d268-6309-44c4-ab25-0fa270b08623`
- Configuração usada: `previews-isolados/wrangler.eventos.toml`
- Worker coordenador HML consultado separadamente: `flashwifi-api-homologacao`, versão observada `00b1c2a8-8114-4c5f-9c1f-9fd7371f61ac`. Essa consulta não substitui a verificação da versão do Worker Eventos.

### Backup
- Arquivo: `backups/flashwifi-eventos-hml-before-unicidade-003-20261223.sql`
- Exportação: `wrangler d1 export ... --remote`, concluída com exit code 0.
- Tamanho: 26.046 bytes.
- SHA-256: `55aafaf0bbad37c0eb6ad6e82f0621d92ef077569b516ad82aa082eb27824191`.
- O Wrangler avisou que o D1 poderia ficar indisponível durante a exportação. A exportação terminou com sucesso.

### Validação local do backup e do lote
Importado em SQLite descartável, sem rede e sem escrever no D1 remoto:
- Integridade antes da migração: `ok`.
- Tabelas da aplicação: 19.
- Migração 003 executada localmente: integridade `ok`.
- Índices únicos presentes: `event_open_reg_event_phone`, `event_open_reg_event_email`, `event_open_reg_event_mac`.
- Trigger `event_open_reg_require_identity`: criada.
- Rollback funcional executado: trigger removida.
- Integridade após rollback: `ok`.

## Bloqueio para aplicação remota

A ferramenta controlada de planejamento D1 do Severino recusou o plano duas vezes com `MIGRACAO_OU_BANCO_INVALIDO`, mesmo usando o nome e o UUID do banco confirmados no TOML. O arquivo da migração é `event-preview/nuvem/convidados-unicidade-003.sql`.

A operação remota exige plano hash-vinculado e autorização externa de uso único. Não contornei essa proteção usando Wrangler diretamente. Não recebi nem consumi autorização de migração.

## Estado final
- Backup: **criado e validado localmente**.
- Migração em SQLite descartável: **testada**.
- Rollback em SQLite descartável: **testado**.
- D1 Eventos HML: **inalterado nesta etapa**.
- Worker Eventos HML: **não publicado nesta etapa**.
- Worker coordenador HML: **sem alteração**.
- Produção Pago, D1 de produção, perfil `perfil-flash` e executores comerciais: **fora do escopo e não alterados**.
- RouterOS/VLAN 80: **não alterados**.

## Próximo passo
Corrigir o cadastro/allowlist da migração no fluxo de planejamento Severino para reconhecer exatamente o D1 `4eb5d268-6309-44c4-ab25-0fa270b08623` e o arquivo `convidados-unicidade-003.sql`. Regerar o plano hash-vinculado e obter a autorização externa correspondente. Só então aplicar a migração remota, conferir esquema/contagens e preparar a publicação exclusiva do Worker Eventos HML em etapa separada.
