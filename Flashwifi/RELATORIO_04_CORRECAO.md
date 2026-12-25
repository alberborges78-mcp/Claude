# FlashWiFi · Correção da abertura de Contratos

13/12/2026 · Instância da madrugada preservada, Node PID 23624 em 127.0.0.1 nas portas 62960 e 62961. Sem reinício, alterações de cadastro, instalação ou deploy.

## Uso pelo proprietário

Na raiz C:\Users\Alecrim\Claude\Flashwifi, dê dois cliques em **ABRIR_CONTRATOS.cmd**. Aguarde a conferência das duas telas. O terminal deve permanecer aberto durante o uso. A tela final é Contratos. Abra o Relatório de recebimentos no menu Eventos da mesma aba. Se o menu estiver recolhido, clique em Menu.

Se preferir não esperar o Chromium, pressione Win+R e use uma destas opções, uma por vez.

```text
C:\Users\Alecrim\Claude\Flashwifi\ABRIR_CONTRATOS.cmd --chrome
C:\Users\Alecrim\Claude\Flashwifi\ABRIR_CONTRATOS.cmd --edge
```

Sem argumento, o atalho tenta Chromium, depois Chrome instalado e por fim Edge instalado, até preparar uma janela. Cada inicialização tem limite de 60 segundos. Se todos expirarem, as esperas de lançamento podem somar aproximadamente três minutos, além da preparação e do encerramento. Uma opção explícita seleciona apenas aquele navegador. Se a abertura falhar em todos, use o HTML privado original indicado em RETOMADA_MANHA_1213.md e navegue na aba autenticada. Não compartilhe o arquivo privado.

## Diagnóstico

Os números [79, 47] eram a lista de linhas Python impressa pelo tratamento antigo. A linha 79 chamava main e a 47 aguardava chromium.launch com 12000 ms. O TimeoutError ocorreu enquanto o Playwright aguardava o navegador ficar pronto, antes da abertura do HTML privado e do acesso ao laboratório. A falha relatada não comprova erro de senha, sessão ou banco.

No ensaio anterior à mudança o Chromium com janela levou 7,72 s e sem janela 0,99 s. A variação é relevante para o antigo prazo de 12 s. Não reproduzi o estouro original nessa amostra. Os dados disponíveis não identificam o motivo exato da demora na sessão do proprietário. A correção amplia a margem e remove a dependência de um único navegador.

## Implementação

- ABRIR_CONTRATOS.cmd encaminha opções ao Python, desativa logs de depuração do Playwright apenas no processo e exibe a etapa em andamento sem esperar a saída do programa.
- event-preview/integracao03/abrir04.py aplica 60000 ms por lançamento. Usa os canais chrome e msedge do Playwright, em perfis temporários separados. Se a preparação da janela falhar, encerra somente o navegador que o próprio atalho iniciou para aquela tentativa. Não percorre outros navegadores após começar a autenticação. A espera de navegação local foi ampliada para 20 s, separada do limite de lançamento.
- O destino do atalho privado é conferido no navegador. O fluxo verifica Visão geral, os três cards de Recebimentos e o botão de geração em Contratos na mesma aba. A opção de verificação também recarrega Contratos e confirma o conteúdo. Os diagnósticos registram navegador, duração, etapa e classe do erro, sem mensagens brutas do driver, credenciais ou fragmentos de autenticação.
- Novo teste event-preview/integracao03/test_abrir04.py. Cópias dos dois arquivos originais conferidas por SHA-256 em C:\Users\Alecrim\Backups\Flashwifi\Correcao04_20261213_101347. Para reversão, comparar eventuais edições posteriores antes de restaurar apenas os dois fontes. Nenhuma restauração de dados é necessária.

## Resultados

| Teste | Inicialização | Resultado |
|---|---:|---|
| Chromium sem janela, modo automático | 0,52 s | Duas telas e recarga aprovadas |
| Chrome instalado 158.0.8127.109 com janela | 9,03 s | Duas telas e recarga aprovadas |
| Edge instalado 159.0.4402.55 com janela | 9,39 s | Duas telas e recarga aprovadas |
| Chromium com janela | 1,79 s | Duas telas e recarga aprovadas |
| Falha simulada do Chromium | Chrome em 7,65 s | Troca automática, autenticação e recarga aprovadas |
| Falhas simuladas de Chromium e Chrome | Edge em 8,58 s | Troca automática, autenticação e recarga aprovadas |

Nas duas últimas linhas a falha foi introduzida somente em memória antes do lançamento dos navegadores anteriores. O navegador alternativo instalado abriu de fato em modo sem janela. Três testes unitários adicionais passaram, cobrindo ordem, limite em todas as tentativas, esgotamento, ocultação de conteúdo de exceção, encerramento seletivo e escolha explícita. A validação com janela ocorreu no desktop da automação. A exibição no monitor do proprietário depende da execução do atalho pelo próprio Windows interativo.

Evidências em [antes](event-preview/correcao04-1013/antes.txt), [padrão](event-preview/correcao04-1013/padrao.txt), [Chromium](event-preview/correcao04-1013/chromium.txt), [Chrome](event-preview/correcao04-1013/chrome.txt), [Edge](event-preview/correcao04-1013/edge.txt), [troca automática](event-preview/correcao04-1013/automatico.txt) e [testes](event-preview/correcao04-1013/testes.txt).

Para repetir em PowerShell na raiz, use os comandos abaixo. O modo de verificação fecha a janela de teste ao finalizar.

```powershell
.\ABRIR_CONTRATOS.cmd --verificar
.\ABRIR_CONTRATOS.cmd --chromium --verificar-janela
.\ABRIR_CONTRATOS.cmd --chrome --verificar-janela
.\ABRIR_CONTRATOS.cmd --edge --verificar-janela
python -B event-preview/integracao03/test_abrir04.py
```

