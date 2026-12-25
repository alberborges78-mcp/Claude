# FlashWiFi · Checkpoint 10B.2 do HML

**Estado — lote local conferido. Teste funcional bloqueado pela ausência de prova do ambiente publicado.**

## Caminho que precisa atender ao lote

O edge sanitizado aponta para `https://flashwifi-api-homologacao.alberborges78.workers.dev`. A mesma origem está em PAID_HOMOLOGATION_ORIGIN em worker.js. Os dois manifestos preview usam worker-hml.mjs, que exporta coordinatedWorker de worker.js. Na modalidade Evento, esse Worker recebe as rotas /device/queue, /device/ack, /device/recover e /device/permit com source=event. O backend que precisa corresponder à correção do reboot é **flashwifi-eventos-hml-1214**, servido privadamente ao coordenador pelo binding **EVENTS_EDGE → EventEdge**. O entrypoint delega a sharedEdge e às funções de fila.mjs. O standalone é validado pelo parser e fica fora deste ensaio integrado.

| Recurso | Declaração nos arquivos locais | Estado efetivo |
|---|---|---|
| Coordenador `flashwifi-api-homologacao` | DB → flashwifi-db-preview, `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`. | Versão ativa e binding sem confirmação. |
| Evento `flashwifi-eventos-hml-1214` | EVENT_DB → flashwifi-eventos-hml-1214, `4eb5d268-6309-44c4-ab25-0fa270b08623`. | Versão ativa, binding e estado do esquema 002 sem confirmação. |
| Bindings do coordenador | EVENTS_EDGE → EventEdge, EVENTS_ADMIN → EventAdministration, EVENTS_GUEST → EventGuest. Todos apontam ao Worker de Evento acima. | Nomes, ambiente, entrypoints e destino publicado sem confirmação. |
| Referência local de produção | `flashwifi-api` usa flashwifi-db, `bd059dc4-7d8a-4a2a-b85c-e6a617c180a8`. | O identificador veio do manifesto. Nenhuma consulta de banco de produção foi feita. |
| Gatilhos e condições | Ambos os previews declaram cron de um minuto. O manifesto de Evento declara EVENT_SHARED_EDGE=false, enquanto sharedEdge exige true. O preview BB indica sandbox e relay HML. | Ausência de integração real e cron e valor efetivo de EVENT_SHARED_EDGE não comprovados. |

Fontes da tabela. [Manifesto preview](wrangler.preview.toml) · [Preview BB](wrangler.bb.preview.toml) · [Manifesto Evento](event-preview/nuvem/wrangler.homologacao.toml) · [Referência produção](wrangler.production.toml) · [Entrada privada](event-preview/nuvem/worker-web.mjs)

## Compatibilidade do contrato

- O coordenador local admite operações só na origem HML e usa a credencial exclusiva nas rotas de recover e permit. O binding encaminha o trabalho à autoridade de Evento, com manutenção na drenagem. [Worker coordenador](worker.js)
- A versão revisada da autoridade libera novamente uma recuperação de sessão aplicada cujo lease venceu **sem permit emitido**, mantendo o vencimento absoluto. Quando houve permit, o vencimento do lease segue para revogação. O executor revisto conserva o claim anterior até receber o permit, o que permite repetir o caminho sem reabrir tombstones. O par de versões deve ser comprovado, inclusive para eventual rollout com dois IDs ativos. [Fila D1](event-preview/nuvem/fila.mjs) · [Executor](event-preview/nuvem/executor-bancada.rsc) · [Hashes de fontes](MANIFESTO_LOTE_RECUPERACAO.md)
- Rodada local desta etapa em SQLite e testes de forma RSC. Os 68 testes de fila, modelo e builder passaram. A suíte completa de 231 é a evidência da rodada anterior. Essas provas cobrem a fonte local. A versão publicada e a capacidade de seus bancos ainda precisam de evidência operacional. [Testes SQLite](event-preview/nuvem/fila.test.mjs) · [Log completo anterior](RELATORIO_TESTES_RECUPERACAO_REBOOT.log)

## Bloqueio e evidência para liberar

1. Os dois conectores Severino responderam CLOUDFLARE_NAO_CONFIGURADO_PARA_OBRA. A consulta somente leitura GET /accounts à API Cloudflare com a sessão OAuth local retornou HTTP 403, código 9109. O cache registrava expiração anterior à consulta. Nenhuma credencial foi impressa nem renovada. A tentativa de abrir o painel pelo conector de navegador encontrou o host indisponível. O Wrangler local foi identificado como 4.176.2 e sua tentativa de log no diretório global recebeu EPERM.
2. Em acesso Cloudflare autenticado de leitura, registrar as versões com tráfego para **os dois Workers**, ID, percentual e data. Examinar os bindings por versão ativa, o roteamento da origem fixa e os gatilhos. Os caminhos de API para deployments e versão, ou as visualizações equivalentes no painel, são os meios de coletar essa evidência. Registrar apenas nomes, IDs, valores de flags permitidas e presença de credencial. [Deployments e versões Workers](https://developers.cloudflare.com/workers/wrangler/commands/workers/) · [API de deployment](https://developers.cloudflare.com/api/workers/deployments/methods/get/)
3. Associar cada versão ativa ao build registrado no pipeline ou à cópia identificada do bundle, com prova do comportamento de fila revisado. IDs de versões ou um nome de ambiente, isoladamente, não demonstram essa correspondência. Se houver versão parcial, comprovar todas as variantes que podem receber tráfego ou deixar o teste bloqueado.
4. Comprovar que os IDs efetivos de DB e EVENT_DB pertencem a bancos descartáveis de teste, que nenhuma rota administrativa ou caminho por service binding chega a produção e que conta, device ID, integrações, cron e credenciais são segregados. Conferir o esquema 002 em cópia autenticada e autorizada apenas do D1 descartável. A evidência deve incluir presença da tabela event_cloud_grant_permits e trigger event_cloud_clear_permit. Não consultar banco de produção para obter essa prova.
5. O dono do ambiente precisa disponibilizar consulta autenticada de leitura ou export sanitizado dos metadados listados. Até lá, manter o edge novo e os schedulers fora do equipamento e preservar a contenção da VLAN. A etapa atual preparou os procedimentos de parser e ensaio, sem iniciá-los. [Comandos de parser](COMANDOS_DRYRUN_LOTE_NOVO.md) · [Plano físico](PLANO_TESTE_FISICO_REBOOT.md)

Em uma sessão autenticada de leitura, usar os comandos abaixo ou os painéis Deployments, Bindings e Triggers. Substituir cada ID por uma versão com percentual ativo e repetir para todas as versões ativas. Conferir os D1 pelo UUID retornado no binding. Filtrar os metadados antes de exportar evidências, conservando somente nomes, tipos, flags não sensíveis, entrypoints e identificadores.

~~~powershell
wrangler deployments status --name flashwifi-api-homologacao --config wrangler.preview.toml --json
wrangler deployments status --name flashwifi-eventos-hml-1214 --config event-preview/nuvem/wrangler.homologacao.toml --json
wrangler versions view '<VERSAO_ATIVA_COORDENADOR>' --name flashwifi-api-homologacao --config wrangler.preview.toml --json
wrangler versions view '<VERSAO_ATIVA_EVENTO>' --name flashwifi-eventos-hml-1214 --config event-preview/nuvem/wrangler.homologacao.toml --json
~~~
