# FlashWiFi | Revisão local de 12 para 13 de dezembro de 2026

Execução iniciada às 23h42 de 12/12, horário de Belém. Os seis blocos locais foram executados. Os checkpoints com horários e falhas estão em [NOITE_STATUS_1213.md](NOITE_STATUS_1213.md). Os três arquivos de parecer previstos estavam ausentes nas consultas. Nenhuma etapa recebeu homologação nesta execução.

## Onde avaliar

- [Recebimentos](http://127.0.0.1:4190/#caixa) na origem anterior. A consulta do arquivo estático ui.mjs retornou HTTP 200 com a nova composição em 4190 e 4191. O fetch de Node recusou 4190 por política de portas. A verificação usou http.client. Se o navegador bloquear essa porta, a [prévia em 4191](http://127.0.0.1:4191/#caixa) tem armazenamento separado. Não transferir cadastros entre origens. Nenhum desses processos foi reiniciado.
- [Portal do convidado](http://127.0.0.1:4310/) e [Contatos e controles](http://127.0.0.1:4311/) responderam HTTP 200 em loopback, PID 47020 na abertura, saída em event-preview/evidencias1213/previa-20261212-235613. Usar só dados de exemplo. Preencher o exemplo, aceitar os termos e solicitar o código. Abrir a mensagem fictícia no próprio portal e confirmar. Atualizar a lista administrativa com Pesquisar. Testar retirada, suspensão e encerramento no controle do festival.
- O festival expira quatro horas após iniciar o processo, por volta das 03h56 de 13/12 nesta execução. O controle permite avançar o relógio. Encerrar é definitivo para a instância. Os dados deste protótipo ficam em memória. Para outra sessão independente, executar `node event-preview/noite/server.mjs` na raiz e usar as duas URLs impressas. Portas ocupadas são puladas. Usar Ctrl+C no próprio terminal para encerrar. Para o processo oculto desta execução, conferir PID, linha de comando e portas com Get-CimInstance Win32_Process e netstat antes de parar exclusivamente o processo de noite/server.mjs. Encerrar perde o cenário volátil.

## Resultado por etapa

**04 · Contratos e recebimentos.** Antes o recebido incluía cancelados sem explicar a diferença. Agora o segundo dos três cards e o PDF discriminam R$ 1.000,00 válidos e R$ 100,00 cancelados. Total recebido de R$ 1.100,00. Dos R$ 6.000,00 contratados, R$ 5.000,00 seguem em aberto. A conferência incluiu extração do texto do PDF. Cálculos e textos jurídicos preservados. Regressão cobriu cortesia, acumulado, vencimento de Belém, devedores, CSV, versões congeladas, recibo de diferença, termo, correção, compatibilidade e reinício em processos descartáveis 4250/4251. Participantes com cabeçalho dinâmico e Auditoria com 321 registros filtrados passaram.

**05 · Portal.** Protótipo independente com o Festival das Águas, configuração fictícia em scenario.mjs, projeção pública explícita, carrossel ilustrado local, termos obrigatórios e marketing desmarcado. Não lê o cadastro do proprietário. Cookie aleatório HttpOnly para retomada no mesmo perfil. Desafio de seis dígitos, 180 s, cinco tentativas e 60 s para reenvio. Pausa impede entrada e preserva quem já está conectado. O código de teste aparece apenas na caixa do próprio dispositivo. O portal não oferece consulta de contatos. Rotas estáticas permitidas por lista, origem conferida nos POSTs e teste de isolamento entre portas.

**06 · Contatos.** Administração separada com 36 exemplos iniciais, histórico de eventos, pesquisa, filtros, páginas de 15 e telefones mascarados. A confirmação alimenta a lista por número normalizado. Histórico com v1, horário e finalidade. Retirada prevalece até novo aceite explícito. CSV com BOM, separador ponto e vírgula, neutralização de fórmulas e números fictícios completos exclusivamente dos autorizados filtrados. Foram conferidos 27 autorizados em várias páginas, 10 após filtro por evento e um único participante adicional após cadastros em dois formatos. Retirada manteve a sessão. Dados permaneceram após o encerramento no mesmo processo. Não há disparos.

**07 · Transporte simulado.** MockZap da fundação com entrega normal, falha, demora virtual de 15 s, resposta incerta e duplicidade. Sete testes passaram. Uma de doze confirmações concorrentes consumiu o código. Entrega isolada não concedeu acesso. Verificados vínculo ao dispositivo e evento, limites, invalidação e vencimento. Os modos de falha são acionados nos testes. Não há integração externa.

**08 · Rede simulada.** Ticket de entrada por 20 s, renovado mediante conferência de equipamento, rede, MAC e IP na observação do simulador. Sete testes passaram com três eventos simultâneos, reconexão, troca de contexto, proteção de acessos pagos e manuais, suspensão, atraso, falha do agente e nuvem, perda de ACK e expiração local. Autorização e conexão observada têm registros distintos. O pedido de revogação enfileirado e a confirmação do roteador também. Banda reservada ao Grandstream.

**09 · Validação local.** 90 testes anteriores contabilizados nas suítes Node e Python, mais fluxos de navegador e verificações auxiliares. Os 14 testes novos de transporte e rede passaram. O fluxo integrado vai do agendamento fictício na fundação até a desconexão, preservando participantes, contatos, sessões e auditoria. Chromium em perfis descartáveis. Portal em 1920, 1366, 768, 390 e 360 px e contatos em 1366 e 360 px sem estouro horizontal nos testes. Inspeção visual de portal móvel, histórico móvel e contatos desktop. A regressão da prévia também gerou capturas em cinco larguras.

### Carga da simulação

| Convidados | Reenvios | Tempo ms | Acessos/s | p50 ms | p95 ms | p99 ms | Vendas fictícias |
|---:|---:|---:|---:|---:|---:|---:|---:|
|50|0|102|490,93|63|98|102|10|
|100|0|242|413,15|131|228|239|20|
|250|0|910|274,69|380|852|900|50|
|500|0|3214|155,55|1163|2957|3162|100|
|500|100|3249|153,92|1207|2970|3201|100|

Zero erros, duplicidades ou receitas Pix nos cinco cenários. As vendas foram intercaladas em mapa fictício separado com contagem e soma verificadas. A base SQLite em memória contém apenas tabelas do laboratório e internas. Tempos medidos da largada comum até a conexão de cada convidado, antes do encerramento. Promessas no mesmo processo, operações síncronas SQLite, relógio virtual para o reenvio e uma rodada registrada por cenário. O custo por acesso cresceu com a carga. Medir varreduras da fila antes de extrapolar. O ensaio não mede concorrência do comércio real, internet, rádio, operadora ou capacidade dos dispositivos.

## Evidências e reprodução

Todas as pastas abaixo ficam em event-preview/evidencias1213/. Cada executor de navegador cria uma pasta nova.

- regressao-20261212-235243-588003 contém suite.txt, recebimentos.csv, devedores.csv, capturas, [relatório](event-preview/evidencias1213/regressao-20261212-235243-588003/relatorio.pdf), [contrato](event-preview/evidencias1213/regressao-20261212-235243-588003/contrato.pdf), aditivo.pdf, recibo.pdf, termo.pdf e demais amostras A4.
- web-20261212-235528-347868 contém logs, [portal móvel](event-preview/evidencias1213/web-20261212-235528-347868/portal-360.png), conectado.png, [contatos desktop](event-preview/evidencias1213/web-20261212-235528-347868/contatos-1366.png), contatos-360.png e historico.png.
- carga-20261212-235511 contém testes.txt e carga.jsonl. As primeiras tentativas ficaram preservadas. A espera fixa do contador falhou e foi substituída pela espera da mudança real. O executor teve falha cp1252 corrigida com UTF-8. O teste de duplicidade usou números aleatórios distintos e foi corrigido para entradas equivalentes. As repetições passaram.

Na raiz do projeto, em ambiente local com os executores já disponíveis, usar

```powershell
python -B event-preview/noite/regression.py --all
python -B event-preview/noite/testweb.py guest_test contacts_test
node --test event-preview/noite/adapter.test.mjs event-preview/noite/network.test.mjs
node event-preview/noite/load.mjs
```

## Arquivos e recuperação

- Backup privado anterior às mudanças em C:\Users\Alecrim\Backups\Flashwifi\Noite1213_20261212_234240 com 37 fontes e SHA256.csv. Cópias intermediárias de noite em apos05 a apos08. A comparação final dos 158 hashes de fontes comerciais, laboratório e evidências anteriores coincidiu com a inicial.
- Modificados em event-preview/ os fontes contracts/list.mjs, contracts/paper.mjs e style.css, o gerado ui.mjs via contracts/build.mjs, o seletor de porta de teste em server.mjs e os testes browser.py, visual.py, contracts/browser04.py e contracts/restart.py. Para recuperação, comparar o manifesto e restaurar seletivamente esses nove arquivos da cópia, preservando edições posteriores e os dados do navegador. Não limpar IndexedDB.
- Criados em event-preview/noite/ os módulos server, scenario, contacts, adapter, network e load em .mjs, guest e admin em HTML/CSS/JS, adapter.test.mjs, network.test.mjs, regression.py, testweb.py, guest_test.py e contacts_test.py. Documentação em NOITE_STATUS_1213.md e NOITE_FINAL_1213.md. Nenhuma instalação, migração persistente, alteração comercial, envio, cobrança, escrita Git ou publicação.

## Continuidade e bancada pendente

01–03 preservadas. 04–06 aguardam homologação. 07 e 08 limitadas a simulação. 09 depende de autorização futura para bancada física. 10 bloqueada. O painel local não tem autenticação administrativa real. Cookies no mesmo host não oferecem isolamento por porta. Manter apenas dados fictícios, origem restrita e acesso local. A caixa de teste, a faixa de números de exemplo e os controles de relógio não devem ir para produção.

Em bancada autorizada, comparar Android e iPhone com dados móveis desligados, abertura do portal cativo, acesso temporário mínimo para WhatsApp independente do trial, retorno após troca de aplicativo e retomada da validação. Verificar atrasos, indisponibilidade Starlink, reconexão e expiração local sem nuvem. Correlacionar registros do MikroTik e Grandstream com conexões observadas, proteção paga/manual, revogação confirmada, cobertura e banda. Registrar resultados antes de qualquer avaliação de produção.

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
