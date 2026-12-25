# Coordenador HML do Flashwifi

**Cadastro pendente e dry-run reprovado.** O perfil administrativo `obras.flashwifi.homologacao` ainda aponta para `flashwifi-eventos-hml-1214`, com o TOML de Eventos e 27 fontes. Esse Worker é o destino dos três service bindings do coordenador. O coordenador tem nome e D1 próprios. O arquivo administrativo, em `%APPDATA%/Severino-MCP/cloudflare.json`, fica fora da área gravável da sessão e as ferramentas disponíveis não expõem atualização desse perfil. Preparei a correção como proposta restrita a HML.

## Cadastro correto conferido localmente

| Campo | Valor |
| --- | --- |
| Worker | `flashwifi-api-homologacao` |
| TOML | `previews-isolados/wrangler.hml.toml` |
| Entrada | `worker-hml.mjs`, que exporta `coordinatedWorker` como `default` |
| D1 persistente e de preview | `DB` → `flashwifi-db-preview`, `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b` |
| `EVENTS_ADMIN` | `flashwifi-eventos-hml-1214 / EventAdministration` |
| `EVENTS_GUEST` | `flashwifi-eventos-hml-1214 / EventGuest` |
| `EVENTS_EDGE` | `flashwifi-eventos-hml-1214 / EventEdge` |
| Variáveis | `PAYMENT_PROVIDER=disabled` e `FLASH_MODE_CONTROL=exclusive` |
| Assets | `portal/` → `ASSETS`, com `run_worker_first=true` |

O TOML já contém essas definições e foi preservado. A proposta substitui os campos `worker`, `config`, `configSha256`, `arquivos` e `bancos` somente em `obras.flashwifi.homologacao`. Usei `coordenador` como alias administrativo do D1, mantendo `DB` como binding do Worker. O plano preserva a referência de credencial existente. O operador deve confirmar que a autorização dela cobre o novo alvo antes da etapa de publicação.

## Backup, pacote e SHA-256

Criei a cópia byte a byte [do cadastro anterior à correção proposta](.wrangler/codex-coordenador-hml/cloudflare.json.backup-coordenador-20261223-100928-484). A seção de Production também coincide com a do backup administrativo `cloudflare.json.backup-20261223-084657`. O arquivo de cadastro permaneceu com o mesmo hash entre o início e o fim desta execução.

O [plano proposto](.wrangler/codex-coordenador-hml/plano-proposto.json) inclui 12 módulos, os 14 assets do portal e um TOML. A origem é o SHA-256 dos pares de caminhos e SHA-256, ordenados pelo caminho e serializados como JSON compacto. O destino do plano é `25d568322ce00fab6da4e52ba223f66f/flashwifi-api-homologacao`.

| Item | SHA-256 |
| --- | --- |
| Cadastro e backup byte a byte | `44fed503d7c2b94d9f9829a1bebddae0e13efb7aae80c4fc17f0275b7b556dd2` |
| TOML | `8480f0cf8a36b362862721993bca5db6e58a598432d58ed30a988522d1a9b956` |
| Origem do pacote de 27 arquivos | `e9ec743087eb549c3a0c23bd9bbe5ab2c430105a7f5cc6f7f3078f19ed926aaf` |
| Bundle local de diagnóstico | `5e2cbdffc1f39c3c97ad4dd2c56c18821d13ae3eda58c395cf7c3e31fcee82d1` |
| JSON do plano proposto | `820c62eea2ed8f7b248234f7239167a3ac7f6d640bcee9ed2d7732e4a34223e6` |
| Wrangler 4.160.0, confere com o cadastro | `d35986bcb0dc16bf6b9515fd2ba0d431b5705c80730702b764f0286a3b825414` |

## Validação

- `node --test worker.test.mjs portal.test.cjs` passou com 77 testes.
- `python -B perfis-hml.test.py` e `python -B previews-isolados/test_isolamento.py` passaram com 11 testes. `previews-isolados/validate.py` confirmou o grafo local de bindings.
- O empacotamento com o esbuild instalado junto ao Wrangler compilou o fechamento dos imports e confirmou a exportação `default`. Os 27 hashes foram recalculados após gerar o plano.
- Com o Wrangler 4.160.0, `deploy --dry-run --name flashwifi-api-homologacao --config previews-isolados/wrangler.hml.toml` saiu com código 1. O esbuild registrou `Cannot read directory "../../..": Acesso negado` antes de falhar na resolução do caminho absoluto de `worker-hml.mjs`. O [log local](.wrangler/codex-coordenador-dryrun.log) registra a tentativa. O arquivo foi lido normalmente no empacotamento de diagnóstico. O dry-run oficial do coordenador continua pendente. Uma chamada ao validador do Severino com o cadastro atual validaria o alvo de Eventos.

## Próxima etapa

O operador autorizado precisa aplicar os cinco campos propostos apenas ao perfil HML. Depois, rodar `severino_cloudflare_validar({obra:"flashwifi", ambiente:"homologacao"})` e conferir o destino, a contagem de arquivos e a origem com o plano proposto. Se a validação falhar no cadastro corrigido, coletar o stderr pelo canal administrativo. Antes de qualquer publicação futura, confirmar que a versão ativa de Eventos oferece os três entrypoints consumidos. A validação local do coordenador cobre os bindings declarados, enquanto a disponibilidade desses entrypoints depende do Worker remoto de Eventos.

Nenhum deploy, migração, alteração de secret ou alteração em Production foi executado.
