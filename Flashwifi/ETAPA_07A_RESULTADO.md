# FlashWiFi — Etapa 07A · Autenticação assíncrona simulada

13/12/2026 · Laboratório local. Concluída a validação simulada. A homologação com o provedor e com equipamentos reais permanece pendente.

## Resultado

A solicitação inicial e o reenvio do portal passam pelo adaptador ZAPZAP somente com a opção `--lab07a`. Cada evento recebe seu próprio transporte fictício. O telefone precisa pertencer à faixa de exemplos. O adaptador aceita exclusivamente a finalidade de autenticação. Não houve consulta externa, leitura de credenciais de serviços, mensagem real, cobrança, mudança de infraestrutura, instalação ou deploy.

Foram lidos o diagnóstico da etapa e os relatórios INTEGRACAO_03_FINAL.md e INTEGRACAO_03_REVISAO_01.md. A prévia anterior continuou em 127.0.0.1 nas portas 4360 e 4361, PID 24080 antes e depois. Nenhum banco anterior foi usado na variante. O modo habitual conserva o transporte anterior. A variante inicia com uma base própria e mantém contratos e recebimentos separados dos registros do proprietário.

## Avaliação local

- Painel em http://127.0.0.1:50662/ via atalho privado `C:\Users\Alecrim\Backups\Flashwifi\Etapa07A_Lab\web-bg1W0P\abrir-01519ce4-ba2d-413b-bf75-1b5c0405e10f.html`. A URL sozinha exige acesso pelo atalho. Não compartilhe o arquivo.
- Portal do evento Laboratório 07A em http://127.0.0.1:50663/e/17ef0d0d-aec1-4743-b4d5-6b51f91c1acf. Evento criado apenas para demonstração, com duas imagens e cerca de 24 h de duração. Após o encerramento, crie outro evento pelo painel.
- Processo Node 40748, restrito a 127.0.0.1. Base privada em `C:\Users\Alecrim\Backups\Flashwifi\Etapa07A_Lab\web-bg1W0P\integracao03.sqlite`. A saída de inicialização fica em `C:\Users\Alecrim\Backups\Flashwifi\Etapa07A_Lab\preview-015211.log`.
- Abra Meus eventos, edite o evento ativo e expanda Laboratório · Entrega simulada. Selecione o cenário. Use Atualizar contadores e, para o cenário retido, Liberar resposta. No portal use o exemplo fictício, aceite os termos e abra a mensagem simulada. Confira Participantes e Auditoria antes e depois da confirmação. A opção comercial é facultativa.
- Para encerrar, verifique antes com `netstat -ano` e `Get-Process -Id 40748` se as duas portas ainda pertencem a este Node. Só nesse caso execute `Stop-Process -Id 40748`. Se o PID mudou, não use o comando antigo.
- Na raiz, `node event-preview/integracao/server.mjs --lab07a` cria outra base descartável e escolhe portas disponíveis. Para reabrir apenas esta base após encerrar a prévia, execute `node event-preview/integracao/server.mjs --lab07a "C:\Users\Alecrim\Backups\Flashwifi\Etapa07A_Lab\web-bg1W0P" 50662 50663`. Use o novo atalho informado na saída. Em primeiro plano encerre com Ctrl+C. Não use a pasta da demonstração anterior.

## Implementação e reversão

Backup prévio em `C:\Users\Alecrim\Backups\Flashwifi\Etapa07A_20261213_014243`. Os 80 arquivos conferem com SHA256.csv na segunda verificação. SHA-256 do manifesto `620327C3F15072632785E5782E4D0706C2EB7444940D0FF4BD6B1B75905C33B6`. Apenas sete fontes preexistentes divergiram da cópia.

- event-lab/lab.mjs permite reservar o desafio na transação síncrona. O transporte assíncrono inicia após a confirmação da reserva.
- event-preview/integracao03/zapzap.mjs substitui a troca temporária da função de envio por uma reserva por operação. Deduplicação em memória com teto padrão de 2.048 entradas por mapa, retenção de dez minutos após conclusão e limpeza sob demanda. Em saturação, novas reservas do mapa são recusadas. Operações em curso são preservadas.
- event-preview/noite/scenario.mjs e event-preview/integracao/hub.mjs associam tentativa, dispositivo e evento, fecham a caixa após consumo e registram resultados e falhas. O retorno revalida desafio, substituição, prazo, tentativas, termos, dispositivo observado, conflito de acesso e fase do evento. Suspensão e encerramento invalidam envios pendentes. A caixa temporária só responde ao dispositivo do desafio válido. SENT exige ainda confirmação no servidor. Autorização e conexão observada permanecem distintas.
- event-preview/integracao/server.mjs, assets.mjs e guest.js habilitam a variante, adaptam a interface em memória e mostram espera, incerteza e falha. Os componentes compilados homologados permanecem intactos.
- Novos em event-preview/etapa07a/ — simulation.mjs, controls.js, portal.test.mjs e browser.py. Novas evidências em event-preview/evidencias07a/ e na pasta de regressão de caixa indicada abaixo. Este relatório foi criado na raiz.
- Reversão operacional por encerramento exclusivo do laboratório. Para reverter os sete fontes, compare primeiro alterações posteriores e restaure somente os arquivos listados a partir dos caminhos relativos do manifesto. Preserve os bancos, atalhos, demais fontes e evidências. Nenhuma migração é necessária.

## Testes e evidências

| Grupo | Resultado |
|---|---|
| Regressão anterior | 132 aprovados, sem retirar testes |
| Integração assíncrona adicional | 14 de 14 aprovados |
| Chromium em instâncias descartáveis | Fluxo completo aprovado com reinício |
| Recebimentos em instância descartável | Rascunho, cortesia, adiantamento, agendamento, pagamento parcial, cancelamento, devedores, CSV e PDF aprovados |

Em event-preview/evidencias07a/regressao-20261213-014729, modelos.txt registra 41 testes de integração, rede, transporte, mídia e documentos. eventos.txt registra 12 de eventos e contratos. base.txt registra as suítes isoladas de event-lab/check.ps1, com 44 do Worker, 19 do relay e 14 do laboratório, além das verificações do portal, cálculo e carga. Os dois testes Python do agente passaram na mesma execução. As falhas de transporte provocadas nas simulações comerciais são cenários de teste. Saída final zero.

caixa.txt e event-preview/evidencias03/r1-caixa-8gmm2hrz registram a repetição de `python -B event-preview/integracao03/draft_r1.py`. O rascunho e a cortesia somaram R$ 0,00 contratados, R$ 700,00 recebidos e R$ 0,00 a receber, inclusive após reinício. Agendado, o saldo foi R$ 800,00. Com novo pagamento caiu para R$ 600,00. Após cancelamento ficaram R$ 900,00 recebidos e saldo zero.

Em event-preview/evidencias07a, unidade.txt corresponde a `node --test event-preview/etapa07a/portal.test.mjs`. Inclui recusa por indisponibilidade, duplicidade, saturação, troca de contexto, prazo, termos alterados, tentativa alterada, correção e substituição de desafio.

Execute `python -B event-preview/etapa07a/browser.py` na raiz para repetir o navegador. web-014927.txt registra a primeira passagem completa. Na ampliação, web-015101.txt mostrou uma asserção ambígua por haver duas seções recolhíveis. O teste passou a localizar o resultado acessível dos contadores. web-015205.txt registra a repetição completa aprovada nas portas temporárias 51505 e 51506, já encerradas.

O navegador verificou mídias distintas no carrossel, rejeição fora da faixa fictícia antes do transporte, retomada após recarga, caixa inacessível a outro dispositivo, consentimento opcional, retirada com exclusão do CSV e conexão preservada. Validou janela de 180 s, cinco erros, bloqueio de reenvio antes de 60 s, reenvio manual, código anterior recusado, troca de telefone e uma única confirmação bem-sucedida entre duas concorrentes. Os prazos de autenticação usaram avanço do relógio local. A espera de 35 s do transporte foi efetiva.

A auditoria exibiu entrega incerta e envio aceito. Participantes exibiu falha e conexão. O cenário incerto não repetiu o envio ao recarregar. A recuperação exigiu reenvio explícito. A suspensão preservou a conexão existente. O encerramento de A preservou B. Reiniciar durante outro envio em B impediu recuperar mensagem ou sessão anterior, preservou retirada de consentimento e manteve A encerrado.

| Evento antes do reinício de teste | Consultas simuladas | Envios simulados | Aceitos | Falhas | Incertos | Invalidados | Transações abertas no transporte |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 14 | 13 | 7 | 2 | 2 | 3 | 0 |
| B antes do último envio retido | 1 | 1 | 1 | 0 | 0 | 0 | 0 |

Uma consulta encontrou a instância fictícia desconectada e impediu o envio. Os contadores medem o simulador. A prévia de avaliação foi aberta separadamente, com contadores zerados.

## Limitações e primeiro teste futuro

A caixa fictícia mantém o código temporariamente em memória. O verificador do desafio é protegido. O dispositivo é representado por um identificador local do navegador e observação simulada. O armazenamento de contatos contém dados fictícios para uso administrativo. Não registrar mensagens, códigos ou números completos nas evidências. Contadores, deduplicação e desafios são voláteis por processo. O laboratório não comprova entrega, suporte do provedor, custo, identidade de um aparelho real, conectividade sem dados móveis ou capacidade dos equipamentos.

Antes de um piloto, confirmar formalmente suporte a autenticação, custos, escopo da instância e tratamento de resultados incertos. Isolar completamente a caixa e os controles fictícios do modo real. Definir gestão de segredos apenas no servidor, retenção mínima, deduplicação durável e procedimento para conciliar respostas incertas. Validar o contrato de resposta do provedor. Prontidão sozinha não comprova entrega. Solicitar autorização específica do proprietário para um destinatário e um único envio, sem repetição automática. Em bancada autorizada, verificar separadamente recepção sem dados móveis e preservação do Pix. Nenhum desses passos reais foi executado.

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
