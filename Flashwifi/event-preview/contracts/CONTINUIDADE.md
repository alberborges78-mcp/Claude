# FlashWiFi | Continuidade após a Etapa 04

A Etapa 03 foi homologada pelo proprietário, inclusive o título dinâmico de Participantes e o CSV da Auditoria. A Etapa 04 passa a se chamar Contratos e Recebimentos. A Revisão 01 é uma demonstração local sujeita à avaliação. Consulte ETAPA_04_REVISAO_01.md para as regras vigentes. Leia ETAPA_04_CONTRATOS_FINANCEIRO.md antes de alterar o módulo.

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

## Revisão 01 — fonte dos valores e recuperação

O evento é a fonte atual. Valores em centavos ficam em eventValues por UUID. eventChanges guarda diferenças e histórico na mesma chave 1 dos contratos. A chave eventCatalog preserva o catálogo com os UUIDs originais. A primeira abertura no perfil e origem da demonstração registra os eventos e pode inicializar um servidor novo. Após reinício use primeiro o mesmo perfil e porta. Evite abrir outra sessão ou consultar /state antes da restauração. Um catálogo já em uso nunca é sobrescrito durante a inicialização. Contratos órfãos permanecem sinalizados e não devem ser associados pelo nome.

O menu de recebimentos usa #caixa. Não reintroduzir parcelas ou precificação por item. O código complexo de core.mjs serve à compatibilidade e regressão dos registros anteriores. Os campos de evento estão em form.mjs e o vínculo de valores, janela, recibos e histórico em contracts/payments.mjs. Alterações no módulo gerado exigem recompilar. O relatório e as evidências anteriores devem ser preservados.

## Pontos de manutenção

- O servidor existente lê index.html, ui.mjs e style.css a cada acesso. Os fontes em contracts/ não são expostos. Edite core.mjs, template.mjs, paper.mjs, forms.mjs, payments.mjs, list.mjs e controller.mjs e execute `node event-preview/contracts/build.mjs` e `node --check event-preview/ui.mjs`. O gerador preserva o trecho principal de ui.mjs antes do marcador “Módulo gerado por contracts/build.mjs” e recria o restante em escopo isolado. Não edite manualmente o trecho gerado. Mantenha o marcador.
- core.mjs trata centavos, documentos numéricos, vencimentos, pagamentos, sequências, CSV e hash. template.mjs concentra campos e texto padrão. paper.mjs calcula uma lista de operações por folha para SVG e PDF. forms.mjs trata armazenamento, máscaras, imagens e formulários. list.mjs implementa filtros, ações e totais. controller.mjs controla navegação e transições.
- Apenas o navegador mantém o armazenamento IndexedDB flashwifi-eventos-demonstracao-04, objeto demo, chave 1. A revisão protege contra gravação obsoleta. O escopo é perfil, protocolo, host e porta. Nunca usar dados reais, senhas ou chaves operacionais. Não apagar dados de demonstração durante testes.
- Eventos permanecem no servidor em memória. O documento guarda o ID do evento, dados capturados, parcelas, operações de página, bytes e hash. Ao reiniciar, eventos novos têm outros IDs. Não reconciliar automaticamente pelo nome. Conferir pagamentos e versões antes de qualquer futura migração.
- Validar sempre composição do título em Participantes, exportação integral dos resultados filtrados da Auditoria, menu, Visão geral e Meus eventos. Não importar contratos no Worker, no portal ou no cálculo Starlink.
- Na Etapa 05 partir de event-preview/form.mjs e event-lab/lab.mjs. Projetar somente os campos públicos do portal. Não expor dados do contratante, condições comerciais, recibos, chaves, observações internas ou histórico individual. Manter opt-in separado e controle de expiração.

## Reprodução local

Comandos na raiz C:\Users\Alecrim\Claude\Flashwifi. Use somente a demonstração em loopback. Para iniciar do zero se o servidor estiver indisponível, execute `node event-preview/server.mjs` em terminal dedicado. Observe a URL impressa. Se já houver processo ativo, prefira a instância existente, pois outro processo cria novos IDs. Ctrl+C no terminal dedicado encerra somente a sua execução. Não encerre a instância com dados em memória sem autorização.

~~~powershell
node event-preview/contracts/core.test.mjs
node event-preview/contracts/revisao.test.mjs
python -B event-preview/contracts/restart.py
python -B event-preview/contracts/legacy.py C:\Users\Alecrim\Backups\Flashwifi\Rev01_20261212_224943
python -B event-preview/contracts/browser04.py http://127.0.0.1:4190
python -B event-preview/contracts/extra.py http://127.0.0.1:4190
node event-preview/model.test.mjs
node event-preview/verify.mjs
python -B event-preview/visual.py http://127.0.0.1:4190
pwsh -NoProfile -File event-lab/check.ps1
~~~

Os três scripts de navegador da prévia usam Playwright e Chromium existentes. Os auxiliares de mídia usam Pillow e FFmpeg já disponíveis. A bateria que altera eventos roda pelo verify.mjs em processo descartável separado. O roteiro de contratos, em contexto de navegador descartável, grava novos exemplos na pasta de evidências. Faça cópia separada dos artefatos caso precise preservar uma rodada específica. Os hashes dos PDFs podem mudar com a data e os exemplos.
