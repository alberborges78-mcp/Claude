# FlashWiFi · Relatório de isolamento dos Previews · etapa 10B.3

**Parecer — NÃO APTOS PARA HOMOLOGAÇÃO FÍSICA.**

Alber observou DB de produção nos Previews Base de flashwifi-api e flashwifi-api-homologacao, e nenhum binding no Preview Base de flashwifi-eventos-hml-1214. Isso comprova uma configuração Base insegura nos dois primeiros e incompleta no terceiro. Ainda faltam os metadados dos Previews individuais e dos deployments com tráfego. A API respondeu HTTP 401, código 10000, para consultas GET de deployments dos dois Workers HML com a sessão local disponível. Nenhuma credencial foi renovada. Nenhuma conexão D1 remota foi feita.

## Como a divergência surgiu

O nível superior do Wrangler configura o Worker implantado. `[previews]` configura recursos para Previews de branch, enquanto Previews Base no painel provê valores iniciais que podem ser importados e editados separadamente. O recurso `preview_urls` governa URLs de versão, e `preview_database_id` governa o alvo de Wrangler dev. Nenhum dos dois substitui o bloco de branch Previews. Os manifestos locais ativos anteriores não declaravam `previews`. Isso explica por que ler apenas os UUIDs top-level não evidencia isolamento. A origem exata da configuração insegura no painel precisa ser apurada no histórico de mudanças. [Configuração dos Previews](https://developers.cloudflare.com/workers/previews/configuration/) · [Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/) · [Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/)

### Inventário dos manifestos e builders

| Arquivos ou grupo | Resultado |
|---|---|
| wrangler.production.toml | DB de produção, cron e BB, preview_urls=false. Sem previews. Esse flag não remove os bindings perigosos observados no Previews Base. |
| wrangler.preview.toml e wrangler.bb.preview.toml | Mesmo Worker HML, mesmo UUID de teste e mesmos três service bindings no nível superior, sem previews. Ambos declaram cron. A variante BB usa relay sandbox, mas reutiliza o identificador BB_MTLS de produção. Está fora do candidato de bancada. |
| event-preview/nuvem/wrangler.homologacao.toml | EVENT_DB HML declarado no nível superior, sem previews. EVENT_SHARED_EDGE=false. |
| bb-producao-candidato/worker e backup-fonte-antes-publicacao | Três perfis do candidato anterior e um backup apontam para o UUID de produção. São referências históricas e ficam fora das ações de Preview. |
| BACKUP_EVOLUCAO_STARLINK_20261207-005645 | Cópias históricas de produção e preview HML, sem previews. |
| .wrangler/fluxo-unico-upload | Manifesto gerado de Evento com EVENT_DB HML de nível superior. Sem previews. Staging legado fica fora de eventual execução. |
| worker-hml.mjs, worker.js e worker-web.mjs de Evento | Entrada coordenada exige EVENTS_EDGE, EVENTS_GUEST e EVENTS_ADMIN. As classes do Worker Evento correspondem aos entrypoints declarados. O destino do service binding é o Worker implantado, não o Preview de branch. |
| routeros/edge-eventos-hml.mjs e event-preview/nuvem/gerar-hotspot-fluxo-unico.mjs | Builder do edge e gerador do portal Hotspot exigem a origem persistente HML. URLs de branch não substituem essa origem no teste físico. O portal ainda exibe o link externo de Status, que fica fora do roteiro controlado. |

## Correção preparada e verificada localmente

Preservei os Wrangler originais e preparei três candidatos em `previews-isolados/`. Produção conserva o comportamento top-level, com caminhos relativos ajustados à subpasta, Base vazia e UUID de teste separado para a seleção de D1 do dev remoto. Os dois candidatos HML declaram UUIDs de teste explícitos em Previews Base. O coordenador declara os três service bindings exigidos, sem DB de produção, cron ou BB_MTLS. Evento declara EVENT_DB, modo privado compartilhado e device ID de Preview distinto. Os três TOML passaram pelo JSON Schema do Wrangler 4.176.2 disponível no ambiente. O verificador local compara UUIDs, tipos e destinos exatos, inclusive o salto do coordenador ao Worker de Evento. [Mapa](MAPA_BINDINGS_PRODUCAO_HML.md) · [Validador](previews-isolados/validate.py)

## Compatibilidade dos schemas

1. O SQLite do coordenador foi criado a partir de schema-preview.sql, extensões de plano, checkout, pagamento, contatos, telemetria, manual, ativos, portal e custos, mais modalidade-hml.sql e recuperacao-pago-001.sql. A validação leu estruturas representativas da modalidade, outbox e fila.
2. O banco de Evento foi criado a partir de eventos.sql, portal, administração, contrato, convidados, fluxo único e recuperacao-eventos-001.sql. A validação cobriu sessões, permits, triggers, identidade/inbox do verificador e registros administrativos. Confirmou schema pré-002 sem permits e schema atualizado com a migração local. Aplicar 002 exige identificar se a base parte do esquema anterior ou já usa eventos.sql atual.
3. As consultas representativas falharam ao trocar os dois bancos. Isso comprova incompatibilidade funcional de troca e que o UUID correto importa. Um banco de produção pode compartilhar tabelas do coordenador, então mera compatibilidade de tabela jamais comprova isolamento. Schemas remotos, constraints, triggers e versões dos Workers estão pendentes dos passos de leitura autenticada. [Plano](PLANO_CORRECAO_CLOUDFLARE.md)

## Testes

`npm.cmd test` passou com **240/240 e código 0**. São 227 Node, 2 agente, 2 perfis preexistentes e 9 novos de isolamento. Os novos casos cobrem base produtiva sem bindings, UUID produtivo sob alias HML em ambos os escopos, ID de dev remoto, service binding ausente ou saltando a produção, Evento sem D1, flags e recursos indevidos e dois schemas descartáveis em SQLite. O agente manteve o ResourceWarning preexistente do HTTPError fictício. [Testes](previews-isolados/test_isolamento.py) · [Log](RELATORIO_TESTES_ISOLAMENTO_PREVIEWS.log)

Nenhum deploy, mudança de bindings, ajuste de secrets ou migration remota foi executado. A aprovação para bancada exige confirmar a retirada dos vínculos inseguros nos Previews existentes, o mapa efetivo de todas as versões autorizadas, o schema nos dois UUIDs descartáveis e a revisão HML que atende ao novo executor.
