# Flashwifi · Verificação remota HML

**Auditoria parcial em 23/12/2026.** O coordenador foi confirmado remotamente com 100% do tráfego na versão `b8b02a02-b828-4672-ac19-f53ebeb6f2c9`. O terminal desta auditoria não recebeu a autenticação já validada no Wrangler. Os metadados em tráfego e os dados do evento seguem pendentes.

## Revalidação com Wrangler 4.177.0, 11h03–11h05 (São Paulo)

- `severino_cloudflare_status` (`flashwifi/homologacao`) confirmou o Worker `flashwifi-api-homologacao`, versão `b8b02a02-b828-4672-ac19-f53ebeb6f2c9`, com `100%` do tráfego.
- A instalação local do Wrangler 4.177.0 foi localizada e executada. No terminal desta auditoria, `CLOUDFLARE_API_TOKEN` estava ausente nos escopos `Process`, `User` e `Machine` e no `.env` da raiz. O `whoami` saiu com código `1` e informou que a sessão disponível havia expirado e não pôde ser renovada em modo não interativo.
- `deployments status` para os dois Workers e `d1 info` para `DB` e `EVENT_DB` saíram com código `1` por falta de autenticação nessa sessão. O painel da Cloudflare também ficou inacessível. O acesso de navegador local estava indisponível e a ferramenta alternativa foi recusada antes da execução pela política de aprovação `never`.
- O SELECT do evento permaneceu preparado, sem envio ao D1. Não há contagens remotas atuais nem resposta da API com os campos `rows_written` e `changed_db`.

## Revalidação em 23/12/2026, 10h56–10h57 (São Paulo)

- `severino_cloudflare_status`, com `obra=flashwifi` e `ambiente=homologacao`, retornou `flashwifi-api-homologacao`, versão `b8b02a02-b828-4672-ac19-f53ebeb6f2c9`, com `100%` do tráfego. A lista de obras autorizadas apresentou somente `flashwifi` para este projeto, sem perfil separado para o Worker de Eventos.
- `CLOUDFLARE_API_TOKEN` estava ausente no processo PowerShell, nos escopos Windows `User` e `Machine` e no `.env` da raiz. A sondagem sem credencial a `GET /client/v4/user/tokens/verify` falhou antes da resposta HTTP, com erro TLS do Schannel `SEC_E_NO_CREDENTIALS`. A verificação autenticada do token segue pendente.
- O Desktop Commander listou o dispositivo conectado. A tentativa de verificar somente a presença da variável nesse dispositivo foi recusada antes da execução, pois a ferramenta exige aprovação e a sessão tem política de aprovação `never`.
- O módulo de entrada de Eventos exporta `EventAdministration`, `EventGuest` e `EventEdge` como classes `WorkerEntrypoint`. O manifesto HML aponta os três bindings para essas exportações em `flashwifi-eventos-hml-1214`. A inspeção confirma a configuração local. A confirmação na versão efetivamente em tráfego segue pendente. [Módulo de entrada](event-preview/nuvem/worker-web.mjs#L19) · [TOML HML](previews-isolados/wrangler.hml.toml#L22)
- Apenas o status remoto do coordenador foi obtido nesta revalidação. Nenhum SELECT foi enviado, nenhum teste local foi repetido e nenhum recurso remoto foi alterado.

## Revalidação em 23/12/2026, 10h58–10h59 (São Paulo)

- O `GET /client/v4/user/tokens/verify` via Node.js chegou à Cloudflare e retornou HTTP `400`, código `1001` e `Missing "Authorization" header`. Isso confirma a conectividade por esse cliente. O token continuava ausente nos escopos `Process`, `User` e `Machine`, portanto a autenticação e as consultas protegidas continuam pendentes. [Verificação de token](https://developers.cloudflare.com/api/user/tokens/methods/verify/)
- A listagem detalhada do Severino voltou a apresentar somente `flashwifi` para o projeto. A integração de navegador estava indisponível, de modo que o painel Cloudflare também não pôde ser consultado nesta sessão.
- O SELECT permanece preparado para o UUID HML de Eventos. A API D1 usa `POST` para enviar o SQL. O conteúdo da consulta preparada é de leitura e a resposta documentada permite verificar `rows_written` e `changed_db`. Nenhuma consulta SQL foi enviada. [Consulta D1](https://developers.cloudflare.com/api/d1/methods/query/)

## Comparação remota com Production, 11h05–11h06 (São Paulo)

- `severino_cloudflare_status` (`flashwifi/producao`) retornou `flashwifi-api`, versão `991d0e44-f501-4a81-a380-a65dcddf575c`, com `100%` do tráfego. A comparação com `flashwifi-api-homologacao` confirma Workers e versões ativos distintos. Essa consulta leu somente o status de deployment de Production.
- A listagem de obras do Severino continuou mostrando um único perfil FlashWiFi, cujo ambiente de homologação retorna o coordenador. Os bindings em tráfego e os metadados D1 continuam pendentes.

## Evidências por requisito

| Requisito | Resultado |
| --- | --- |
| Worker `flashwifi-api-homologacao` | **Confirmado remotamente.** O Severino retornou a versão `b8b02a02-b828-4672-ac19-f53ebeb6f2c9` com 100% do tráfego no perfil `flashwifi/homologacao`. |
| Worker `flashwifi-eventos-hml-1214` | **Pendente nesta rodada.** O histórico registrou a versão `11efd01f-e6fb-45f9-bb8c-a611c403502f` com 100% do tráfego. O perfil ativo do Severino agora aponta para o coordenador e o Wrangler não conseguiu autenticar a nova leitura de Eventos. [Evidência histórica](RELATORIO_CODEX_HML_EVENTOS.md) |
| Service bindings do coordenador | **Confirmados somente no TOML.** `EVENTS_ADMIN → EventAdministration`, `EVENTS_GUEST → EventGuest` e `EVENTS_EDGE → EventEdge`, todos com destino `flashwifi-eventos-hml-1214`. Os bindings da versão em tráfego não foram lidos. [TOML HML](previews-isolados/wrangler.hml.toml) |
| D1 do coordenador | **Confirmado no perfil e no TOML.** `DB → 5ab15dac-6a0d-49a3-9d99-8b2d6e66167b`. Falta conferir os metadados da versão ativa. |
| D1 de Eventos | **Confirmado no TOML e na leitura histórica.** `EVENT_DB → 4eb5d268-6309-44c4-ab25-0fa270b08623`. A leitura atual da versão ativa está pendente. [TOML de Eventos](previews-isolados/wrangler.eventos.toml) |
| Evento `d502b3eb-78a6-4298-acb3-90e470fcc99d` | **Pendente.** A sessão não enviou SELECT remoto. Existência, convidados, sessões, códigos pendentes, publicação e encerramento seguem sem confirmação atual. |
| Isolamento de Production | **Confirmado para os deployments dos coordenadores e para os manifestos locais.** Production serve `flashwifi-api` na versão `991d0e44-f501-4a81-a380-a65dcddf575c`. Os UUIDs dos dois D1 HML são distintos do UUID principal de Production `bd059dc4-7d8a-4a2a-b85c-e6a617c180a8` no manifesto. O isolamento de todos os bindings efetivos de HML continua pendente. [TOML Production](previews-isolados/wrangler.production.toml) |

## Acesso necessário para concluir a leitura

A conclusão depende de acesso, no terminal da auditoria, à sessão já autenticada para a conta `25d568322ce00fab6da4e52ba223f66f`. São necessárias as leituras de deployments, versões e D1. [Deployments](https://developers.cloudflare.com/api/workers/deployments/methods/list/) · [Versão e bindings](https://developers.cloudflare.com/api/workers/versions/methods/get/) · [Consulta D1](https://developers.cloudflare.com/api/d1/methods/query/)

Às 11h06 (São Paulo), a nova verificação com `wrangler whoami` voltou a sair com código `1`. A variável permanecia ausente nos escopos `Process`, `User` e `Machine`, e o Desktop Commander não encontrou sessões de terminal ativas que pudessem ser reutilizadas. A auditoria remota ficou bloqueada neste ambiente.

## Próxima leitura

1. Consultar deployments dos dois Workers HML e abrir os metadados de todas as versões com tráfego. Conferir cada destino de service binding, os nomes de entrypoint e os UUIDs D1. Se divergirem, registrar e interromper antes do SELECT.
2. Consultar exclusivamente o UUID `4eb5d268-6309-44c4-ab25-0fa270b08623` com o SELECT abaixo. Os convidados são contados sem revelar nomes ou telefones. O agregado distingue sessões ativas válidas, outras sessões ainda abertas e sessões fechadas. Códigos pendentes incluem os estados `sending`, `sent` e `queued` ainda válidos nos fluxos aberto e legado.
3. Guardar os resultados da consulta e os metadados de auditoria com `rows_written=0` e `changed_db=false`.

```sql
WITH target AS (
  SELECT 'd502b3eb-78a6-4298-acb3-90e470fcc99d' AS id, unixepoch() AS now
)
SELECT
  t.id,
  r.id IS NOT NULL AS registro_encontrado,
  r.name AS nome,
  r.starts AS inicio_cadastrado,
  r.ends AS fim_cadastrado,
  a.event IS NOT NULL AS publicado_no_fluxo_de_convidados,
  e.state AS estado_operacional,
  e.starts_at AS inicio_operacional_epoch,
  e.ends_at AS fim_operacional_epoch,
  e.changed_at AS ultima_transicao_epoch,
  CASE WHEN e.state = 'ended' THEN e.changed_at END AS encerrado_em_epoch,
  (SELECT count(*) FROM event_open_guests AS g WHERE g.event = t.id) AS convidados,
  (SELECT count(*) FROM event_cloud_sessions AS s
    WHERE s.event = t.id AND s.state = 'active' AND s.expires_at > t.now) AS sessoes_ativas_validas,
  (SELECT count(*) FROM event_cloud_sessions AS s
    WHERE s.event = t.id AND s.state <> 'closed') AS sessoes_nao_fechadas,
  (SELECT count(*) FROM event_cloud_sessions AS s
    WHERE s.event = t.id AND s.state = 'closed') AS sessoes_fechadas,
  (SELECT count(*) FROM (
    SELECT event, state, expires_at FROM event_open_codes
    UNION ALL
    SELECT event, state, expires_at FROM event_cloud_guest_codes
    UNION ALL
    SELECT event, state, expires_at FROM event_cloud_otp
  ) AS c WHERE c.event = t.id AND c.expires_at > t.now
    AND c.state IN ('sending','sent','queued')) AS codigos_pendentes_validos
FROM target AS t
LEFT JOIN event_admin_records AS r ON r.id = t.id
LEFT JOIN event_open_admissions AS a ON a.event = t.id
LEFT JOIN event_cloud_events AS e ON e.id = t.id;
```

## Registro de não escrita

| Evidência | Resultado |
| --- | --- |
| SQL enviado ao D1 nesta rodada | `0` instruções. |
| `rows_written` do SELECT do evento | Sem resposta remota. A consulta ficou pendente. |
| `changed_db` do SELECT do evento | Sem resposta remota. A consulta ficou pendente. |
| Consulta histórica de catálogo do D1 de Eventos | `rows_written=0` e `changed_db=false` na leitura de catálogo documentada. [Evidência histórica](RELATORIO_CODEX_HML_EVENTOS.md) |

Nesta rodada não houve escrita em D1, criação de códigos, WhatsApp, concessão de acesso, encerramento, deploy ou alteração de configuração. A única consulta relativa a Production foi a leitura de status do Worker `flashwifi-api`.
