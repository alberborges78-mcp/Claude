# FlashWiFi · Mapa de bindings de produção e Previews

| Escopo | Worker | D1 alvo | Service bindings |
|---|---|---|---|
| Production de produção | flashwifi-api | DB → flashwifi-db, `bd059dc4-7d8a-4a2a-b85c-e6a617c180a8` | Mantém o manifesto original sem `EVENTS_*`. |
| Previews Base de produção | flashwifi-api | **Sem D1**. Atualmente Alber observou DB → banco de produção. | Nenhum. Manter criação de novos Previews suspensa até retirar os vínculos indevidos e tratar os existentes. |
| Endpoint persistente HML | flashwifi-api-homologacao | DB → flashwifi-db-preview, `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b` | Os três bindings abaixo apontam ao Worker de Evento HML implantado. A nova revisão precisa ser comprovada. |
| Previews Base do coordenador HML | flashwifi-api-homologacao | DB → o mesmo UUID HML, **explícito em previews**. Atualmente Alber observou DB → banco de produção. | Os mesmos três, explícitos em previews.services. O destino é o Worker de Evento HML persistente. |
| Endpoint persistente de Evento HML | flashwifi-eventos-hml-1214 | EVENT_DB → flashwifi-eventos-hml-1214, `4eb5d268-6309-44c4-ab25-0fa270b08623` | Nenhum service binding adicional. Exporta EventEdge, EventAdministration e EventGuest. |
| Previews Base de Evento HML | flashwifi-eventos-hml-1214 | EVENT_DB → o mesmo UUID de Evento, **explícito em previews**. Atualmente Alber observou ausência de binding. | Nenhum. Usa modo exclusivo, entrada direta pública protegida pelo contrato e device ID sintético separado. |

## Dependências do coordenador

| Binding | Worker de destino | Entrypoint | Contrato |
|---|---|---|---|
| EVENTS_ADMIN | flashwifi-eventos-hml-1214 | EventAdministration | Gestão de eventos, contratos e convidados no EVENT_DB. |
| EVENTS_GUEST | flashwifi-eventos-hml-1214 | EventGuest | Verificação privada e recuperação de resultado no EVENT_DB. Usa a inbox da revisão 001 e a outbox no DB coordenador. |
| EVENTS_EDGE | flashwifi-eventos-hml-1214 | EventEdge | Readiness, fila, ACK, recover, permit, manutenção e vínculo físico. Usa a tabela de permits e triggers da 002 em EVENT_DB. |

O coordenador é construído por worker-hml.mjs e falha com 503 se algum dos três bindings estiver ausente. O edge RouterOS aponta para o hostname fixo do HML coordenado e as rotas integradas comparam a origem exata em worker.js. Uma URL de Preview de branch serve para verificação isolada de código e bindings, mas o contrato atual do RouterOS exige o hostname HML persistente para o ensaio físico. Um service binding sempre resolve o Worker implantado e seus recursos efetivos. A configuração Base do Worker de destino não altera esse encaminhamento. [Worker local](worker.js) · [Entrypoints de Evento](event-preview/nuvem/worker-web.mjs) · [Builder do edge](routeros/edge-eventos-hml.mjs) · [Isolamento Cloudflare](https://developers.cloudflare.com/workers/previews/resources/)

DB e EVENT_DB dos Previews HML são recursos de teste **compartilhados** com os HML persistentes propostos e com outros Previews que tenham os mesmos IDs. Para ensaio físico, parar escritas paralelas e usar identidades sintéticas. Um branch que precise de independência também em relação ao HML requer D1 e Worker alvo dedicados, com nova verificação da cadeia. ASSETS continua sendo binding estático. BB_MTLS, relays reais, cron e credenciais de pagamentos ou WhatsApp ficam fora do candidato HML de bancada. O candidato configura PAYMENT_PROVIDER=disabled. Verificar que os ambientes remotos não têm credenciais de saída reais, inclusive para rotas de reconciliação. [Manifestos candidatos](previews-isolados)
