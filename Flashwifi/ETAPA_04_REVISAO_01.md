# FlashWiFi — Etapa 04 | Contratos e Recebimentos

Revisão 01 · 12/12/2026 · Demonstração local para homologação

## Resultado

A Etapa 04 passa oficialmente a se chamar **Contratos e Recebimentos**. A implementação foi revisada no painel existente. A prévia em [Meus eventos](http://127.0.0.1:4190/#eventos) e [Relatório de recebimentos](http://127.0.0.1:4190/#caixa) usa a mesma origem da versão anterior. A raiz respondeu HTTP 200. A instância em 4190 não foi interrompida e manteve os 20 UUIDs conferidos antes e depois.

Em uma aba aberta na versão antiga, salve o trabalho antes de atualizar. Use o mesmo perfil do navegador e a mesma URL. A primeira abertura da revisão nesse perfil registra o catálogo disponível para recuperação. Para conferir quem deve, selecione **Somente devedores** no relatório. Para registrar um recebimento, informe em **Atualizar pagamento** o total já recebido desde o início.

## Antes e depois

| Antes | Revisão 01 |
|---|---|
| Módulo financeiro separado, baseado nas parcelas emitidas | Um relatório de recebimentos por evento, inclusive sem contrato |
| Entrada, prestações, descontos, acréscimos e preços de itens | Contratado, recebido acumulado, saldo calculado, forma, vencimento e cortesia |
| Lançamento de pagamento em parcela | Atualização no cadastro ou janela compacta de Meus eventos |
| Situação calculada por parcela | Situação calculada pelo saldo e pelo fim do dia em Belém |
| Documento e evento com fontes financeiras distintas | Evento como referência atual e versão emitida como registro imutável das condições daquela emissão |
| Cadastro de eventos apenas no processo Node | Catálogo recuperável pelo mesmo perfil e origem no IndexedDB, com UUID preservado |

O submenu Eventos ficou com Visão geral, Meus eventos, Contratos, Participantes, Auditoria e Relatório de recebimentos. O item comercial externo ao submenu continua inativo na prévia.

## Implementação

- Cadastro e edição receberam Valores e pagamento após a programação. Os campos monetários usam reais brasileiros e os cálculos usam inteiros em centavos. O saldo é somente leitura e muda ao digitar. Há sete formas de pagamento, inclusive crédito e débito separados. Rascunhos podem ficar sem preço. Preço zero requer cortesia explícita. A emissão de contrato exige um valor definido ou cortesia.
- A janela rápida permite salvar e cancelar. Valores negativos e recebimento acima do contratado são rejeitados. A cortesia zera e desabilita controles incompatíveis e não pode apagar um recebimento anterior. Reduções de recebimento e mudanças de preço previamente definido exigem confirmação. As mudanças são registradas com data, hora, valor anterior, novo valor, forma e vencimento. O histórico de pagamentos aparece também na Auditoria e no CSV.
- Os indicadores são Pendente em vermelho, Parcial em amarelo, Quitado em verde, Vencido em laranja, Cortesia em azul e A definir em cinza. O vencimento é comparado à data civil em America/Belem. Enquanto ainda é o dia do vencimento, o saldo não está vencido. A situação operacional não é alterada pelo recebimento.
- Cada aumento cria uma diferença positiva identificada, com opção de emitir o recibo imediatamente ou pelo histórico. Por exemplo, de R$ 500,00 para R$ 750,00 o recibo é de R$ 250,00. Solicitar novamente abre os bytes já emitidos. Uma correção não destrói registros nem documentos antigos. Não há envio, cobrança real, conciliação bancária ou emissão fiscal.
- O relatório considera uma linha por UUID do evento. Os três cards representam contratado, recebido e a receber. Os filtros usam data de início do evento, evento, contratante e situação. Pesquisa, limpeza, paginação de 15 linhas, CSV UTF-8 com BOM e ponto e vírgula e prévia A4 usam o conjunto filtrado. O PDF inclui marca, período, totais, cabeçalho repetido, tabela e numeração. O botão Imprimir PDF abre a prévia com impressão e download.
- Eventos cancelados ficam fora dos totais contratado e a receber. Recebimentos anteriores continuam no total recebido e ficam destacados para conferência. Por isso o saldo agregado pode diferir da subtração simples dos dois primeiros cards. Eventos sem preço e cortesias não criam dívida. Somente devedores reúne saldos positivos antes e depois do vencimento.
- O contrato importa cadastro, local, horários e valores. A versão emitida fixa o valor, o recebido, o saldo, a forma e a data de vencimento. A ficha sinaliza alteração posterior do contratado para revisão ou aditivo. O catálogo conserva a relação de itens, quantidades e propriedade. A minuta mantém as 31 cláusulas, identificação PF/PJ, condições técnicas, assinaturas físicas, testemunhas, termos, aditivos, PDFs e SHA-256. O hash não é assinatura. A minuta continua sujeita à revisão jurídica.

## Preservação e persistência

Backup anterior à edição em `C:\Users\Alecrim\Backups\Flashwifi\Rev01_20261212_224943`. Todos os 24 arquivos do manifesto SHA256.csv foram relidos e conferidos. SHA-256 do manifesto igual a `740293261098CECFE74F507CCB0D0136D3FD59DCBEF46F4ACEAFFA8B3D505F05`. Foi acrescentado separadamente catalogo-4190.json com os 20 cadastros da instância em uso. Esse arquivo não contém a base IndexedDB do navegador. O relatório ETAPA_04_CONTRATOS_FINANCEIRO.md permaneceu com SHA-256 `876CF5D2A6197C4677A60EE863ABF51543631F33FE3048DBB287FB1A30A931A8`.

Os 104 hashes da comparação de preservação coincidiram. São 38 arquivos da seleção comercial, dez arquivos de event-lab e 56 arquivos das pastas de evidências anteriores. Não houve escrita Git, instalação, exclusão de arquivos anteriores, acesso a banco real, migração, deploy, mudança em equipamento, Pix, Hotspot ou Starlink. Nenhuma funcionalidade da Etapa 05 foi iniciada.

O banco flashwifi-eventos-demonstracao-04 foi mantido na versão 1, objeto demo. A chave 1 preserva contratos, recibos, versões, termos, configurações e sequências, acrescentando eventValues por UUID e eventChanges com histórico de diferenças. A gravação continua verificando a revisão contra outras abas. A chave eventCatalog guarda cadastros por UUID. Um processo novo pode recuperar o catálogo do navegador na inicialização. Um processo já em uso não é substituído por esse mecanismo.

Quando existe um único contrato anterior emitido com UUID correspondente, a interface sugere o total, a soma recebida, a forma e o primeiro vencimento ainda em aberto. A modalidade antiga Cartão é indicada como Outro, sem presumir crédito ou débito. Em caso de múltiplos contratos antigos ou cobrança anteriormente cancelada, os dados requerem conferência na janela. O sistema não soma contratos concorrentes como novas vendas. Os documentos antigos continuam na ficha. Sem o UUID original, exibe Vínculo pendente. Nomes iguais não são critério de associação.

A validação foi feita em perfis descartáveis. Não foi aberta nem copiada a base privada do proprietário. A preservação foi testada com documentos gerados pela interface anterior, não pela leitura de dados pessoais.

## Componentes

Arquivos alterados em event-preview/ incluem index.html, style.css, form.mjs, a integração principal de ui.mjs, model.mjs, server.mjs, browser.py e visual.py. Em contracts/ foram alterados build.mjs, core.mjs, controller.mjs, forms.mjs, list.mjs, template.mjs, paper.mjs, browser04.py, extra.py e CONTINUIDADE.md. O gerador recompôs ui.mjs a partir das fontes, sem substituir as rotinas homologadas.

Arquivos novos em contracts/ incluem payments.mjs, revisao.test.mjs, restart.py e legacy.py. Novas evidências ficam exclusivamente em event-preview/evidencias04r1/. O relatório atual é um arquivo separado.

## Verificação

| Bateria | Resultado |
|---|---|
| Suítes anteriores | Worker 44, relay 19, agente simulado 2, event-lab 14 e modelo do painel 3 aprovados. Portal e verificação aritmética Starlink passaram. Sete rodadas de carga sem erro nem duplicidade. Permanece o aviso ResourceWarning do erro HTTP fictício do agente. |
| Contratos | 5 testes de compatibilidade aprovados. As funções antigas de cálculo foram mantidas isoladas do fluxo de edição para preservar regressão e leitura. |
| Revisão | 3 novos testes aprovados para estados, meia-noite em Belém, diferenças, correções, limites, cortesia e cancelados. Total de 90 casos com contagem, além dos roteiros de navegador, scripts e cargas. |
| Navegador | R$ 1.500,00 com zero, R$ 500,00 e quitação, atraso integral e parcial, cortesia, ausência de valor, atualização rápida, recibos por diferença e segunda via byte a byte. PF, PJ, aditivo, termo, restauração, imagens, concorrência, CSV e PDF passaram. |
| Relatório | No conjunto fictício inicial, R$ 6.000,00 contratados, R$ 1.100,00 recebidos incluindo R$ 100,00 de cancelado, R$ 5.000,00 a receber. Quatro devedores. Exportação de 20 eventos mais cabeçalho e de quatro devedores mais cabeçalho. Múltiplas versões e uma cópia não aumentaram o contratado. |
| Reinício | O teste iniciou e encerrou exclusivamente seus próprios processos em 4192. Criou evento, recibo e contrato. Reabriu a mesma origem e confirmou UUID, valores e hashes. Testou desistência e confirmação de correção, alerta de aditivo, auditoria, edição e recarga. |
| Legado | O roteiro utilizou o ui.mjs salvo no backup para gerar contrato, pagamento e recibo no formato anterior. A revisão abriu os documentos com os mesmos hashes, recuperou R$ 300,00 e registrou R$ 350,00 acumulados. A troca simulada de UUID mantendo o nome resultou em pendência. |
| Preservação da Etapa 03 | Título de Participantes com todos, evento selecionado e limpeza. CSV de Auditoria com 1.015 registros do evento filtrado na execução final. Navegação, mídia, confirmação, isolamento HTTP e impressão anterior aprovados. |
| Layout | Chromium em 1920 × 1080, 1366 × 768, 768 × 1024, 390 × 844 e 360 × 800. Conferência automática de largura e erros de console e inspeção de capturas. Ajustadas as quebras de datas e horários na tabela. Em larguras intermediárias a tabela densa pode rolar dentro do próprio painel. |
| PDF | pypdf em leitura estrita e renderização Poppler dos nove arquivos da rodada, incluindo segunda via e relatório de regressão. O relatório de recebimentos ocupou duas páginas A4 e mostrou o primeiro e o último dos 20 eventos. Os contratos e o aditivo preservaram as 31 cláusulas. Houve avisos de fontes auxiliares Symbol e ArialUnicode no Poppler, com textos em português legíveis nas imagens. |

Os testes de edição de preços por item, rateio em parcelas, descontos, acréscimos e cobrança por mensagem foram substituídos no navegador por testes do valor acumulado, filtros, devedores, exportação e recibo incremental. Essas operações antigas deixaram de fazer parte da interface. As verificações de documentos, mídia, configurações, versões e integridade continuaram. Corrigidos nos testes a espera pelo hash da versão aberta, a contagem de páginas e a abertura da seção de histórico antes de solicitar uma segunda via.

## Evidências

- [Meus eventos](event-preview/evidencias04r1/eventos-1366.png) e [janela rápida](event-preview/evidencias04r1/atualizar.png).
- [Relatório desktop](event-preview/evidencias04r1/recebimentos-1366.png), [celular](event-preview/evidencias04r1/recebimentos-390.png) e [comparação de telas](event-preview/evidencias04r1/painel.png).
- [CSV completo](event-preview/evidencias04r1/recebimentos.csv), [CSV de devedores](event-preview/evidencias04r1/devedores.csv) e [relatório A4](event-preview/evidencias04r1/relatorio.pdf).
- [Contrato PJ](event-preview/evidencias04r1/contrato.pdf), [contrato PF](event-preview/evidencias04r1/contrato-pf.pdf), [aditivo](event-preview/evidencias04r1/aditivo.pdf), [termo](event-preview/evidencias04r1/termo.pdf), [recibo parcial](event-preview/evidencias04r1/recibo.pdf), [quitação](event-preview/evidencias04r1/quitacao.pdf) e [folhas renderizadas](event-preview/evidencias04r1/folhas.png).

## Continuidade e pendências

A prévia é uma demonstração local, sem autenticação operacional. Usar dados fictícios. Os testes não alimentaram o perfil pessoal com os exemplos. Persistência depende do perfil, armazenamento disponível e origem exata. Não usar modo privado para dados que se deseja manter. Troca de navegador, limpeza do IndexedDB ou porta diferente pode impedir o acesso aos vínculos.

Para recuperação após reinício, abrir primeiro o mesmo perfil e porta, antes de outro cliente inicializar uma demonstração nova. O catálogo não restaura sessões de rede, telemetria volátil ou toda a memória SQLite da simulação. Os valores, históricos de pagamentos e documentos têm persistência própria. A escrita do cadastro em memória e a gravação no navegador não são uma transação distribuída. Para futura operação real, prever persistência central autorizada, tratamento de falhas, validação de acesso, política de retenção e revisão jurídica. Nenhum envio ou recebimento real foi executado.

Para recompilar, execute `node event-preview/contracts/build.mjs` e `node --check event-preview/ui.mjs`. Os comandos de teste e recuperação estão em [CONTINUIDADE.md](event-preview/contracts/CONTINUIDADE.md). Não reiniciar a instância ativa para testar.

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
