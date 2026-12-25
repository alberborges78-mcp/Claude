# FlashWiFi Eventos | Aprovação técnica pré-bancada

21/12/2026 · Revisão de continuidade · [Relatório principal](RELATORIO_CODEX_FLASHWIFI_EVENTOS.md) · [Runbook](RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md) · [Ficha dos equipamentos](CHECKLIST_EQUIPAMENTOS_BANCADA_EVENTOS.md)

**Parecer: validação local aprovada com ressalvas. Ativação e homologação física bloqueadas.** Não iniciar a troca administrativa. A configuração local mantém `EVENT_SHARED_EDGE="false"` e a primeira chamada pode fechar admissões antes de descobrir que a segunda não consegue concluir.

## 1. Resumo executivo

A base local permite escolher entre vendas individuais e concessões a convidados, com um único executor. Os testes cobrem os dois sentidos da troca, concorrência de comandos, ACK em trânsito, falhas e preservação de sessões. O próximo passo recomendado é conferir por leitura a identidade, o isolamento e a recuperabilidade do D1 Pago de homologação, depois de autorização específica. Não há prova de que o ambiente publicado corresponda aos arquivos locais.

## 2. Arquitetura final do Pago e de Eventos

| Etapa | Pago | Eventos |
|---|---|---|
| Origem da autorização | Confirmação Pix do pedido individual | Evento elegível, aparelho vinculado e código do convidado validado |
| Registro operacional | device_queue e access_grants | event_cloud_sessions ligada a event_open_guests por access_id e evento |
| Receita | Pedido e pagamento individual | Contrato do organizador, recebimento ou cortesia |
| Término | Vencimento do acesso | Vencimento ou revogação seletiva da sessão |

O Worker Pago autentica o edge e coordena a modalidade. O Worker Eventos recebe chamadas privadas de administração, portal e execução. Os registros permanecem nas respectivas bases. Não há venda fictícia de convidado. Manual e telemetria permanecem independentes da seleção comercial. A chave de identidade continua priorizando FLASH_TELEMETRY_HMAC_KEY com fallback para FLASH_DEVICE_TOKEN. A credencial apresentada não determina o client_key.

## 3. Exclusividade confirmada no escopo local

| Estado persistido | Nova venda ou reserva Pago | Novo convidado ou grant Eventos | Trabalho anterior |
|---|---|---|---|
| paid | Sim | Não | ACK e expiração |
| drain-paid | Não | Não | Receber ACK e conciliar pendências |
| event | Não | Sim, se as condições do evento forem atendidas | Manter sessões anteriores |
| drain-event | Não | Não | ACK, expiração e cortes seletivos |

Há no máximo uma modalidade admitindo novos acessos. A drenagem admite zero. Uma sessão anterior pode continuar até o vencimento. O ensaio não prova exclusividade de processos físicos, credenciais externas ou versões publicadas.

## 4. Inventário das alterações

**Nesta revisão documental** foram atualizados apenas este parecer, RELATORIO_CODEX_FLASHWIFI_EVENTOS.md e IMPLEMENTACAO_CHECKPOINT_20261221.md. O parecer anterior foi preservado ao final. O runbook foi consultado e mantido.

**Trabalho acumulado**, conforme os registros da sessão e arquivos presentes:

- Novos componentes locais: modalidade-hml.sql, modalidade-hml.mjs, event-preview/nuvem/shared-edge.mjs e routeros/edge-eventos-hml.mjs. Os ensaios routeros/latencia-eventos.sim.mjs e routeros/orcamento-eventos.sim.mjs ficam fora da execução operacional.
- Integração modificada: worker.js, wrangler.preview.toml e, em event-preview/nuvem/, worker-web.mjs, worker.mjs, fila.mjs, fluxo-unico.mjs, tela-fluxo-unico.js e wrangler.homologacao.toml.
- Regressões: worker.test.mjs, routeros/flashwifi-edge.test.mjs e event-preview/nuvem/convidados.test.mjs. A revisão anterior acrescentou testes de SQL e de proteção da rota administrativa.
- Documentação de apoio: RUNBOOK_HOMOLOGACAO_BANCADA_EVENTOS.md e CHECKLIST_EQUIPAMENTOS_BANCADA_EVENTOS.md. Os templates originais e o executor legado continuam disponíveis.

O Git do diretório pai lista Flashwifi como não rastreado e zero arquivos indexados nesse escopo. Este inventário é documental. Não existe base Git local para reconstruir um diff completo nem para garantir rollback por checkout.

## 5. Recursos HML conferidos nos arquivos

| Recurso | Valor local | Condição de uso |
|---|---|---|
| Worker coordenador | flashwifi-api-homologacao, worker.js, ASSETS em portal, cron por minuto | Conferir conta, versão, destinos externos e isolamento do cron |
| DB | flashwifi-db-preview, UUID 5ab15dac-6a0d-49a3-9d99-8b2d6e66167b | Único destino proposto para modalidade-hml.sql |
| Worker de Eventos | flashwifi-eventos-hml-1214, worker-web.mjs | Exigir versão compatível com os três pontos privados |
| EVENT_DB | flashwifi-eventos-hml-1214, UUID 4eb5d268-6309-44c4-ab25-0fa270b08623 | Nenhuma alteração proposta nesta etapa |
| Bindings privados | EVENTS_ADMIN → EventAdministration, EVENTS_GUEST → EventGuest, EVENTS_EDGE → EventEdge | Mesmo serviço de Eventos HML |
| Controle | FLASH_MODE_CONTROL=exclusive nos dois TOMLs HML, EVENT_SHARED_EDGE=false em Eventos | Não iniciar POST de troca |

Os três bancos declarados para HML Pago, HML Eventos e produção têm identificadores diferentes. Isso não prova isolamento de contas, credenciais ou tráfego. O nome lógico rb-eventos-hml-simulado não identifica sozinho um RB físico.

## 6. Testes e resultados reproduzidos

**npm test via npm.cmd, código de saída 0.** Node executou 134 testes, com 134 aprovados, zero falhas, cancelados, ignorados ou pendentes. Python executou 2 testes, ambos aprovados. **Total 136/136.** A contagem anterior de 134 no total antecede os dois testes adicionais. As verificações complementares abaixo não entram nessa soma.

- Suíte local com Worker, portal, relay, contratos, códigos simulados, participantes, filas, ACK, revogação, identidade histórica, templates e agente falso. A simulação não entregou mensagem, processou cobrança real ou validou conectividade de clientes físicos.
- Verificação complementar de sintaxe JavaScript para modalidade-hml.mjs, worker-web.mjs e tela-fluxo-unico.js. TOMLs lidos localmente. Geração do candidato em memória e validação SQLite independente descritas adiante.

## 7. Vulnerabilidades, inconsistências e pendências

| Prioridade | Achado | Exigência antes de avançar |
|---|---|---|
| Bloqueante | O início da drenagem pode ser aceito enquanto /readiness está indisponível | Validar capacidade de concluir e cancelar antes do primeiro POST. Manter a troca bloqueada com a flag atual |
| Bloqueante | Estado de busy e resultado remoto podem divergir | Conferir efeitos nas duas bases e no roteador sob autorização. Não tratar busy=0 como prova de ausência de operação |
| Bloqueante | Claims vencidos não são reciclados em drain-paid. Pendências sem reserva podem sobreviver à transição | Conciliar por ID, prazo e estado. Cancelar a drenagem para recuperação na origem quando necessário |
| Bloqueante | Templates originais apontam para produção e o Worker contém destinos condicionais de produção | Demonstrar isolamento de provedores, envio, cron, manual e telemetria |
| Alta | A configuração exclusiva depende da combinação correta de flags e bindings. Serviços privados confiam nos chamadores | Inventariar vínculos e versões e evitar exposição das rotas antigas |
| Alta | Não existe diário persistente da troca. POST não restringe MIME nem rejeita campos adicionais | Registrar operador, UTC, revisão, ação e resultado. Avaliar validação estrita antes de ampliar o acesso |
| Alta | Controle de jobs homônimos não abrange agentes externos ou scripts renomeados | Comprovar um único consumidor por inventário e correlação de consultas |
| Pendente | O teste local não comprova a versão instalada, o front-end entregue nem o retorno físico | Exigir ficha preenchida, versão do portal conferida e ensaio de restauração |

## 8. Verificação de modalidade-hml.sql

SHA-256 local `1C66A677DB72CF0D6121F006DB1F4EFF40ACA064B21B674F4755FF3010EE5C6F`, igual ao parecer preservado. O arquivo cria apenas flash_mode e inicializa a decisão se ausente. Não seleciona ambiente.

Em SQLite em memória a criação produziu exatamente (1, paid, 0, 0). O banco rejeitou id=2, mode=both e busy=-1. A reaplicação preservou (1, drain-event, 9, 1). PRAGMA integrity_check retornou ok. Um teste negativo confirmou que revision=-1 é aceito pelo esquema. A integridade estrutural não garante a validade da revisão. Exigir revisão inteira não negativa e dentro da faixa segura, ocupação íntegra e linha única antes do uso. Não usar a reaplicação para reparar estrutura divergente. Nenhuma instrução foi enviada ao D1 remoto.

## 9. Segurança da troca de modalidades

GET /admin/api/mode lê o estado após autenticação administrativa. POST exige a origem de HML, contexto same-origin, destino válido e revisão atual. A mudança efetiva compara estado, revisão e busy=0. Dois comandos com a mesma revisão não podem efetivar duas mudanças. O ACK original pode chegar durante a drenagem.

O bloco finally de admitted pode liberar busy mesmo após uma resposta perdida. Uma interrupção abrupta pode deixá-lo preso. Em ambos os casos interromper a sequência, reler e conciliar. Não repetir a concessão, zerar o contador ou inferir sucesso pela ausência de erro. Não há transação distribuída entre os bancos e o equipamento.

## 10. Executor único flashwifi-edge

O gerador produziu 20.823 bytes UTF-8 e seis instruções de fetch no texto, não seis chamadas por ciclo. O GET autenticado retorna a modalidade. Em paid o edge não consulta a fila de Eventos. Em event a resposta comercial não reserva venda. Em drain-event só há manutenção e revogação. A seleção é relida por ciclo. A expiração local permanece necessária. Não há segundo executor nem adoção do limite experimental de 1 segundo.

## 11. Compatibilidade e limitações do RouterOS

RB750r2/hEX lite, RouterOS 7.21.4 long-term e Grandstream GWN7660E são referências históricas. Não se verificou qual unidade ou firmware está instalado. Conferir parser na versão alvo, passagem de funções e argumentos, escopo, tratamento de erros, limites de tamanho, TLS, relógio e recursos. Não há prova de cadência invariável de 5 s. A representação em JavaScript e os testes textuais não substituem execução física.

## 12. Procedimento de homologação em bancada

Executar apenas após as autorizações da seção 15 e conforme o runbook.

1. Identificar RB e AP dedicados, sem usuários reais. Registrar cliente A para Pago e B para Eventos, acesso alternativo, versões, backups e limites de atraso e corte. Conferir VLAN 80, DHCP, Hotspot, perfis, DNS, certificado, firewall e isolamento.
2. Comprovar executores e destinos exclusivos de HML. Antes do primeiro comando, validar prontidão dos serviços, ausência de reservas incompatíveis e possibilidade de cancelamento. Usar somente pedido sintético e código simulado.
3. Em paid, medir dez intervalos, observar uma única concessão e rejeição de novas admissões de Eventos. Guardar evidência sanitizada de sessão, prazo, identidade e telemetria.
4. Solicitar event, conferir drain-paid, resolver claims, reler revisão e confirmar event. Exigir bloqueio de venda e ausência de cobrança por convidado. Confirmar vínculo, código, participante, acesso efetivo e ACK de B.
5. Solicitar paid, conferir drain-event e bloqueio de novos convidados. Verificar que a troca não derruba B. Aguardar vencimento ou determinar encerramento seletivo expressamente autorizado. Conferir corte e ausência de resíduos antes de confirmar paid.
6. Repetir a medição comercial e verificar histórico, financeiro, manual e telemetria. Parar por qualquer concessão duplicada, reserva da modalidade inativa, corte alheio, resultado incerto ou limite excedido. Aprovar apenas após retorno comprovado.

## 13. Rollback

- Antes da publicação, manter a versão anterior e a tabela aditiva sem uso em caso de divergência. Não apagar a tabela nem restaurar banco por iniciativa própria.
- Em drenagem, conciliar operações e solicitar a modalidade de origem com a revisão atual. Depois da ativação, voltar pelo procedimento completo em sentido inverso. Verificar por GET após cada comando.
- Na bancada autorizada, suspender admissões, drenar o consumidor saudável e comprovar zero jobs antes de restaurar scripts, flags, bindings e versões salvas. Retomar apenas as agendas antes ativas, sem concorrência. Confirmar tráfego, sessões e registros. Se a prova falhar, manter a retomada suspensa e escalar.

## 14. Próxima etapa recomendada

Autorizar primeiro **somente a conferência remota de leitura do D1 Pago HML**. Validar conta, UUID, binding, estrutura, linha existente, reservas, isolamento e possibilidade de recuperação. Fornecer resultado sanitizado. Se a estrutura já estiver íntegra, dispensar reaplicação. A presente revisão não autoriza acessar esse ambiente.

## 15. Autorizações necessárias

1. Leitura do D1 Pago HML identificado na seção 5 e conferência do ponto de recuperação disponível.
2. Separadamente, se necessária, criação do ponto de recuperação e aplicação do SQL revisado apenas nesse banco, com verificação posterior. Parar em qualquer diferença de conta, UUID, hash ou estado.
3. Aprovação posterior para publicação coordenada em HML e para cada alteração de flag. Não incluir mudanças de secrets implicitamente.
4. Autorização de janela física com operador, equipamentos, troca controlada, suspensão temporária de agendas, ensaio simulado e restauração. Produção, cobranças e envio real permanecem fora do escopo.

O anexo preserva o parecer anterior. A solicitação mais ampla ali transcrita é histórica. Para a próxima etapa prevalece o escopo somente de leitura da seção 14.

---

## Anexo histórico | Parecer anterior preservado

# FlashWiFi | Parecer pré-bancada de 21/12/2026

**Bancada bloqueada. D1 remoto sem autorização.** Uma modalidade comercial por vez. Durante a drenagem nenhuma aceita novas admissões. Se a exigência incluir disponibilidade contínua de exatamente uma, o protocolo atual não a satisfaz. Não interromper sessões existentes.

## Recursos declarados localmente

| Fonte | Contrato |
|---|---|
| wrangler.preview.toml e worker.js (PAID_HOMOLOGATION_ORIGIN) | flashwifi-api-homologacao, worker.js, 2026-11-09, workers_dev ativo, https://flashwifi-api-homologacao.alberborges78.workers.dev, ASSETS em ./portal, cron a cada minuto |
| wrangler.preview.toml | DB → flashwifi-db-preview, 5ab15dac-6a0d-49a3-9d99-8b2d6e66167b. EVENTS_ADMIN → EventAdministration, EVENTS_GUEST → EventGuest, EVENTS_EDGE → EventEdge, todos no serviço flashwifi-eventos-hml-1214 |
| event-preview/nuvem/wrangler.homologacao.toml e worker-web.mjs nessa pasta | flashwifi-eventos-hml-1214, 2026-12-14, workers_dev ativo, preview_urls desativado. EVENT_DB → flashwifi-eventos-hml-1214, 4eb5d268-6309-44c4-ab25-0fa270b08623 |
| Mesmo TOML de Eventos | EVENT_DEVICE_ID=rb-eventos-hml-simulado, EVENT_GUEST_ORIGIN=https://flashwifi-eventos-hml-1214.alberborges78.workers.dev, EVENT_SINGLE_ORIGIN=https://bancada-flashwifi.sevenservicos-ap.com.br |

Os três exports coincidem. As datas de compatibilidade não identificam builds publicados. Ambos declaram FLASH_MODE_CONTROL=exclusive. O fetch público de Eventos retorna 404 private_only antes das rotas, inclusive com EVENT_SHARED_EDGE="false". Se perder exclusive com compartilhamento desligado, as rotas legadas voltam. EventGuest é privado e confia no chamador. Inventariar outros bindings. Com exclusive e sem EVENTS_EDGE o Pago bloqueia entradas com 503. Sem ambos perde a coordenação. EVENT_SINGLE_ENABLE não consta no TOML. Conferir pré-requisitos de fluxo-unico.mjs sem obter valores secretos. Com a flag compartilhada falsa, shared-edge.mjs recusa inclusive /readiness. A primeira etapa pode deixar paid em drain-paid e a conclusão falhar em 503. Não iniciar a troca.

## Limites de exclusividade

- worker.js e modalidade-hml.mjs exigem HTTPS na origem HML e Basic admin antes de /admin/api/mode. GET lê sem validar Origin. POST exige Origin exata e Sec-Fetch-Site same-origin. Sem token CSRF adicional. JSON exige paid ou event e revisão inteira segura igual à atual. Não restringe MIME nem campos extras. Sem trilha persistente de autor, horário, tentativa, resultado ou transição. Exigir registro externo sanitizado e responsável antes de operar.
- Mesmo destino estável é idempotente. Cada mudança compara modo, revisão e busy=0 atomicamente e incrementa a revisão. Repetir o destino com nova revisão conclui a drenagem. Solicitar o anterior cancela sem readiness. Na conclusão para Eventos verifica claimed de FLASH-WIFI. Ambas as direções consultam sessões granting/active/revoking e vínculos preparados ou reservados ainda válidos sem confirmação. Não há transação entre D1s. Pending pode sobreviver e voltar em ciclo futuro. Reconciliar antes de reabrir. Em drain-paid o polling sai antes da expiração de claims. ACK perdido pode bloquear avanço.
- POST /payments/session e /payments/orders exigem paid. Em /fluxo-evento/ session, request e verify exigem event. atual e state consultam modo. Claim Pago revalida revisão no UPDATE. Claim Eventos exige event, com manutenção de revogação em drain-event. ACKs continuam independentes. Nenhuma rota alternativa direta de novo checkout ou cadastro identificada na configuração declarada. Manual, conciliação, webhook e cron não estão sujeitos à mesma trava. Podem manter acessos ou trabalho anterior. Isolar também essas integrações.
- admitted libera busy em finally inclusive se a chamada rejeitar após envio. Queda abrupta pode deixar busy preso. Não assumir que falha significa ausência de efeito remoto. Congelar e conciliar ambas as bases e o RB antes de prosseguir. Nunca zerar busy à mão.
- Os dois TOMLs não vinculam bases ou serviços de produção. A ausência global de referências a produção **não está comprovada**. worker.js contém flashwifi-webhook-prod.vercel.app e a ramificação institucional flashwifi.sevenservicos-ap.com.br condicionada ao hostname. Exigir isolamento dos destinos, cron, pagamento e envio antes de publicação. Nenhum secret inspecionado. Não inferir isolamento de credenciais.

## Consumidor e firmware

routeros/edge-eventos-hml.mjs combina routeros/flashwifi-edge.template.rsc e event-preview/nuvem/executor-bancada.rsc. Geração local de 20.823 bytes UTF-8, seis pontos de fetch, apenas a origem Pago HML e marcadores __FLASH_DEVICE_TOKEN__ e __FLASH_HOTSPOT_MAC_PASSWORD__. GET /device/queue fornece mode. POST /device/queue e /device/ack com source=event transportam Eventos, inclusive binding=claim, prepared ou observed conforme operação. Sem agenda embutida. Não copiar os templates de edge, manual ou telemetria diretamente, pois apontam para produção.

A guarda de flashwifi-edge só conta jobs homônimos. Antes de qualquer janela exigir checklist preenchido, inventário de agendas, scripts, agentes externos e polls, inclusive consumidores com token anterior. Confirmar RB único, AP, VLAN, hotspot-flash e hotspot-bancada. Versão instalada desconhecida. Exigir parser isolado da mesma versão para funções, parâmetros posicionais, escopo, deserialize, fetch e limites de tamanho. Depois validar TLS, DHCP, login, corte seletivo, ACK, tempos e recursos em janela própria. Texto e testes Node não demonstram sintaxe ou execução RouterOS.

## Próxima aprovação e sequência condicionada

> Autorizo exclusivamente conferir a conta e o D1 Pago HML flashwifi-db-preview (5ab15dac-6a0d-49a3-9d99-8b2d6e66167b), registrar ponto de recuperação, aplicar modalidade-hml.sql uma vez após as verificações abaixo e verificar por leitura. Sem deploy, alteração de flags, troca de modalidade, equipamento ou outro banco.

1. Aguardar autorização expressa acima. Registrar operador, janela, responsável pelo retorno e ID da conta HML, ausente nos TOMLs. Confirmar por leitura conta, nome, UUID e binding DB com wrangler.preview.toml. Parar em divergência. SQL não escolhe ambiente.
2. Confirmar isolamento, ausência de consumidores concorrentes, atividade de Eventos ou reservas incompatíveis por evidência autorizada. Conferir sqlite_master, PRAGMA table_info(flash_mode), triggers e, se existir, linha única id=1. Registrar estado anterior e ponto de recuperação verificável. Parar se estrutura divergir, tabela existente estiver vazia, revisão inválida ou houver ocupação. Se já íntegro, dispensar reaplicação.
3. Conferir SHA-256 1C66A677DB72CF0D6121F006DB1F4EFF40ACA064B21B674F4755FF3010EE5C6F. Somente então, na raiz Flashwifi e com ferramenta aprovada, executar uma vez `wrangler d1 execute flashwifi-db-preview --config wrangler.preview.toml --remote --file modalidade-hml.sql`. Nunca usar EVENT_DB.
4. Repetir inspeção e `SELECT id,mode,revision,busy FROM flash_mode`. Esperar somente (1,paid,0,0) na criação. CREATE IF NOT EXISTS e INSERT OR IGNORE preservam linha compatível, sem corrigir esquema antigo. CHECK limita id, modo e busy não negativo. Revisão não tem CHECK de faixa e transições dependem da aplicação.
5. Em erro ou resultado incerto interromper, reler e registrar diferenças. Manter versão anterior e tabela aditiva sem uso. Sem DROP, reset ou repetição automática. Restauração de banco requer autorização separada e avaliação de escritas posteriores.

Publicação coordenada, ativação de flags e janela física exigem decisões posteriores independentes. Para retorno físico seguir seção 3 do runbook com zero jobs antes de restaurar e sem reativar consumidores concorrentes.

## Evidência local

npm test saiu com código 0, 134/134 Node e 2/2 Python. Dois testes novos em event-preview/nuvem/convidados.test.mjs cobrem criação e reaplicação SQLite e rejeição de origem e contexto inválidos. Nenhuma validação remota ou física.
