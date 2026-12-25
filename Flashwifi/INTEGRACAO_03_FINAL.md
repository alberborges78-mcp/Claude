# FlashWiFi | Integração 03 · 13/12/2026

## Resultado

A divergência foi reproduzida em uma cópia de teste e corrigida na **nova instância compartilhada**. A mesma cortesia, os valores e os documentos ficaram disponíveis em contextos Chromium independentes. O servidor rejeitou gravações obsoletas e preservou o último estado confirmado em falhas simuladas. Os 118 testes de referência e os 13 testes adicionais passaram. Também passaram os fluxos de navegador descritos abaixo. [Checkpoints](INTEGRACAO_03_STATUS.md).

O ZAPZAP permanece desligado. O adaptador foi exercitado exclusivamente com transporte falso. Não houve acesso a produção, D1, equipamento, serviço externo, pagamento ou envio real. Esta entrega está disponível para avaliação do proprietário.

## Acesso à demonstração

- [Atalho administrativo privado](file:///C:/Users/Alecrim/Backups/Flashwifi/Integracao03_Demo/abrir-4b1c3107-39bd-4733-8dd4-9bfc36db0d98.html) em `C:/Users/Alecrim/Backups/Flashwifi/Integracao03_Demo/abrir-4b1c3107-39bd-4733-8dd4-9bfc36db0d98.html`. Abrir pelo Explorador de Arquivos e clicar em **Abrir painel de eventos**. Usar o mesmo arquivo em cada perfil de teste. Não compartilhar o conteúdo do atalho. O segredo aleatório de sessão não é publicado neste relatório.
- Painel em http://127.0.0.1:4360/ com autorização pelo atalho. [Portal do evento Orla Simulada 03](http://127.0.0.1:4361/e/36d4d0af-fea5-4956-9ad0-bbe6289c4afc) em 4361. Exemplo novo, explicitamente marcado como cortesia no formulário e ativo até 14/12/2026 às 01h04 de Belém. [Painel](event-preview/evidencias03/previa-20261213-010921/painel.png), [segundo perfil após recarga](event-preview/evidencias03/previa-20261213-010921/perfil-b.png) e [convidado](event-preview/evidencias03/previa-20261213-010921/convidado.png).
- Instância local PID 17880 verificada em loopback. As prévias em 4190, 4310/4311 e 4350/4351 permaneceram nos processos 30800, 47020 e 30936. O perfil e a base do proprietário não foram consultados nem migrados. Não foi possível verificar edições não salvas nas abas particulares. Por isso nenhum processo anterior foi reiniciado. O inventário CIM foi negado pelo ambiente e a verificação usou netstat.

## Causa e comprovação

O cadastro de eventos já ficava no servidor. Em contracts/forms.mjs, readStore e saveState liam e escreviam a chave 1 do armazenamento demo no IndexedDB flashwifi-eventos-demonstracao-04. A revisão também era local. O controlador carregava o estado de cada perfil, e a falta de um valor naquele navegador levava a A definir. A igualdade de origem permite que os perfis consultem o mesmo servidor, mas não compartilha o IndexedDB.

| Experimento | Perfil A | Perfil B após recarregar | Perfil C vazio após reinício |
|---|---|---|---|
| Versão anterior, porta descartável 63699 | Cortesia | A definir | Fora deste ensaio |
| Compartilhada, porta descartável 61116 | Cortesia | Cortesia | Cortesia |
| Evento sem preço | A definir | A definir | A definir |
| Evento pago em parte | R$ 1.500,00, recebido R$ 500,00 | Recebido atualizado para R$ 700,00 e R$ 800,00 | R$ 800,00 recebidos, saldo R$ 700,00 |

Evidências anteriores em [perfil A](event-preview/evidencias03/antes-s8dcim5o/A.png), [perfil B](event-preview/evidencias03/antes-s8dcim5o/B.png) e [registro](event-preview/evidencias03/antes-s8dcim5o/resultado.txt). Evidências finais em [perfil A](event-preview/evidencias03/depois-s7b8qzo_/A.png), [perfil B](event-preview/evidencias03/depois-s7b8qzo_/B.png), [conflito](event-preview/evidencias03/depois-s7b8qzo_/conflito.png) e [fluxo completo](event-preview/evidencias03/depois-s7b8qzo_/resultado.txt). A primeira tentativa de reprodução encontrou dois links de eventos. O seletor do teste foi delimitado ao menu. As etapas seguintes usaram perfis novos.

Não foi feita nenhuma dedução sobre o conteúdo dos perfis de Encontro das Águas e Teste FlashWiFi 13-12. A causa foi comprovada com eventos fictícios independentes. Nome, recebimento zero e saldo zero não definem cortesia. Uma cópia tem UUID próprio e começa sem preço.

## Alterações e persistência

- Modificados event-preview/contracts/build.mjs e template.mjs. O gerador usa a configuração inicial comum e troca somente a camada de armazenamento da variante --shared. O painel anterior event-preview/ui.mjs foi preservado. O artefato novo event-preview/integracao03/ui.mjs foi regenerado duas vezes com hash idêntico.
- Modificados event-preview/integracao/assets.mjs, hub.mjs, server.mjs e flow.py. A opção compartilhada seleciona os recursos, o diretório e as portas novas. Os parâmetros anteriores continuam disponíveis. Os testes usam diretórios privados web-* em Integracao03_Testes e portas livres escolhidas pelo sistema. A cópia em memória do catálogo é validada antes de publicar as alterações. Cadastro, auditoria e valores da edição são confirmados na mesma transação SQLite. A instância anterior continua com os padrões 4350 e 4351.
- Novos em event-preview/integracao03/ os fontes client.mjs, ledger.mjs, diagnostico.js, zapzap.mjs e os testes profiles.py, ledger.test.mjs, zapzap.test.mjs. Evidências novas em event-preview/evidencias03/ e nas pastas datadas dos executores anteriores.
- A base privada em `C:/Users/Alecrim/Backups/Flashwifi/Integracao03_Demo/integracao03.sqlite` é exclusiva desta demonstração. A tabela shared_books armazena um documento JSON com revisão global e vínculos por UUID. Inclui configuração, catálogo, valores em centavos, cortesia explícita, alterações, contratos, planos antigos, pagamentos, termos, recibos e versões. PDFs são codificados em base64 e reconstruídos como bytes. A revisão é verificada dentro da transação e no UPDATE. Sem a linha válida, o servidor recusa a leitura em vez de preencher o estado com valores iniciais.
- A rota administrativa POST /action verifica origem, tipo e autorização, inclusive para books e commitBooks. O servidor valida vínculos, valores inteiros, diferenças, históricos, revisões, registros anteriores e SHA-256 dos PDFs. O diagnóstico não transmite o arquivo selecionado. O convidado recebe uma projeção pública e não tem rota para documentos. As atualizações periódicas do painel consultam a revisão para evitar retransmitir todos os PDFs sem mudança. Formulários em edição conservam o conteúdo. Uma gravação concorrente gera aviso para preservar a edição e recarregar.
- O ensaio abriu R$ 750,00 em A e salvou R$ 800,00 em B. A revisão antiga foi recusada e os R$ 750,00 continuaram no formulário. A atualização de R$ 500,00 para R$ 700,00 emitiu um recibo de R$ 200,00. Foram verificadas a ausência de duplicação, a [auditoria](event-preview/evidencias03/depois-s7b8qzo_/auditoria.csv), a atualização automática dos três cards e a separação de cancelados. O teste de falha antes do COMMIT cobriu tanto atualização rápida quanto edição simultânea de cadastro e valores.

## Documentos e testes

Foram comparados os bytes baixados antes e depois do reinício no perfil C. Os pares estão na pasta [depois-s7b8qzo_](event-preview/evidencias03/depois-s7b8qzo_/).

| Documento | SHA-256 comum às vias |
|---|---|
| [Contrato](event-preview/evidencias03/depois-s7b8qzo_/contrato.pdf) | 692f1bda8d48498c3246a44952e1dd1473ae5fd4cca2e0cd40dd00601bc045dd |
| [Recibo](event-preview/evidencias03/depois-s7b8qzo_/recibo.pdf) | 48f1d74c0a23fe4852a015b88f16a99733c54b97a5b495254cc280c67ba00741 |
| [Aditivo](event-preview/evidencias03/depois-s7b8qzo_/aditivo.pdf) | cf7fa148d7c854d76c156eff769444a82dfb5fc7563c3b55bc029e18d2a5db74 |
| [Termo](event-preview/evidencias03/depois-s7b8qzo_/termo.pdf) | fe1da3e91eb31ab0547d2ac9067c51a6b7e307dad511a66946be18b15f8c1765 |

O hash comprova igualdade dos arquivos comparados. Não equivale a assinatura digital.

- [90 testes de base e verificações auxiliares](event-preview/evidencias1213/regressao-20261213-010418-430218/suite.txt), [28 testes de simulação e integração](event-preview/evidencias03/regressao-20261213-010412/modelos.txt) e [fluxos anteriores](event-preview/evidencias03/regressao-20261213-010412/web.txt). Incluem o cabeçalho de Participantes, CSV de Auditoria com 321 registros filtrados, mídia, formulários, pagamento, contratos e recuperação das versões anteriores.
- [13 testes novos](event-preview/evidencias03/testes-20261213-010805/testes.txt) incluem quatro de persistência e nove de transporte. Verificados base ausente ou corrompida, SQLite somente leitura, alteração obsoleta, centavos, rejeição de adulteração, cancelados e preservação de parcelas e pagamentos fictícios anteriores.
- [Fluxo integrado final](event-preview/evidencias03/fluxo-nwijwr2y/fluxo.txt) passou com dois eventos, imagens e vídeo, troca de logomarca, suspensão, encerramento isolado, consentimento e retirada, reinício, console e cinco dimensões. Participantes atualizou em 1.930 ms nessa execução. [Eventos desktop](event-preview/evidencias03/fluxo-nwijwr2y/eventos-1366.png), [portal móvel](event-preview/evidencias03/fluxo-nwijwr2y/portal-360.png) e [contatos](event-preview/evidencias03/fluxo-nwijwr2y/contatos-390.png). O teste entre perfis também verificou a lista explícita de campos recebidos pelo convidado, rejeição da rota financeira no portal e recusa de consulta administrativa anônima.

## Recuperação de perfil e conciliação

1. Para consultar dados antigos, usar o mesmo computador, navegador, perfil, protocolo, endereço 127.0.0.1 e porta usados originalmente. Para a Integração 02, abrir o atalho privado daquela execução em 4350 no perfil original. Não limpar dados de site, criar uma base vazia nem substituir o perfil. Uma janela privada encerrada pode não conservar o IndexedDB. Procurar cópia anterior do perfil se ele não estiver mais disponível.
2. No painel compartilhado, **Conferir dados locais** consulta o IndexedDB da própria origem em transação somente leitura, se existir. Uma origem não pode ler o armazenamento de outra. A [prévia de conflito](event-preview/evidencias03/depois-s7b8qzo_/diagnostico.png) foi testada com dados sintéticos. A revisão local e o livro compartilhado permaneceram iguais antes e depois.
3. Para comparar outra origem, a rotina opcional `event-preview/integracao03/diagnostico.js` pode ser revisada e executada como trecho local nas ferramentas de desenvolvimento da página administrativa original em loopback, somente pelo operador autorizado. Ela lê a chave 1 e o catálogo em modo readonly e baixa conferencia-flashwifi.json com UUIDs, resumo monetário, contagens e impressões digitais de históricos e contratos. Não contém o PDF ou o conteúdo integral do cadastro. Tratar o resumo como privado. Não compartilhar o atalho, as chaves da aba ou os dados do perfil.
4. Abrir **Conferir dados locais** em 4360 e selecionar esse arquivo. O processamento é local à aba e somente mostra coincidência, conflito ou ausência de vínculo. A leitura cruzada foi ensaiada entre perfis descartáveis. Não existe importação automática nem mescla por nome. Se houver divergência, preservar os originais e submeter ao responsável antes de qualquer migração. A ausência de um perfil antigo não permite concluir qual era o valor.

## Preparação ZAPZAP

A referência autorizada foi consultada somente em leitura, limitada ao protocolo de pedido_escolar. O adaptador usa número brasileiro normalizado, finalidade exclusiva authentication, faixa de laboratório e injeção de transporte sem cliente HTTP real. A consulta simulada GET /instances/{instância} verifica identidade e CONNECTED. A operação simulada POST /{instância}/send/text usa number, text e digitando falso. Foram cobertas as variantes de confirmação messageId/status e messageid/fromMe/wasSentByApi/status.

A interface síncrona existente não aceita diretamente uma Promise. A ponte experimental reserva o desafio com bloqueio de confirmação, identifica o despacho pendente e aguarda a resposta fora da transação. Somente SENT com desafio vigente e dispositivo correspondente permite a tentativa de verificação. FAILED representa indisponibilidade anterior ao envio ou rejeição definitiva. Timeout após início, HTTP 408/5xx e confirmação ambígua ficam em REVIEW sem repetição automática. Foram testados concorrência, deduplicação, resposta tardia, intervalo, expiração, limites e uso único. Não há registro de código ou telefone completo pelo adaptador. Marketing não usa esse canal.

A ponte não substitui a caixa fictícia da prévia. Antes de um piloto real, exigir autorização específica, identidade da instância, gestão de segredos, fila durável com idempotência e reconciliação de REVIEW, prazos e limites do provedor, proteção dos dados, política de retenção, avaliação de custos e teste de retorno ao portal sem dados móveis. Não houve conexão externa.

## Backup, reprodução e rollback

Backup privado em `C:/Users/Alecrim/Backups/Flashwifi/Integracao03_20261213_005703`. Os 71 arquivos do manifesto SHA256.csv foram verificados na criação e ao final. Hash do manifesto CE1CB05D23507BC494F201A7271AAE9EB0B21BAB0375BC073D9A45FD1107E583. Apenas os seis fontes anteriores indicados mudaram. A referência dos 158 hashes comerciais, fundação e evidências antigas também permaneceu igual.

Para iniciar uma execução futura quando as portas estiverem livres, usar na raiz

```powershell
node event-preview/contracts/build.mjs --shared
node event-preview/integracao/server.mjs --shared 4360 4361
```

Usar o novo atalho impresso pelo processo. Não iniciar uma segunda execução contra a mesma base. Para ensaios, --shared --test cria uma pasta privada e usa portas efêmeras. A forma --shared --test DIRETORIO PORTA_ADMIN PORTA_PORTAL aceita uma pasta web-* do espaço Integracao03_Testes para reabertura. Sem --shared os padrões anteriores permanecem.

Para encerrar uma execução em terminal, usar Ctrl+C no próprio terminal. Para a instância oculta, confirmar antes o processo e as duas portas com netstat -ano -p TCP, verificar que não há edições pendentes e encerrar somente a instância identificada desta rodada pelo Gerenciador de Tarefas. Não confiar apenas no PID depois de um reinício. Para reverter, voltar às prévias anteriores que continuam ativas, comparar o manifesto e recuperar seletivamente os seis fontes alterados se não houver edições posteriores. Conservar a base 03 e o IndexedDB separadamente. Não restaurar sobre dados de outro perfil.

Para repetir as verificações locais em instâncias descartáveis

```powershell
python -B event-preview/integracao03/profiles.py --before
python -B event-preview/integracao03/profiles.py
node --test event-preview/integracao03/ledger.test.mjs event-preview/integracao03/zapzap.test.mjs
node --test event-preview/noite/adapter.test.mjs event-preview/noite/network.test.mjs event-preview/integracao/http.test.mjs event-preview/integracao/hub.test.mjs event-preview/integracao/review.test.mjs event-preview/integracao/media.test.mjs
python -B event-preview/noite/regression.py --all
python -B event-preview/noite/testweb.py guest_test contacts_test
python -B event-preview/integracao/flow.py event-preview/evidencias02/midia-TBKHTz --shared
```

## Limitações e continuidade

A revisão global pode rejeitar edições simultâneas de eventos distintos. A operação deve ser revista e repetida sobre a versão atual. O documento compartilhado é gravado inteiro, com limite de requisição de 64 MB. O SQLite de demonstração não é um cofre criptografado. A configuração prevê uma instância por base, perfil autorizado e navegador moderno. A validação foi feita em Chromium, sem bancada física ou testes de comunicação real. A prévia antiga mantém o comportamento anterior. Os dados legados não foram migrados.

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

Etapas 01–03 preservadas. 04–06 disponíveis para avaliação local. 07 preparada com transporte falso, 08 simulada, 09 com bancada física pendente. 10 não iniciada.
