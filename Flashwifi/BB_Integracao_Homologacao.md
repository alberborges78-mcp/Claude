# FlashWi-Fi — Banco do Brasil em homologação

## Estado em 10/11/2026

Código adaptado no projeto Flashwifi a partir das rotinas BB do pedido_escolar.
As funções, o banco, as credenciais e os webhooks do pedido escolar permanecem no projeto de origem.
A configuração publicada do FlashWi-Fi ainda não foi trocada para o BB.

## Arquitetura

- Worker e D1 do FlashWi-Fi armazenam os próprios pedidos.
- OAuth e cobrança usam o binding de certificado BB_MTLS do Cloudflare.
- Configuração explícita PAYMENT_PROVIDER=bb e BB_PIX_ENV=sandbox.
- Segredos próprios BB_CLIENT_ID, BB_CLIENT_SECRET, BB_APP_KEY e BB_PIX_KEY.
- Cobranças identificadas por BB:sandbox:FW seguido do UUID sem hífens.
- O txid é persistido antes do contato com o BB. A retomada consulta o mesmo txid.
- Uma cobrança Pix expira 300 segundos depois da criação informada pelo banco.
- Confirmação exige CONCLUIDA, txid, chave, valor original e valores dos recebimentos correspondentes.
- O agendamento existente consulta as cobranças pendentes e usa a mesma fila de liberação do MikroTik.
- Não cadastrar webhook da mesma chave Pix usada pelo pedido escolar. A primeira versão BB do FlashWi-Fi usa conciliação.
- Pedidos antigos do Mercado Pago continuam identificados e seus comprovantes podem ser consultados.
- A troca para BB impede criar uma cobrança Mercado Pago para um pedido antigo sem referência.
- O QR Code é gerado localmente no portal. A biblioteca qr.js inclui licença MIT.

## Arquivos

worker.js e worker.test.mjs contêm a integração e os testes de criação/consulta/fila.
portal/portal.js, portal/index.html e portal/qr.js contêm a apresentação do Pix.
portal.test.cjs verifica o comportamento do portal sem consultar bancos.
wrangler.bb.preview.toml aponta apenas para o Worker e o D1 de homologação.
As tabelas existentes recebem as referências BB sem migração de esquema.

## Configuração pendente

1. Obter acesso BB sandbox próprio para FlashWi-Fi e confirmar a conta que será utilizada depois em produção.
2. Cadastrar no Cloudflare um certificado cliente apropriado, preservando os certificados e aplicações que já atendem o pedido escolar.
3. Preencher o binding BB_MTLS no wrangler.bb.preview.toml com o ID devolvido pelo Cloudflare.
4. Salvar os quatro segredos BB no Worker de homologação, sem gravá-los em arquivos ou mensagens.
5. Criar uma versão de homologação com os assets e conferir antes de ativá-la.
6. Gerar Pix de R$ 1,00 e verificar o prazo real de 5 minutos no BB sandbox.
7. Confirmar o recebimento no banco e verificar uma única liberação do MikroTik.
8. Conferir comprovante, expiração do acesso e retomada do portal no celular.

Até obter credenciais e certificado próprios, o fluxo BB retorna indisponível.

## Verificações executadas

- 24 testes do Worker passaram com banco SQLite e respostas controladas do BB.
- Criação com 300 segundos e retomada sem renovar o vencimento.
- Recuperação quando a resposta de criação se perde.
- Chamadas concorrentes com uma única cobrança.
- Rejeição de txid, chave, valores, status e recebimentos divergentes.
- Confirmação agendada e fila única.
- Rejeição da mistura de referências sandbox e credenciais de produção.
- Bloqueio de recriação após expiração.
- Preservação dos testes anteriores do Mercado Pago.
- Teste do portal passou com QR Code local e duração de acesso em minutos.
- Teste real com a API BB, certificado Cloudflare e celular ainda pendente.

## Comandos de verificação

```powershell
node --test worker.test.mjs
node portal.test.cjs
python hotspot-agent.test.py
```

## Regras para a retomada

A escola não pode parar. Operações no pedido_escolar devem permanecer somente de leitura.
Uma nova credencial ou certificado não deve revogar os já utilizados pela escola.
Confirmar a habilitação BB em produção antes de usar cobranças reais.
O domínio pedidos.sevenservicos-ap.com.br não faz parte da implantação FlashWi-Fi.

## Avanco certificado - 10/11/2026
- Usuario aceitou PJ.
- Aplicacao BB FlashWiFi 304100 criada em teste, separada de Seven Pedidos 295337.
- Credenciais de teste geradas; ainda falta armazenar os segredos no Worker.
- Cadeia publica enviada ao BB, registrada no historico do ambiente TESTE.
- PFX validado pelo Windows, com chave privada e vencimento em 21/09/2027.
- Certificado mTLS Cloudflare flashwifi-bb-2026 enviado com sucesso.
- ID Cloudflare: 47212d18-4773-4c36-851b-0b1dc3df45e9.
- Binding BB_MTLS habilitado no arquivo wrangler.bb.preview.toml.
- Chave privada temporaria removida apos envio; PFX original preservado.
- Nenhum Worker publicado nesta etapa. Seven Pedidos sem alteracoes.
- Download configurado do Windows: Z:\Downloads; TXT de credenciais nao localizado ali.
- Proximo passo: localizar TXT do BB e gravar segredos de homologacao sem imprimir valores.

## Credenciais de teste configuradas
- TXT credenciais-apl304100.txt localizado pelo usuario em certificados.
- BB_APP_KEY, BB_CLIENT_ID e BB_CLIENT_SECRET gravados com sucesso via secret bulk em flashwifi-api-homologacao.
- Valores das credenciais nao foram impressos no processo de importacao.
- Dry-run do Worker com assets, D1 de preview e BB_MTLS concluiu com codigo 0.
- Codigo BB ainda nao publicado; falta BB_PIX_KEY e validacao real da cobranca no sandbox.
- Documentacao publica BB Pix apresentou indisponibilidade durante consulta das instrucoes de teste.

## Publicacao BB sandbox e primeiro teste real
- Usuario informou chave PJ BB; BB_PIX_KEY configurado no Worker de homologacao.
- 24 testes passaram novamente e portal.test.cjs passou no PC.
- Worker BB + assets publicado somente em flashwifi-api-homologacao.
- Versao atual: e3e622a2-c5b5-4f3c-9b6b-4a810c8f50bf.
- healthz, plans e qr.js retornaram HTTP 200.
- OAuth HM com as credenciais locais retornou HTTP 200 e access_token (valor nao impresso).
- Checkout sintetico retornou HTTP 200, mas criacao Pix pelo Worker retornou HTTP 502 com support_code transport_or_response_error.
- Ainda NAO houve geracao bem-sucedida de Pix BB nem homologacao de pagamento BB.
- worker.js ganhou diagnostico seguro de falhas BB (apenas etapa/status HTTP ou categoria generica).
- CLI wrangler tail falhou por DNS ENOTFOUND tail.developers.workers.dev.
- Proxima investigacao: identificar excecao de transporte mTLS do Worker ao BB; nao trocar para producao para contornar.
- Pedidos de prova usam MACs sinteticos 02:BB:00:00:00:01 a 03. Nenhum pagamento confirmado e nenhuma liberacao solicitada por esses testes.
- Seven Pedidos, configuracao do MikroTik e Worker de producao permanecem sem alteracoes nesta etapa.

## Diagnostico confirmado - 10/11/2026
- Excecao original capturada: runtime Workers rejeita redirect:error. Corrigido para manual nas duas chamadas BB; respostas 3xx permanecem rejeitadas.
- Fixture passou a reproduzir essa restricao real do runtime. Regressao falhou antes da correcao.
- Comparacao OAuth no mesmo Worker: mTLS HTTP 500 vazio; HTTPS normal HTTP 200. OAuth passou a usar HTTPS normal; API Pix continua exigindo BB_MTLS.
- 26 testes passaram, incluindo rejeicao de redirecionamentos OAuth/Pix sem confirmar pagamento ou liberar acesso. portal.test.cjs passou.
- Versao atual de homologacao: e8f5b14f-b065-4376-8fe2-15d05bf433f7.
- Criacao Pix agora chega a etapa da API Pix, mas retorna bb_charge_http_500 via mTLS.
- Consulta API Pix pelo PC sem certificado recebeu SSLV3_ALERT_BAD_CERTIFICATE; mTLS nao deve ser removido da API Pix.
- Preparado diagnosticar-bb-local.ps1 e bb-mtls-local-probe.py: abrem PFX com senha local, consultam via mTLS apenas a cobranca de prova existente e removem arquivos privados temporarios.
- Pendente usuario digitar senha na janela FlashWiFi - Diagnostico BB para comparar certificado pelo PC versus Cloudflare.
- DNS do Windows nao resolve tail.developers.workers.dev. Fallback DNS por processo bb-tail-dns.cjs permitiu ler logs, mantendo validacao TLS e hostname original. Nao houve mudanca de DNS global.
- Site Seven Pedidos respondeu HTTP 200; nenhum arquivo ou segredo da escola alterado.

## Resultado da comparacao mTLS pelo PC
- Senha digitada; diagnostico local concluiu com OAuth 200 e consulta mTLS BB 404.
- O mesmo certificado e credenciais foram aceitos pelo BB no PC.
- Binding mTLS Cloudflare continua retornando 500 na API Pix; User-Agent explicito nao resolveu.
- Ultima versao homologacao c240d590-e5ad-443a-8d69-cebde97fbd02.
- Proposta de ponte isolada Vercel registrada em BB_Plano_Ponte_Homologacao.md.
- Proposta depende de aprovacao por mudar arquitetura; nao implementada.

## Ponte aprovada e implementada
- Alber aprovou a ponte exclusiva Vercel em homologacao com "prossiga".
- Codigo salvo em webhook-relay/lib/bb-client.mjs e api/bb-pix.mjs; rota api/mercadopago.ts preservada.
- Node HTTPS usa PFX com senha e validacao TLS ativa; hosts BB fixos; sandbox somente.
- Autenticacao servidor-servidor propria, limite de entrada/saida, timeout, sem redirecionamento.
- Worker atualizado com BB_TRANSPORT=relay opcional e URL fixa do dominio customizado ja existente. Nenhum fallback automatico.
- Corrigida regressao de diagnostico da rota antiga MP (reason indefinido em retorno de erro); novo teste confirma HTTP 502.
- 31 testes Worker, 18 testes ponte e teste do portal passaram no PC.
- Revisao independente executou os mesmos testes e nao encontrou defeitos Critical/Important no codigo. Observacao de preservar MP no pacote foi atendida no diretorio Windows.
- Fonte Worker anterior preservada em worker.before-bb-relay.js.
- .vercel/project.json vincula somente prj_BrePJqPiOVqaMjalQsgmjaIVxT1x e team_Qr3AIzZHBuiLTzDybTlDh5L0.
- Vercel CLI autenticado; segredos serao enviados via stdin, sem valores no codigo ou logs.
- configurar-bb-ponte.ps1 abre janela local de senha e exporta PFX completo em memoria; Python valida compatibilidade Node antes de enviar.
- configurar-bb-ponte.py configura segredos somente no projeto de homologacao, publica ponte, verifica autenticacao/consulta mTLS/rota MP e apenas depois ativa Worker de homologacao.
- Nenhuma ponte Vercel publicada ainda; aguardando senha na janela local.
- A ativacao permanecera bloqueada se a consulta Vercel nao retornar o 404 esperado do BB.
- Configurador tenta gerar/retomar Pix sandbox de 5 minutos e salva resultado, sem simular pagamento nem liberar aparelho.

## Pix BB de producao publicado em 11/11/2026
- Worker flashwifi-api ativo na versao 7ec42539-f241-432f-be08-07bc33981afa.
- Ponte BB no projeto dedicado flashwifi-webhook-prod, com certificado PEM armazenado em segredos da Vercel.
- OAuth fica no Worker. Ponte recebe token temporario e app key por HTTPS e faz mTLS ao BB.
- Consulta protegida de pre-ativacao retornou BB HTTP 404 para cobranca inexistente.
- Emissao autorizada em producao retornou HTTP 200 e QR de R$ 5,00 com prazo de 300 segundos.
- Retomada preservou QR e vencimento. Pagamento ficou pendente, sem acesso ativo.
- 52 testes locais passaram. Rota publica de diagnostico removida da versao publicada.
- Codigo Worker e configuracao de producao sincronizados na raiz, com copia anterior em bb-producao-candidato/backup-fonte-antes-publicacao.
- Codigo da ponte de producao em bb-producao-candidato/relay.
- Seven Pedidos respondeu HTTP 200.

## Portal cativo e agente em producao
- A imagem do iPhone confirmou redirecionamento para homologacao.
- No MikroTik, arquivo flash/hotspot/login.html passou a usar flashwifi-api.alberborges78.workers.dev nos dois links, preservando a macro MAC.
- Copia no roteador: flash/hotspot/login.before-prod-20261111.html.
- Walled garden do hotspot-flash recebeu permissao para o dominio de producao; regra TCP 443 de bancada manteve o escopo anterior de IP.
- Agente validou perfil MAC do MikroTik, recebeu token proprio de producao e respondeu HTTP 200 na fila de producao.
- Iniciar novamente com python -u iniciar-hotspot-producao.py, a partir da pasta Flashwifi. Token local protegido por DPAPI.
- Confirmacao de abertura do QR pelo iPhone e liberacao apos pagamento continuam pendentes.
