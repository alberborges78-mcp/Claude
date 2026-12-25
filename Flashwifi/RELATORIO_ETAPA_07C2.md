# FlashWiFi — Etapa 07C.2 · Piloto de autenticação por WhatsApp

13/12/2026 · Implementação local e testes isolados concluídos. **Envio real desativado.** A entrega manual anterior informada pelo proprietário não valida esta API nem este login.

## Situação para o proprietário

Portal em http://127.0.0.1:53736/ · Node PID 43220. Confirmado via netstat e Chromium. O botão Solicitar código permanece desativado. Foram observadas apenas a página, a criação de sessão e a consulta de estado. Nenhum clique de solicitação foi executado no piloto. Nenhuma chamada ao provedor, reserva real, mensagem, cobrança ou autorização de internet real foi realizada.

O processo não recebeu ZAPZAP_INSTANCE_ID, ZAPZAP_API_KEY, ZAPZAP_API_SECRET nem FLASHWIFI_07C2_ENABLED. A verificação usou presença por nome. Não houve busca em arquivos de segredos nem exposição de valores. ONE_SHOT não foi ativado. A ausência de configuração é o impedimento concreto previsto nos itens 2 e 6 do plano. Não forneça segredos no chat, no repositório ou na linha de comando.

## Contrato consultado

A [documentação oficial](https://zapzapapi.com/docs) especifica a base https://api.zapzapapi.com/api/v1 e os cabeçalhos x-api-key e x-api-secret. A [referência de instância em inglês](https://zapzapapi.com/en/docs/reference/management-get-instance) mostra GET /instances/{id} com id, name e status. A página equivalente em português ficou indisponível na consulta. Exige-se coincidência do identificador provisionado, nome VENDAS-PRINCIPAL e estado CONNECTED. A instância real não foi consultada.

O [envio de texto](https://zapzapapi.com/docs/referencia/send-text) usa POST /{instanceId}/send/text, number com DDI, text e digitando falso. Aceitação exige resposta 2xx, messageId preenchido e status sent. Qualquer divergência após início do POST requer revisão. A caixa de confirmação registra o recebimento declarado pelo operador na verificação. Só um código correto libera a sessão simulada. Não há comprovação independente de leitura ou entrega.

## Fontes e preservação

Cópia dos cinco fontes inspecionados em `C:\Users\Alecrim\Backups\Flashwifi\Pre07C2_20261213_021252`, com manifest.txt e SHA-256 reconferidos. Apenas event-preview/integracao03/pilot07.mjs mudou entre esses cinco. Foi extraída a reserva exclusiva para teste independente, com sincronização do arquivo e conferência de cancelamento. O hash do destinatário foi mantido. integracao03/zapzap.mjs, integracao/server.mjs, noite/scenario.mjs e etapa07a/simulation.mjs conservaram seus hashes. Portas 4360 e 4361 continuaram no PID 24080 e 50662 e 50663 no PID 40748.

Novos arquivos em event-preview/etapa07c2/

- server.mjs abre uma porta livre somente em 127.0.0.1. Valida Host, Origin, contexto de mesma origem, JSON, sessão e CSRF. Usa política de conteúdo com nonce, sem cache, sem recursos externos, sem servir arquivos do projeto ou rotas de laboratório. HTML e comportamento do navegador são públicos ao operador. O código do servidor permanece privado.
- portal.html apresenta aviso, telefone, solicitação com ativação do usuário e confirmação explícita, verificação e estados de bloqueio. Tokens efêmeros ficam no sessionStorage da aba. Não há cookie compartilhado entre portas. Não existe reenvio. O clique é uma proteção de interface e pressupõe computador e navegador locais confiáveis. Não autentica a identidade física do operador contra outros programas locais.
- flow.mjs mantém um evento de 24 horas por execução, um identificador de participante, sessão e desafio. Prazo monotônico de até 180 segundos, seis dígitos gerados por randomInt, HMAC em memória com chave efêmera, comparação em tempo constante, cinco tentativas e consumo síncrono sem espera intermediária. Nenhum código é devolvido pela API local. Encerramento e reinício invalidam a sessão.
- pilot.test.mjs e interface.py cobrem lógica, transporte falso, HTTP, persistência da reserva e navegador. Este relatório e event-preview/evidencias07c2/ registram a entrega. Testes de reserva usam pastas novas em Backups/Flashwifi/Testes07C2, sem tocar na reserva do piloto.

## Garantia de tentativa única

O processo dedicado usa uma pasta fixa no perfil do usuário local, fora da obra, em `C:\Users\Alecrim\Backups\Flashwifi\Piloto07C2`. O marcador flashwifi-07c2-1173.used é criado de modo exclusivo antes do POST. Falha na criação ou sincronização impede o envio. Não remover, renomear, mover ou substituir a reserva, mesmo em caso de erro. O caminho independe da porta, da sessão, de banco e da execução. A proteção depende da integridade do perfil local e do sistema de arquivos.

O GET só ocorre após ação explícita com telefone normalizado e aprovado pelo hash. O POST repete o filtro. O transporte HTTPS dedicado não segue redirecionamentos, não reutiliza conexão e não faz nova tentativa nem fallback. Limites de 10 s e 35 s respectivamente. Falha na consulta impede o POST. Resultado incerto do POST bloqueia nova tentativa e exige revisão. Reiniciar perde a validação em memória e conserva a reserva. Não há banco comercial envolvido.

## Evidências e reprodução

Em event-preview/evidencias07c2/

- regressao-20261213-021325/ contém modelos.txt (55), eventos.txt (12), base.txt (44 Worker, 19 relay, 14 laboratório e saída do agente cujo executor Python confirmou dois testes). Total anterior de 146 aprovados. Scripts do portal, cálculo e carga saíram com zero. portal.txt registra o Chromium da 07A com simulação, carrossel, consentimento, erros, timeout, isolamento e reinício aprovados.
- testes1.txt e testes-final.txt registram 13 de 13 aprovados em cada execução. Resultado consolidado de 159 testes, sem somar repetições. O sucesso usa destinatário sintético e provedor falso. O adaptador original foi testado com identificador sintético, instância errada e rejeição de número diferente. O caminho positivo do hash real ficou reservado ao operador. Testaram-se ausência de configuração, isolamento do simulador, duas confirmações concorrentes, código incorreto, expirado e reutilizado, limites, fim de evento, falhas, tempo esgotado nas duas fases, resposta incerta e ausência de dados sensíveis nas respostas de negócio. Três processos disputaram uma reserva fictícia, apenas um venceu e um quarto foi recusado após reinício.
- Na revisão, o prazo passou a usar relógio monotônico, o campo de código é limpo ao sair da verificação e a solicitação exige ativação do usuário. Foram reforçados os testes de Host incorreto e de cinco erros com seis dígitos. As suítes afetadas foram repetidas.
- interface-final.txt e ui-1797139045968258200/ registram a interface simulada em 1920×1080, 1366×768, 768×1024, 390×844 e 360×800, com capturas em 1366 e 360. Teclado, recarga, estados, largura e console passaram. O navegador interceptou estados fictícios sem clicar em Solicitar código. piloto-bloqueado.png mostra o estado efetivo da prévia entregue.

Para repetir na raiz, use `node --test event-preview/etapa07c2/pilot.test.mjs` e `python -B event-preview/etapa07c2/interface.py`. A regressão anterior executou os testes Node de integracao03, integracao, noite, etapa07a, model e contracts, `pwsh -NoProfile -File event-lab/check.ps1` e `python -B event-preview/etapa07a/browser.py`. Nenhuma dependência instalada ou mudança em produção, D1, equipamentos, Pedido Escolar, pagamentos ou rede do convidado.

## Homologação e encerramento

1. Para encerrar a prévia entregue, confira `netstat -ano | Select-String ':53736 '` e `Get-Process -Id 43220`. Somente se continuar sendo o Node deste piloto na mesma porta use `Stop-Process -Id 43220`. Não interrompa outras instâncias.
2. Após provisionamento seguro pelo responsável e revisão da disponibilidade da instância, inicie em processo dedicado com as três variáveis ZAPZAP e FLASHWIFI_07C2_ENABLED igual a ONE_SHOT somente nesse processo. Na raiz use `node event-preview/etapa07c2/server.mjs`. Abra a URL local impressa. Em primeiro plano encerre com Ctrl+C. Não altere a configuração global. Se bloqueado, interrompa e revise sem contornar a reserva.
3. Apenas o operador deve informar o número autorizado final 1173, clicar uma vez em Solicitar código e confirmar. Não feche a aba nem reinicie durante o teste. Verifique separadamente aceitação da API, chegada da mensagem e login. Informe os seis dígitos na mesma aba, marque o recebimento e valide dentro do prazo.
4. Registre apenas os resultados sem número completo, código, mensagem, cabeçalhos ou tokens. Em erro ou dúvida interrompa e revise. Não repita o envio. A validação real da API e do login permanece pendente.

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
