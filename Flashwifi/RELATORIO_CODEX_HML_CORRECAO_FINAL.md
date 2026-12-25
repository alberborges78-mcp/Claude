# Flashwifi · Correção final do escopo HML

**Validação gerenciada bloqueada.** A proposta de escopo com 27 fontes e um TOML passou no empacotamento local. O cadastro efetivo do Severino ainda contém 21 fontes e a validação oficial retornou `VALIDACAO_WRANGLER_FALHOU`. A autorização para a correção foi concedida nesta missão, mas o arquivo administrativo fica fora da área gravável desta execução. As ferramentas administrativas disponíveis expõem validação e consulta, sem uma operação para atualizar a lista de fontes.

## Escopo e hashes

Li integralmente o [plano proposto](.wrangler/codex-hml-eventos/plano-proposto.json), recalculei os 28 SHA-256 e reproduzi o empacotamento com o esbuild do Wrangler cadastrado. O bundle gerado com a lista proposta é idêntico ao bundle do grafo completo. Os caminhos abaixo foram acrescentados **ao escopo testado localmente**. No cadastro efetivo, as seis inclusões ainda estão pendentes.

| Arquivo | SHA-256 |
| --- | --- |
| `dashboard-page.mjs` | `922fb999bc5d0f9612d9d8935f6eedbebdfc08bd738c38031005f5b3e112b407` |
| `event-preview/contracts/core.mjs` | `bf755430c82f422883577398d83715f45755705c4d6635de01cfb1a63cb63e84` |
| `event-preview/contracts/pdf.mjs` | `ad4e063d67b4c3d8ae3d7d2896e19fa604b411ab197187b46ea0e805d5213c63` |
| `event-preview/contracts/template.mjs` | `4fc71b751299861bd63be861db0ee1648305a4b2da131a68b041de13f96c8f28` |
| `guest-verify-protocol.mjs` | `aee6097c31ee64db55ce98bbd26708565be44aaee540151cbad8c7eb160efbd0` |
| `starlink-ui.mjs` | `08ba388a90cdd32c2142a4c73abd3e563e457666a537d51e6e38f954d3132745` |

`admin-layout.mjs` importa `dashboard-page.mjs`, que importa `starlink-ui.mjs`. `admin-eventos.mjs` importa `core.mjs` e `pdf.mjs`; `contrato-revisado.mjs` importa `core.mjs` e `template.mjs`. `convidados.mjs` e `recuperacao-eventos.mjs` importam `guest-verify-protocol.mjs`.

| Item | SHA-256 |
| --- | --- |
| Origem do pacote proposto, 28 arquivos | `b4515231957cb51f70d74eaaeef13233621da62ff5ecbb8ebd537c3ae18a0866` |
| Origem do pacote do cadastro atual, 22 arquivos | `8f2b7c6b705f39b3d50ea933c84ed5a5187dedfe4d76a0765a3144e3a38ef2cf` |
| TOML HML `previews-isolados/wrangler.eventos.toml` | `978980b8399123b8321a263fe88ec67426a527d3956b58a62753aa5ea76fc0fc` |
| Wrangler 4.160.0 cadastrado | `d35986bcb0dc16bf6b9515fd2ba0d431b5705c80730702b764f0286a3b825414` |
| Bundle local | `0d07c86093af325773cdbf1edd1a8e298c402c7d082a43aff6df73f96cee569d` |
| JSON do plano proposto | `4bff12fa679d85ab97c217368f4cc65136e5382402792ea089772703e78b12ff` |
| Perfil administrativo e backup adicional | `508701e86ee8383abcbd5e6f4c09605662e907f3c69d93f126a79f9e21030262` |

## Backup

Criei uma cópia byte a byte no workspace em `.wrangler/codex-hml-eventos/cloudflare.json.backup-codex-20261223-092357-456` e conferi o hash contra o arquivo administrativo. O backup anterior `cloudflare.json.backup-20261223-084657` foi preservado. A comparação com o hash medido na inspeção inicial confirma que o arquivo administrativo, inclusive o perfil de Production, permaneceu intacto.

## Testes e diagnóstico

- `npm.cmd test` encerrou com código 0. Foram aprovados 227 testes em Node e 13 em Python, sem falhas.
- O runtime workerd confirmou que `EventAdministration`, `EventGuest` e `EventEdge` são alcançáveis via bindings privados. Respostas esperadas nos testes de fumaça de cada entrypoint: HTTP 200, 503 para GET em operação privada que exige POST, e 405 para POST em `/readiness`. A rota administrativa pública respondeu 404.
- O Wrangler cadastrado está em `C:/Users/Alecrim/AppData/Local/npm-cache/_npx/d77349f55c2be1c0/node_modules/wrangler/bin/wrangler.js`. A sessão consegue ler o pacote e resolver o caminho do entrypoint. O diretório temporário `C:/Users/Alecrim/AppData/Local/Temp` também é legível.
- O dry-run direto do Wrangler saiu com código 1. O esbuild registrou primeiro `Cannot read directory "../../..": Acesso negado` e, em seguida, `Could not resolve` para o entrypoint absoluto. A execução isolada do esbuild reproduziu o erro de leitura ancestral. A enumeração dos ancestrais via PowerShell/.NET passou, de modo que a evidência local é de falha da travessia durante a resolução nativa do esbuild. A mensagem não identifica qual controle do Windows produziu a negativa, nem comprova que o processo do Severino encontrou o mesmo erro.
- No snapshot restrito do perfil atual, independentemente da travessia local, faltam imports comprovados. A validação oficial do Severino retornou `VALIDACAO_WRANGLER_FALHOU` sem stderr. Ainda é necessário repetir a validação com as 27 fontes cadastradas. Se falhar, coletar o stderr pelo canal administrativo antes de considerar uma mudança de ferramentas ou permissões.
- O workerd junto ao Wrangler 4.160.0 aceita até a data de compatibilidade 2026-11-17. O teste de runtime com o workerd 1.20261217.1 já disponível passou com a data 2026-12-14 do TOML. A falha do dry-run direto ocorreu no build, antes desse teste de runtime. Nenhum controle de segurança foi desabilitado.

## Estado remoto e pendências

O Severino confirmou a versão `11efd01f-e6fb-45f9-bb8c-a611c403502f` com 100% do tráfego. O vínculo único `EVENT_DB` dessa mesma versão com o UUID HML `4eb5d268-6309-44c4-ab25-0fa270b08623` foi comprovado na consulta da missão anterior. A tentativa de repetir a leitura dos metadados nesta execução falhou durante a autenticação do Wrangler. O TOML HML mantém o UUID conferido e o banco foi preservado.

1. Pelo canal administrativo autorizado, acrescentar somente os seis caminhos a `obras.flashwifi.homologacao.arquivos`.
2. Rodar `severino_cloudflare_validar({obra:"flashwifi", ambiente:"homologacao"})` e confrontar o plano retornado com o destino e o hash de origem do pacote de 28 arquivos.
3. Em etapa separada, reconciliar as variáveis remotas do Worker com o TOML e tratar os pré-requisitos D1 001 e 002 registrados no [relatório anterior](RELATORIO_CODEX_HML_EVENTOS.md). A publicação depende da aprovação do plano oficial.

Nesta execução não houve deploy, migração remota, alteração em Production, alteração de secrets, alteração em `flashwifi-api` ou consumo de autorizações externas.
