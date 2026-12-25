# FlashWiFi — Etapa 03 | Painel administrativo de eventos

12/12/2026 · Prévia local para avaliação

## Resumo executivo

[Prévia local](http://127.0.0.1:4190/) em execução na entrega, com resposta HTTP 200. O processo Node informou PID 30800. A revisão automática bloqueou por política do ambiente a solicitação de abertura no navegador padrão. A validação foi feita no Chromium local 156.0.8078.4 via Playwright. A avaliação do usuário permanece pendente.

A prévia usa dados fictícios, objetos em memória e a fundação SQLite descartável da Etapa 02. Recarregar a página preserva o trabalho enquanto o processo existir. Cada novo processo começa com exemplos próprios. O modo comercial não carrega o painel de eventos.

## Início e encerramento

Use a URL acima enquanto estiver disponível. Se o ambiente encerrar o processo ao finalizar a sessão, abra um terminal PowerShell dedicado e execute os comandos abaixo.

~~~powershell
Set-Location 'C:\Users\Alecrim\Claude\Flashwifi'
node event-preview/server.mjs
~~~

A saída indica URL e PID. O servidor usa exclusivamente 127.0.0.1 e tenta as portas de 4190 a 4290 em caso de ocupação. Não interrompe nenhum ocupante. Uma nova execução em paralelo criará outra demonstração independente.

Use Ctrl+C no terminal dedicado para encerrar somente aquela execução. Para o processo iniciado em segundo plano nesta entrega, confira event-preview/servidor.log e, na aba Detalhes do Gerenciador de Tarefas, habilite as colunas PID e Linha de comando. Confira que o PID 30800 ainda pertence a node.exe executando event-preview/server.mjs e corresponde ao ouvinte local da porta 4190. Encerre apenas essa tarefa confirmada. Não encerre o grupo Node nem reutilize o PID após reinício.

## Arquivos criados

Este relatório e os seguintes arquivos em event-preview/ são novos. Nenhum arquivo preexistente foi editado.

| Arquivo | Função |
|---|---|
| index.html, style.css, icons.mjs | Estrutura do painel, identidade visual, menu, ícones SVG, responsividade e impressão. |
| ui.mjs | Rotas internas, indicadores, gráfico, tabelas, filtros, confirmações, histórico e relatório. |
| form.mjs | Cadastro, edição, prévia reduzida do portal e mídias. |
| rules.mjs | Tipos, estados, fusos, validação de mídia e conversões de data. |
| model.mjs | Adaptador da fundação, agenda, exemplos, auditoria administrativa e amostras de simultaneidade. |
| server.mjs | Servidor HTTP local com lista explícita de recursos e comandos. |
| model.test.mjs | Três testes automatizados do modelo. |
| verify.mjs, browser.py | Instância descartável e testes no Chromium. |
| visual.py | Capturas e medições nas cinco resoluções. |
| servidor.log, erro.log | Saída e erros do processo em segundo plano. |
| evidencias/ | Capturas, comparações conjunto.png e telas.png e exemplo de PDF. |

## Arquitetura e reaproveitamento

Referências de leitura incluem DIAGNOSTICO_MODO_EVENTO.md, ETAPA_01_PRESERVACAO_INVENTARIO.md, ETAPA_02_FUNDACAO_MODO_EVENTO.md, event-lab/, dashboard-page.mjs, dashboard.mjs, starlink-ui.mjs e portal/carousel-admin.js. Foram adaptados a marca bicolor, a barra de 230 px, a paleta, os gradientes dos cards, as tabelas e os padrões de formulário. O item Eventos está após Clientes e acessos. Os itens comerciais permanecem como contexto visual inativo. As regras de mídia seguem os valores solicitados nesta etapa, que diferem dos limites comerciais existentes.

O adaptador importa createLab e normalize e habilita o laboratório exclusivamente no processo local. Usa schedule, request, confirm, observação de rede, reservas e confirmações da fila, sweep e event_audit. Estados editoriais, textos, mídias, nomes fictícios, histórico de simultaneidade e ações administrativas ficam na camada de prévia. Nenhum script do painel comercial é executado pelo navegador.

## Funcionalidades e decisões

- A visão geral soma os eventos em andamento, inclusive com entradas suspensas, e permite escolher qual acompanhar quando há vários. Os cards distinguem conexões observadas, verificações e aceites comerciais. O relógio atualiza a cada segundo e a visão geral consulta o servidor a cada cinco segundos, com pausa se a página estiver oculta ou houver foco nos controles internos.
- Há 20 eventos iniciais, sendo um ativo, dois agendados, um cancelado, um rascunho e 15 encerrados. Os horários evoluem com o relógio. O Festival das Águas recebe participantes simulados automaticamente até um limite para evitar crescimento indefinido. Eventos criados pelo usuário começam vazios. Picos, participantes, pendências, falhas e gráfico usam dados simulados. Download e upload aparecem como indisponíveis por falta de medição. A banda permanece a cargo do Grandstream.
- O formulário inclui identificação, contratante, WhatsApp, local, tipo, notas, programação, rede, equipamento, ponto de acesso e portal personalizado. O rascunho exige nome. Agendar valida os campos obrigatórios, telefone, datas e conflito por sobreposição na mesma rede, ignorando diferenças de maiúsculas. Pode haver eventos consecutivos sem intervalo. Início manual ou automático. Mantive o encerramento automático obrigatório para respeitar o limite absoluto da Etapa 02. O administrador pode antecipar o fim. Rede e programação ficam bloqueadas enquanto o evento está em andamento.
- Datas em DD/MM/AAAA, horas em 24 horas e instantes em segundos UTC. America/Belem é padrão. A lista contempla cinco fusos brasileiros e UTC. Os controles nativos de data e hora seguem a localidade do navegador. A agenda aceita a passagem da meia-noite.
- Meus eventos tem busca por nome e contratante, período, situação, limpeza, 15 registros por página e ações com rótulos acessíveis. Permite visualizar, editar, duplicar, iniciar, suspender, retomar, encerrar, cancelar o agendamento e abrir participantes ou relatório. A cópia é um rascunho sem datas nem sessões. Mudanças operacionais exigem confirmação. Suspender bloqueia admissões e mantém as conexões. Encerrar solicita revogações do evento, processa a fila e registra a desconexão simulada somente após conferir o acesso.
- Participantes inclui pesquisa, telefone mascarado, filtros por evento, conexão e consentimento e detalhes de sessões existentes. Auditoria permite busca e filtros de evento e ação. Distingue solicitação, verificação, autorização, conexão observada, desconexão, pedido de revogação, confirmação e falha. Nenhum código, verificador, chave ou ticket de rede é enviado ao navegador.
- O relatório por evento apresenta período, duração, contratante, local, indicadores e gráfico. Em andamento usa a duração programada. O resumo para impressão omite participantes individuais, telefones, sessões e notas internas. Há estilo próprio para A4.

## Mídias

A prévia aceita logomarca JPG, PNG ou WebP até 150 KB. No carrossel aceita três arquivos no máximo, com imagens de 960 × 320 até 150.000 bytes ou MP4 até 500.000 bytes e dez segundos. Verifica tipo declarado, tamanho, decodificação de imagem, dimensões e metadados de duração no navegador. Permite seleção, arrastar e soltar arquivos, prévia de cada mídia, reordenação por botões e remoção individual. A prévia reduzida mostra marca, título, mensagem e primeira mídia.

O servidor limita o corpo, a quantidade, os tipos e os tamanhos e reaplica as regras aos metadados recebidos. Dimensões e duração ainda dependem do navegador. Antes de aceitar conteúdo externo, verificar assinatura e decodificação dos bytes no servidor, duração, codecs e reprodução nos dispositivos reais.

## Resultados e reprodução

Na raiz, usando Node, PowerShell, Python, Playwright, Chromium, Pillow e FFmpeg já disponíveis.

~~~powershell
node event-preview/model.test.mjs
node event-preview/verify.mjs
python -B event-preview/visual.py http://127.0.0.1:4190
pwsh -NoProfile -File event-lab/check.ps1
~~~

O teste de navegador inicia outra instância e a encerra ao sair. Usou 4191, comprovando a alternativa com 4190 ocupada.

| Verificação | Resultado |
|---|---|
| Modelo | 3/3. Virada de data, fuso, datas inválidas, limites de mídia, conflitos, início manual e automático, suspensão, retomada, encerramento, cópia e cancelamento. Duas sessões do evento testado encerradas e conexões do evento paralelo preservadas. |
| Navegador | Saída 0. Cadastro, edição, rascunho, recarga, agendamento atravessando meia-noite, erro de horário, duplicação, confirmação recusada e aceita, início, suspensão, retomada, encerramento e cancelamento. |
| Interação | Páginas de 15 e 5 linhas, busca sem acentos, filtros, limpeza, detalhes de sessão, consulta de falhas, relógio regressivo, Tab, Enter e Escape no menu móvel. |
| Upload | PNG válido, dimensões incorretas, tamanho acima do limite, logomarca e remoção, MP4 de 3 s aceito e de 12 s recusado, soltar arquivo, quarta mídia recusada, reordenação, remoção e leitura após salvar. |
| Impressão | Clique interceptado no teste para evitar impressão física. Chromium gerou PDF de uma página com caixa de aproximadamente 595 × 842 pontos. Conferidos ocultação do menu e ausência dos dados pessoais amostrados. |
| Isolamento HTTP | Recursos fora da lista, inclusive arquivos da raiz, fontes do servidor, SQL e evidências, retornaram 404. Comando sem origem válida recusado. |
| Regressão | Worker 44/44, relay 19/19, agente Python 2/2 e fundação 14/14. Portal e cálculo Starlink passaram. Sete execuções de carga com zero erros e duplicidades. check.ps1 saiu com código 0. Persiste o aviso ResourceWarning do HTTPError fictício do agente. |

Total de 82 testes com contagem, sendo 79 anteriores e três novos. Navegador, inspeção visual, portal, cálculo e carga avaliados separadamente. A resposta 400 ao horário inválido era esperada. Não foram observados erros inesperados de console.

### Validações visuais

O roteiro percorreu visão geral, eventos, participantes, auditoria e cadastro em 1920 × 1080, 1366 × 768, 768 × 1024, 390 × 844 e 360 × 800. Foram inspecionadas capturas da visão geral nas cinco larguras e das demais áreas em 1366. As capturas de página inteira podem ser mais altas que a janela. A primeira passagem encontrou eixo vertical comprimido, números quebrados e excesso de largura do gráfico. Foi fixada a largura dos rótulos e ajustado o SVG flexível. A segunda passagem não indicou excesso horizontal acima da tolerância de dois pixels nos contêineres medidos ou erros de console. Não foi identificada sobreposição nas imagens revisadas.

- [Desktop](event-preview/evidencias/inicio-1920.png), [notebook](event-preview/evidencias/inicio-1366.png), [tablet](event-preview/evidencias/inicio-768.png), [celular 390](event-preview/evidencias/inicio-390.png) e [celular 360](event-preview/evidencias/inicio-360.png).
- [Eventos](event-preview/evidencias/eventos-1366.png), [participantes](event-preview/evidencias/pessoas-1366.png), [auditoria](event-preview/evidencias/auditoria-1366.png) e [cadastro](event-preview/evidencias/new-1366.png).
- [Exemplo de impressão A4](event-preview/evidencias/relatorio-a4.pdf).

## Preservação

Comparação SHA-256 ordenada por caminho antes e depois, com 48/48 hashes iguais. A amostra cobre os 38 arquivos da seleção anterior e os dez de event-lab/. Seleção na raiz por worker.js, *.mjs, *.sql, hotspot-agent.py e wrangler.production.toml, mais arquivos recursivos em portal/, webhook-relay/api/ e webhook-relay/lib/. A evidência se aplica ao diretório local durante a sessão. Não houve deploy, acesso a banco real, configuração de equipamentos, envio de mensagens, alteração de outros projetos, instalação, exclusão de arquivos existentes ou escrita Git.

## Limitações, pendências e recomendações para a Etapa 04

1. Usar somente dados fictícios. A demonstração local não tem autenticação administrativa. A lista de recursos permitidos, vínculo a loopback, conferência de Host e origem e política de conteúdo restringem a exposição. Outros processos locais podem acessar os dados. Não publicar este servidor.
2. O estado de edição reside em memória e a última gravação prevalece. Antes da integração, definir persistência, controle de versões, permissões, segregação de mídia e auditoria, retenção e identificação de operadores. A listagem usa consultas de estado completo e paginação no navegador.
3. As contagens pressupõem uma inscrição fictícia por telefone em cada evento. Não há medição de capacidade física. Não foram testados aparelhos físicos, leitores de tela, Safari, navegadores cativos reais, impressão em papel ou interação comercial em produção.
4. Na Etapa 04, aproveitar o contrato de configuração do portal e validar apresentação móvel, retorno do WhatsApp, janela temporária independente do Pix, expiração e vínculo de rede em simulação. Manter a coleta comercial separada e facultativa. A gestão completa de contatos continua reservada à Etapa 05. Manter o modo desligado em produção.
