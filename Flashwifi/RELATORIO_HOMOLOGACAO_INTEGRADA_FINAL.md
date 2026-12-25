# Homologação integrada final do FlashWiFi · HML

**23/12/2026 — dry-run concluído nos dois Workers. Publicação e prova na bancada aguardam o acesso autenticado e a identidade do equipamento.**

A execução seguiu o [relatório de conclusão da integração](RELATORIO_CONCLUSAO_INTEGRACAO_FLASHWIFI_HML.md). As funcionalidades aprovadas foram reaproveitadas. A verificação desta rodada foi concentrada no empacotamento de publicação, nas travas de pré-publicação e no pacote da bancada.

## Evidências desta rodada

| Etapa | Resultado |
| --- | --- |
| Wrangler 4.177.0 · Eventos | Dry-run encerrado com código 0. 208,18 KiB, 59,81 KiB gzip. O pacote contém o entrypoint e quatro módulos HTML. EVENT_DB resolve para o D1 de Eventos HML. |
| Wrangler 4.177.0 · Coordenador | Dry-run encerrado com código 0. 193,41 KiB, 50,92 KiB gzip, com 16 assets. O pacote resolve DB para o D1 Pago HML e EVENTS_ADMIN, EVENTS_EDGE e EVENTS_GUEST para os entrypoints previstos do Worker Eventos. |
| workerd · saída do Wrangler | O teste rodou os dois pacotes produzidos pelo dry-run, com D1 locais separados. Passaram o acesso ao admin autenticado, o isolamento da rota pública de Eventos, a comunicação pelos três serviços privados, a transição Pago → Eventos, a origem autorizada e o ping com identidade do roteador. |
| Pré-publicação · teste local | O script parou antes de acessar a rede quando o token estava ausente. Com API e exportação simuladas, confirmou os dois backups, a restauração em memória, os hashes, o catálogo de migrações e o mascaramento dos secrets. Um destino de service binding divergente bloqueou a execução. O backup histórico Pago também passou na restauração local, sem substituir a exportação atual. |
| Cloudflare · leitura gerenciada | O Severino confirmou novamente o coordenador flashwifi-api-homologacao na versão b8b02a02-b828-4672-ac19-f53ebeb6f2c9, com 100% do tráfego. A versão 11efd01f-e6fb-45f9-bb8c-a611c403502f de flashwifi-eventos-hml-1214 permanece referência histórica até consulta autenticada desta rodada. |

O impedimento do esbuild foi resolvido com uma letra de unidade temporária apontando para a raiz do workspace. O mapeamento foi removido ao final. O procedimento está em [dry-run-hml.ps1](previews-isolados/dry-run-hml.ps1). A evidência reproduzível do teste de runtime está em [hml-final-wrangler-runtime.mjs](.safety/hml-final-wrangler-runtime.mjs).

| Artefato do dry-run | SHA-256 |
| --- | --- |
| Coordenador · worker-hml.js | 4CC2ECFB963CB73D23A32E69FF42D5B4DFA9EC4D7C3795391E00082427DA1113 |
| Eventos · worker-web.js | A997BF13A3F36559558E272C36AC2384CCDD953B2B54FC4513F7F41842B54118 |

## Pré-publicação remota

O token não estava presente no processo de execução, nos escopos Usuário e Máquina ou num novo processo do Desktop Commander. O Wrangler informou que a sessão acessível não estava autenticada. O Windows Terminal estava aberto fora do alcance do conector de terminal. A skill Computer Use veda operar o terminal Windows pela interface. A consulta de superfícies também retornou indisponibilidade do canal nativo e do host do navegador. Para aproveitar o token sem transferi-lo, o operador deve executar a leitura do mesmo terminal autenticado.

O [pré-check](previews-isolados/preflight-hml.ps1) usa o token já presente no ambiente. Valida os dois Workers e seus D1 pelo ID, confere os bindings de cada versão em tráfego, lista os secrets por nome, consulta o catálogo e as contagens operacionais e exporta os dois D1 para um diretório protegido informado pelo operador. O [validador de backup](previews-isolados/check-d1-export.py) restaura cada dump em SQLite em memória e verifica o catálogo esperado, a integridade e as chaves estrangeiras antes de emitir o resumo. O resumo contém versões, catálogo, nomes de secrets e hashes dos backups. Os dumps e os logs completos ficam no diretório protegido. [Deployments Cloudflare](https://developers.cloudflare.com/api/workers/deployments/methods/list/) · [Secrets Cloudflare](https://developers.cloudflare.com/api/workers/secrets/methods/list/)

~~~powershell
$fwWrangler = Join-Path $env:LOCALAPPDATA 'npm-cache/_npx/32026684e21afda6/node_modules/wrangler/bin/wrangler.js'
& .\previews-isolados\dry-run-hml.ps1 -Wrangler $fwWrangler
& .\previews-isolados\preflight-hml.ps1 -Wrangler $fwWrangler -BackupDirectory (Read-Host 'Diretório protegido de backups fora do projeto')
~~~

Apenas o pré-check remoto depende desse terminal. A primeira linha de execução do pré-check sem token foi validada localmente e interrompeu o processo antes de qualquer chamada.

### Decisões a partir do resumo sanitizado

- Manter os secrets existentes. Preparar somente os nomes ausentes identificados no resumo. O serial confirmado da RB750r2 determina EVENT_DEVICE_ID nos dois Workers. A instância ZapZap HML deve corresponder ao UUID e ao nome exato configurados no provedor. Confirmar CONNECTED antes de solicitar qualquer código.
- No D1 Pago HML, aplicar modalidade-hml.sql se faltar a estrutura de modalidade e recuperacao-pago-001.sql se faltar a estrutura outbox. No D1 Eventos HML, aplicar fluxo-unico.sql ou recuperacao-eventos-001.sql somente se faltar o objeto integral que a migração instala. Preservar a identidade do receptor já inicializada.
- Aplicar recuperacao-routeros-002.sql apenas se a base Eventos estiver pré-002, com o trigger de fechamento legado presente e sem a tabela ou o trigger de permits. Catálogo parcial precisa de conciliação do delta antes de qualquer alteração.
- Com os dois backups e as versões anteriores registrados, confirmar drenagem, ausência de outro consumidor e a autorização da janela. Publicar primeiro flashwifi-eventos-hml-1214 e depois flashwifi-api-homologacao com os dois manifestos de previews-isolados. Em seguida repetir as leituras dos bindings e validar o cron, o desafio Basic, o ping aceito com a identidade da bancada, o 401 para serial divergente e o bloqueio do host direto de Eventos. Os comandos da janela estão no [procedimento de conclusão](RELATORIO_CONCLUSAO_INTEGRACAO_FLASHWIFI_HML.md#3-aplicar-migrações-e-publicar-somente-hml).

Até o fechamento deste registro, a exportação real, a listagem real de secrets de ambos os Workers, a aplicação de migrações e a publicação ficaram pendentes. As evidências de simulação e workerd correspondem ao candidato local.

## Bancada e prova com dois celulares

O executor e a guarda sanitizados estão preparados para transferir na janela autorizada. O HTML do Hotspot está gerado em [.safety/hml-routeros/hotspot](.safety/hml-routeros/hotspot). O inventário anterior cita a RB750r2 dedicada e registra NTP desativado na amostra. Confirmar o sincronismo no firmware atual e a contenção pré-login. O serial real e a instância ZapZap da bancada ainda não estão confirmados nesta execução. [Inventário RouterOS](RELATORIO_INVENTARIO_BANCADA_ROUTEROS.md) · [Propriedades RouterBOARD](https://help.mikrotik.com/docs/spaces/ROS/pages/40992878/RouterBOARD)

| Arquivo | SHA-256 |
| --- | --- |
| [.safety/hml-routeros/edge.dry-run.rsc](.safety/hml-routeros/edge.dry-run.rsc) | 0818075F94FA50BDE85FCC793B957BA55864A8A566240A229C5A27B7047B4D3A |
| [.safety/hml-routeros/guard.dry-run.rsc](.safety/hml-routeros/guard.dry-run.rsc) | 09878A72EE4D7942379C12C00D196D6D760ADAE56B2952EB2943F99F8A658D35 |
| [.safety/hml-routeros/hotspot/login.html](.safety/hml-routeros/hotspot/login.html) | 003B259EC531740DF6D0A6E736A026DA1F5C9E822BA4DB388A37E5415BC05ABF |

Para consultar o serial e o modelo no equipamento dedicado, usar leitura no console já autenticado.

~~~routeros
/system/routerboard/print
:put [/system/routerboard/get serial-number]
/system/ntp/client/print
~~~

Com ZAPZAP_INSTANCE_ID, ZAPZAP_INSTANCE_NAME, ZAPZAP_API_KEY e ZAPZAP_API_SECRET já presentes no terminal da instância HML, esta consulta valida a configuração sem enviar mensagem nem exibir as credenciais.

~~~powershell
$fwZapId = $env:ZAPZAP_INSTANCE_ID
if ($fwZapId -notmatch '^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$' -or
    -not $env:ZAPZAP_INSTANCE_NAME -or -not $env:ZAPZAP_API_KEY -or -not $env:ZAPZAP_API_SECRET) {
    throw 'A configuração ZapZap HML está incompleta.'
}
$fwZap = Invoke-RestMethod "https://api.zapzapapi.com/api/v1/instances/$fwZapId" -TimeoutSec 10 -MaximumRedirection 0 -Headers @{
    'x-api-key' = $env:ZAPZAP_API_KEY
    'x-api-secret' = $env:ZAPZAP_API_SECRET
}
if ($fwZap.id -ne $fwZapId -or $fwZap.name -cne $env:ZAPZAP_INSTANCE_NAME -or $fwZap.status -cne 'CONNECTED') {
    throw 'A instância esperada não foi confirmada como CONNECTED.'
}
'ZapZap HML confirmado como CONNECTED.'
~~~

A autorização específica da bancada deve cobrir a transferência e o parser do lote, a instalação do executor e da guarda, a configuração necessária de NTP e contenção e a rodada de reboot. Com o HML publicado e o executor pronto, seguir a [sequência de teste com dois convidados](RELATORIO_CONCLUSAO_INTEGRACAO_FLASHWIFI_HML.md#4-instalar-na-bancada-e-executar-a-prova). Usar apenas números previamente autorizados. O teste de regressão Pago deve usar tarefa sintética no D1 HML.

A rodada registrou apenas preflights locais e leitura gerenciada. Publicação, alterações nos D1, configuração RouterOS, reboot, cobrança e envio de WhatsApp aguardam os seus respectivos pré-requisitos.

