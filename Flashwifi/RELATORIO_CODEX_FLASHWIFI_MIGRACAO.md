# FlashWiFi | Auditoria local e preparação da migração
21/12/2026 · PC Arte · Decisão operacional: manter a configuração vigente.

## 1. Diagnóstico inicial

O executor comercial já é nativo. O checkpoint relata equivalência lógica dos três scripts com os templates sanitizados e agendamentos habilitados no RB750r2. Esses registros anteriores mostram comunicação parcial. Não comprovam uma venda ponta a ponta, três autenticações individuais ou continuidade com o Arte desligado. A etapa local está pronta para revisão. A migração definitiva permanece pendente.

## 2. Arquivos examinados

Leitura integral por processamento local com filtro de conteúdo sensível de IMPLEMENTACAO_CHECKPOINT_20261221.md, worker.js, worker.test.mjs, dashboard.mjs e de routeros/ (README.md, flashwifi-edge.template.rsc, flashwifi-manual.template.rsc, flashwifi-telemetry.template.rsc, flashwifi-edge.test.mjs, flashwifi-templates.test.mjs, auditar-credenciais.py e patch-worker-auth-test.py). Não há README.md na raiz. O README aplicável está em routeros/. Revisão dirigida dos fluxos, sem executar scripts de administração.

Também foram consultados manual-access.mjs, manual-access.sql, schema-preview.sql, package.json e trechos de wrangler.production.toml, hotspot-agent.py, hotspot-agent.test.py e iniciar-hotspot-producao.py. Inventário de arquivos e processos por nome. Nenhuma leitura de valores de secrets reais, arquivos de credenciais ou banco persistente.

## 3. Problemas e contratos dos fluxos

### Pago

- paymentConfirmationStatements verifica referência, valor, moeda e confirmação Pix. O lote confirma pagamento, atualiza pedido e enfileira uma vez por order_id. A conciliação agendada complementa a consulta do portal. Uma confirmação repetida não recupera automaticamente uma fila já falha.
- GET /device/queue altera estado. A reserva é condicional, usa UUID e incrementa attempts. Após dois minutos, uma nova consulta recupera a tarefa ou encerra em failed na quinta tentativa. Manual em granting, active ou revoking bloqueia a retirada para o MAC. Não há exclusão comercial global por MAC entre pedidos distintos.
- Edge a cada 5 s valida relógio, MAC, prazo e cadastro. Reutiliza o vencimento da marca do mesmo pedido, recusa cadastro incompatível e cria usuário vinculado ao MAC quando livre. Remove trial aplicável e força nova avaliação do host. ACK confirma provisionamento, sem provar navegação. Na expiração, desabilita, derruba sessão e após 900 s remove a conta marcada.
- Antes da correção, falha entre completed e a concessão podia deixar o pedido sem acesso registrado e fora da fila. O vencimento do grant continua limitado pelo menor prazo entre o reportado e a duração desde o ACK. O status público verifica ends_at e preserva comprovante.
- Falha de fetch após criação é resultado incerto. O retry reaproveita a marca enquanto existe. Depois de expurgada, uma tarefa antiga pode recriar tempo. Outro pedido para MAC ocupado pode esgotar tentativas. Em ambos os casos, conferir pedido, pagamento, claim, marca, sessão e prazo antes de autorizar recuperação. Nunca reenfileirar às cegas. ACK negativo explícito é terminal para a fila e deixa o pedido pendente de acesso.

### Manual

- Administração exige autenticação e origem válida. grant usa amostra de até 90 s, cliente em portal, MAC válido e duração de 60 a 86400 s. Índice parcial permite uma operação aberta por dispositivo/MAC. Mesmo ID e cliente retornam o estado existente, inclusive se a duração enviada mudar. Não existe renovação em curso. Para novo período, concluir a anterior, aguardar retorno ao portal e solicitar outro ID.
- A cada 10 s o executor consulta a fila. Pending acima de 120 s falha. Reserva é retomável após 30 s, com teto inicial de duração mais 30 s. O roteador limita ao tempo restante e à duração, verifica host único, IP, sessão e cadastro. Reutiliza marca própria sem ampliar prazo. Conta alheia leva a skipped.
- end cancela pending ou pede revogação. Pix cancela pendência ou aguarda remoção do manual. A remoção atinge conta marcada, sessões e cookies correspondentes. A expiração local independe da nuvem, mas o estado remoto depende do próximo poll e ACK. Revogação sem ACK pode bloquear Pix por tempo indeterminado. Monitorar idade de revoking. Antes, qualquer resultado para o mesmo claim terminal podia parecer repetição válida.

### Telemetria

- A cada 30 s o script agrega portas da bridge, hosts, DHCP, sessões, AP, interfaces e vizinhos. HTTPS com certificado verificado, sem redirecionamento. Não há spool para reenvio. Falha de relógio, TLS ou coleta pode gerar lacuna. Sessão não trial é classificada como paid pelo template, inclusive possível cortesia. Usar pagamentos confirmados para receita.
- ingestTelemetry limita 64000 bytes, 250 clientes, 50 APs e desvio de 120 s. A primeira amostra por dispositivo e janela de 30 s vence. O painel omite MAC, mas o snapshot o contém. Deltas ignoram reset, intervalos acima de 90 s e contadores decrescentes. Painel de 15 min e totais diários UTC−3.
- A retenção existente remove slots anteriores a 48 h durante ingestão. O histórico manual tem ações administrativas de exclusão. Nenhum desses mecanismos foi alterado ou acionado em dados reais. Para preservar uma fotografia integral da migração, planejar cópia protegida antes da janela e verificar restauração isolada. A estabilidade do identificador não garante retenção ilimitada.

## 4. Alterações locais

- worker.js, recordAck: transição de fila, efeitos no pedido, grant e leitura final no mesmo DB.batch. Cada efeito exige dispositivo, ID, claim e estado correspondentes. Conflito apenas de order_id preserva o primeiro grant. Repetição compatível pode completar um registro antigo incompleto. Falha de gravação reverte o lote.
- worker.js, telemetria: sem nenhuma chave efetiva retorna 503 antes de persistir, mesmo com autorização legada. Evita aceitar amostras sem clientes em configuração incompleta. Nenhuma mudança no algoritmo histórico.
- manual-access.mjs: repetição terminal exige resultado coerente e, para ativo, o mesmo vencimento. Divergência retorna 409. Mantida a transição de concessão em andamento para revogação.
- worker.test.mjs: oito casos adicionais. Sem alteração de schema, dependências, scripts RouterOS ou configuração externa.

## 5. Testes e resultados

Base npm.cmd test: 102 Node + 2 Python aprovados. Após mudanças, execução direta de todos os arquivos definidos em test:node e test:agent com Node 24.19.0 e Python 3.14.7: 110 Node, zero ignorados, 2 Python, zero falhas. Worker isolado 56/56, incluído no total. Escopo da suíte é o package.json da raiz. Utilitários de bancada e produção ficaram fora.

| Fluxo | Teste local e simulação | Limite |
|---|---|---|
| Pago | Confirmação, conciliação, rollback por trigger SQLite, repetição, ACK negativo e contraditório, claim antigo, quinta tentativa, comprovante e prazo | Banco e roteador reais pendentes |
| Manual | Concessão, repetição, conflito de MAC, prioridade Pix, cancelamento, ACK divergente, expiração e remoção repetida | Renovação é nova concessão. Verificar sessão real |
| Telemetria | Deltas, reinício, identidade e chave ausente | Coleta física e carga máxima pendentes |
| Autenticação | Três casos separados de ping, rota própria e 401 após retirar token sintético | Nenhum valor implantado testado |
| Independência | Inspeção dos contratos dos templates e Worker sem agente | Desligamento físico pendente |

SIMULAÇÃO usa provedores substituídos, SQLite em memória e roteador falso. TESTE LOCAL executa código JS/Python e verificações estáticas dos templates. HOMOLOGAÇÃO DE BANCADA e PRODUÇÃO não foram executadas nesta etapa.

## 6. Dependências do PC Arte

- Caminho previsto: cliente → portal/Worker → D1 e pagamento BB → filas HTTPS consultadas pelo MikroTik. Telemetria vai diretamente ao Worker. Configuração local de produção indica assets, DB, BB_MTLS, relay BB na Vercel e cron a cada minuto. Há também integração Mercado Pago legada. Confirmar DNS, internet, hora, cadeia TLS, portal cativo, serviços bancários, webhook e disponibilidade externa sem o Arte.
- hotspot-agent.py contém provisionamento, expiração e ACK alternativos. iniciar-hotspot-producao.py é lançador local. Execução concorrente pode disputar claims. Não ativar como contingência automática. Scripts de bancada HTTPS, medidor, contratos, piloto ZapZap e ferramentas CDP exigem avaliação separada se usados pelo operador. Não há chamada obrigatória a eles nos três templates.
- No Arte foram observados 9 processos Node e nenhum python/pythonw no primeiro levantamento. Não foram lidos argumentos. Função das instâncias não confirmada. Nenhum serviço pelo filtro de nome FlashWiFi/hotspot/MikroTik/ZapZap. Consultas de tarefas via PowerShell, COM e schtasks indisponíveis. Falta inventariar tarefas, inicialização, serviços com nomes genéricos, túneis e eventuais relays locais em contexto autorizado. Não encerrar processos com base nessa contagem.

## 7. Autenticação

O último registro do checkpoint indica suporte multi-token publicado e presença de FLASH_DEVICE_TOKEN_PREVIOUS, corrigindo nota anterior do README. Presença não comprova conteúdo. O checkpoint relata três tokens distintos e 401 para a configuração local. Nenhum foi extraído ou comparado nesta sessão. O Worker aceita o principal ou entradas anteriores separadas por vírgula, remove espaços periféricos e ignora vazias. Todos têm as mesmas permissões nas seis rotas de dispositivo. A lista não restringe token por script.

Em fase autorizada, testar separadamente flashwifi-edge, flashwifi-manual e flashwifi-telemetry com GET /device/ping por canal seguro, sem redirecionar, sem eco, rastreamento, argumentos com valores ou logs de cabeçalhos. Registrar somente nome, horário, HTTP e validação de authenticated e device. Exigir três 200 corretos. Em 401 parar e reconciliar a origem. Nunca usar GET das filas como sonda passiva.

## 8. Identidade histórica

Segundo o último inventário documentado, FLASH_TELEMETRY_HMAC_KEY estava ausente. Assim a chave efetiva era o valor exato de FLASH_DEVICE_TOKEN do Worker. A expressão usa primeiro a dedicada se verdadeira e depois o principal. O Bearer apresentado, a lista anterior e o arquivo local não determinam a chave. Estado atual remoto não reconfirmado.

Entrada UTF-8 manual-access:FLASH-WIFI:<MAC> com MAC maiúsculo separado por dois-pontos. HMAC-SHA256, primeiros 16 bytes, hexadecimal minúsculo 8-4-4-4-12 sem alterar bits UUID. MAC inválido não produz client_key. Mudança de MAC privado também muda a identidade.

Sob autorização, localizar a origem protegida do principal histórico. Validar em ambiente controlado contra pares históricos MAC/client_key de vários períodos, retornando apenas igualdade e contagens. Se não houver fonte verificável ou houver divergência, manter fallback e bloquear rotação. Não inferir pela aceitação de ping. Com autorização específica, copiar os mesmos bytes para a dedicada por canal de secrets sem exposição, manter principal e lista inalterados e comparar amostras novas e antigas. Nunca gerar substituta aleatória ou reescrever históricos.

## 9. Limpeza proposta, sem exclusões

- Catalogar variantes before, candidate, backups de portal, Worker e agente. Identificar versão de referência e preservar cópias para rollback. package.json ainda aponta main para worker.before-bb-relay.js, enquanto Wrangler usa worker.js. Auditar consumidores CommonJS antes de ajustar.
- Após prova sem PC, retirar da inicialização apenas duplicatas confirmadas do agente com autorização. Preservar código e testes. Separar patchers pontuais de execução cotidiana para evitar reaplicação.
- ws aparece em ferramentas CDP e diagnóstico. Avaliar segregação como dependência de ferramentas após revisar consumidores. Não remover. Manter scripts de evento, contratos e bancada até identificar seus responsáveis e impacto.

## 10. Pendências e bloqueios

Inventário Windows completo, confirmação individual dos tokens, fonte verificável da chave, cópia restaurável, prova de funcionamento sem PC e validação do lote no D1 de homologação. Monitorar fila paga failed, pedidos confirmados sem grant, revogações antigas e lacunas de telemetria. Nenhuma autorização de produção está implícita neste relatório.

## 11. Procedimento recomendado

1. Obter autorização por ambiente e operação. Registrar versão publicada, configurações e contagens sem valores sensíveis. Preparar cópia consistente com acesso restrito, validar restauração isolada e definir janela de retorno.
2. Em bancada isolada, validar os três pings e a identidade conforme seções 7 e 8. Exercitar Pix de homologação, navegação, ACK perdido, reprocessamento, vencimento, manual, nova concessão, conflito e prioridade Pix. Conferir fila, acesso real, histórico e painel.
3. Repetir com Arte desligado em janela autorizada, inclusive reinício controlado do ambiente de bancada. Observar pelo menos um ciclo completo de vencimento, várias amostras e conciliação. Exigir um grant por pedido, nenhuma extensão indevida, nenhuma duplicidade de MAC, chaves iguais e ausência de lacunas inexplicadas.
4. Separar a retirada do PC da rotação de credenciais. Somente após aprovação dos resultados, autorizar separadamente fixação da chave, eventual publicação das correções e validação monitorada em produção. Manter executores nativos e credenciais vigentes nesta fase. Rotação futura exige plano próprio coordenado.

## 12. Riscos e rollback

Parar diante de identidade divergente, 401 inesperado, Pix confirmado sem acesso, duplicidade, revogação presa ou perda de amostras. Restabelecer o Arte se o teste de desligamento revelar dependência, sem iniciar outro consumidor da fila. Em mudança futura autorizada, retornar à versão anterior registrada e à configuração protegida correspondente. Se a dedicada recém-introduzida divergir, voltar ao fallback apenas com principal histórico intacto e autorização. Preservar registros gerados na janela, reconciliar por pedido e não sobrescrever o banco vivo com uma cópia antiga. Nesta etapa basta manter as mudanças locais fora da publicação. Nenhum rollback externo foi necessário.
