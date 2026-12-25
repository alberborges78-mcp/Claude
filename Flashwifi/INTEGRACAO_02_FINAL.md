# FlashWiFi | Integração local 02 · 13/12/2026

## Resultado e acesso

A demonstração integra cadastro, contratos, recebimentos, portal, participantes, contatos e auditoria. O operador administra cada evento uma vez. Configuração, mensagens, acesso e rede continuam simulados. As validações locais foram executadas com dados fictícios. A homologação pelo proprietário e os testes físicos permanecem pendentes. [Cronologia da execução](INTEGRACAO_02_STATUS.md).

1. Abrir no Explorador de Arquivos o [atalho privado desta execução](file:///C:/Users/Alecrim/Backups/Flashwifi/Integracao02_Demo/abrir-6c81a1a4-d52f-4a8e-8bc8-9cea33ce2935.html) e clicar em **Abrir painel de eventos**. O arquivo está em `C:/Users/Alecrim/Backups/Flashwifi/Integracao02_Demo/abrir-6c81a1a4-d52f-4a8e-8bc8-9cea33ce2935.html`. Não compartilhar esse arquivo. A URL http://127.0.0.1:4350/ sem o atalho exige autorização. O acesso vale na aba autorizada. Em outra aba, usar o atalho novamente.
2. [Abrir o portal Encontro das Águas](http://127.0.0.1:4351/e/ba78c770-d0dc-42e1-bd30-8465a86f183e). Evento cortesia cadastrado pelo formulário, com duas imagens, ativo até 14/12/2026 às 00h26 de Belém. Depois desse horário criar outro evento ou duplicar e definir a programação. Cada link público usa o formato http://127.0.0.1:4351/e/UUID-público. O portal requer o identificador.
3. Os servidores anteriores 4190, 4310 e 4311 continuaram ativos nos processos 30800 e 47020. O ambiente integrado tem origem própria. Contratos e dados dos perfis antigos continuam em suas origens, sem importação ou vínculo por nome. Nenhum dado do proprietário foi acessado para popular a nova demonstração.

## Antes e depois

| Área | Antes | Agora |
|---|---|---|
| Operação | Três demonstrações independentes | Um painel com Contatos entre Participantes e Auditoria. O portal tem origem separada |
| Portal | Cenário fixo e slides ilustrativos | Projeção do evento, logomarca e mídias por conteúdo, banner FlashWiFi quando vazio |
| Participantes | Dados gerados por cenário | Registro do portal desde a solicitação, sessão, confirmação e estado observado. Sem participantes pré-carregados |
| Contatos | Lista de exemplo separada | Número normalizado, histórico de visitas e consentimentos, versão, finalidade, retirada e exportação filtrada |
| Persistência | Parte dos dados só na memória | Catálogo, mídias, participantes, histórico e auditoria em SQLite local. Valores e documentos no IndexedDB da origem |
| Rede e mensagens | Simuladores independentes | Ciclo por evento, validação do dispositivo, códigos descartáveis e fila em lote, com nova tentativa de revogação |
| Recebimentos | Três cards e documentos | Mesmas regras, PDFs e cálculos. Cancelados continuam discriminados no recebido |

## Implementação e limites de segurança

- O servidor escuta exclusivamente em 127.0.0.1. Verifica Host, origem dos POSTs, tipo, tamanho e rotas explícitas. O painel usa autorização aleatória por processo, entregue em fragmento pelo arquivo privado e removida do endereço após leitura. A aba envia cabeçalho administrativo. Nenhum cookie de autorização compartilhado entre portas. A interface estática é carregável sem autorização, os dados e comandos administrativos exigem autorização.
- A chave aleatória de retomada no navegador do convidado é específica ao portal e mapeada ao dispositivo em memória. Não guardar dados reais no laboratório. O código de seis dígitos fica exclusivamente na caixa simulada em memória e na tela de teste do próprio dispositivo. A verificação da fundação usa HMAC, cinco tentativas, validade de 180 segundos, reenvio após 60, limites e consumo único. A correção invalida o desafio. Um texto de consentimento alterado durante o fluxo exige novo aceite. A simulação aceita a faixa fictícia indicada no formulário. O botão de exemplo gera um número dessa faixa.
- O painel publica nome, boas-vindas, mensagem, termos, consentimento, fuso, encerramento, estado, logo e URLs das mídias. A prévia temporária do editor dura dez minutos e tem acesso desabilitado. Carrossel com até três itens, imagem única fixa, imagem múltipla por cinco segundos, vídeo até terminar, tentativa automática muda, controles nativos em caso de bloqueio, indicadores, gesto horizontal e transição reduzida conforme preferência. As mídias usam URLs por evento e hash, com suporte a intervalos de bytes. Conferência local por FFprobe e FFmpeg já instalados, com entrada restrita a pipe, tamanho, tipo, decodificação, 960 × 320, H.264 sem áudio, Fast Start e até 10 s. 24 fps e 500 kbps são referências. A imagem de marca tem dimensões flexíveis e limite de 150 KB.
- O contato é criado após verificação. A lista mascara números e separa recusados de retirados. A retirada preserva internet e prevalece até novo aceite expresso. Apenas o CSV administrativo de autorizados contém os telefones completos fictícios. A exportação inclui todas as páginas dos filtros aplicados, BOM, ponto e vírgula e neutralização de fórmulas. A Auditoria mantém exportação própria. O modo de entrega por evento fica no editor de eventos ativos em Laboratório. Avanço artificial do relógio restrito ao executor descartável.
- Suspender impede novas autorizações. Encerrar invalida entradas e enfileira revogações só do evento. Autorização, observação de conexão, pedido de revogação e confirmação são distintos. Reinício marca sessões anteriores como interrompidas e invalida desafios. O controle de velocidade permanece exclusivo do Grandstream.
- O SQLite de demonstração contém registros JSON por tipo e UUID, inclusive mídias em base64. O IndexedDB `flashwifi-eventos-demonstracao-04` mantém os lançamentos, versões, recibos, termos e vínculos pelo UUID na origem do painel e perfil do navegador. Não há transação distribuída entre esses dois armazenamentos. Usar o mesmo perfil e porta ao retomar. Não limpar dados do site. Os testes usaram perfis descartáveis e banco por diretório. Não houve migração externa.

## Fontes, backup e recuperação

A cópia privada em `C:/Users/Alecrim/Backups/Flashwifi/Integracao02_20261213_001331` contém 55 fontes. Hash SHA-256 do manifesto SHA256.csv em `7D494F7085B8AE2278769E266C2E92293B4144E1030AE91D25C6C8630B530A7E`. Os 55 hashes da cópia foram conferidos novamente. Os 158 hashes de referência das áreas comerciais, fundação e evidências antigas coincidiram.

- Dois fontes anteriores modificados. event-preview/model.mjs permite desligar a geração automática de exemplos. event-preview/noite/scenario.mjs recebe evento opcional, processamento diferido e correção de telefone. O padrão anterior permanece disponível.
- Novos fontes em event-preview/integracao/ incluem server.mjs, hub.mjs, media.mjs, assets.mjs, panel.mjs, panel.css, guest.html, guest.js, portal.css e carousel.js. O adaptador assets.mjs aplica extensões apenas à representação em memória dos arquivos do painel compilado. Os arquivos servidos por 4190 permanecem os anteriores. Ao mudar o painel base, regenerar ui.mjs pelo mecanismo anterior se necessário e verificar novamente os pontos de inserção. O adaptador interrompe a inicialização se faltar um ponto esperado.
- Testes novos em event-preview/integracao/ incluem http.test.mjs, hub.test.mjs, media.test.mjs, review.test.mjs, flow.py e load.mjs. Evidências novas em event-preview/evidencias02/ e pastas datadas do executor em event-preview/evidencias1213/. Documentos INTEGRACAO_02_STATUS.md e INTEGRACAO_02_FINAL.md.
- Para iniciar na raiz usar `node event-preview/integracao/server.mjs`. O processo imprime o caminho de um novo atalho privado. O arquivo SQLite fica em `C:/Users/Alecrim/Backups/Flashwifi/Integracao02_Demo/integracao.sqlite`. O servidor exige as portas 4350 e 4351 livres. Não encerrar outros processos para liberá-las. Se já estiver ativo, utilizar o atalho vigente.
- Para encerrar uma execução em terminal usar Ctrl+C no próprio terminal. A prévia desta rodada foi iniciada oculta. Conferir `Get-CimInstance Win32_Process -Filter "ProcessId=30936" | Select-Object ProcessId,CommandLine` e as portas com `netstat -ano -p TCP`. Só se ainda corresponder a esta instância de integracao/server.mjs e não houver gravação em curso, usar `Stop-Process -Id 30936`. Reinício exige o novo atalho.
- Para reverter, parar apenas a integração, conferir o manifesto e comparar edições posteriores. Recuperar seletivamente model.mjs e noite/scenario.mjs das mesmas posições relativas no backup. Manter a base, atalhos e dados do navegador separados. Não substituir registros de outro perfil.

## Resultados e evidências

Antes e depois passaram os 104 testes contabilizados anteriormente. A rodada final acrescentou 14 testes Node de integração, totalizando **118**, além de fluxos Playwright, verificações auxiliares e carga. Os três pareceres solicitados não estavam disponíveis nas consultas.

- Base inicial em evidencias1213/regressao-20261213-001333-870458 e web-20261213-001437-091796. Regressão final em [suite.txt](event-preview/evidencias1213/regressao-20261213-002711-840325/suite.txt), web-20261213-002821-631717 e evidencias02/regressao-20261213-002711. Incluiu ajustes homologados de Participantes, CSV de Auditoria com 321 linhas filtradas, pagamento rápido, cortesia, vencimento, saldo, recebimentos de cancelados, versões, aditivos, termos, recibos e PDF. Preservação do vínculo por UUID com registros antigos.
- [14 testes novos](event-preview/evidencias02/revisao-20261213-002743/testes.txt) cobrem a origem, bloqueio de manipulação de estado, mídia válida e inválida, autorização, repetição, expiração, cancelamento, cópia, filtros, retirada, falha de entrega e perda de confirmação. Os testes anteriores cobrem também acesso pago/manual, reconexão, indisponibilidade, limite e confirmações concorrentes.
- [Fluxo final](event-preview/evidencias02/web-CuX8z0/fluxo.txt) cadastrou dois eventos que atravessam meia-noite, redes distintas e mídias ordenadas. Verificou prévia, início, imagem pelo hash, vídeo, gesto, arrastar e soltar, código incorreto, retorno, conexões simultâneas, indicador, mesma pessoa com e sem aceite, retirada e histórico. Atualizou a marca e o carrossel ativo, removeu todas as mídias, suspendeu e encerrou A preservando B. Exportou CSV e [PDF de recebimentos](event-preview/evidencias02/web-CuX8z0/caixa.pdf). Reiniciou nas mesmas portas temporárias e confirmou os UUIDs, participantes, auditoria, contato, saldo, mídia e encerramento. A segunda via do [contrato](event-preview/evidencias02/web-CuX8z0/contrato.pdf) foi idêntica byte a byte.
- Capturas e checagem automática de largura e campos em 1920 × 1080, 1366 × 768, 768 × 1024, 390 × 844 e 360 × 800. Fluxo final sem erros de console. Teclado verificado em Tab, Enter e Escape. [Eventos](event-preview/evidencias02/web-CuX8z0/eventos-1366.png), [editor](event-preview/evidencias02/web-CuX8z0/edicao-390.png), [participantes](event-preview/evidencias02/web-CuX8z0/participantes-768.png), [contatos](event-preview/evidencias02/web-CuX8z0/contatos-360.png), [portal de avaliação](event-preview/evidencias02/previa-20261213-003031/convidado.png) e [painel](event-preview/evidencias02/previa-20261213-003031/painel.png). Inspeção visual direta por amostra, incluindo eventos desktop, contatos e convidado em celular. Gesto reproduzido com eventos de toque sintéticos.
- A primeira retirada revelou argumento deslocado, corrigido. A revisão encontrou o risco de repetir ID público em cópia e perder ACK tardio ao liberar a fila. Ambos corrigidos com testes. O fluxo inicial encerrava no mesmo minuto da abertura e tentou baixar um relatório antes da prévia. Ajustado o relógio de teste e o caminho de impressão. Uma leitura de diagnóstico corria contra a mudança de página e foi tornada atômica. A primeira massa ilustrada para a prévia não entrou como PNG. O cadastro final usou JPEG e os testes independentes de PNG passaram.

## Medições locais

[Dados das 15 execuções finais](event-preview/evidencias02/carga-hSEI2x/dados.jsonl). Três rodadas por cenário. Medianas em milissegundos, faixa de vazão e maior RSS amostrado do processo em MiB. Painel mede criação e serialização do estado. A atualização efetivamente observada no navegador foi de 1.394 ms no último fluxo, com consulta periódica de dois segundos.

| Pessoas | Reenvios | Total | Acessos/s | p50 | p95 | p99 | CPU ms | RSS MiB | Painel ms |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|50|0|158|294,7–438,6|158|158|158|109|141|2|
|100|0|215|441–567,9|163|215|215|203|141|2,7|
|250|0|531|420,2–547,3|402|531|531|547|143|5,8|
|500|0|1135|415,1–492,8|769|1135|1135|1093|149|11|
|500|100|1264|269,9–420,6|897|1264|1264|1234|157|15,2|

Zero erros e duplicidades nas rodadas finais. Reabertura, contagem de sessões, contatos, confirmações, desconexões e ausência de receita Pix verificadas. As vendas simuladas usam mapa de controle separado, uma a cada cinco pessoas. O laboratório executou diretamente o núcleo integrado com SQLite local, promessas no mesmo processo e relógio virtual. Não inclui tempo humano, rede HTTP de 500 navegadores, operação comercial ou capacidade física.

O custo crescia com varreduras de sessões e gravações repetidas. A coleta de auditoria passou a ser incremental e os contatos e mudanças de participantes foram agrupados em transações. [Comparação direta](event-preview/evidencias02/carga-k8OcnW/dados.jsonl) com 100 pessoas registrou 1.685 ms por processamento individual e 178 ms com grupos de 50. Na rodada anterior de dezembro, 500 com reenvios levaram 3.249 ms. A mediana atual foi 1.264 ms sob metodologia diferente. A latência vai da largada ao fim de cada lote, o que explica percentis iguais. A via HTTP agrupa por ciclo do servidor e pode ter lotes menores. RSS inclui o processo acumulado entre cenários. A validação síncrona de arquivos pode atrasar outras requisições durante upload.

## Reprodução e homologação

Na raiz, com Node, Python, Playwright, Chromium, FFmpeg e FFprobe já disponíveis, executar

```powershell
python -B event-preview/noite/regression.py --all
python -B event-preview/noite/testweb.py guest_test contacts_test
node --test event-preview/noite/adapter.test.mjs event-preview/noite/network.test.mjs
node --test event-preview/integracao/http.test.mjs event-preview/integracao/hub.test.mjs event-preview/integracao/media.test.mjs event-preview/integracao/review.test.mjs
python -B event-preview/integracao/flow.py event-preview/evidencias02/midia-TBKHTz
node event-preview/integracao/load.mjs --compare
node event-preview/integracao/load.mjs
```

O teste de mídia imprime uma nova pasta reutilizável como argumento de flow.py. Nenhum executor deve ser apontado ao navegador do proprietário.

1. Entrar pelo atalho, abrir Meus eventos e editar Encontro das Águas. Conferir a prévia, substituir ou ordenar mídia e salvar. Copiar o link e abrir em janela separada.
2. Usar o exemplo fictício, aceitar termos e deixar marketing opcional. Abrir a caixa simulada e confirmar o código. Conferir Participantes e indicadores.
3. Em outro perfil de teste, usar um novo exemplo com aceite. Conferir Contatos, exportar, retirar e conferir o histórico. Confirmar que o acesso continua.
4. Duplicar o evento, configurar outra rede e período. Testar suspensão, retomada e encerramento de apenas um dos eventos. Conferir a auditoria e os relatórios.
5. Cadastrar valores fictícios, emitir um contrato e comparar o documento com uma segunda via após atualizar o recebido. Não enviar documentos nem realizar cobrança.

## Pendências e cronograma

Acesso local por arquivo privado é destinado apenas à demonstração. Não há autenticação de produção, criptografia da base de demonstração em repouso, autorização multioperador nem recuperação de desafios após queda. Não utilizar dados reais. Antes de ativar ZAPZAP, definir autorização do provedor, armazenamento seguro, idempotência, confirmação de entrega, limites, custos, retenção e retorno ao portal sem dados móveis. Testar em bancada Android e iPhone, rede Starlink, perda de nuvem, vínculos por roteador, revogações e desempenho do Grandstream. Nenhuma operação real, instalação, mudança comercial ou publicação foi feita.

01–03 preservadas. 04–06 disponíveis para avaliação do proprietário. 07–08 apenas em simulação. 09 com validação local e bancada física pendente. 10 bloqueada.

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
