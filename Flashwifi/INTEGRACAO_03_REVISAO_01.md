# FlashWiFi | Integração 03 · Revisão 01

13/12/2026 · Homologação técnica local da regra de rascunhos.

## Resultado na demonstração compartilhada

Na consulta autenticada ao relatório da instância reiniciada, os dois registros existentes apresentaram os valores esperados.

| Total contratado | Total recebido | Total a receber |
|---:|---:|---:|
| R$ 0,00 | R$ 700,00 | R$ 0,00 |

O evento **Teste de recebimentos 03** continua em rascunho com R$ 1.500,00 previstos e R$ 700,00 recebidos. O segundo card identifica os R$ 700,00 como adiantamentos de rascunhos. Orla Simulada 03 permanece cortesia. Nenhuma alteração de registros foi necessária. [Captura do painel após o reinício](event-preview/evidencias03/r1-relatorio/rascunho-preservado.png).

## Acesso e reinício

Abrir o [novo atalho privado](file:///C:/Users/Alecrim/Backups/Flashwifi/Integracao03_Demo/abrir-4824900f-3804-4415-b7e2-6f687170f380.html) pelo Explorador de Arquivos e clicar em **Abrir painel de eventos**. Caminho completo em `C:/Users/Alecrim/Backups/Flashwifi/Integracao03_Demo/abrir-4824900f-3804-4415-b7e2-6f687170f380.html`. O arquivo anterior conserva a autorização do processo encerrado e não serve para autenticar o novo processo. Não compartilhar o conteúdo dos atalhos. Preservar eventuais campos não salvos antes de atualizar uma aba antiga.

- [Relatório de recebimentos](http://127.0.0.1:4360/#caixa) na aba autorizada. O portal continua em 127.0.0.1 na porta 4361, pelos links de cada evento.
- O processo Node 17880 foi identificado pelo registro da Integração 03, horário de criação em 13/12 às 01h09min21s e escuta exclusiva em 4360 e 4361. Antes da troca o JavaScript servido não continha o detalhamento de adiantamentos. O servidor mantém os recursos em memória desde a inicialização.
- Conferidos novamente processo, portas e banco, foi encerrado somente o PID 17880 da demonstração existente. A nova execução com `node event-preview/integracao/server.mjs --shared 4360 4361` iniciou às 01h33min47s com PID 24080. A resposta de /ui.mjs corresponde integralmente à variante compartilhada montada a partir dos recursos atuais. [Registro de inicialização sem token](event-preview/evidencias03/r1-previa-20261213-013347/saida.log).
- Permaneceram os mesmos PIDs em 4190 (30800), 4310/4311 (47020) e 4350/4351 (30936). Os executores de testes encerraram somente as instâncias descartáveis que eles mesmos criaram. Não houve deploy, acesso à produção, envio de mensagens, cobrança nem alteração de equipamento.

## Backup e integridade

Cópia privada em `C:\Users\Alecrim\Backups\Flashwifi\Integracao03_R1_20261213_013054`. O manifesto SHA256.csv cobre 79 arquivos de fonte e testes. As cópias foram conferidas antes e depois. A base utilizada permanece `C:\Users\Alecrim\Backups\Flashwifi\Integracao03_Demo\integracao03.sqlite`. O arquivo homônimo no backup foi criado pela API de backup online do SQLite, com a origem aberta somente para leitura. Os dois bancos passaram no integrity_check.

- SHA-256 do arquivo de backup SQLite em `CE4DC4C621A8343D2598118DD9CE33EA322080CC6C5CFAF96405BE6563874E9C`.
- SHA-256 da exportação lógica por iterdump em `fb05c50bb0f80a3890a02fe2d4ec142c839307beffc0cf587ff5390a9b493624`, idêntico na cópia, na origem antes da parada e em duas verificações após o reinício. O banco continha dois eventos, três registros de auditoria, três alterações financeiras e revisão 3, sem participantes com sessões em curso.
- Para recuperação, preservar primeiro o estado mais recente, verificar a identidade da instância e restaurar a cópia em diretório separado para conferência. Não substituir a base ativa nem reverter edições posteriores sem validação.

## Conferência das correções

A compilação foi executada exclusivamente em uma cópia privada de event-preview, com e sem --shared. Os dois resultados coincidiram byte a byte com os arquivos ui.mjs e integracao03/ui.mjs existentes. A comparação final do manifesto confirmou que os seis arquivos solicitados permaneceram intactos.

- contracts/core.mjs determina o estado de rascunho, exclui seu preço do contratado, zera a dívida e preserva o recebido.
- contracts/list.mjs separa os adiantamentos dos demais recebimentos e trata o saldo nos filtros, na tabela e na exportação.
- contracts/paper.mjs discrimina as parcelas do recebido no PDF e explica a exclusão do contratado e do saldo.
- contracts/payments.mjs apresenta a situação Rascunho em cinza.

## Casos em base descartável

O novo teste event-preview/integracao03/draft_r1.py cadastrou uma cortesia e um rascunho fictícios em diretório privado de teste. O modo --check usado na instância 4360 apenas abriu o relatório e verificou os valores. Todos os demais passos de edição, agendamento, recebimento, cancelamento e reinicialização ocorreram na cópia descartável.

| Etapa | Contratado | Recebido | A receber | Devedores | Exportações |
|---|---:|---:|---:|---:|---|
| Rascunho | 0 | 700 | 0 | 0 | [CSV](event-preview/evidencias03/r1-relatorio/rascunho.csv) · [PDF](event-preview/evidencias03/r1-relatorio/rascunho.pdf) |
| Reinício e perfil novo | 0 | 700 | 0 | 0 | [CSV](event-preview/evidencias03/r1-relatorio/rascunho-reinicio.csv) · [PDF](event-preview/evidencias03/r1-relatorio/rascunho-reinicio.pdf) |
| Agendado | 1.500 | 700 | 800 | 1 | [CSV](event-preview/evidencias03/r1-relatorio/agendado.csv) · [PDF](event-preview/evidencias03/r1-relatorio/agendado.pdf) |
| Recebimento acumulado atualizado | 1.500 | 900 | 600 | 1 | [CSV](event-preview/evidencias03/r1-relatorio/parcial.csv) · [PDF](event-preview/evidencias03/r1-relatorio/parcial.pdf) |
| Cancelado | 0 | 900 | 0 | 0 | [CSV](event-preview/evidencias03/r1-relatorio/cancelado.csv) · [PDF](event-preview/evidencias03/r1-relatorio/cancelado.pdf) |

Valores em reais. O formulário conservou o preço e o recebido na transição para agendado. O adiantamento entrou uma única vez. No cancelamento, o valor recebido passou ao subtotal de cancelados. Testados também os arquivos CSV filtrados por devedores em cada etapa. [Manifesto das 21 evidências](event-preview/evidencias03/r1-relatorio/sha256.csv).

## Regressão e falhas investigadas

Resultado final de **132 testes automatizados aprovados**, com fluxos de navegador adicionais.

1. O ensaio anterior de contracts/browser04.py incluía indevidamente um rascunho de R$ 1.500,00 sem recebimento no total esperado. O teste foi atualizado para R$ 4.500,00 contratados, R$ 1.100,00 recebidos e R$ 3.500,00 a receber, três devedores e um vencido. Conferido também o subtotal zero de adiantamentos nessa massa. contracts/revisao.test.mjs ganhou o caso positivo de R$ 700,00, cenários sem recebimento e integralmente pagos, transição, cortesia e cancelamento.
2. Uma segunda execução encontrou ERR_NO_BUFFER_SPACE na abertura da página local pelo Chromium em visual.py. A repetição completa em nova instância passou sem mudança de configuração ou supressão de testes. A causa do erro transitório de recurso não foi estabelecida.
3. [91 testes de base e verificações de navegador](event-preview/evidencias1213/regressao-20261213-013437-635775/suite.txt) e [41 testes complementares](event-preview/evidencias03/r1-regressao-20261213-013432/modelos.txt). A verificação visual passou em 1920, 1366, 768, 390 e 360 px, com console vazio. Incluídos Participantes, 321 registros filtrados de Auditoria, documentos, pagamentos, recuperação, simulações e [portal e contatos](event-preview/evidencias03/r1-regressao-20261213-013432/web.txt).
4. [Perfis compartilhados](event-preview/evidencias03/depois-hyuqh91n/resultado.txt) e [fluxo integrado](event-preview/evidencias03/fluxo-2wi7os_b/fluxo.txt) passaram, incluindo concorrência, falhas transacionais, documentos idênticos após reinício, carrossel e encerramento isolado.

Para repetir a verificação da regra em banco descartável, executar `python -B event-preview/integracao03/draft_r1.py` na raiz. O teste de unidade pode ser repetido com `node --test event-preview/contracts/revisao.test.mjs`. A validação técnica descrita aqui não substitui a avaliação humana do proprietário.
