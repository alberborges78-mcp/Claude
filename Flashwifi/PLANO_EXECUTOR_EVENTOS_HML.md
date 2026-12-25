# FlashWiFi — executor nativo de Eventos HML

O executor foi preparado localmente para `RB750r2`, `vlan80-bancada`, `10.88.80.0/24`, `dhcp-bancada` e `hotspot-bancada`. O pool homologável pelo código é `10.88.80.20–99`, conforme inventário. O coordenador alvo é `flashwifi-api-homologacao`. O Worker de Eventos permanece como autoridade de fila, expiração e encerramento via `EVENTS_EDGE`.

## Contrato e instalação isolada

| Componente | Configuração |
| --- | --- |
| Coordenador HML | `FLASH_EVENT_EXECUTOR=dedicated`, `FLASH_DEVICE_ID_SOURCE=routerboard`, `EVENTS_EDGE` e D1 HML existentes. O manifesto requer `FLASH_EVENT_QUEUE_TOKEN` e `FLASH_EVENT_RECOVERY_TOKEN`. |
| Fila, ACK e modalidade | Token novo `FLASH_EVENT_QUEUE_TOKEN` no coordenador HML. O executor lê a modalidade em `GET /device/event-mode?source=event` e usa POST para fila e ACK com `source=event`. A fila usa `replay=1` em operação normal e `maintenance=1` em contenção. A leitura de modalidade consulta somente `flash_mode` e devolve apenas `mode`. |
| Recuperação e permit | `FLASH_EVENT_RECOVERY_TOKEN` exclusivo de HML. O código recusa os dois tokens de Eventos quando iguais entre si ou quando algum é aceito como credencial comercial atual ou anterior. Ambas as credenciais exigem Router ID correspondente ao serial da RB e origem HTTPS fixa do coordenador. |
| Escopo legado | O modo dedicado recusa parâmetros de vínculo do piloto. O portal atual confirma o vínculo pela ponte HTTPS e a concessão pela fila. Os executores comerciais da RB continuam com os scripts e credenciais atuais. |
| Objetos novos | Scripts `fw80-eventos-hml`, `fw80-eventos-hml-guard` e `fw80-eventos-hml-rollback`. Dois schedulers com nomes iguais aos scripts do executor e da guarda e `on-event` igual ao nome do script. O rollback é de execução manual e sem scheduler. |
| Propriedade local | Contas `evhml80-*` com marca `flash-evhml:…`, perfil `fw80-evento-final` e escopo `hotspot-bancada`. Diário `fw80-hml-journal-*` e quarentena `fw80-hml-deny-*`. Esses namespaces nunca entram nas regras de encaminhamento. |

O código reusa as rotinas nativas de prova DHCP/Hotspot, diário persistente, contas temporárias, permit, ACK e expiração offline. A guarda exige heartbeat recente e NTP sincronizado para a concessão. A concessão verifica conta, lease bound, MAC, IP, host e prazo antes e depois do login. O erro de ciclo de rede tem aviso genérico limitado por uptime. A guarda pode retirar acesso local com o coordenador indisponível. O perfil cativo atual deve permanecer dedicado ao Hotspot da bancada, com `login-by` vazio ou HTTPS. O funcionamento de `/ip/hotspot/active/login` com a configuração atual ainda precisa ser verificado na RB750r2.

## Artefatos e dry-run

Executar da raiz do workspace, escolhendo uma pasta nova. O gerador local usa os templates do motor compartilhado e recusa sobreposição. Ele não lê credenciais nem abre conexões.

```powershell
node routeros/eventos-hml.mjs .safety/executor-eventos-hml-revisao
node --test routeros/eventos-hml.test.mjs
npm.cmd test
```

O lote verificado está em `.safety/executor-eventos-hml/`. Ele contém três arquivos `*.source.rsc`, três `*.dry-run.rsc` e `SHA256SUMS.txt`. As fontes são corpos de scripts e o executor contém apenas marcadores de credencial. As versões de parser envolvem os mesmos corpos em um bloco inerte e podem ser lidas sem expor segredos. Os testes locais checam integridade, estrutura, escopo e contratos. A avaliação pelo parser do RouterOS fica para a janela autorizada.

O dry-run do Wrangler foi executado apenas para `previews-isolados/wrangler.hml.toml` e compilou o coordenador com os bindings HML esperados. Use o Wrangler local com `--dry-run`, uma pasta de saída nova, telemetria desligada e leitura automática de `.env` desabilitada para repetir essa verificação.

Após autorização explícita para transferência e dry-run na RB, conferir inventário, versão, hashes e nomes de arquivos. Usar somente os três arquivos de parser com marcadores. Confirmar no terminal de 7.21.4 que a opção `dry-run` existe e que o comando vai rodar em modo verboso. Comparar contagens de scripts, schedulers e regras antes e depois. [Manual do import RouterOS](https://manual.mikrotik.com/docs/cli-reference/import/)

```routeros
/import file-name=fw80-eventos-hml.dry-run.rsc verbose=yes dry-run
/import file-name=fw80-eventos-hml-guard.dry-run.rsc verbose=yes dry-run
/import file-name=fw80-eventos-hml-rollback.dry-run.rsc verbose=yes dry-run
```

## Janela de aplicação futura

1. **Backup e pré-condições.** Exportar e guardar a configuração da RB em área protegida, registrar IDs e ordem das regras da VLAN 80, perfis, atribuições de Hotspot, versão HML ativa e estado dos dois D1 HML. Confirmar backups restauráveis dos D1 HML e hashes de fontes. Confirmar NTP, HTTPS confiável até o coordenador, recursos na RB, associação de `EVENT_DEVICE_ID` dos Workers com a bancada e ausência de colisões nos três nomes de scripts, nos dois nomes de schedulers e nos namespaces. Confirmar inativos os legados HML, zero sessões legadas por drenar e WAN final ainda desabilitada. O mapa anterior da RB está registrado em `RELATORIO_RETOMADA_CODEX.md`.
2. **Coordenador.** Em publicação autorizada, adicionar o segredo novo apenas ao coordenador HML e publicar somente o candidato do coordenador. Usar valores distintos e armazená-los no canal seguro do operador. Revalidar versão em tráfego, bindings, flags e equivalência do Router ID sem imprimir valores. A etapa usa o esquema existente e dispensa migração. O Worker de Eventos já contém a autoridade de fila, ACK, permit e recuperação.
3. **RouterOS.** Em importação autorizada, configurar os corpos como scripts com os nomes acima. Preencher os dois marcadores apenas em canal protegido. Reservar `sensitive` para as permissões exigidas pela leitura da senha de conta do próprio executor. Manter `dont-require-permissions=no` e o mesmo proprietário para guarda e executor. Validar permissões mínimas de leitura, escrita, teste e leitura sensível antes de habilitar. Criar schedulers desabilitados com intervalos iniciais de 2 s para a guarda e 5 s para o executor. Medir latência HTTPS, utilização e a janela de permit na RB. Ativar a guarda e confirmar heartbeat em janela aprovada. Ativar o executor somente sob autorização, com a WAN final ainda bloqueada. [Permissões de scripts no RouterOS](https://manual.mikrotik.com/docs/developer-guides/scripting/scripting-tips-and-tricks/)
4. **Aceite físico inicial.** Restabelecer a ponte HTTPS e usar evento cortesia vigente em janela aprovada. Validar, inicialmente com WAN final bloqueada, a associação, DHCP, host, prova MAC/IP, criação temporária e revogação. Exercitar ACK perdido, claim duplicado, relógio dessincronizado, queda de HTTPS, reboot, recuperação, expiração e encerramento com dois clientes. Conferir os agendadores comerciais e a inexistência de mudanças no `perfil-flash` e nos recursos de produção.
5. **Navegação e encerramento.** Qualquer ativação das regras críticas WAN exige autorização própria. Verificar os dois sentidos, autenticação no Hotspot, lista de convidados e isolamento de tráfego sem autorização. A seguir, homologar Android e iPhone, cadastro sem OTP, navegação dos dois convidados, revogação e filas zeradas. A volta ao Pago da HML requer transição auditada de modalidade e aprovação operacional.

## Reversão

**Caminho normal.** Se a WAN final tiver sido aberta em janela posterior, revertê-la primeiro conforme o inventário e o plano autorizado daquelas regras. Encerrar o evento pelo painel ou iniciar a drenagem aprovada mantendo o executor e a guarda funcionando. Aguardar zero concessões e revogações pendentes, confirmar ACK, zero sessões próprias na RB e lista final vazia. Desabilitar o scheduler do executor, aguardar o fim dos jobs e desabilitar o da guarda. Manter o diário e a quarentena. Se for necessário voltar a versão do coordenador, usar somente o ID HML do snapshot de pré-aplicação, depois de confirmar a drenagem, em operação autorizada. A versão observada na auditoria foi `00b1c2a8-8114-4c5f-9c1f-9fd7371f61ac`. A configuração remota imediatamente anterior à aplicação tem precedência.

**Corte de contingência.** Se a revogação remota estiver indisponível, executar o script de rollback autorizado na RB correta. Ele verifica os objetos em escopo, desabilita os dois schedulers próprios e pede repetição se ainda houver job. Em seguida, coloca contas próprias na quarentena, desabilita essas contas e encerra sessões com identidade correspondente. Conferir zero sessões próprias e verificar o resultado de cada parte se o script parar. Esse corte local preserva contas desabilitadas, diário e históricos, e deixa os ACKs pendentes no D1. Manter o bloqueio WAN. Em nova janela autorizada, reconciliar o D1 em `drain-event`, com a guarda ativa e o executor limitado à manutenção. Confirmar `closed` na autoridade antes da reversão de versão ou conclusão da mudança de modalidade. Preservar objetos históricos e credenciais anteriores.

**Restauração.** Quando a mudança tiver criado configuração adicional, usar os IDs registrados no backup de pré-aplicação para reverter somente esses objetos. O script de contingência não altera as regras WAN, os perfis ou o D1. O plano depende da inventariação do conjunto aplicado na futura janela.

## Estado desta entrega

Passaram 239 testes Node e 13 verificações Python de `npm.cmd test`, além do teste dedicado do controle de modalidade, somando 253 verificações. Os testes com dois SQLite em memória exercitaram concessão, repetição de ACK, recuperação, permit, revogação de duas sessões e volta ao Pago após drenagem. Os seis hashes de RSC conferiram. O Wrangler concluiu o dry-run local do coordenador HML.

O parser RouterOS, o dry-run na RB, a publicação HML, a vinculação de credenciais reais aos novos scripts, a importação, a ativação e a homologação física continuam pendentes de janela autorizada. Nenhuma configuração da RB, da Cloudflare ou do D1 remoto foi escrita nesta entrega.
