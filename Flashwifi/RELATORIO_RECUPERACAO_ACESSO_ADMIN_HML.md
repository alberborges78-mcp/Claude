# FlashWiFi · Acesso administrativo em HML

**Inspeção de 23/12/2026.** A causa dos 401 desta rodada foi a ausência do cabeçalho `Authorization` nas sondagens. O coordenador respondeu com um desafio Basic. O acesso autenticado ao painel publicado e os valores atuais das duas flags ZapZap seguem pendentes por falta de credenciais autorizadas nesta sessão.

## Causa do HTTP 401

Às **11h29min57s de São Paulo**, executei os seguintes GETs anônimos, sem seguir redirecionamentos:

| URL | Resposta |
| --- | --- |
| `https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/convidados/` | **401** · `{"error":"admin_unauthorized"}` |
| `https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/convidados/dados` | **401** · `{"error":"admin_unauthorized"}` |

Ambos retornaram o desafio Basic do painel observado na [inspeção anterior](RELATORIO_INSPECAO_EVENTGUEST_HML.md#L5). Nesta execução, o Severino voltou a confirmar o coordenador `flashwifi-api-homologacao` na versão `b8b02a02-b828-4672-ac19-f53ebeb6f2c9`, com 100% do tráfego.

## Como a autenticação funciona

O coordenador exige HTTPS, o usuário fixo `admin` e a senha HML de `FLASH_ADMIN_PASSWORD`. O cliente envia HTTP Basic em cada GET. O navegador pode reutilizar a credencial no mesmo host depois do desafio. O coordenador remove `Authorization` e `Cookie` antes de encaminhar a requisição autenticada ao binding privado `EVENTS_ADMIN`. [Guarda e encaminhamento](worker.js#L1082) · [Runbook de HML](Flashwifi_Homologacao.md#L16)

O código retorna **404** se `FLASH_ADMIN_PASSWORD` estiver ausente ou fora do formato de 24 a 128 caracteres ASCII imprimíveis sem espaços. Retorna **401** quando a configuração passa nessa guarda e o cabeçalho Basic está ausente ou diverge do esperado. Com o código inspecionado, o 401 observado é evidência indireta de que a senha está configurada em formato aceito no coordenador. A presença nominal do binding como secret ainda requer consulta aos metadados da versão em tráfego. As sondagens foram anônimas e não avaliam se uma senha em uso pelo operador é a credencial correta.

Reproduzi os dois GETs com o handler local do coordenador, uma senha sintética e um serviço administrativo substituto em memória. Em cada rota, obtive 404 com senha ausente e fora do formato, 401 sem autenticação e com senha sintética incorreta e 200 com a senha sintética correta. Só o último caso chegou ao serviço substituto. Confirmei que o encaminhamento retirou ambos os cabeçalhos. Nenhuma credencial sintética foi enviada a HML.

## Estado dos acessos autorizados

| Canal | Evidência desta rodada |
| --- | --- |
| Credencial Basic HML | Nenhuma credencial disponível nas variáveis verificadas no terminal da auditoria ou no PC Arte, nos escopos de processo, usuário e máquina. O `.env` da raiz não declara as chaves verificadas. |
| Sessão de operador | A integração de navegador estava indisponível. O Desktop Commander não encontrou uma sessão de terminal existente para reutilizar no Arte. |
| Cloudflare | O Severino consegue consultar o deployment do coordenador pelo perfil HML, sem expor os detalhes dos bindings. O Arte tem um perfil OAuth do Wrangler com expiração registrada em **23/12/2026, 09h15 de São Paulo**, anterior à inspeção. A variável `CLOUDFLARE_API_TOKEN` estava ausente nos escopos checados. A inspeção não iniciou renovação OAuth. |

A listagem de obras autorizadas voltou a mostrar um único perfil FlashWiFi. A ferramenta de status aceita obra e ambiente, sem parâmetro para selecionar `flashwifi-eventos-hml-1214` ou consultar os bindings de uma versão. O Desktop Commander reconfirmou que o Arte estava sem sessão de terminal ativa para reutilização.

## Estado das flags ZapZap

| Variável no Worker `flashwifi-eventos-hml-1214` | Evidência histórica | Versão atualmente em tráfego |
| --- | --- | --- |
| `EVENT_OPEN_ENABLE_ZAPZAP` | `false` na versão `11efd01f-e6fb-45f9-bb8c-a611c403502f`. | Valor pendente. |
| `EVENT_SINGLE_ENABLE_ZAPZAP` | `false` na mesma versão. | Valor pendente. |

Em ambos os fluxos, o envio real exige o valor literal `'true'` da respectiva flag e configuração válida do ZapZap. O fluxo único tem um caminho de simulação separado. É necessário conferir a versão de **Eventos**, que executa essas decisões. O deployment confirmado pelo Severino nesta rodada é o do coordenador. [Verificação histórica das flags](RELATORIO_HML_EVENTO_FLUXO_UNICO.md#L7) · [Guarda do fluxo legado](event-preview/nuvem/convidados.mjs#L32) · [Guarda do fluxo único](event-preview/nuvem/convidados.mjs#L171)

## Próximo passo de leitura

1. Reutilizar uma sessão de navegador autorizada para o host HML ou usar a senha HML existente a partir do cofre autorizado do operador. Na janela Basic do painel de convidados, o operador informa `admin` e a senha diretamente ao navegador. A prova aguardada é HTTP 200 com a tela no primeiro GET e HTTP 200 com o JSON de eventos no segundo. Registrar apenas o status, a confirmação da tela e os campos pertinentes ao evento de teste.
2. Com acesso Cloudflare de leitura já autenticado, consultar por GET o deployment ativo do coordenador, seus bindings e o deployment do Worker de Eventos apontado por `EVENTS_GUEST`. Abrir os metadados de todas as versões de Eventos com tráfego e registrar apenas o estado de `EVENT_OPEN_ENABLE_ZAPZAP` e `EVENT_SINGLE_ENABLE_ZAPZAP`. Para `FLASH_ADMIN_PASSWORD`, registrar somente a presença nominal do binding na versão do coordenador. Se uma flag estiver registrada como secret e o valor estiver oculto, registrar essa limitação e correlacionar com a configuração autorizada da versão. [Deployments ativos](https://developers.cloudflare.com/api/workers/deployments/methods/list/) · [Metadados de versão](https://developers.cloudflare.com/api/workers/versions/methods/get/) · [Listagem de nomes de secrets](https://developers.cloudflare.com/api/workers/secrets/methods/list/)

Foram feitas somente leituras. Nenhum POST foi enviado. Nenhum convidado ou código foi criado, nenhuma mensagem foi enviada e nenhum secret foi exibido. Não houve alteração de configuração, D1, Worker ou deploy.
