# Conclusão da integração FlashWiFi Eventos · HML

23/12/2026

O candidato local integra Eventos ao executor e ao controle de modalidade do Pago. A versão está preparada para a janela de homologação integrada. A liberação operacional depende da publicação autorizada e das provas de RouterOS e WhatsApp na bancada. Foram adotados como confirmados os deployments HML, os D1 separados, os três serviços privados e as flags de exclusividade indicadas pelo proprietário.

## Alterações entregues

| Área | Resultado |
| --- | --- |
| Configuração HML | Os manifestos definitivos são [Coordenador](previews-isolados/wrangler.hml.toml) e [Eventos](previews-isolados/wrangler.eventos.toml). O fluxo único usa a origem HTTPS do Hotspot. Eventos usa ZapZap dedicado e o coordenador anuncia verificação v1. O cron de um minuto reconcilia o outbox e continua retomando tarefas de pagamentos já confirmados. O perfil com provedor desabilitado pula a consulta periódica ao provedor. |
| Portal | O painel divulga a URL do Hotspot de bancada em /login. O portal seleciona o evento vigente pelo coordenador e mantém o vínculo de IP/MAC verificado pelo executor. A origem direta do Worker Eventos continua privada. Publicar um cadastro já vinculado a outro dispositivo retorna HTTP 409. |
| Identidade | O [gerador do edge](routeros/edge-eventos-hml.mjs) lê o serial do RouterBOARD a cada execução e envia X-Flash-Router-ID nos canais normal e de recuperação. O coordenador exige a identidade cadastrada e o Bearer do canal correspondente. O identificador histórico FLASH-WIFI continua no contrato comercial e nas respectivas tabelas. A autenticação continua baseada nos tokens. |
| Operação exclusiva | O D1 Pago mantém paid, drain-paid, event e drain-event. Antes de admitir Eventos, o coordenador exige concordância de serial, origem, configuração ZapZap, tabela de permits e identidade do receptor. Sessões remanescentes de outro dispositivo bloqueiam a ativação. O executor consulta o modo no começo de cada ciclo. Sessões existentes seguem até corte ou vencimento segundo as regras aprovadas. |
| Recuperação | O perfil integrado exige verify-v1 para novas verificações de código. O outbox/inbox resolve duplicações e resultados incertos de verificação. Para a recuperação física, o canal de permit/recover usa token dedicado e revalida claim, identidade e prazo. O diário e a guarda do RouterOS continuam responsáveis pela quarentena, retomada e corte offline. |
| Testes locais | Ajustada a fixture HTTP histórica para gravar o lançador dentro do próprio diretório descartável durante o teste. A suíte suplementar completa passou após o ajuste. |

## Resultados

| Escopo | Resultado |
| --- | --- |
| Suíte principal, npm.cmd test | 242 aprovados, sendo 229 Node e 13 Python. Zero falhas. |
| Suítes suplementares de Eventos | 118 aprovados, zero falhas. |
| workerd com os dois bundles | Os dois D1 foram inicializados em instâncias locais separadas. Os três entrypoints foram exercitados por bindings reais. A origem pública de Eventos recusou a rota direta. A transição Pago → Eventos e o ping identificado passaram. |
| Chromium, 360 e 390 px | Vínculo, exibição do formulário e permanência em /login. Na rodada de 390 px, quatro respostas perdidas foram simuladas. O navegador completou o fluxo com uma solicitação de código e uma validação. |
| RouterOS | O gerador produziu os RSC sanitizados. Os testes de contrato e de diário cobriram ACK perdido, reboot antes e depois do ACK, recuperação com o mesmo vencimento, tombstone, revogação, expiração offline e falta de relógio confiável. O parser e a operação física da RB750r2 permanecem etapas da janela. |
| WhatsApp, pausa, encerramento e Pago | Os testes locais confirmaram o contrato com a instância ZapZap dedicada, uma única solicitação para o caso exercitado, pausa preservando acessos ativos, encerramento com corte e repetição de ACK, além da regressão das filas, checkout, Pix, manual e retorno ao Pago. A entrega real do WhatsApp exige prova na janela. |

Evidências locais em [.safety/hml-integracao-npm-conclusao.log](.safety/hml-integracao-npm-conclusao.log), [.safety/hml-node-final.log](.safety/hml-node-final.log), [.safety/hml-eventos-testes-adicionais.log](.safety/hml-eventos-testes-adicionais.log) e [.safety/hml-runtime.mjs](.safety/hml-runtime.mjs).

## Impedimentos da prova integrada

- O token Cloudflare estava ausente nos escopos de processo, usuário e máquina acessíveis. A credencial administrativa, o serial efetivo da RB750r2 e a instância ZapZap homologada devem ser obtidos pelo custodiante durante a janela.
- O Wrangler 4.177.0 encontrou uma restrição de leitura de diretórios ancestrais do Windows na resolução nativa do esbuild, também com --no-bundle. O empacotamento alternativo dos dois grafos locais e a execução dos produtos no workerd passaram. O dry-run do CLI deve ser confirmado no terminal autorizado de publicação.
- A janela precisa abranger os dois D1, os dois Workers, a instalação e o reboot da RB750r2 dedicada, e o envio para números de teste consentidos. O teste de browser administrativo que cria cadastros no D1 remoto fica para essa janela. Nesta entrega, as execuções foram locais.

## Procedimento único de publicação e teste

### 1. Preparar o lote local

Executar na raiz. O script local de build é a alternativa de compilação em Windows. O dry-run padrão fornece a validação final de empacotamento no terminal de publicação. Conferir os hashes do lote efetivamente selecionado e guardar a saída do teste.

~~~powershell
$hmlCoord = 'previews-isolados/wrangler.hml.toml'
$hmlEventos = 'previews-isolados/wrangler.eventos.toml'
$hmlPagoId = '5ab15dac-6a0d-49a3-9d99-8b2d6e66167b'
$hmlEventosId = '4eb5d268-6309-44c4-ab25-0fa270b08623'
$env:WRANGLER_SEND_METRICS = 'false'
$env:CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = 'false'

npm.cmd test
if ($LASTEXITCODE -ne 0) { throw 'Suíte principal falhou' }
$extras = rg --files -g '*.test.mjs' event-preview | Where-Object { $_ -notmatch '^event-preview[\\/](nuvem[\\/]|model)' }
node --test --test-timeout=15000 @extras
if ($LASTEXITCODE -ne 0) { throw 'Suíte adicional falhou' }

$hmlLocalWrangler = Join-Path $env:LOCALAPPDATA 'npm-cache/_npx/32026684e21afda6/node_modules/wrangler/bin/wrangler.js'
node previews-isolados/build-hml.mjs $hmlLocalWrangler
if ($LASTEXITCODE -ne 0) { throw 'Build local falhou' }
$hmlWranglerPackage = Join-Path (Split-Path $hmlLocalWrangler -Parent) '../package.json'
node .safety/hml-runtime.mjs $hmlWranglerPackage
if ($LASTEXITCODE -ne 0) { throw 'Ensaio no workerd falhou' }

npx.cmd --yes wrangler@4.177.0 deploy -c $hmlEventos --dry-run --outdir .safety/hml-dry-run/eventos
if ($LASTEXITCODE -ne 0) { throw 'Dry-run de Eventos falhou' }
npx.cmd --yes wrangler@4.177.0 deploy -c $hmlCoord --dry-run --outdir .safety/hml-dry-run/coordenador
if ($LASTEXITCODE -ne 0) { throw 'Dry-run do coordenador falhou' }
~~~

Se o pacote estiver em outro cache local, informar o caminho absoluto do binário Wrangler ao build. O dry-run pode ser feito em uma estação de publicação com acesso de leitura ao diretório de trabalho. [Wrangler deploy](https://developers.cloudflare.com/workers/wrangler/commands/workers/)

~~~powershell
New-Item -ItemType Directory -Force .safety/hml-routeros | Out-Null
node --input-type=module -e "import {writeFileSync,readFileSync} from 'node:fs'; import {buildEdgeHml} from './routeros/edge-eventos-hml.mjs'; writeFileSync('.safety/hml-routeros/edge.dry-run.rsc','{\n'+buildEdgeHml()+'\n}\n'); writeFileSync('.safety/hml-routeros/guard.dry-run.rsc','{\n'+readFileSync('routeros/flashwifi-event-guard.rsc','utf8')+'\n}\n')"
node event-preview/nuvem/gerar-hotspot-fluxo-unico.mjs https://bancada-flashwifi.sevenservicos-ap.com.br .safety/hml-routeros/hotspot
Get-ChildItem .safety/hml-routeros -Recurse -File | Get-FileHash -Algorithm SHA256
~~~

SHA-256 dos dois manifestos conferidos nesta entrega, respectivamente coordenador e Eventos.

- D17DE60F666FD26E12D02082EB62595D3B19DAFED2595667A5C936F1B9D35B9D
- C022B097C5C09A558FED203D8DCCBECD01645A2DEF15D396EFD0F8F7ECC0203E

SHA-256 dos bundles alternativos ensaiados no workerd.

- Coordenador · 9B58C6AF8872D4577B17070635BC35054FE261FAC478F289F61D65921A48B7A6
- Eventos · D3E9769F2299CD8335CD0CB249FE7CCF25F75AD72D064F922E69672E960DB7E2

SHA-256 dos RSC gerados para parser.

- edge.dry-run.rsc · 0818075F94FA50BDE85FCC793B957BA55864A8A566240A229C5A27B7047B4D3A
- guard.dry-run.rsc · 09878A72EE4D7942379C12C00D196D6D760ADAE56B2952EB2943F99F8A658D35

### 2. Fechar os pré-requisitos na janela autorizada

1. Em gestão isolada, confirmar a placa RB750r2/hEX lite, serial, firmware, NTP, VLAN 80, DNS/TLS do Hotspot e do coordenador, perfil fw80-vinculo, perfil fw80-evento-final e isolamento de tráfego pré-login. Preservar o backup protegido de scripts, schedulers, configurações e páginas. Registrar o estado de Pago, Manual e Telemetria. [Inventário e equipamento](CHECKLIST_EQUIPAMENTOS_BANCADA_EVENTOS.md)
2. Usar /system/routerboard/get serial-number no RB. Configurar EVENT_DEVICE_ID exatamente como rb750r2- seguido pelo serial retornado, com a mesma caixa, nos dois Workers. Preparar os dois arquivos JSON de secrets em armazenamento protegido, fora da árvore de fontes. O mesmo EVENT_DEVICE_ID deve constar nos dois arquivos. O arquivo do coordenador reúne FLASH_ADMIN_PASSWORD, FLASH_DEVICE_TOKEN e FLASH_EVENT_RECOVERY_TOKEN. O arquivo de Eventos reúne EVENT_PORTAL_HMAC, ZAPZAP_INSTANCE_ID, ZAPZAP_INSTANCE_NAME, ZAPZAP_API_KEY e ZAPZAP_API_SECRET. Preservar o HMAC existente se houver estado que precise ser lido. O token de recuperação deve ser distinto inclusive de tokens anteriores do dispositivo. A instância ZapZap deve estar CONNECTED e o nome deve corresponder exatamente ao cadastro HML. [RouterBOARD](https://help.mikrotik.com/docs/spaces/ROS/pages/40992878/RouterBOARD) · [Secrets Cloudflare](https://developers.cloudflare.com/workers/configuration/secrets/)
3. Encerrar novas admissões e drenar as tarefas anteriores com o consumidor atual antes de pará-lo. Conciliar os seis ACKs comerciais históricos com o estado físico da bancada. Verificar ausência de reservas e sessões de Eventos em aberto, inclusive em identificadores simulados, e de execuções legadas ou Python concorrentes. Desabilitar só na bancada as agendas que seriam concorrentes e aguardar a saída dos jobs. Conferir que o estado inicial permite voltar ao Pago.
4. Transferir somente os RSC sanitizados gerados, conferir hashes e validar o parser no RB isolado. Os comandos abaixo são da janela autorizada.

~~~routeros
/system/routerboard/print
/system/resource/print
/system/ntp/client/print
/import file-name=guard.dry-run.rsc verbose=yes dry-run
/import file-name=edge.dry-run.rsc verbose=yes dry-run
/system/script/job/print count-only
~~~

5. No terminal Cloudflare autorizado, preparar um diretório de backup novo, protegido e fora da árvore de fontes. Guardar os IDs de versão anteriores e exportar ambos os D1. Se uma etapa falhar, interromper o lote.

~~~powershell
if (-not $env:CLOUDFLARE_API_TOKEN) { throw 'Token HML ausente no ambiente desta sessão' }
$hmlBackup = Read-Host 'Caminho de um diretório de backup protegido'
if (-not (Test-Path -LiteralPath $hmlBackup -PathType Container)) { throw 'Diretório de backup inexistente' }
function Invoke-HmlWrangler {
    & npx.cmd --yes wrangler@4.177.0 @args
    if ($LASTEXITCODE -ne 0) { throw 'Wrangler falhou. Interrompa o lote e verifique o estado.' }
}
Invoke-HmlWrangler deployments list -c $hmlEventos
Invoke-HmlWrangler deployments list -c $hmlCoord
Invoke-HmlWrangler d1 export $hmlEventosId -c $hmlEventos --remote --output (Join-Path $hmlBackup 'eventos-antes.sql')
Invoke-HmlWrangler d1 export $hmlPagoId -c $hmlCoord --remote --output (Join-Path $hmlBackup 'pago-antes.sql')
Get-FileHash -Algorithm SHA256 (Join-Path $hmlBackup 'eventos-antes.sql'), (Join-Path $hmlBackup 'pago-antes.sql')
Invoke-HmlWrangler d1 execute $hmlEventosId -c $hmlEventos --remote --command "SELECT type,name FROM sqlite_master WHERE type IN ('table','trigger') ORDER BY name; SELECT device,state,count(*) AS total FROM event_cloud_sessions WHERE state<>'closed' GROUP BY device,state"
Invoke-HmlWrangler d1 execute $hmlPagoId -c $hmlCoord --remote --command "SELECT type,name FROM sqlite_master WHERE name IN ('flash_mode','flash_mode_audit','flash_guest_verify_outbox','device_queue','manual_access'); SELECT status,count(*) AS total FROM device_queue GROUP BY status"
~~~

### 3. Aplicar migrações e publicar somente HML

Reconhecer o schema base pelos catálogos acima. A migração Eventos 002 aplica-se uma vez à base legada que já possui event_cloud_close_admissions e ainda carece de event_cloud_grant_permits e event_cloud_clear_permit. Se ambos os objetos novos já existem, conferir o trigger existente e pular a 002. Estado parcial exige revisão antes de prosseguir. Em catálogos que já contêm dados, a identidade existente do receptor do inbox deve ser preservada.

~~~powershell
Invoke-HmlWrangler d1 execute $hmlPagoId -c $hmlCoord --remote --file modalidade-hml.sql
Invoke-HmlWrangler d1 execute $hmlPagoId -c $hmlCoord --remote --file recuperacao-pago-001.sql
Invoke-HmlWrangler d1 execute $hmlEventosId -c $hmlEventos --remote --file event-preview/nuvem/fluxo-unico.sql
Invoke-HmlWrangler d1 execute $hmlEventosId -c $hmlEventos --remote --file event-preview/nuvem/recuperacao-eventos-001.sql

# Somente se o catálogo de Eventos foi confirmado como pré-002.
Invoke-HmlWrangler d1 execute $hmlEventosId -c $hmlEventos --remote --file event-preview/nuvem/recuperacao-routeros-002.sql
~~~

Caso faltem tabelas-base de um dos perfis, consultar a ordem de instalação verificada pelo teste [PreviewSchemas](previews-isolados/test_isolamento.py) e resolver o schema antes de publicar. Após confirmar mode=paid, busy=0, ausência de sessões antigas e backups conferidos, publicar primeiro Eventos e em seguida o coordenador, com o edge parado. Usar os JSON de secrets protegidos preparados na etapa 2. [D1 execute](https://developers.cloudflare.com/workers/wrangler/commands/d1/) · [Publicação com secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

~~~powershell
$hmlEventosSecrets = Read-Host 'Arquivo JSON protegido de secrets de Eventos'
$hmlCoordSecrets = Read-Host 'Arquivo JSON protegido de secrets do coordenador'
if (-not (Test-Path -LiteralPath $hmlEventosSecrets -PathType Leaf) -or
    -not (Test-Path -LiteralPath $hmlCoordSecrets -PathType Leaf)) { throw 'Arquivo protegido ausente' }

Invoke-HmlWrangler deploy -c $hmlEventos --secrets-file $hmlEventosSecrets
Invoke-HmlWrangler deploy -c $hmlCoord --secrets-file $hmlCoordSecrets
Invoke-HmlWrangler deployments list -c $hmlEventos
Invoke-HmlWrangler deployments list -c $hmlCoord
Invoke-HmlWrangler secret list -c $hmlEventos
Invoke-HmlWrangler secret list -c $hmlCoord
~~~

Registrar as versões em tráfego. No HML, confirmar cron de um minuto e HTTP 200 para /admin/events/convidados/dados e /admin/api/mode em sessão Basic existente. Esperar HTTP 404 no acesso direto ao Worker Eventos em /convidados/. Confirmar GET /device/ping em HTTPS com o Bearer HML e X-Flash-Router-ID, verificando internamente authenticated e eventDevice. Repetir com serial errado e esperar 401. Via PowerShell 7, a senha e o token permanecem fora da linha de comando.

~~~powershell
$hmlBase = 'https://flashwifi-api-homologacao.alberborges78.workers.dev'
$hmlRouter = Read-Host 'EVENT_DEVICE_ID da bancada'
$hmlToken = Read-Host 'Token normal HML do executor' -AsSecureString
try {
    $ping = Invoke-RestMethod "$hmlBase/device/ping" -Authentication Bearer -Token $hmlToken -Headers @{'X-Flash-Router-ID'=$hmlRouter}
    if (-not $ping.authenticated -or $ping.eventDevice -ne $hmlRouter) { throw 'Identidade não confirmada' }
    $wrong = Invoke-WebRequest "$hmlBase/device/ping" -Authentication Bearer -Token $hmlToken -Headers @{'X-Flash-Router-ID'='rb750r2-INVALID0'} -SkipHttpErrorCheck
    if ($wrong.StatusCode -ne 401) { throw 'Identidade divergente aceita' }
} finally {
    Remove-Variable hmlToken,ping,wrong -ErrorAction SilentlyContinue
}
~~~

### 4. Instalar na bancada e executar a prova

1. No WinBox, instalar o conteúdo do edge gerado como o único script flashwifi-edge com acesso de escrita e política sensitive. Durante o preenchimento protegido, FLASH_DEVICE_TOKEN e FLASH_EVENT_RECOVERY_TOKEN devem corresponder aos bindings respectivos, e FLASH_HOTSPOT_MAC_PASSWORD deve ser a senha MAC HML do Hotspot Pago. Instalar a fonte da guarda como flashwifi-event-guard sob o mesmo proprietário. Colocar os três HTML gerados no diretório servido pelo perfil do Hotspot de bancada. Preservar certificados, NTP, a separação de rede de gestão e o estado de Manual e Telemetria. Usar agendas exclusivas, uma guarda a cada 2 s e um edge a cada 5 s, reaproveitando a agenda HML previamente confirmada quando houver. Habilitar primeiro a guarda, conferir heartbeat e habilitar o edge. [Procedimento de instalação RouterOS](COMANDOS_HOMOLOGACAO_ROUTEROS.md)
2. Em Pago, executar uma tarefa comercial sintética previamente confirmada no D1 Pago HML e dedicada ao cliente de teste. O provedor continua desabilitado. Confirmar uma reserva, um acesso, um ACK e o prazo preservado. Registrar a referência de cadência e verificar que o edge não consultou Eventos. Se a tarefa sintética ainda não foi preparada, executar o bloco abaixo uma vez por tarefa, sob autorização para gravação no D1 Pago. Usar somente o MAC privado do dispositivo no SSID de teste.

~~~powershell
$hmlTestePagoId = [Guid]::NewGuid().ToString()
$hmlTesteMac = (Read-Host 'MAC do aparelho Pago de teste').ToUpperInvariant()
if ($hmlTesteMac -notmatch '^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$') { throw 'MAC inválido' }
$hmlTestePagoSql = @"
INSERT INTO orders(id,plan_id,amount_cents,duration_seconds,client_id,status)
VALUES('$hmlTestePagoId','1h',500,1800,'$hmlTesteMac','paid_access_pending');
INSERT INTO payments(order_id,amount_cents,status,confirmed_at)
VALUES('$hmlTestePagoId',500,'confirmed',CURRENT_TIMESTAMP);
INSERT INTO device_queue(id,order_id,client_id,duration_seconds)
VALUES('$hmlTestePagoId','$hmlTestePagoId','$hmlTesteMac',1800);
"@
$hmlTestePagoArquivo = Join-Path $hmlBackup "pedido-hml-$hmlTestePagoId.sql"
Set-Content -LiteralPath $hmlTestePagoArquivo -Value $hmlTestePagoSql -Encoding utf8
Invoke-HmlWrangler d1 execute $hmlPagoId -c $hmlCoord --remote --file $hmlTestePagoArquivo
~~~

3. Em sessão Basic autenticada em /admin/, usar o console do navegador para a troca. Rodar uma chamada por vez. Em perda de resposta, reler o estado antes de repetir. A primeira chamada para event deve resultar em drain-paid. Confirmar que há zero reservas comerciais pendentes de ACK antes da segunda chamada. Guardar as revisões e confirmar que a fila comercial responde com item nulo quando em Eventos.

~~~js
async function modoHml(destino) {
  const url = '/admin/api/mode'
  const leitura = await fetch(url, {cache:'no-store', credentials:'same-origin'})
  const atual = await leitura.json()
  if (!leitura.ok) throw Error(atual.error)
  if (!destino) return atual
  const resposta = await fetch(url, {method:'POST', credentials:'same-origin',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({mode:destino,revision:atual.revision})})
  const estado = await resposta.json()
  if (!resposta.ok) throw Error(resposta.status+' '+estado.error)
  return estado
}
await modoHml()
~~~

4. Após a leitura, invocar await modoHml('event') e verificar drain-paid. Após a conferência, invocar a mesma chamada e verificar event. Criar um evento cortesia novo no painel, com janela vigente, pelo serial efetivo. Manter o aparelho Pago como controle e usar dois outros clientes na VLAN 80, com dados móveis e VPN desligados. Abrir o link do painel, confirmar /login e o vínculo por lease. Antes do grant cada convidado deve ficar sem tráfego de dados externo. Solicitar um código por número de teste consentido, usar o recebido e confirmar /verify-v1, permit, ACK e navegação. Registrar apenas horários, HTTP e contagens, com omissão de números, códigos, senhas, tokens e identificadores de cliente.
5. Pausar o evento com dois acessos ativos. Confirmar que novas entradas param e os dois ativos mantêm seus prazos. Retomar e exercitar perda da resposta a um ACK em ensaio controlado, certificando uma única concessão. Reiniciar a RB sob a autorização da janela e comprovar que só acessos ainda válidos podem retornar após heartbeat, claim e permit, com o mesmo expires_at. Exercitar vencimento com a WAN indisponível, restabelecer a comunicação e confirmar a baixa pelo D1. Exercitar encerramento de um evento com sessão ativa, revogação confirmada e ausência de usuário, sessão e tráfego residual. Usar janelas ou eventos de teste separados quando a etapa consumir o evento. Fazer prova de primeiro pacote no reboot conforme o plano físico. [Plano de medição pós-reboot](PLANO_TESTE_FISICO_REBOOT.md)
6. Invocar await modoHml('paid') e verificar drain-event. Confirmar que um acesso ainda aberto impede a conclusão, esperar baixa ou corte autorizado e processar os ACKs. Depois de confirmar zero resíduos no RB e no D1 Eventos, chamar await modoHml('paid') novamente. Verificar paid, cadência original, fila e ACK de uma nova tarefa comercial sintética, assim como os controles Manual e Telemetria pertinentes da bancada.

### 5. Retorno e evidência

Registrar a janela UTC, IDs das versões dos dois Workers, hashes do lote, revisões do modo, acréscimos de fila, prazos absolutos e os resultados esperados e observados. Interromper em consumidor duplicado, concessão prematura, extensão de prazo, falha de corte, divergência de serial ou perda de gestão. Em resposta 409 ou estado incerto, usar leitura e conciliação de outbox/inbox, fila e Hotspot. Preservar os registros para recuperação.

Se houver rollback, interromper admissões, manter a guarda e drenar o executor de teste até o último corte comprovado. Parar o único edge e verificar ausência de jobs. Restaurar a dupla anterior com os IDs registrados na etapa 2 sob autorização de rollback. A publicação restaura o código nos dois Workers. Conferir também o estado efetivo do cron, demais configurações e perfis antes de reabrir. As migrações aditivas e a trilha de recuperação devem ser preservadas até a conciliação. Restauração de banco requer um procedimento coordenado com os backups verificados.

~~~powershell
$hmlCoordAnterior = Read-Host 'UUID da versão anterior do coordenador'
$hmlEventosAnterior = Read-Host 'UUID da versão anterior de Eventos'
Invoke-HmlWrangler rollback $hmlCoordAnterior -c $hmlCoord -m 'Retorno da janela integrada HML'
Invoke-HmlWrangler rollback $hmlEventosAnterior -c $hmlEventos -m 'Retorno da janela integrada HML'
Invoke-HmlWrangler deployments list -c $hmlCoord
Invoke-HmlWrangler deployments list -c $hmlEventos
~~~

Na RB, restaurar o lote protegido de scripts, agendas, páginas do Hotspot e estado inicial dos consumidores. Revalidar a exclusividade e a referência do Pago antes de liberar o SSID. [Plano de retorno RouterOS](PLANO_ROLLBACK_FINAL_ROUTEROS.md)

