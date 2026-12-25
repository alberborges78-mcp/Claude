# FlashWiFi · Plano de correção Cloudflare

Este plano foi preparado localmente. As ações no painel que modificam ambiente ou Preview dependem de autorização posterior. O isolamento e a compatibilidade devem ser demonstrados antes do teste físico.

## 1. Capturar e conter o risco observado

1. Acessar Workers & Pages e selecionar flashwifi-api, flashwifi-api-homologacao e flashwifi-eventos-hml-1214. Registrar por Worker as áreas **Production** e **Previews Base**, todos os Previews individuais e seus deployments e URLs históricos, aliases de versão, rotas e regras Workers Builds. Registrar ID, hash/versão, percentual, bindings, flags não sensíveis, cron e nomes de credenciais. Exportar evidência sanitizada. A configuração Base observada pelo operador mostra banco produtivo nos dois primeiros casos. Tratar qualquer Preview ou versão que já possua esse UUID como exposto, sem inferir se houve uso.
2. Em janela autorizada, pausar a criação automática de Previews inseguros e retirar de circulação URLs ou Previews já expostos por mecanismo compatível com a plataforma. Preservar antes a evidência e os logs. Para Preview já criado, verificar o binding daquele ambiente/deployment e as URLs de versões antigas. Conferir a retirada por metadados de roteamento e políticas de acesso. Alterar somente a Base não é prova de correção de versões existentes. Para URLs de versão, conferir a política própria de Version URLs. [Configuração](https://developers.cloudflare.com/workers/previews/configuration/) · [Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)

## 2. Aplicar a proposta em operação autorizada

A pasta previews-isolados contém três propostas Wrangler independentes e um verificador. Os manifestos originais e o builder foram preservados. Os arquivos candidatos foram aceitos pelo JSON Schema distribuído no Wrangler 4.176.2. Configurar o caminho de configuração explícito em Workers Builds para HML, sem recorrer aos arquivos históricos ou ao perfil BB. Quando criação de Preview HML voltar a ser autorizada, validar o arquivo e usar a opção de CLI `--ignore-base-config` com o perfil selecionado para evitar mescla indesejada. O plano atual não autoriza esse comando. [CLI Workers](https://developers.cloudflare.com/workers/wrangler/commands/workers/)

1. **Produção.** Ajustar somente Previews Base para retirar DB de produção e outros bindings de dados/serviço. A proposta local mantém `previews = {}` e `preview_urls = false`. A segunda flag se refere a Version URLs e exige conferência separada dos Previews de branch e domínios do painel. A produção top-level continua com seus bindings operacionais. O preview_database_id do candidato aponta para o D1 de teste como metadado de desenvolvimento remoto. Evitar usar o perfil de produção para `dev --remote`, pois o processo também pode receber configurações e credenciais operacionais. [Configuração Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/)
2. **Evento HML primeiro.** Vincular EVENT_DB ao UUID `4eb5d268-6309-44c4-ab25-0fa270b08623` em Previews Base. Conferir o mesmo binding na versão persistente que serve os três entrypoints, em modo exclusivo e EVENT_SHARED_EDGE=true. Homologar a versão de fila revisada e o esquema 002 em banco de teste. A configuração de Preview usa device ID sintético próprio. Nenhum service binding de saída foi previsto.
3. **Coordenador HML depois.** Vincular DB ao UUID `5ab15dac-6a0d-49a3-9d99-8b2d6e66167b` em Previews Base e confirmar a mesma classe de banco no Worker persistente. Ligar EVENTS_ADMIN, EVENTS_GUEST e EVENTS_EDGE aos entrypoints correspondentes do Worker de Evento implantado. Confirmar que o destino efetivo do serviço tem o EVENT_DB HML, mesmo com Preview Base de Evento já correto.
4. **Integradores e credenciais.** O candidato não inclui cron, BB_MTLS ou relay, e usa PAYMENT_PROVIDER=disabled para bloquear a criação de pedidos. Continuar a exigir ausência de credenciais reais, pois rotas de reconciliação e código de Evento também dependem de credenciais de saída. Qualquer limpeza ou troca de secrets declarada pelo diagnóstico deve seguir autorização própria. Antes de compartilhar URLs HML, restringir o acesso e excluir clientes reais. O portal estático ainda contém link para Status do Hotspot externo, que deve ficar fora do ensaio. A URL persistente do coordenador é a única origem aprovada pelo contrato atual de edge.

## 3. Validação sem publicação

~~~powershell
python -B previews-isolados/validate.py
python -B previews-isolados/test_isolamento.py
npm.cmd test
~~~

A verificação local rejeita UUID produtivo mesmo sob nome HML, DB ausente, apontamento direto ou transitivo incorreto, flags incompatíveis e integrações adicionais. Para inspeção remota autenticada de leitura usar, após obter acesso autorizado, os comandos abaixo e o painel **Previews Base / Deployments / Bindings / Settings / Triggers**. Para cada Preview existente, registrar a versão e as URLs que continuam acessíveis. Inspecionar os bindings desse Preview e dos deployments acessíveis no painel. Os comandos de versão abaixo são para os Workers persistentes e suas versões ativas.

~~~powershell
wrangler deployments status --name flashwifi-api-homologacao --config previews-isolados/wrangler.hml.toml --json
wrangler deployments status --name flashwifi-eventos-hml-1214 --config previews-isolados/wrangler.eventos.toml --json
wrangler versions view '<VERSAO_ATIVA_HML>' --name flashwifi-api-homologacao --config previews-isolados/wrangler.hml.toml --json
wrangler versions view '<VERSAO_ATIVA_EVENTO>' --name flashwifi-eventos-hml-1214 --config previews-isolados/wrangler.eventos.toml --json
~~~

Para esquema remoto, abrir exclusivamente o console de cada D1 **HML** após comparar UUID exibido com o binding da versão. A conferência de esquema abaixo é somente leitura. Arquivar resultado separado por UUID. Usar o SQL 002 apenas em futura mudança autorizada, quando a análise mostrar que o HML existente está pré-002. Bancos novos criados com eventos.sql atual já incluem o esquema. Nenhuma parte deste plano exige conexão ao D1 de produção.

~~~sql
-- Somente no DB coordenador HML
SELECT type, name FROM sqlite_schema
WHERE name IN ('flash_mode','flash_mode_audit','flash_guest_verify_outbox','device_queue')
ORDER BY type, name;
PRAGMA table_info(flash_guest_verify_outbox);
PRAGMA foreign_key_check;

-- Em outra sessão, somente no EVENT_DB HML
SELECT type, name FROM sqlite_schema
WHERE name IN ('event_admin_records','event_admin_revised_contracts',
               'event_guest_verify_receiver','event_guest_verify_inbox',
               'event_cloud_sessions','event_single_bindings','event_cloud_grant_permits',
               'event_cloud_clear_permit','event_cloud_close_admissions')
ORDER BY type, name;
PRAGMA table_info(event_cloud_grant_permits);
SELECT name, sql FROM sqlite_schema
WHERE type='trigger' AND name IN ('event_cloud_clear_permit','event_cloud_close_admissions')
ORDER BY name;
PRAGMA foreign_key_check;
~~~

## 4. Aceite e retorno

- Exigir evidência de que nenhuma URL de Preview ou versão autorizada para ensaio alcança o D1 de produção, diretamente ou por service binding. Conferir origem fixa, UUIDs, esquema e versão de cada destino. Um URL bloqueado no browser sozinho não comprova ausência de binding.
- Retomar somente os Previews HML que corresponderem ao mapa. Exercitar contrato sintético de fila, permit, ACK e recover sem permit expirado. O hardware continua condicionado ao checkpoint de versão HML, parser dos três RSC e contenção do primeiro pacote. Bancos HML compartilhados exigem janela sem escritores de outras rodadas.
- Se um binding, destino ou versão estiver incorreto, manter o Preview em contenção e reverter somente a configuração HML para uma revisão comprovadamente segura. Não restaurar um Preview Base com UUID de produção. Manter separados logs e snapshots sanitizados, sem reativar versões inseguras. [Mapa](MAPA_BINDINGS_PRODUCAO_HML.md) · [Checkpoint anterior](CHECKPOINT_10B2_HML.md)
