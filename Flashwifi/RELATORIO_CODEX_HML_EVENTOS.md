# Homologação do Worker de Eventos Flashwifi

**23/12/2026 · Publicação pendente.** Os três entrypoints passaram no runtime local, os 238 testes do projeto passaram e o isolamento do D1 foi comprovado. O dry-run gerenciado ainda falha. O plano de publicação é uma proposta vinculada aos hashes dos arquivos, pendente de validação pelo Severino.

## Falha e escopo auditado

O Severino retornou `VALIDACAO_WRANGLER_FALHOU` para `flashwifi/homologacao`. Os SHA‑256 do executável JavaScript do Wrangler fixado no perfil e do TOML coincidem com os cadastrados. O `main` do TOML resolve para `event-preview/nuvem/worker-web.mjs` a partir de `previews-isolados`.

O empacotamento que reproduz o recorte administrativo com o mesmo esbuild falhou na resolução de cinco imports distintos. O grafo completo revelou uma sexta dependência transitiva. O build do grafo completo passou.

| Arquivo ausente no perfil | Origem do import |
| --- | --- |
| `dashboard-page.mjs` | `admin-layout.mjs` |
| `event-preview/contracts/core.mjs` | `admin-eventos.mjs`, `contrato-revisado.mjs` |
| `event-preview/contracts/pdf.mjs` | `admin-eventos.mjs` |
| `event-preview/contracts/template.mjs` | `contrato-revisado.mjs` |
| `guest-verify-protocol.mjs` | `convidados.mjs`, `recuperacao-eventos.mjs` |
| `starlink-ui.mjs` | `dashboard-page.mjs` |

Dos 21 arquivos cadastrados, 17 fazem parte do bundle, incluindo os quatro templates HTML. Os quatro restantes, `fluxo-bancada.mjs`, `gerar-hotspot-fluxo-unico.mjs`, `inventario-prelogin-vlan80.mjs` e `vinculo-bancada.mjs`, são utilitários de bancada fora do grafo do Worker. Suas dependências Node e RouterOS não são necessárias à publicação. O fechamento do grafo é de 23 arquivos de runtime. A proposta mantém o escopo cadastrado e adiciona explicitamente os seis faltantes, totalizando 27 fontes e o TOML. O grafo completo, os erros do recorte e os hashes por arquivo estão no [plano proposto](.wrangler/codex-hml-eventos/plano-proposto.json).

A causa de build comprovada no recorte é a ausência dessas dependências. A resposta do Severino suprime o stderr, portanto não foi possível atribuir a mensagem genérica a uma linha específica da execução gerenciada. O checkpoint de 21/12 registra o mesmo código para outro perfil e não comprova a mesma causa.

## Correções locais e validação

Gerei um bundle local com o grafo completo e uma proposta de correção do escopo administrativo com as seis inclusões. Mantive o TOML cadastrado e seu hash. O diretório administrativo fica fora do workspace gravável, e alterar sua lista exige a intervenção do operador autorizado. Nenhuma cópia alternativa foi submetida ao fluxo de publicação.

| Verificação | Resultado |
| --- | --- |
| `npm.cmd run test` | 227 testes Node e 13 Python aprovados, zero falhas |
| Exportações do bundle | `EventAdministration`, `EventGuest`, `EventEdge` e `default` |
| Runtime workerd 1.20261217.1, compatibilidade 2026-12-14 | Três service bindings nomeados aceitaram chamadas |
| `EventAdministration` | HTTP 200 com HTML em `GET /admin/events/cadastro/` |
| `EventGuest` | HTTP 503 com `operation_unavailable` para GET no RPC que exige POST |
| `EventEdge` | HTTP 405 com `Allow: GET` para POST em `/readiness` |
| Entrada pública em modo compartilhado | HTTP 404 com `private_only` na rota administrativa |
| Wrangler 4.160.0 cadastrado, pelo Severino | `VALIDACAO_WRANGLER_FALHOU` |
| Wrangler 4.160.0 direto e 4.177.0 para diagnóstico | Saída 1. O esbuild recebeu acesso negado ao ler um diretório ancestral e não resolveu o entrypoint. O erro local também ocorreu no snapshot temporário e com o bundle pré-compilado. |

Os testes de runtime usam D1 descartável. A cópia do workerd instalada com o Wrangler 4.160.0 aceita até 2026-11-17. Para testar a data do TOML, usei o workerd já instalado com o Wrangler 4.177.0. O bundle local serve como evidência de build e runtime. O dry-run oficial continua pendente.

## Integridade e hashes SHA-256

| Item | SHA-256 |
| --- | --- |
| Wrangler 4.160.0, `bin/wrangler.js`, confere com o cadastro | `d35986bcb0dc16bf6b9515fd2ba0d431b5705c80730702b764f0286a3b825414` |
| Wrangler 4.160.0, `wrangler-dist/cli.js` medido localmente | `54858926e361c12afe0a1404ed249abee4b800a7fc4e018398a7ae4cda2fd84f` |
| `previews-isolados/wrangler.eventos.toml`, confere com o cadastro | `978980b8399123b8321a263fe88ec67426a527d3956b58a62753aa5ea76fc0fc` |
| Perfil administrativo `cloudflare.json` | `508701e86ee8383abcbd5e6f4c09605662e907f3c69d93f126a79f9e21030262` |
| `cloudflare.json.backup-20261223-084657` | `9374a163a7458a49ef0c6381d79ed70dd6e61eb7565ecf1e49442f293de7df10` |
| `cloudflare.json.bak-20261221-113245` | `54e995986f98eadb73a5482b80055c76db47d646fdffbc612259958c4a2709bc` |
| Bundle local | `0d07c86093af325773cdbf1edd1a8e298c402c7d082a43aff6df73f96cee569d` |
| Arquivo JSON do plano proposto | `4bff12fa679d85ab97c217368f4cc65136e5382402792ea089772703e78b12ff` |
| Origem calculada para o escopo atual, 22 arquivos | `8f2b7c6b705f39b3d50ea933c84ed5a5187dedfe4d76a0765a3144e3a38ef2cf` |
| Origem calculada para o escopo proposto, 28 arquivos | `b4515231957cb51f70d74eaaeef13233621da62ff5ecbb8ebd537c3ae18a0866` |

O backup administrativo informado antecede a inclusão do perfil HML. A seção de Production do perfil atual coincide com a desse backup. O hash de origem usa a lista de pares caminho/SHA-256, ordenada pelo caminho e serializada como JSON compacto, conforme o código de referência local do Severino. A próxima validação gerenciada deve confirmar o hash sobre o cadastro efetivo.

## Worker ativo e D1 HML

O Severino confirmou antes e depois a versão `11efd01f-e6fb-45f9-bb8c-a611c403502f` com 100% do tráfego, a mesma registrada no relatório do Fluxo Único. A leitura da versão pela Cloudflare confirmou um único binding D1, `EVENT_DB` → `4eb5d268-6309-44c4-ab25-0fa270b08623`. O TOML usa esse UUID no perfil principal e no bloco de preview. O D1 é distinto dos bancos de Produção e do coordenador HML. A API confirmou nome e UUID do D1 e 13 tabelas de aplicação. A consulta de catálogo no D1 HML retornou zero linhas escritas e `changed_db=false`.

O catálogo HML não contém `event_guest_verify_receiver`, `event_guest_verify_inbox`, `event_cloud_grant_permits` nem o gatilho `event_cloud_clear_permit`. São pré-requisitos do candidato. O Severino gerou os planos D1 abaixo sobre o destino HML. Nenhuma migração foi aplicada.

A consulta posterior do D1 extraiu somente o DDL de 23 objetos de aplicação, com zero escritas. Em SQLite descartável, reproduzi o esquema ativo, apliquei a 001 duas vezes e confirmei que a identidade do receptor persistiu. A 002 criou os objetos esperados. Com uma sessão sintética, a pausa iniciou a revogação e removeu o permit. O rollback restaurou exatamente a definição remota do gatilho de encerramento e preservou a tabela de permits, seu registro de ensaio e a identidade da 001. Os checks de integridade passaram. A nova chamada gerenciada ainda retornou `VALIDACAO_WRANGLER_FALHOU` com o perfil em 21 arquivos.

| Revisão | SHA-256 SQL | Origem do plano D1 |
| --- | --- | --- |
| `event-preview/nuvem/recuperacao-eventos-001.sql` | `dcf2d4dfd6f88df6e33ed8863f30e4c89159099794c8b9795c98972da5ee59c6` | `825cf5a0c0244d47223542f33b7b025e33d3024461cec86608dda02b70c68b4b` |
| `event-preview/nuvem/recuperacao-routeros-002.sql` | `7db2cf33e60c84006dbbd5ebbf18c8404cb0b614d651a4f2caa41fc2f063e859` | `ee5bfec970ffe97cbbb73928780cb7cf36817cdc45f8f1bb5e7101a5e40b2964` |

## Próxima execução

1. O operador autorizado deve cadastrar as seis dependências no perfil HML e preservar os caminhos relativos e o backup. Deve reconciliar o TOML com a versão ativa. O manifesto traz um ID de dispositivo simulado e omite variáveis remotas de operação. Avaliar `keep_vars = true` após conferir os valores declarados, pois variáveis presentes no TOML ainda podem ser atualizadas. Se o TOML mudar, cadastrar o novo SHA-256 e recalcular o plano.
2. Rodar `severino_cloudflare_validar({obra:"flashwifi", ambiente:"homologacao"})`. Guardar o plano retornado e confirmar o destino, o hash de origem, o Worker ativo e o D1. Se o snapshot completo ainda falhar, coletar o stderr pelo canal administrativo, preservando os controles de execução.
3. Após fiscalização e autorização específica para cada operação, aplicar as revisões 001 e 002 no D1 de Eventos HML e conferir o catálogo e o runtime. Só depois, em etapa separada, o comando de publicação será `severino_cloudflare_publicar({obra:"flashwifi", ambiente:"homologacao", sessao:"<sessão desta etapa>", autorizacaoId:"<autorização externa vinculada ao plano validado>"})`.

A missão não executou deploy remoto, não alterou `flashwifi-api`, bindings de Production ou secrets, não consultou o banco de Produção e não consumiu autorizações. O perfil administrativo e os backups foram apenas lidos.

