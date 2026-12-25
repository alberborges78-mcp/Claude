# FlashWiFi — Etapa 01 | Preservação e inventário

**12/12/2026, Brasília (UTC−03).** Backup às 21:08:08. Última conferência às 21:20:00. Origem em `C:\Users\Alecrim\Claude\Flashwifi`.

**Resultado.** Os 77 arquivos selecionados puderam ser recuperados em memória e conferidos com a origem. O backup protege os fontes selecionados no perfil Windows atual. Recuperação após perda da máquina, restauração operacional e capacidade para 500 convidados continuam sem comprovação. O teste local do portal falhou.

## 1. Preservação

**Destino exclusivo criado fora do projeto**

`C:\Users\Alecrim\Claude\Flashwifi_Backup_20261212_210808_297`

| Medida | Resultado |
|---|---:|
| Arquivos selecionados e protegidos | 77 de 77 |
| Bytes dos originais | 3.017.866 |
| Bytes das cópias criptografadas | 3.035.006 |
| Manifesto SHA256.csv | 13.116 bytes |
| Total lógico no destino | 78 arquivos, 3.048.122 bytes |
| Divergências nas verificações concluídas | 0 |

SHA-256 do próprio `SHA256.csv`, calculado e reconferido separadamente

`BE3ABB4266AD2B658CFC5BCEC55C628C3781A848E625F707DEE980AA6F42FB86`

O diretório foi criado sem reutilizar pasta anterior. Antes da cópia foi aplicada ACL sem herança da pasta superior, com acesso concedido apenas ao usuário Windows executor. Cada arquivo foi lido em memória e gravado com DPAPI CurrentUser no caminho relativo original acrescido de `.dpapi`. O manifesto contém somente Path, Bytes, SHA256 do original e ProtectedSHA256 da cópia. Ele fica sob a mesma ACL, sem conteúdo dos arquivos.

Na primeira validação, a cópia foi relida, conferida pelo hash da cifra, descriptografada em memória e comparada por tamanho e SHA-256 com o manifesto e por SHA-256 com a origem relida. O ambiente restrito não conseguiu abrir o manifesto protegido. Uma conferência adicional sob a conta autorizada foi interrompida por falta do caminho de origem no comando de verificação. A repetição com caminho definido confirmou o hash do manifesto, as regras de acesso dos 78 arquivos e a integridade dos 77 conteúdos. Nenhum original foi regravado. A conferência cobre bytes e estrutura relativa, sem garantir metadados NTFS, restauração em disco ou inicialização do sistema.

### Escopo recuperável

O manifesto é a lista exata. A seleção abrange os módulos principais do Worker, dashboard, acessos manuais e Starlink, SQL e documentação Markdown da raiz existentes no momento da cópia, três configurações Wrangler, package.json e package-lock.json, os 14 arquivos de portal/ incluindo site institucional, hotspot/login.html, agente e inicializador, scripts selecionados de configuração do MikroTik e BB, testes, fontes e configuração do webhook-relay e seis arquivos de dashboard-stage para acesso manual e telemetria. O diagnóstico anterior está incluído. Este relatório foi produzido depois da cópia.

**Exclusões deliberadas.** Ficaram fora arquivos avulsos de credenciais, ambientes locais, material criptográfico, certificados, segredos protegidos já existentes, perfis de navegador, configurações locais de provedores, logs, exportações, estados locais do Wrangler, dependências instaladas, caches, automações de navegador, cópias históricas, candidatos, imagens de trabalho e utilitários fora da seleção. Não houve cópia do projeto irmão. Não houve exportação do D1, da configuração dos equipamentos, do ambiente Cloudflare/Vercel ou de chaves. A busca ampla encontrou subpastas de dependências sem permissão de leitura em capport-acme-deps. Elas não integram a seleção. Não foi realizada certificação de ausência de segredos embutidos nos fontes, por isso toda a carga foi cifrada.

**Limitação crítica.** A pasta irmã compartilha o armazenamento e a raiz Git superior. DPAPI depende do perfil e das chaves Windows. Uma falha do disco ou perda do perfil pode inutilizar ambas as cópias. Não publicar o manifesto nem o backup. Planejar segunda cópia cifrada em mídia independente com recuperação controlada e guardar o hash do manifesto em registro independente. O hash local detecta divergência em relação à referência, sem oferecer assinatura de autoria.

## 2. Inventário funcional

O manifesto wrangler.production.toml aponta para worker.js, ativos de portal/, D1 flashwifi-db, BB e reconciliação a cada minuto. A interface administrativa usa dashboard.mjs e dashboard-page.mjs. A análise abaixo combina fontes locais e histórico. Não foram consultados equipamentos ou serviços ativos.

| Responsabilidade | Componentes e comportamento observado |
|---|---|
| Compra e Pix | portal/portal.js abre /payments/session e /payments/orders, acompanha /payments/status e solicita /payments/reconcile. worker.js confirma pagamentos, trata notificações e reconcilia pendências. webhook-relay/api e lib/bb-client.mjs contêm a ponte bancária. |
| Fila comercial | device_queue em schema-preview.sql associa trabalho a pedido único. /device/queue reserva um item por vez com identificador de reserva, limite de cinco tentativas e prazo de dois minutos. /device/ack confirma resultado e access_grants registra a concessão. A seleção evita concessões manuais em ativação, ativas ou em revogação. |
| Comunicação comercial | iniciar-hotspot-producao.py referencia hotspot-agent.py. O agente consulta a API do Worker, opera a REST do MikroTik e aguarda cinco segundos por ciclo. provision valida MAC, pedido e duração, cria usuário vinculado ao MAC, trata repetição e renova o host. Não executar o inicializador para inspeção. |
| Janela temporária | checkout-windows.sql e openCheckout em worker.js regulam dois minutos de compra e nova tentativa em dez minutos, com exceções. bankAccessUrl e o fluxo de cópia do Pix em portal/portal.js acionam o login trial do Hotspot. check_router aceita trial ausente ou configuração de dois minutos com reinício em dez. O contador da tela não impõe corte de rede. O login.html local aponta para homologação. |
| Acesso manual | manual-access.mjs e manual-access.sql atendem painel, consulta de status, /device/manual-queue e /device/manual-ack. claimManual prioriza revogações, recupera reservas após 30 s e marca pendências antigas como falhas ao consultar a fila. Uma compra pendente ou reservada pode encerrar uma solicitação manual ou provocar revogação. |
| Executor manual | dashboard-stage/instalar-acesso-manual.py, manual-template.rsc e ajustar-agenda-manual.py descrevem o script RouterOS flashwifi-manual a cada 10 s em segundo plano. Verifica contas próprias, consulta trabalho, provisiona ou remove acesso e confirma. router_config.py serve aos instaladores. |
| Telemetria | dashboard-stage/instalar-coletor.py e telemetry-template.rsc descrevem flashwifi-telemetry a cada 30 s. Lê hosts, ativos, DHCP, interfaces, vizinhos, contadores e recursos, envia para /device/telemetry. ingestTelemetry em dashboard.mjs alimenta o painel. Ver dashboard-telemetry.sql e dashboard-asset-names.sql. Amostras periódicas podem perder sessões breves. |
| Expiração | No comercial, limit-uptime limita uso acumulado. expire_accounts e remove_user tratam prazo absoluto e encerramento no roteador. No manual, o modelo RouterOS verifica vencimentos e remove sessões, cookies e usuários próprios. Estado vencido no D1 ou ACK de criação não comprova desconexão física. |

**Complemento ao diagnóstico anterior.** dashboard-stage/CHECKPOINT.md registra coletor nativo ativo à época e publicação do acesso manual em 01/12/2026, incluindo leitura agendada da fila vazia. Isso explica por que o agente Python comercial não consome essas rotas. O diretório de preparação contém artefatos relevantes para recuperação. O registro histórico não confirma as versões ou agendas atuais. O checkpoint permanece na origem, fora da seleção de seis arquivos desse diretório.

## 3. Testes locais

Execução direta com Node 24.19.0, sem scripts npm, com permissões de leitura no projeto, sem autorização de escrita, cache de compilação desabilitado e bloqueios em memória para fetch real, HTTP/HTTPS request e conexão de socket Node. As simulações de fetch dos testes foram permitidas. Python usou -I -B -S, roteadores fictícios e auditoria bloqueando operações de socket, urllib e subprocessos. As proteções foram aplicadas aos processos de teste, sem editar os fontes. Não houve captura independente de tráfego.

| Arquivo | Isolamento e resultado |
|---|---|
| worker.test.mjs | Worker chamado diretamente, SQLite descartável em memória e provedores simulados. 44 passaram, zero falhas, cancelamentos ou pulos. |
| webhook-relay/relay.test.mjs | Transporte bancário substituído por funções de teste. 19 passaram, zero falhas, cancelamentos ou pulos. |
| hotspot-agent.test.py | Dois testes passaram com FakeRouter e variante. Cobrem repetição sem prorrogação, expiração, desconexão e continuidade após falha de uma conta. |
| testar-calculo-acessos.mjs | Saída 0. Conferência de trechos de starlink-ui.mjs e exemplos aritméticos. Não exercita painel real. |
| portal.test.cjs | Saída 1, reproduzida. ReferenceError em URL dentro de bankAccessUrl, portal/portal.js:207, chamada por createPix na linha 245 e pelo teste na linha 34. A VM oferece URLSearchParams e omite URL. As validações posteriores não foram concluídas. |

**Interpretação.** 65 casos passaram nas três suítes com contagem, além da verificação Starlink. A falha do portal indica uma lacuna no ambiente simulado. Não comprova falha em navegador real. Em etapa autorizada, fornecer URL à VM do teste, revisar os demais objetos simulados e repetir QR, comprovante, cópia e trial. Não houve correção nesta etapa.

Foram excluídos verificar-script-dashboard.mjs por escrever dashboard-gerado-check.js, test-starlink-local.py por HTTP, dashboard-stage/test-collector.py por operar scripts do roteador e diagnósticos ou instaladores que podem alcançar ambientes reais. Não foram testados D1 remoto, Pix real, WhatsApp, Wi-Fi, capacidade, failover, navegadores reais ou restauração operacional.

## 4. ZAPZAP no pedido_escolar

Leitura de código em `../pedido_escolar/supabase/functions/process-whatsapp-outbox/`, principalmente index.ts e zapzap.ts. Localizado também src/test/zapzap_receipt.test.ts, sem execução. Nenhum segredo foi consultado e nenhuma instância foi contatada.

- A função usa autorização administrativa ou de agendamento, reservas por RPC para lembretes Pix e recibos, registro de resultado e controle de habilitação. Verifica a identidade e o estado CONNECTED da instância. Há limites de espera de 10 s na verificação e 35 s no envio.
- O adaptador normaliza números brasileiros com DDI 55 e envia texto por POST no caminho relativo /send/text da instância. Interpreta identificador e estado da resposta, separando SENT, FAILED e REVIEW. Respostas ambíguas, inclusive certos erros HTTP, podem exigir revisão.
- O padrão de reserva, validação e tratamento de incerteza é aproveitável. Não foi demonstrado suporte contratual a autenticação, entrega efetiva, limites para 500 pessoas ou idempotência do provedor. SENT não comprova que o convidado recebeu ou digitou o código.
- Recomenda-se adaptador próprio no servidor FlashWiFi, com configuração, orçamento, instância e credenciais segregados. Não reutilizar o banco, a fila ou os acessos do projeto escolar. Confirmar política de autenticação do fornecedor, modelos permitidos, cotas, custos e tratamento de dados antes de integrar.

## 5. Proposta independente para 500 convidados

### Dimensionamento preliminar

Hipóteses de projeto, sem medição. Considerar um código inicial por participante, uma concessão por pessoa e até 20% de reenvios para dimensionar a mensageria.

| Chegada de 500 pessoas | Solicitações iniciais/s | Envios/s com margem de reenvio |
|---|---:|---:|
| 5 minutos | 1,67 | 2 |
| 1 minuto | 8,33 | 10 |
| 30 segundos | 16,67 | 20 |

Para 500 solicitações no mesmo instante, aceitar de forma durável e controlar a vazão. A 20 envios/s, 500 envios levam pelo menos 25 s e 600 levam 30 s, sem contar entrega. A 5/s, 600 ocupam 120 s. O agente comercial atual, com pausa de cinco segundos por item, precisaria de cerca de 42 minutos para 500 trabalhos sem latência adicional. Não encaminhar convidados por essa fila.

### Fluxo e limites

1. **Entrada isolada.** SSID/VLAN e contexto Hotspot próprios, portal de evento, API e armazenamento separados do D1 comercial. Sinal de habilitação desligado por padrão. Vincular evento, equipamento e host observado a desafio curto. Recusar MAC informado pelo navegador como prova isolada. Banda exclusivamente no Grandstream. Verificar capacidade dos APs, endereçamento para mais de 500 clientes com folga, DHCP, NAT, link e CPU da RB.
2. **Cadastro.** Nome completo, número normalizado e consentimento comercial desmarcado e opcional. Guardar versão, data, escolha e retirada. Proteger o telefone e limitar leitura e retenção. Testar acesso temporário ao WhatsApp sem dados móveis em rede isolada, sem consumir ou ampliar o trial Pix.
3. **Fila de mensagens.** Gravar desafio e intenção de envio atomicamente. Consumidores com limite por instância e cotas por número, origem e evento. Gerar código criptograficamente aleatório na etapa de envio, persistir somente verificador protegido e expiração, nunca registrar o código. Invalidar o anterior no reenvio. Resultado incerto exige reconciliação ou reenvio solicitado e limitado. Evitar repetição automática cega. Não manter requisição do portal aberta aguardando entrega.
4. **Validação.** Limitar tentativas, consumir uma única vez e criar trabalho de concessão idempotente na mesma transação. Usar tabelas próprias para eventos, participantes, consentimentos, desafios, sessões, trabalhos e auditoria. Índice único para concessão aberta por dispositivo e evento. Não gerar pedido, pagamento ou receita.
5. **Executor de rede separado.** Serviço local com conexão de saída autenticada, reservas em lotes, prazo de reserva, confirmação individual e repetição com espera crescente. Começar em bancada com lotes de 10 e concorrência baixa ajustável por roteador. Serializar por dispositivo. Medir tempo por operação e reduzir concorrência quando aumentar a latência comercial. Para ativar 500 em 60 s após validação seriam necessárias pelo menos 8,34 ativações/s sustentadas. Lotes reduzem consultas à nuvem, sem garantir vazão no MikroTik.
6. **Prioridade e falhas.** Proteger contas comerciais e manuais por escopo de rede e propriedade explícita. Recusar colisão. Se o equipamento não garantir segregação, exigir rede dedicada antes do piloto. Priorizar revogações, rejeitar trabalhos vencidos, limitar tentativas e separar falhas para revisão. Com fila saturada, informar espera e suspender novas entradas antes de prejudicar vendas.
7. **Corte e auditoria.** Vencimento absoluto local pelo menor prazo entre duração e fim do evento. Prever bloqueio coletivo de novas entradas no fim e remoção das sessões próprias mesmo sem nuvem. Confirmar mecanismo no RouterOS instalado. Registrar solicitação, verificação, ACK, conexão observada, última atividade, revogação e desconexão, com horários UTC, origem e correlação. Distinguir amostra ausente de sessão encerrada.

### Homologação proposta

Simular 50, 100, 250 e 500 participantes, depois rajada simultânea de 500 com 20% de reenvios e compras comerciais concorrentes. Começar com provedor e roteador simulados. Medir idade das filas, p95/p99 de entrega e ativação, erros, duplicatas, CPU, memória, latência do painel e vendas. Em bancada autorizada, testar perda de ACK, reinício, relógio incorreto, queda do agente, perda da nuvem, indisponibilidade do ZAPZAP e encerramento simultâneo.

Metas iniciais para aprovação — zero concessões duplicadas ou sem código válido, zero sessões comerciais removidas, zero pedidos de evento nas vendas, p95 de ativação até 60 s após verificação e aumento de até 10% no p95 comercial frente à referência. Definir tolerância de corte e prazo de entrega antes do piloto. Nenhuma dessas metas foi validada.

## 6. Versionamento e recuperação propostos

O diagnóstico anterior identificou a raiz Git em `C:\Users\Alecrim\Claude` e Flashwifi sem arquivos rastreados. Nenhuma operação Git foi executada nesta etapa. O estado do repositório não foi reconfirmado.

1. Criar futuramente repositório privado independente, preferencialmente fora da árvore Git compartilhada. Fazer seleção explícita dos fontes. Excluir backups, perfis, logs, ambientes, certificados, dumps, caches e credenciais. Revisar scripts operacionais e substituir dados sensíveis por referências externas antes de versionar.
2. Revisar alterações e executar verificação de segredos antes do primeiro registro. Manter versões de dependências travadas, migrações ordenadas e documentar a correspondência entre Worker, portal, agente, relay, scripts RouterOS e configuração Grandstream. Registrar versão estável e evidências dos testes.
3. Para restaurar, usar o perfil Windows original em ambiente controlado. Conferir o SHA-256 do CSV contra referência confiável, rejeitar caminhos absolutos ou que escapem do destino e validar ProtectedSHA256. Descriptografar cada arquivo com DPAPI CurrentUser, conferir tamanho e SHA256 e gravar somente em pasta privada nova com caminho relativo original, sem sobrescrever. Conferir os 77 arquivos novamente.
4. Recuperar segredos por processo separado e autorizado. Reconstituir dependências pelo lockfile em ambiente isolado, conferir migrações e dados a partir de exportações autorizadas futuras, testar primeiro com simulações. Não executar automaticamente instaladores, scripts de configuração ou publicação.
5. Antes de qualquer mudança operacional, obter cópias protegidas e independentes do D1 e das configurações efetivas, definir responsáveis, prazo de recuperação e perda máxima de dados aceitável. Ensaiar restauração completa em bancada. Para reversão do evento, bloquear novas entradas, revogar apenas sessões próprias, confirmar o corte, desativar os componentes exclusivos e conferir o fluxo comercial.

**Próximas decisões.** Aprovar correção do teste do portal, estratégia de segunda cópia e recuperação de chaves, inventário autorizado das versões ativas, contrato ZAPZAP, topologia de rede e metas de capacidade. Nenhuma implementação, instalação, alteração de banco persistente ou equipamento, mensagem ou publicação foi realizada.
