# FlashWiFi · Inspeção do EventGuest em HML

**23/12/2026 · Inspeção encerrada.** Os dois GETs retornaram HTTP 401. A proteção por login administrativo foi observada em HML. A interface autenticada, o estado atual do evento e o valor da flag ZapZap na versão em tráfego ficaram sem confirmação remota.

## GETs em homologação

| Método e URL | Resposta observada |
| --- | --- |
| GET `https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/convidados/` | **401 Unauthorized**, `application/json`, `{"error":"admin_unauthorized"}` |
| GET `https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/convidados/dados` | **401 Unauthorized**, `application/json`, `{"error":"admin_unauthorized"}` |

As duas sondagens sem credenciais ocorreram às 11h22 e 11h23 de São Paulo. Na repetição, ambas retornaram `WWW-Authenticate: Basic realm="Flash WiFi Admin", charset="UTF-8"`. O acesso administrativo HML autenticado estava indisponível para esta inspeção.

No código local, o coordenador autentica o operador antes de encaminhar ao binding privado `EVENTS_ADMIN → EventAdministration`. A primeira rota serve o painel **Cadastro de convidados**. A segunda consulta o banco e retorna `{events, ready, publicOrigin}`. Cada evento contém `id`, `name`, `starts`, `ends`, `state`, `ends_at`, `guests`, `active`, `pending` e `expired`. `pending` conta todas as sessões ainda abertas, incluindo as ativas. O painel aceita `?evento=<id>` para filtrar a lista na interface. `ready` agrega a prontidão do fluxo legado ou do fluxo único e não permite inferir o estado da flag ZapZap. [Autenticação e encaminhamento](worker.js#L1082) · [Entrypoints](event-preview/nuvem/worker-web.mjs#L19) · [Consulta administrativa](event-preview/nuvem/convidados.mjs#L101) · [Painel](event-preview/nuvem/convidados-admin.html#L84)

## Evento HML Cortesia 175924

O relatório administrativo de 14/12/2026 registra **HML Cortesia 175924** gravado sem cobrança e recuperado após recarga em HML. O ensaio funcional posterior identifica o alvo como `d502b3eb-78a6-4298-acb3-90e470fcc99d` e reproduz esse nome e ID em um registro sintético. O GET de dados desta rodada parou no login, portanto publicação, vigência, encerramento e contagens do evento remoto continuam indeterminados. [Registro administrativo](RELATORIO_HML_EVENTOS_ADMIN.md#L20) · [Identificação do alvo no ensaio funcional](RELATORIO_HOMOLOGACAO_FUNCIONAL_EVENTOS_HML.md#L5)

## Formulário e validação

Os campos abaixo foram conferidos no template local e no handler compartilhado pelos fluxos de convidados.

| Campo | Interface | Validação no servidor |
| --- | --- | --- |
| Nome (`name`) | Obrigatório, até 100 caracteres. | Remove espaços das pontas e reduz sequências de espaços comuns. Exige de 2 a 100 caracteres e pelo menos uma letra Unicode. Rejeita caracteres da categoria Unicode “Outros”, incluindo controles, e os sinais `<` e `>`. |
| WhatsApp com DDD (`phone`) | Obrigatório, `type="tel"`, até 22 caracteres. | Aceita entrada de até 22 caracteres com dígitos e pontuação telefônica permitida. Remove a formatação e acrescenta `55` se houver 11 dígitos. Exige celular brasileiro com DDD e prefixo móvel 9. |
| Aceite para acesso ao Wi-Fi (`terms`) | Caixa obrigatória. O texto autoriza o uso dos dados para confirmar o acesso ao Wi-Fi do evento. | Exige o booleano `true`. Após validação do código, registra a versão do termo `2026-12-14` e o horário da verificação. |
| Aceite para contato futuro (`contact`) | Caixa opcional, inicialmente desmarcada. | O JSON exige booleano e aceita `false`. O cadastro confirmado guarda telefone em claro e data de aceite para contato futuro somente com `true`. |
| Código (`code`) | Obrigatório na etapa de validação, seis dígitos. | Exige string de seis dígitos. Confere o mesmo formulário, sessão e vínculo da solicitação. |

Quando a solicitação chega à validação do formulário, dados inválidos retornam HTTP 400 com `invalid_form`. Formato inválido do código retorna HTTP 400 com `invalid_code`. [HTML do portal](event-preview/nuvem/convidados-portal.html#L29) · [Normalização e aceite](event-preview/nuvem/convidados.mjs#L62) · [Validação e persistência](event-preview/nuvem/convidados.mjs#L236)

## Endpoints de código no contrato local

| Fluxo | Solicitar | Validar |
| --- | --- | --- |
| Coordenado em `https://flashwifi-api-homologacao.alberborges78.workers.dev` | `POST /fluxo-evento/<id>/request` | `POST /fluxo-evento/<id>/verify`. Com o protocolo de recuperação habilitado, `POST /fluxo-evento/<id>/verify-v1` vincula o pedido corrente a um identificador de operação para deduplicar a validação. |
| Legado em `https://flashwifi-eventos-hml-1214.alberborges78.workers.dev` | `POST /convidados/<id>/request` | `POST /convidados/<id>/verify`. |

Os dois fluxos exigem sessão do navegador em `X-Event-Session`, evento disponível e vínculo do aparelho. O legado exige prova no corpo e origem do próprio portal. O coordenado usa o vínculo confirmado pelo executor, a origem configurada e o binding privado `EVENTS_GUEST → EventGuest`. A entrada pública direta de Eventos é bloqueada quando o modo exclusivo ou o executor compartilhado estão ativos. As rotas de código foram identificadas por leitura do código. [Roteamento no coordenador](worker.js#L1214) · [Origem e execução do fluxo único](event-preview/nuvem/fluxo-unico.mjs#L93) · [Roteamento em Eventos](event-preview/nuvem/worker-web.mjs#L19)

## Como evita envio duplicado

- O portal mantém uma operação pendente por vez e desabilita o botão durante a requisição. No servidor, uma instrução SQL condicional reserva o estado `sending` antes do contato com o provedor. A tabela impõe unicidade por evento e MAC, telefone protegido e sessão do navegador. Pedidos concorrentes que não conseguem a reserva retornam o estado existente, quando aplicável, ou HTTP 409 com `limited`.
- A mesma reserva permite até três envios por aparelho no evento. Um reenvio exige intervalo mínimo de 60 segundos, ausência de concessão e código expirado ou em estado que permita nova tentativa. O código vale por até 180 segundos, limitado ao fim do evento, e tem cinco tentativas.
- A atualização da entrega usa o identificador da reserva e exige o estado `sending`. Uma resposta incerta do provedor pode ficar em `queued`. A proteção controla chamadas concorrentes e reenvios pelo aplicativo. A entrega final depende do provedor.
- Na validação, um lote transacional consome o código uma única vez e vincula a concessão e o convidado à mesma reserva. Suspender ou encerrar o evento invalida os códigos pendentes. [Bloqueio na interface](event-preview/nuvem/convidados-portal.html#L132) · [Reserva e consumo](event-preview/nuvem/convidados.mjs#L242) · [Restrições e gatilhos](event-preview/nuvem/convidados.sql#L6) · [Adaptador ZapZap](event-preview/nuvem/zapzap-nuvem.mjs#L7)

## ZapZap e testes sem WhatsApp real

- **Flag legada `EVENT_OPEN_ENABLE_ZAPZAP`.** A evidência histórica da versão HML de Eventos `11efd01f-e6fb-45f9-bb8c-a611c403502f` registra `false`. O manifesto local inspecionado omite essa variável. Pelo código, envio legado exige o valor literal `'true'` e configuração válida do ZapZap. O valor efetivo na versão atual de Eventos ficou sem confirmação. O fluxo único usa a flag própria `EVENT_SINGLE_ENABLE_ZAPZAP` para envio real. [Registro histórico](RELATORIO_HML_EVENTO_FLUXO_UNICO.md#L7) · [Manifesto local](previews-isolados/wrangler.eventos.toml) · [Guardas de envio](event-preview/nuvem/convidados.mjs#L32)
- **Simulação do fluxo único.** Com o fluxo habilitado e o aparelho vinculado, o evento deve coincidir com `EVENT_SINGLE_SIM_EVENT` e ter `EVENT_SINGLE_SIM_SECRET` no formato aceito. O handler restringe o cadastro a dois números sintéticos predefinidos, deriva um código de teste determinístico e marca a reserva como `sent` sem chamar o provedor. A execução ainda passa pelo cadastro e pela concessão, com gravações em D1. A presença da simulação no código foi confirmada por leitura. [Ativação e vínculo](event-preview/nuvem/convidados.mjs#L171) · [Reserva simulada](event-preview/nuvem/convidados.mjs#L236)
- **Prova de vínculo legado.** Com `EVENT_OPEN_ENABLE_BINDING=true`, configuração de vínculo válida e envio desligado, o aparelho pode chegar a `bound_no_send`. Solicitar ou validar após o vínculo retorna HTTP 503, sem criar código ou concessão de rede. [Modo de prova](RELATORIO_HML_PORTAL_SEM_PC.md#L22) · [Bloqueio no handler](event-preview/nuvem/convidados.mjs#L231)
- **Teste local isolado.** A suíte injeta gerador e remetente falsos com banco SQLite descartável. Há cenários de prova de vínculo com envio desabilitado e de fluxo completo com convidados e executor simulados. O ensaio anterior com o ID solicitado registrou zero tentativas de rede externa no cenário identificado. Nesta rodada, os testes foram inspecionados por leitura. [Arquivo de testes](event-preview/nuvem/convidados.test.mjs#L45) · [Cenário de prova](event-preview/nuvem/convidados.test.mjs#L521) · [Resultado histórico](RELATORIO_HOMOLOGACAO_FUNCIONAL_EVENTOS_HML.md#L29)

Nesta inspeção, foram emitidos somente GETs para as duas URLs administrativas. Houve zero POSTs, convidados criados, códigos gerados ou mensagens enviadas. Nenhum SQL foi enviado ao D1. Nenhum Worker, binding ou variável foi alterado e nenhum deploy foi feito.
