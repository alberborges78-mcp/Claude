# FlashWiFi · Revisão técnica local 04–09

13/12/2026 · [Checkpoints](MADRUGADA_STATUS_1213.md) · [Retomada](RETOMADA_1213.md) · [Bancada](HOMOLOGACAO_BANCADA_1213.md)

## Resultado executivo

O laboratório integrado passou na revisão local. **170 testes contabilizados**, além de fluxos no Chromium, ensaios auxiliares e carga. Foram corrigidas inconsistências no aceite dos termos, na exportação por evento e no tratamento da mudança de dispositivo e da revogação. O proprietário ainda precisa homologar a experiência, provisionar o piloto e autorizar os testes físicos. Nenhum resultado comprova entrega real, acesso de equipamento ou capacidade de rádio.

- Painel em http://127.0.0.1:62960/ pelo [atalho privado](<C:/Users/Alecrim/Backups/Flashwifi/Etapa07A_Lab/web-Xl7oXm/abrir-a4fd1a79-2bdc-492e-93ed-58afa67c852e.html>). Caminho local `C:\Users\Alecrim\Backups\Flashwifi\Etapa07A_Lab\web-Xl7oXm\abrir-a4fd1a79-2bdc-492e-93ed-58afa67c852e.html`. Não compartilhar o arquivo.
- [Encontro das Águas](http://127.0.0.1:62961/e/7ce6161c-42fa-479d-89e1-e3eeee127244) com duas mídias de laboratório.
- [Festival do Norte](http://127.0.0.1:62961/e/9afbd7fd-c3a9-4f51-8be9-3a9e29120f81) com banner padrão.
- [Piloto 07C.2](http://127.0.0.1:53736/) em modo desativado.

O painel novo usa o PID 23624 em 127.0.0.1:62960 e 62961. Seis telas administrativas e os dois portais foram abertos no Chromium. Dois eventos de aproximadamente 24 horas foram criados em nova base isolada para avaliação. As instâncias anteriores permaneceram em 4360/4361 (24080), 50662/50663 (40748) e 53736 (43220). A nova revisão está carregada na nova instância. Não foi necessário reiniciar as anteriores.

## Preservação e arquivos

Planos, relatórios e checkpoints locais foram consultados, inclusive os documentos da noite, Integrações 02 e 03, revisão de recebimentos e piloto 07C.2. Nenhum parecer adicional foi encontrado nas verificações. O escopo da rodada foi exclusivamente local. Não houve deploy, Git de escrita, Etapa 10, instalação, alteração de segurança, comunicação com equipamentos ou provedores reais, envio, cobrança, pagamento, uso de D1 ou mudança no Pedido Escolar. Sem alteração dos textos jurídicos ou dos cálculos comerciais.

Backup prévio de 89 fontes em `C:\Users\Alecrim\Backups\Flashwifi\Madrugada1213_1797139382469`. SHA-256 de manifest.csv `B62AF25942BFEA051F693531D22D2D590F084886B775406C653FE65C9B6BF93E`. Nenhuma divergência na cópia ao final. O backup cobre fontes. Os bancos do proprietário não foram incluídos nem modificados.

Alterações em event-preview/

- integracao/hub.mjs implementa a versão estruturada de aceite, seleção de consentimentos, atualização do painel, reconciliação do dispositivo e nova consulta de tarefas pendentes.
- integracao/assets.mjs, guest.js e carousel.js tratam mensagem de vínculo alterado, remoção de logo, encerramento de vídeo anterior e cancelamento do gesto. integracao/flow.py consulta o CSV de marketing temporariamente sem salvá-lo como evidência permanente. integracao/load.mjs recebeu a opção --madrugada para o fluxo com transporte assíncrono e SQLite separado dos relatórios.
- noite/scenario.mjs evita observar desconexão com ticket substituído e sinaliza recusa. etapa07a/controls.js e browser.py acrescentam controles e validação visual da rede simulada. etapa07c2/server.mjs permite inicialização assistida e conserva a entrada direta desativada por padrão.
- Novos em madrugada/ — cash.test.mjs, scope.test.mjs, equipment.mjs, network.test.mjs, pilot-check.mjs e pilot-check.test.mjs. Novas evidências em evidencias-madrugada/ e nos diretórios de saída exclusivos das suítes anteriores. Quatro documentos desta rodada na raiz.

## Revisão por etapa

**04 · Contratos e recebimentos.** Perfis A e B confirmaram cortesia, ausência de preço, atualização parcial e recibo apenas pela diferença. Edição obsoleta e alteração de PDF foram recusadas. Falhas simuladas de gravação preservaram o estado. O perfil C recuperou contrato, aditivo, termo e recibo idênticos após reinício. O cenário de R$ 6.000,00 contratados e R$ 1.100,00 recebidos inclui R$ 100,00 cancelados, mantendo R$ 5.000,00 de saldo. O teste adicional percorreu 5.150 combinações de centavos. O vencimento considera Belém. A regra de rascunho manteve R$ 700,00 recebidos com zero contratado e a receber. Após agendar, o saldo foi R$ 800,00, caiu a R$ 600,00 após novo recebimento e zerou após cancelar, preservando R$ 900,00 recebidos.

Evidências em [perfis](event-preview/evidencias03/depois-s_sl6e7h/resultado.txt), [contrato](event-preview/evidencias03/depois-s_sl6e7h/contrato.pdf), [aditivo](event-preview/evidencias03/depois-s_sl6e7h/aditivo.pdf), [recibo](event-preview/evidencias03/depois-s_sl6e7h/recibo.pdf), [termo](event-preview/evidencias03/depois-s_sl6e7h/termo.pdf) e [caixa](event-preview/evidencias03/r1-caixa-zmmtiocd/resultado.txt). A revisão incluiu filtros, exportação, PDF, integração entre perfis e compatibilidade com o formato anterior. Preservado o módulo simplificado.

**05 · Portal.** O hash anterior unia dois textos sem delimitação. Mover uma palavra entre os campos podia produzir os mesmos bytes. O teste reproduziu aceitação indevida e agora requer novo aceite. A prévia administrativa bloqueou autenticação. Foram testados programação atravessando a meia-noite, início, suspensão, encerramento e dois portais separados. O fluxo incluiu envio de imagens e vídeo, arrastar, ordenar, substituir, remover, reprodução, troca por gesto, logo e banner padrão. Verificados os cinco tamanhos de tela, teclado e console. A tabela de participantes respondeu em 1.407 ms e 889 ms nas duas execuções completas. Evidências [primeira](event-preview/evidencias03/fluxo-lfcs79_o/fluxo.txt) e [repetição](event-preview/evidencias03/fluxo-8jyq4tfj/fluxo.txt).

**06 · Contatos.** Reproduzida exportação pelo evento A após recusa em A e aceite em B. Agora o CSV exige autorização vigente do contato e registros de aceite válidos no escopo do filtro. A retirada interrompe a busca por autorizações anteriores. Uma nova permissão explícita em outro evento não restaura automaticamente as anteriores. O histórico administrativo continua acessível. O CSV mantém as finalidades e versões dos aceites selecionados. Testados DDI, máscara, duplicidade, filtros, todas as páginas, ausência de autorização, retirada sem desconexão, novo aceite, histórico e auditoria. O cabeçalho dinâmico e o CSV de auditoria passaram no navegador. Ver escopo-repro.txt, portal-023023.txt e portal-023023-browser.txt em evidencias-madrugada.

**07 · ZAPZAP.** Diagnóstico local por presença, sem ler ou exibir chaves. Ausentes ZAPZAP_INSTANCE_ID, ZAPZAP_API_KEY, ZAPZAP_API_SECRET e FLASHWIFI_07C2_ENABLED. O assistente recusa abertura se faltar configuração ou se a reserva estiver presente ou inacessível. O processo dedicado permanece responsável pela validação dos valores. A prontidão remota só pode ser consultada no fluxo de clique humano autorizado. Nenhum provisionamento foi feito pelo agente. Não foi consumida uma tentativa real. O caminho de sucesso foi simulado. Mantidos o hash do destinatário, a instância única, a reserva exclusiva entre processos, limites e bloqueio em resultado incerto. Reenvio após 60 s pertence ao simulador 07A. O piloto 07C.2 não reenvia. Testados no laboratório 180 s, cinco erros, retomada, consumo concorrente, expiração, interrupção durante envio, demora de 35 s, indisponibilidade e resposta incerta. Ver diagnostico.txt, 07.txt, ui07.txt e o portal.txt da regressão final.

**08 · Rede.** O adaptador local de equipamento só funciona com opção explícita de simulação e MockRouter. O ponto simulado correlaciona dispositivo, evento, AP, rede, MAC e IP. A concessão do roteador é distinta da presença no AP. O painel permite indisponibilidade do roteador, interrupção do AP, perda de confirmação e retorno. O primeiro teste de falha chamou a ação administrativa após a fila já ter sido drenada. A injeção foi movida para o intervalo correto. Foram verificadas revogação, reconexão preservando a primeira entrada, atraso da fila, expiração, isolamento e proteção paga/manual. Sem limites de velocidade no código, atribuição reservada ao Grandstream.

Na revisão global foi reproduzida permanência incorreta da conexão após substituição do ticket. O vínculo agora é reconferido e a revogação da sessão antiga é enfileirada com motivo auditável. Não se inventa uma observação de desconexão com o ticket inválido. Uma confirmação perdida volta à fila enquanto o evento ainda está ativo. Ver 08.txt, 08-revisao.txt, contexto-antes.txt e contexto-depois.txt. A regressão final também inclui a perda de ACK dessa revogação e queda/retorno do AP pela tela.

## 09 · Evidências e desempenho

Pasta [evidencias-madrugada](event-preview/evidencias-madrugada/). A regressão regressao-20261213-023232 registra 79 testes de integração e adaptadores, 12 de eventos e contratos, 44 do Worker, 19 do relay, 14 da fundação e dois do agente Python (saída do executor com dois testes e código zero). Total de 170, sem contar repetições. Testes de portal comercial, cálculo e carga da fundação saíram com zero. Mensagens simuladas de falha de pagamento eram esperadas. O Python registrou um ResourceWarning sobre encerramento do HTTPError fictício, sem falha da suíte. Após reorganização da varredura de sessões foram repetidos os 79 e 12 testes em regressao-20261213-023356 e a carga. A bateria antiga em [legado.txt](event-preview/evidencias-madrugada/legado.txt) incluiu browser04, extra, restart, legacy, browser e visual na porta descartável 4250. O piloto teve interface simulada nos cinco tamanhos, sem solicitação de envio. Ver [painel](event-preview/evidencias-madrugada/painel.png), [portal A](event-preview/evidencias-madrugada/revisado-Encontro.png) e [portal B](event-preview/evidencias-madrugada/revisado-Festival.png).

### Carga local integrada

Medianas por coluna de três execuções finais por cenário. [Dados finais](event-preview/evidencias-madrugada/carga-TMA9vj/dados.jsonl). As séries de revisão carga-Q6T2AQ e carga-KzUa2r ficaram preservadas. Cada série contém 15 casos e 4.200 participações. Na série final houve zero erro e zero duplicidade. Cada caso verificou quantidade de contatos, sessões únicas, autorizações, confirmações de revogação, desconexões, ausência de registros de venda na base do evento e recuperação após reabertura. Vendas paralelas são apenas entradas sintéticas em memória.

| Pessoas | Reenvios | Total ms | Pessoas/s | p50 ms | p95 ms | p99 ms | Painel ms | CPU ms | RSS MiB |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 50 | 0 | 140 | 357.5 | 140 | 140 | 140 | 1.6 | 172 | 118 |
| 100 | 0 | 209 | 478.8 | 161 | 209 | 209 | 2.8 | 189 | 117 |
| 250 | 0 | 592 | 422.2 | 455 | 592 | 592 | 6.2 | 577 | 134 |
| 500 | 0 | 1302 | 384 | 898 | 1302 | 1302 | 12.3 | 1203 | 152 |
| 500 | 100 | 1240 | 403.4 | 917 | 1239 | 1239 | 11.1 | 1265 | 151 |

O ensaio usa chamadas concorrentes em um processo, SQLite local, relógio virtual para reenvio e lotes de 50. Percentis medem conclusão do lote desde a largada comum. Por isso p95 e p99 coincidem. Painel mede geração e serialização dos dados, sem renderização. RSS é amostrado no processo compartilhado. A diferença entre os dois cenários de 500 varia por rodada e não comprova ganho com reenvios. Não há medição de enlace, rádio, aparelho físico ou latência real do WhatsApp.

## Pendências e decisão

As ações locais autorizadas foram executadas. As interfaces aguardam avaliação do proprietário. O provisionamento seguro, a disponibilidade efetiva da instância, o clique humano, a recepção sem dados móveis, o comportamento do portal cativo em aparelhos físicos, a capacidade de rádio e a confirmação de revogação em equipamentos reais permanecem pendentes. Os adaptadores físicos estão fora desta execução. A demonstração usa dados fictícios e estabelece confiança local. Não publicá-la. Consultar os documentos de retomada e bancada antes de qualquer outro passo.

## Cronograma oficial de dez etapas

01 - Diagnóstico, backup e inventário.  
02 - Fundação e autenticação.  
03 - Painel administrativo de eventos.  
04 - Contratos e recebimentos.  
05 - Portal personalizado dos convidados.  
06 - Gestão de contatos e marketing.  
07 - Integração real com ZAPZAP.  
08 - Integração MikroTik e Grandstream.  
09 - Homologação em bancada.  
10 - Deploy e validação em produção.

Esta ordem substitui as previsões anteriores. O portal dos convidados foi transferido para a Etapa 05. A enumeração das etapas futuras não constitui autorização operacional.
