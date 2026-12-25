# FlashWiFi — Etapa 02 | Fundação do Modo Evento

12/12/2026 · ambiente local de Flashwifi

## Resumo executivo

A fundação está isolada em event-lab/ e desligada por padrão. A única alteração em arquivo preexistente foi em portal.test.cjs. A VM agora conclui QR, cópia, alternativa manual, endereço do trial e comprovante. Foram aprovados 79 testes com contagem, dois scripts de verificação e sete execuções de carga. Na rajada de 500 convidados com 100 reenvios houve 500 autorizações simuladas, sem erros ou duplicações. Não há evidência de capacidade física para 500 clientes.

Foram lidos DIAGNOSTICO_MODO_EVENTO.md e ETAPA_01_PRESERVACAO_INVENTARIO.md. A referência ZAPZAP foi consultada somente em leitura em ../pedido_escolar/supabase/functions/process-whatsapp-outbox/zapzap.ts. O adaptador local aproveita a ideia de normalização e dos resultados SENT, FAILED e REVIEW. Não importa código, banco, credenciais ou configuração daquele projeto.

## Arquivos e arquitetura

| Arquivo | Responsabilidade |
|---|---|
| portal.test.cjs (alterado) | VM do teste comercial. Acrescenta URL, origem fictícia, AbortController, navegação capturada, clipboard, métodos de elemento e armazenamento e asserções. Mantém as validações anteriores. |
| event-lab/lab.mjs | Serviço ESM local, calendário, verificação transacional, consentimentos, auditoria, encerramento e composição dos simuladores. |
| event-lab/proposal.sql | Proposta aditiva para banco exclusivo, carregada só em :memory:. |
| event-lab/auth.mjs | Normalização, geração e proteção criptográfica, caixa fictícia MockZap. |
| event-lab/router.mjs | Observações, conflitos, falhas e concessões do MockRouter. |
| event-lab/queue.mjs | Consumidor de concessões e revogações. |
| event-lab/fixtures.mjs | Relógio controlado, rede e convidados fictícios. |
| event-lab/lab.test.mjs e load.mjs | Regressões funcionais e medições com verificações de integridade. |
| event-lab/offline.cjs e check.ps1 | Bloqueios de transporte e execução das suítes permitidas. |
| ETAPA_02_FUNDACAO_MODO_EVENTO.md | Este relatório e roteiro de continuidade. |

Todos os arquivos de event-lab/ e este relatório são novos. A modularização segue o uso de módulos JavaScript e de SQLite em memória dos testes existentes. O laboratório depende do Node local. Não existe importação pelo Worker, rota pública, cron registrado, interface administrativa ou integração com o agente.

## Dados e regras

SQLite STRICT, chaves estrangeiras ativas, UUIDs para entidades e sequências inteiras para históricos. Segundos Unix UTC em todos os instantes de negócio. A proposta é para uma base nova, aplicada uma vez. Não reaplicar sobre banco existente. A idempotência operacional usa restrições únicas, estados e transações BEGIN IMMEDIATE.

| Tabela | Relações e controles |
|---|---|
| events | Nome, contratante, equipamento, rede, fuso IANA, início, fim e fechamento antecipado. Índice de calendário. Repetir o mesmo ID e conteúdo é seguro. |
| event_participants | FK de evento, índice de telefone por HMAC, único por evento, identidade cifrada e instante de verificação. |
| event_challenges | FK de participante, MAC e IP observados, tentativas, validade, verificador e dados pendentes. Um desafio SENT por participante. Índices de frequência. |
| event_consents | Histórico por participante, finalidade, versão v1, valor e instante. A view event_campaign seleciona apenas identidades cifradas verificadas com último aceite comercial positivo. Não inclui telemetria. |
| event_sessions | Um desafio por sessão. Índice parcial único por equipamento e MAC em solicitação ou autorização. Índice de estado e validade. |
| event_jobs | FK de sessão, ação única por sessão, reserva com token único, prazo e tentativas. Índice de despacho. |
| event_audit | Sequência cronológica, FKs de evento, participante, desafio e sessão quando conhecidos, equipamento, rede, MAC, IP, transição e motivo. Índices por evento e sessão. |

O evento está ativo no intervalo [início, fim), salvo encerramento antecipado. O fuso padrão é America/Belem. O chamador fornece os instantes já convertidos para UTC. O estado é calculado por relógio e a fila chama sweep para reconciliar pendências. A gratuidade vale até o fim. Nenhuma tabela de pedidos, vendas ou pagamentos existe no laboratório. A banda permanece exclusivamente a cargo do Grandstream GWN7660E.

O cadastro exige nome com pelo menos duas partes, celular brasileiro e aceite explícito dos termos. O formato local aceito é DDD e nove dígitos iniciando por 9, com DDI 55 opcional. Não há verificação de existência do número ou do nome civil. O aceite comercial começa falso. O histórico definitivo é gravado ao verificar o telefone. Retirada repetida não duplica o registro e mantém a internet. O laboratório não exporta listas nem envia campanhas.

O adaptador usa randomInt, seis dígitos, 180 s, cinco erros e 60 s entre solicitações para o telefone. Adotei cinco solicitações por telefone e cinco por MAC em 600 s, configuráveis. Reenvio invalida o desafio anterior. A validade nunca ultrapassa o fim. HMAC-SHA256 ligado ao desafio e comparação em tempo constante protegem o verificador. Identidade protegida por AES-256-GCM com IV aleatório. Chaves aleatórias efêmeras. Somente o simulador de entrega mantém os códigos em claro na caixa de testes em memória. Os logs do evento não imprimem códigos ou telefones. FAILED e REVIEW bloqueiam confirmação. A confirmação válida consome o desafio e cria consentimentos, sessão e trabalho na mesma transação.

O equipamento simulado emite um identificador opaco de observação. O serviço confere rede, equipamento, MAC e IP e revalida o IP na execução. Um MAC enviado pelo navegador não basta. authWindow apenas descreve uma janela de autenticação limitada pelo fim e pela validade do código, independente do trial Pix. Não abre tráfego.

O consumidor usa lotes de dez e duas tarefas assíncronas por padrão. Prioriza revoke, recupera reservas após 30 s e rejeita tokens antigos. Falhas têm novas tentativas após 2, 4, 8 e 16 s. A quinta falha de execução encaminha para revisão e uma concessão incerta recebe limpeza. Perda de ACK permite repetir a operação sem prorrogar a sessão. O roteador mantém acessos protegidos em estrutura separada e revoga só pelo identificador da sessão do evento. Acesso pago ou manual tem precedência inclusive durante a reserva. O prazo absoluto é verificado no roteador simulado mesmo sem consumidor. O encerramento antecipado bloqueia entradas e solicita revogação. A remoção depende de processamento e disponibilidade.

Verificação, solicitação, autorização, expiração, revogação lógica, ACK de remoção e falhas são distintos. Somente observações explícitas produzem conexão, reconexão e desconexão. Sem histórico de navegação. A auditoria permite seguir a sessão até o participante pelo desafio. Uma observação ausente não prova desconexão.

## Comparativo e preservação

| Suíte | Etapa 01 | Antes nesta etapa | Depois |
|---|---:|---:|---:|
| worker.test.mjs | 44 | 44 | 44 |
| webhook-relay/relay.test.mjs | 19 | 19 | 19 |
| hotspot-agent.test.py | 2 | 2 | 2 |
| testar-calculo-acessos.mjs | passou | passou | passou |
| portal.test.cjs | saída 1 | saída 1 | saída 0 |
| event-lab/lab.test.mjs | inexistente | inexistente | 14 |

Falha reproduzida em bankAccessUrl, portal/portal.js linha 207, por URL ausente na VM. O teste agora valida inclusive usuário T-, destino com MAC, falha de clipboard e seleção manual. Não houve navegação real. O agente Python apresentou o aviso ResourceWarning de limpeza de HTTPError fictício na simulação de erro 400, com dois casos OK antes e depois. A execução final de check.ps1 terminou com código 0.

Comparação SHA-256 em memória antes da alteração do teste e depois da bateria final, com igualdade dos 38 hashes ordenados por caminho. Seleção da raiz por Get-Item worker.js, *.mjs, *.sql, hotspot-agent.py, wrangler.production.toml, mais arquivos recursivos de portal/, webhook-relay/api/ e webhook-relay/lib/. O manifesto protegido da Etapa 01 teve leitura negada pela ACL. Esta comparação cobre a sessão local e não certifica os 77 arquivos de backup ou o estado remoto.

O teste comercial rodou isoladamente. Os conflitos no laboratório foram simulados antes do cadastro, durante a reserva e após a concessão. Não se mediu latência de compras reais simultâneas. Sem instalação, escrita Git, exclusão de arquivos existentes, deploy, D1 real, mensagens externas, alterações de equipamentos, Cloudflare, Pix, painel ou outro projeto.

## Validação funcional e carga

Os 14 casos cobrem desativação, calendário, fuso, restrições SQL, consentimentos, cadastro, vínculo, cinco erros, vencimento exato, reenvio, limites, indisponibilidade e incerteza do provedor, 20 confirmações concorrentes com um único sucesso, reutilização, reinício do consumidor, ACK perdido, indisponibilidade temporária e persistente, observações, fim antecipado, expiração sem consumidor, entrada tardia, prioridade, conflitos pagos e manuais, janela proposta e troca de IP.

Última execução completa. Tempos em ms. Percentis na ordem p50 / p95 / p99. Vazão em convidados autorizados por segundo.

| Convidados | Reenvios | Lote / tarefas | Total | Vazão | Envio simulado | Verificação até ACK | Erros / duplicações |
|---:|---:|---:|---:|---:|---|---|---|
| 50 | 0 | 10 / 2 | 41,5 | 1205,4 | 12,5 / 18,7 / 19,2 | 11,5 / 12,2 / 12,2 | 0 / 0 |
| 100 | 0 | 10 / 2 | 77,4 | 1292,1 | 15,4 / 29,8 / 31,1 | 23,6 / 25 / 25,4 | 0 / 0 |
| 250 | 0 | 10 / 2 | 253 | 988 | 41,6 / 79,7 / 83,2 | 87,5 / 110,5 / 112,2 | 0 / 0 |
| 500 | 0 | 10 / 2 | 684,2 | 730,8 | 101,1 / 197,8 / 206,4 | 253,7 / 330,5 / 337 | 0 / 0 |
| 500 | 100 | 10 / 2 | 691,4 | 723,1 | 117,2 / 235,4 / 246,2 | 224,2 / 302,9 / 309,8 | 0 / 0 |
| 500 | 0 | 1 / 1 | 2668,6 | 187,4 | 100,9 / 192 / 199,9 | 1238 / 2237,6 / 2325,2 | 0 / 0 |
| 500 | 0 | 10 / 1 | 635,1 | 787,2 | 125,8 / 217,5 / 225,5 | 202,6 / 281,3 / 287,8 | 0 / 0 |

Cada execução cria banco novo. Promise.all submete rajadas por fase em um único processo. SQLite síncrono serializa as transações. O envio é medido desde o início da rajada até a resposta do simulador, incluindo reenvios. O segundo intervalo começa após a confirmação individual. O total inclui envio, confirmação e drenagem da fila até consulta vazia. Os 60 segundos dos reenvios avançam apenas no relógio virtual. Criação das fixtures, expiração coletiva e limpeza ficam fora da cronometragem. Após cada rodada são conferidos envios, sessões, trabalhos, escritas únicas, ausência de falhas, corte e limpeza, integrity_check e foreign_key_check.

Com 500 e uma tarefa, o lote de dez reduziu o total de 2668,6 para 635,1 ms. Duas tarefas não demonstraram vantagem nesta rodada. A varredura das sessões abertas por lote pesa nessa comparação. São amostras individuais sem custo de transporte, entrega, interação humana ou rádio. Não extrapolar a vazão para D1, ZAPZAP, MikroTik, Grandstream ou link de internet.

## Continuidade e reprodução

Na raiz Flashwifi, com Node 24.19.0, Python 3.14.7 e PowerShell, executar sem instalar pacotes.

~~~powershell
pwsh -NoProfile -File event-lab/check.ps1
~~~

O roteiro executa os cinco testes locais anteriores e os dois novos programas. Usa permissões de leitura Node, cache de compilação desativado e bloqueios de fetch, HTTP e socket. Python usa -I -B -S e auditoria de socket, urllib e subprocessos. Não houve captura independente de tráfego. Permanecem excluídos os instaladores, verificações HTTP, scripts de equipamento e geradores que escrevem artefatos comerciais.

Para repetir somente o laboratório, a partir da mesma raiz, usar os comandos abaixo.

~~~powershell
node --permission --allow-fs-read=. --require ./event-lab/offline.cjs event-lab/lab.test.mjs
node --permission --allow-fs-read=. --require ./event-lab/offline.cjs event-lab/load.mjs
~~~

Começar por fixtures.mjs. createLab exige enabled igual a true explicitamente. schedule recebe starts e ends em segundos UTC, zone opcional e router e network obrigatórios. O simulador chama router.observe e fornece ticket. request gera challenge. Somente o teste consulta zap.inbox para chamar confirm. worker().batch() retorna o tamanho reservado. Repetir até zero e avançar o relógio para retentativas. observe registra o estado físico informado pelo simulador. sweep(id) encerra antecipadamente e sweep() reconcilia. withdraw recebe o identificador interno do participante. db.close() descarta a base. Não usar dados reais.

## Limitações e prioridades da próxima etapa

1. O reinício testado preserva a base e o roteador em memória e recria o consumidor. Perder o processo elimina estado e chaves. Validar durabilidade, concorrência entre processos, relógio, transações e recuperação em homologação separada antes de qualquer piloto.
2. O ticket simulado não tem expiração própria. A troca de observação invalida o anterior. Prever emissão autenticada, validade curta, revalidação contínua, política de MAC aleatório, autenticação para retirada e controles administrativos. A view separa finalidades logicamente. Faltam permissões efetivas, retenção, descarte, rotação de chaves, autoria individual e proteção contra alteração da auditoria.
3. O envio simulado é síncrono. Uma integração externa exige fila durável de mensagens, confirmação de entrega, tratamento de resultados ambíguos, cotas por origem e evento, controle de custo e respostas públicas uniformes. Definir limites definitivos e versão dos termos. O modelo atual limita um acesso aberto por equipamento e MAC, sem impor aparelho único por telefone.
4. Testar com autorização específica o recebimento sem dados móveis, retorno ao portal cativo e janela temporária com proteção contra repetição. Validar SSID/VLAN, DHCP, isolamento e banda exclusivamente no Grandstream. Demonstrar corte absoluto em equipamento real, inclusive após reinício e sem nuvem. Falhas persistentes de revogação exigem alerta e reconciliação.
5. Medir vendas e painel simultâneos, p95 comercial, CPU, memória, latência da rede e tolerância de corte. Substituir varreduras completas por reconciliação incremental se necessário. As metas da Etapa 01 continuam pendentes de bancada. Preservar o modo desligado e manter as restrições operacionais até nova autorização.

