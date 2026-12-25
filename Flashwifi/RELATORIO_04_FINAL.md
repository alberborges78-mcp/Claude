# FlashWiFi · Revisão final da Etapa 04

13/12/2026 · Laboratório local preservado. Abertura autenticada validada na janela do ambiente de automação. **A exibição no monitor do proprietário ainda exige abertura pelo próprio Windows interativo.**

## Abrir em um único passo

No Explorador de Arquivos, abra `C:\Users\Alecrim\Claude\Flashwifi` e dê dois cliques em **ABRIR_CONTRATOS.cmd**. Outra opção é pressionar Win+R, colar o caminho abaixo e pressionar Enter.

```text
C:\Users\Alecrim\Claude\Flashwifi\ABRIR_CONTRATOS.cmd
```

O atalho inicia o Chromium local do Playwright em uma janela própria, usa o atalho privado da base da madrugada, verifica o relatório e deixa **Contratos** selecionado. Mantenha o terminal aberto enquanto usa a janela. Para consultar os recebimentos clique em **Eventos → Relatório de recebimentos** nessa mesma aba. Em janelas estreitas clique primeiro em **Menu**. Para sair, feche a janela do navegador. Os dados compartilhados continuam no servidor local.

**Alternativa sem automação.** Abra pelo Explorador o [HTML privado original](<C:/Users/Alecrim/Backups/Flashwifi/Etapa07A_Lab/web-Xl7oXm/abrir-a4fd1a79-2bdc-492e-93ed-58afa67c852e.html>) e clique em **Abrir painel de eventos**. Use o menu ou cole na barra de endereço da mesma aba `http://127.0.0.1:62960/#contratos` ou `http://127.0.0.1:62960/#caixa`. Abrir essas URLs isoladamente em outra aba não garante a autenticação. Não compartilhe o HTML privado.

## Diagnóstico e correções

- Lidos RETOMADA_MANHA_1213.md e RELATORIO_CLAUDE.md. A tentativa anterior lançava o HTML e a URL separadamente, sem verificar a tela exibida. O HTML original exige um clique. O painel transfere a autorização do fragmento para sessionStorage da aba e segue para Visão geral. Reproduzida a navegação e confirmada a diferença entre uma sessão autenticada e o acesso anônimo.
- Criados ABRIR_CONTRATOS.cmd e event-preview/integracao03/abrir04.py. O atalho usa o Python e o Playwright já instalados. Seleciona o HTML mais recente na pasta privada específica do laboratório, verifica o destino local no navegador e limita a navegação às origens da demonstração. Não grava a chave em argumentos, código, relatório ou atalho novo. O atalho pressupõe a mesma pasta e portas. Se houver mudança de instância, revisar o destino antes de usar.
- A primeira tentativa de teste do atalho usou isolamento do Python que ocultava a instalação do Playwright no perfil. Corrigido com as opções -E -P -B. O primeiro fluxo de navegação tentava clicar no menu recolhido. Corrigido com navegação na mesma aba após autenticação e verificação dos títulos, dos três cards e do botão de geração de contrato. A recarga manteve a sessão. Teste de ida e volta pelo menu aprovado em 390, 1050 e 1366 px. Nas duas primeiras larguras o menu estava recolhido.
- A execução com janela confirmou no DOM Contratos e Relatório de recebimentos. A automação do Windows encontrou a janela “Contratos · Eventos · Flash WiFi” com 1050 × 700 e IsOffscreen falso. O desktop do processo é diferente de Default e não havia janela em primeiro plano acessível. Isso impede confirmar a visibilidade para o proprietário. O procedimento manual acima executa o atalho na área de trabalho dele. Nenhuma permissão foi alterada.
- O laboratório original permaneceu com Node PID 23624, em 127.0.0.1 nas portas 62960 e 62961. O teste nessa instância se limitou à leitura e navegação. Os cadastros, edições, pagamentos fictícios e reinícios ocorreram somente em instâncias descartáveis. Nenhum arquivo anterior do aplicativo foi alterado. Sem deploy, produção, equipamentos, mensagens, pagamentos reais ou serviços externos.

## Revisão funcional

| Área | Resultado observado |
|---|---|
| Regras, datas e acesso | 19 testes aprovados. Incluem centavos, vencimento em Belém, rascunho, cancelamento, proteção de documentos, revisão concorrente, origem e acesso restrito. |
| Cortesia e preço indefinido | Perfis A e B distinguiram cortesia, valor a definir e pagamento parcial inclusive após recarga. Duplicação não herdou os recebimentos. |
| Adiantamentos | Rascunho de R$ 1.500,00 com R$ 700,00 recebidos e uma cortesia resultaram em R$ 0,00 contratado, R$ 700,00 recebido e saldo zero. Persistiu após reinício. |
| Agendamento e pagamento | Ao agendar, saldo de R$ 800,00. Ao elevar o acumulado para R$ 900,00, saldo de R$ 600,00. Cancelamento manteve os R$ 900,00 recebidos e zerou o saldo. |
| Inadimplência e quitação | Evento vencido de R$ 1.500,00 continuou vencido ao receber R$ 500,00. Ao atingir R$ 1.500,00 foi quitado, permaneceu quitado após recarga, saiu de devedores e vencidos e apareceu em quitados. PDF conferido. |
| Contratos e documentos | Cadastro, emissão, versões, aditivo, termo, recibo pela diferença, integridade, filtros, CSV e PDFs passaram. Contrato, termo, aditivo e recibo foram comparados byte a byte entre perfis após reinício. Validados cabeçalho, final de arquivo e SHA-256. A integridade técnica não atesta validade jurídica. |
| Segurança e recuperação | Edição obsoleta e alteração do PDF rejeitadas. Falhas simuladas antes da gravação preservaram cadastro e valores. Rotas administrativas recusaram acesso anônimo e acesso a partir do portal. |
| Regressão | browser04, extra, restart, legacy, browser e visual concluíram com saída zero. Cobriram inclusive formato antigo, teclado, auditoria, A4 e cinco larguras. Testes repetidos não foram somados como novos. |

## Evidências e reprodução

- [Resultados do atalho](event-preview/revisao04-20261213-100344/atalho3.txt), [janela](event-preview/revisao04-20261213-100344/janela.txt), [desktop](event-preview/revisao04-20261213-100344/desktop.txt) e [navegação e hashes](event-preview/revisao04-20261213-100344/validacao.txt). Tentativas anteriores preservadas no mesmo diretório.
- [Testes](event-preview/revisao04-20261213-100344/testes.txt), [perfis](event-preview/revisao04-20261213-100344/profiles.txt), [caixa](event-preview/revisao04-20261213-100344/draft_r1.txt), [quitação](event-preview/revisao04-20261213-100344/quitacao.txt) e [regressão](event-preview/revisao04-20261213-100344/regression.txt).
- [Tela de Contratos](event-preview/evidencias03/quitacao-npeono9r/contratos.png), [Recebimentos](event-preview/evidencias03/quitacao-npeono9r/caixa.png), [vencido parcial](event-preview/evidencias03/quitacao-npeono9r/parcial.png), [quitação](event-preview/evidencias03/quitacao-npeono9r/quitacao.pdf). Capturas geradas em banco descartável.
- [Contrato](event-preview/evidencias03/depois-670usxrb/contrato.pdf), [aditivo](event-preview/evidencias03/depois-670usxrb/aditivo.pdf), [termo](event-preview/evidencias03/depois-670usxrb/termo.pdf) e [recibo](event-preview/evidencias03/depois-670usxrb/recibo.pdf) fictícios.
- Novo teste event-preview/integracao03/quitacao04.py. Para reproduzir na raiz com PowerShell, usar os comandos abaixo. A opção --verificar somente testa o atalho sem janela. Para uso visível, omitir a opção.

```powershell
.\ABRIR_CONTRATOS.cmd --verificar
node --test event-preview/contracts/*.test.mjs event-preview/integracao03/ledger.test.mjs event-preview/madrugada/cash.test.mjs event-preview/model.test.mjs event-preview/integracao/http.test.mjs
python -B event-preview/integracao03/profiles.py
python -B event-preview/integracao03/draft_r1.py
python -B event-preview/integracao03/quitacao04.py
python -B event-preview/noite/regression.py
```

Pendência de homologação visual na área de trabalho do proprietário. Se o laboratório for desligado, seguir RETOMADA_1213.md para a mesma base e portas. Não iniciar uma base vazia para substituir os registros existentes.
