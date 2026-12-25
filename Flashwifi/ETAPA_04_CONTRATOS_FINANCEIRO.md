# FlashWiFi | Etapa 04 — Contratos, cobrança e comprovação de serviços

12/12/2026 · Ambiente local de demonstração · Revisão do proprietário pendente

## Resumo executivo

[Contratos](http://127.0.0.1:4190/#contratos) e [Financeiro dos eventos](http://127.0.0.1:4190/#caixa) estão disponíveis na instância já existente. A raiz respondeu HTTP 200. Não foi necessário interromper o processo, trocar a porta ou limpar eventos. O servidor lê os arquivos de interface em cada acesso. Atualize uma aba antiga após salvar trabalho em andamento.

Para avaliar, abra Meus eventos, escolha o ícone Gerar contrato e confira o cadastro reaproveitado. O botão Completar com dados fictícios ajuda a testar sem digitar identificadores reais. Revise os valores e use Pré-visualizar PDF ou Gerar versão. Para registrar recebimentos, abra Financeiro dos eventos e selecione a parcela. Os exemplos de teste foram gerados em perfil descartável e não são inseridos no perfil pessoal do proprietário.

O módulo funciona como demonstração local. Os documentos gerados são exemplos, os recebimentos são registros manuais fictícios e a cobrança é um texto editável sem envio. Não houve deploy, acesso a banco real, alteração de Cloudflare, Pix comercial, Starlink, MikroTik ou Grandstream, integração real de mensagens ou assinaturas, compras, instalações ou operações Git de escrita.

## Cronograma oficial de dez etapas

01 - Diagnóstico, backup e inventário.  
02 - Fundação e autenticação.  
03 - Painel administrativo de eventos.  
04 - Contratos, cobrança e comprovação de serviços.  
05 - Portal personalizado dos convidados.  
06 - Gestão de contatos e marketing.  
07 - Integração real com ZAPZAP.  
08 - Integração MikroTik e Grandstream.  
09 - Homologação em bancada.  
10 - Deploy e validação em produção.

Esta ordem substitui as previsões anteriores. O portal dos convidados foi transferido para a Etapa 05. A enumeração das etapas futuras não constitui autorização operacional.

## Preservação e backup

Foram lidos os quatro relatórios anteriores e inspecionados os componentes de event-preview/ e event-lab/. Foi adotada a versão atual homologada, inclusive os ajustes posteriores ao relatório da Etapa 03.

Antes das mudanças, 22 arquivos de código foram copiados e comparados por SHA-256. Backup verificado em `C:\Users\Alecrim\Backups\Flashwifi\Etapa04_20261212_222950`, com pastas event-preview e event-lab. SHA-256 de SHA256.csv igual a `E15FE6009EAEB8BA135DD4160C4183EBBA782307065979D45F1E2329DC63A2A3`. As tentativas anteriores terminadas em 222928 e 222942 são incompletas, devido ao bloqueio de um log pelo servidor e a uma seleção sem arquivos. Foram mantidas. Usar apenas a pasta 222950.

O backup protege os fontes, não o conteúdo em memória, os logs abertos ou os artefatos de evidência. **Ocorrência de preservação** — a primeira regressão do roteiro antigo regravou event-preview/evidencias/relatorio-a4.pdf, exemplo fictício do painel anterior. Os bytes anteriores desse PDF não foram preservados no backup de código. O roteiro passou a gravar em evidencias04/regressao-relatorio-a4.pdf. As capturas da regressão também foram direcionadas à pasta nova. Nenhum arquivo existente foi excluído.

A comparação de 48 hashes de referência antes e depois foi integralmente igual. A amostra inclui 38 arquivos da seleção comercial das etapas anteriores e dez de event-lab/. Abrange worker.js, módulos e SQL da raiz, agente Python, manifesto de produção, portal, webhook-relay/api e webhook-relay/lib. Não certifica versões remotas. O bloco original de ui.mjs entre function metrics e async function refresh foi localizado integralmente após normalização das quebras de linha. Inclui a visão geral, tabelas, cabeçalho de Participantes e CSV de Auditoria.

## Inventário de alterações

| Arquivo em event-preview/ | Mudança |
|---|---|
| index.html | Dois links no submenu Eventos, mantendo o restante. |
| ui.mjs | Ação contextual na linha de evento, rotas, navegação e inclusão do módulo compilado localmente. |
| style.css | Acréscimos delimitados para formulários, indicadores, listagens, prévia e impressão de documentos. |
| browser.py e visual.py | Asserção do título dinâmico correto e isolamento dos arquivos de saída. O teste visual falha diante de excesso horizontal ou erros de console. |
| evidencias/relatorio-a4.pdf | Exemplo anterior regenerado na primeira regressão, conforme ocorrência acima. |

Foram criados este relatório, [CONTINUIDADE.md](event-preview/contracts/CONTINUIDADE.md) e os arquivos abaixo.

| Novos arquivos em event-preview/ | Responsabilidade |
|---|---|
| contracts/core.mjs | Identificadores, dinheiro, cálculos, parcelas, pagamentos, estados, extenso, CSV, SHA-256 e numeração. |
| contracts/template.mjs | Modelo, 31 cláusulas, validações, configurações iniciais e catálogo. |
| contracts/paper.mjs | Composição A4, prévia vetorial SVG e geração local de PDF. |
| contracts/forms.mjs | Armazenamento, campos, máscaras, imagens e cálculos de tela. |
| contracts/list.mjs | Contratos, financeiro, filtros, indicadores e histórico. |
| contracts/controller.mjs | Operações de cadastro, emissão, terminação, cobrança e pagamento. |
| contracts/build.mjs | Gera o módulo dentro do recurso ui.mjs já permitido pelo servidor. |
| contracts/core.test.mjs, contracts/browser04.py e contracts/extra.py | Testes unitários e de navegador em contexto descartável. |
| evidencias04/ | PDFs, PNGs das interfaces e das páginas, folhas de comparação, CSV fictício e regressões. |

## Funcionalidades e modelo de dados

**Configuração e identificação.** Cadastro editável da contratada com dados cadastrais, inscrições, endereço, representante, contatos, logomarcas, dados bancários, chave Pix fictícia, condições e modelo. Nenhuma identificação da Seven foi inferida. Contratante PF ou PJ, máscaras, CEP, telefone, CPF e CNPJ tradicionais com conferência de dígitos. A estrutura mantém documentos como texto e concentra máscara e validador. O formato alfanumérico ainda exige novas regras e testes. A validação matemática não prova identidade nem representação.

**Serviço.** Captura nome, tipo, local, contratante, contato, horários e fuso do evento. Endereço e responsável são sugestões editáveis. Montagem e desmontagem são janelas distintas. A duração decorre do início e fim de internet e admite virada da data. As estimativas, hora extra e notas são editáveis. Catálogo com 19 itens iniciais, inclusão e retirada, unidade, quantidade, marca, modelo, observações, condição de fornecimento, propriedade e preços opcionais. O pacote fechado usa apenas o bruto informado e oculta os preços por item. A modalidade individual soma quantidades inteiras e preços. Deslocamento cobrado como item é verificado contra a linha adicional.

**Financeiro.** Cálculos em centavos com desconto monetário ou em pontos-base, arredondamento ao centavo e distribuição de eventual resto entre as primeiras parcelas. Até 60 parcelas de saldo, com entrada opcional. A projeção mensal respeita o fim de meses curtos e permite ajustar datas. Entrada prevista não equivale a dinheiro recebido. A forma de pagamento pode ser Pix, dinheiro, transferência, cartão, boleto ou outra. Os recebimentos exigem referência distinta por contrato, pagador, identificação, data, descrição e valor positivo limitado ao saldo. O registro não movimenta dinheiro.

O painel filtra vencimentos, evento, contratante, situação e forma prevista ou registrada. Os indicadores refletem as parcelas filtradas. Total a receber inclui o vencido. Cobranças canceladas deixam de compor contratado e a receber, preservando recebimentos anteriores. O filtro de forma seleciona parcelas que correspondem ao critério, não uma conciliação de transações bancárias. Filtros podem ser limpos, a página contém 15 linhas e o CSV inclui todos os resultados filtrados com proteção de prefixos de fórmulas. Mensagens são apenas prévias editáveis.

**Documentação.** Contratos FW-AAAA-NNNN e recibos REC-AAAA-NNNN usam o ano de emissão em Belém no navegador. Há rascunho, visualização, edição, restauração confirmada, duplicação, emissão de versões e aditivos, histórico, impressão, download PDF e campos de assinaturas físicas. A situação documental é independente de pendente, parcialmente pago, quitado, vencido ou cancelado. Assinado é marcação manual sem prova de assinatura. Cancelar o documento não apaga valores ou recebimentos. Existe ação separada para cancelar cobranças. O campo reservado ao futuro provedor permanece vazio.

O termo registra horários efetivos, inventário, intercorrências, interrupções, providências, horas e valores autorizados, métricas agregadas disponíveis, fotografia opcional, observações e divergências. A confirmação começa pendente. Os adicionais registrados não são lançados automaticamente como dívida. O valor deve ser revisado no aditivo. Não há dados individuais dos convidados nem estimativa inventada de consumo. O recibo depende de um pagamento e guarda o saldo daquele instante, valor por extenso e distinção entre parcial e integral. Não substitui documento fiscal.

**Persistência.** IndexedDB flashwifi-eventos-demonstracao-04, armazenamento demo, chave 1. O objeto contém revisão, contadores anuais, contratada, catálogo e contratos. Cada contrato mantém UUID, referência ao evento, número, situação, indicador de cancelamento financeiro, minuta, histórico, versões, termos e pagamentos. Cada versão preserva de forma independente as partes, serviço, itens, condições, parcelas e PDF. Pagamentos vinculam índice da parcela e versão. Termos e recibos preservam dados de origem. A camada compara a revisão em transação antes de gravar. Conflitos entre abas são recusados. A emissão repetida da mesma versão, referências repetidas, emissão repetida de recibo e cobranças acima do saldo são bloqueadas. Duplicar é ação explícita e cria novo rascunho.

O arquivo PDF possui hash SHA-256 calculado sobre os bytes, armazenado junto do documento, e prévia a partir da mesma composição. A impressão do navegador pode produzir outros bytes. O identificador não é assinatura digital nem mecanismo independente contra adulteração da base.

## Testes e resultados

| Bateria | Evidência |
|---|---|
| Testes unitários da Etapa 04 | 5/5. CPF, CNPJ, centavos, pacote, individual, descontos, arredondamento, entrada, datas curtas, parciais, vencimento, quitação, cancelamento, extenso, sequência e CSV. |
| Fluxo do navegador | Aprovado. Configuração, catálogo, PF e PJ, meia-noite, geração, prévia, restauração, recarga, duplicação, versão repetida recusada, aditivo, termo, cobrança, CSV, pagamentos, recibos e cancelamentos. |
| Testes complementares | Aprovados. Dois logotipos, foto e contestação, preenchimento fictício, 17 parcelas em páginas de 15 e 2, filtros e bloqueio de gravação obsoleta. A alteração de nome do evento foi simulada só na resposta lida pelo navegador. Após recarga o PDF permaneceu idêntico. |
| Financeiro de exemplo | R$ 2.500,00 menos 10% resulta em R$ 2.250,00. Entrada de R$ 500,00 recebida em duas partes de R$ 100,00 e R$ 400,00. Duas parcelas de R$ 875,00 completaram a quitação. Referência em duplicidade recusada. |
| Preservação homologada | Título Participantes — Todos os eventos, nome ao selecionar evento e restauração após limpar. CSV de Auditoria com 1.015 registros filtrados mais cabeçalho, inclusive fora da página atual. Teste de navegação, ações e impressão anterior aprovado em instância descartável na porta 4192. |
| Regressão | 44 testes Worker, 19 relay, 2 agente, 14 fundação e 3 modelo do painel passaram. Portal e cálculo Starlink passaram. Sete cargas sem erro ou duplicidade. O aviso ResourceWarning do HTTPError simulado do agente continua presente. |
| PDF | Seis documentos da Etapa 04, total de 15 páginas A4. Hash de download comparado à prévia, offsets, dimensões e quantidade de páginas de impressão conferidos. pypdf em modo estrito abriu os seis e confirmou paginação e 31 cláusulas nos três instrumentos contratuais. Poppler renderizou todas as páginas com avisos de fontes auxiliares Symbol e ArialUnicode ausentes. Os textos em português ficaram legíveis na inspeção. |
| Responsividade | Chromium em 1920 × 1080, 1366 × 768, 768 × 1024, 390 × 844 e 360 × 800. Foram medidos formulários, listas, ficha e financeiro e repetidos os testes visuais das áreas anteriores. Sem excesso horizontal acima de 2 px nos elementos verificados nem erros de console nos roteiros finais. Foram revisadas imagens de desktop e celular. |

Total de 87 testes com contagem, entre 82 regressões e cinco novos. Os roteiros de interação, verificações de PDF, scripts avulsos e cargas são adicionais. Não houve impressão física nem homologação do proprietário nesta etapa.

## Evidências da entrega

Pasta `C:\Users\Alecrim\Claude\Flashwifi\event-preview\evidencias04`.

- [Contrato completo PJ](event-preview/evidencias04/contrato.pdf) · 4 páginas · SHA-256 4177683F02CF8FC4E0ED92EEBDD4A1357FC1E7E243C43416C0A6914BE474BFB8
- [Contrato PF](event-preview/evidencias04/contrato-pf.pdf) e [aditivo](event-preview/evidencias04/aditivo.pdf) · 4 páginas cada.
- [Termo com manifestação pendente](event-preview/evidencias04/termo.pdf) · 1 página · SHA-256 2AA4E22AFF5BE25CF811804D255ECF8B9348DB282335E4A0416057D615D62E0F
- [Recibo parcial](event-preview/evidencias04/recibo.pdf) · 1 página · SHA-256 346DBE356A9C27FB8083DB4A0A6B1C2B8B4A22EC928FBA04B7D682B1F231F6DA
- [Quitação](event-preview/evidencias04/quitacao.pdf), [financeiro CSV](event-preview/evidencias04/financeiro.csv), [comparação de telas](event-preview/evidencias04/painel.png), [minuta](event-preview/evidencias04/minuta-1366.png) e [folhas renderizadas](event-preview/evidencias04/folhas.png).

## Reprodução local

Comandos na raiz C:\Users\Alecrim\Claude\Flashwifi. Use somente a demonstração em loopback. Para iniciar do zero se o servidor estiver indisponível, execute `node event-preview/server.mjs` em terminal dedicado. Observe a URL impressa. Se já houver processo ativo, prefira a instância existente, pois outro processo cria novos IDs. Ctrl+C no terminal dedicado encerra somente a sua execução. Não encerre a instância com dados em memória sem autorização.

~~~powershell
node event-preview/contracts/core.test.mjs
python -B event-preview/contracts/browser04.py http://127.0.0.1:4190
python -B event-preview/contracts/extra.py http://127.0.0.1:4190
node event-preview/model.test.mjs
node event-preview/verify.mjs
python -B event-preview/visual.py http://127.0.0.1:4190
pwsh -NoProfile -File event-lab/check.ps1
~~~

Os três scripts de navegador da prévia usam Playwright e Chromium existentes. Os auxiliares de mídia usam Pillow e FFmpeg já disponíveis. A bateria que altera eventos roda pelo verify.mjs em processo descartável separado. O roteiro de contratos, em contexto de navegador descartável, grava novos exemplos na pasta de evidências. Faça cópia separada dos artefatos caso precise preservar uma rodada específica. Os hashes dos PDFs podem mudar com a data e os exemplos.

## Limitações, revisão e continuidade

1. A numeração e os dados contratuais só têm unicidade dentro do perfil e origem do navegador. Limpeza de dados, navegação privada, troca de porta ou de máquina podem ocultar ou eliminar registros. Reiniciar o servidor de eventos gera novos IDs. As versões locais continuam independentes e podem ficar sem vínculo operacional. A base inteira é lida e gravada em conjunto. Grandes volumes e fotos exigirão outra estratégia.
2. A aplicação é local, sem autenticação de operador, cofre de chaves, criptografia própria do armazenamento, trilha inviolável, backup transacional ou integração bancária. Não inserir dados pessoais ou financeiros reais. Estabelecer autorização, controle de concorrência central, auditoria, recuperação, retenção e acesso por função antes de qualquer uso operacional. Rever metadados, imagens, formatos alfanuméricos e caracteres fora do repertório WinAnsi do PDF.
3. A minuta técnica destaca compartilhamento, clima, obstáculos, energia, distância, equipamentos, operadora e limites de velocidade. Não fixa penalidades definitivas. Solicitar revisão jurídica do enquadramento do serviço, uso da conexão, poderes dos representantes, cancelamento, reembolso, responsabilidades, privacidade, foro, assinaturas, comprovação e obrigações fiscais. Referências gerais para revisão incluem o [Código Civil](https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm), o [Código de Defesa do Consumidor](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm) e a [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm). A demonstração não certifica validade, força executiva, aceite nem poderes de representação.
4. Na Etapa 05, projetar apenas dados públicos do portal personalizado e separar o acesso dos convidados da base administrativa. Preservar os controles comerciais e os ajustes homologados. Não iniciar integrações externas sem autorização da etapa correspondente.
