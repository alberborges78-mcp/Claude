# Proposta: ponte BB exclusiva do FlashWiFi em homologacao

Estado: proposta para aprovacao do Alber. Ainda nao implementada ou publicada.

## Evidencias
- Certificado A1 valido, senha aceita, chave privada presente.
- PC: OAuth HTTP 200; consulta BB com mTLS HTTP 404 para txid de prova inexistente.
- Cloudflare: OAuth por HTTPS HTTP 200; API Pix via binding mTLS HTTP 500.
- redirect:error incompatível com o runtime ja foi corrigido para manual.
- Identificacao User-Agent explicita nao resolveu o HTTP 500.
- Ainda nao ha Pix BB gerado ou pagamento BB homologado.

## Mudanca proposta
Usar o projeto Vercel flashwifi-webhook-hml, separado da escola, como ponte servidor-servidor com a API Pix do BB.
Portal, planos, pedidos, prazos, confirmacao de pagamento e fila MikroTik continuam no Worker/D1 atuais.
A ponte usa Node HTTPS com certificado PFX e senha, como cliente mTLS.
Nao usa funcoes, segredos, banco, webhook ou dominio do pedido escolar.

## Contrato e protecoes
- Endpoint novo exclusivo para FlashWiFi; autenticacao por segredo aleatorio proprio.
- Aceita somente consulta e criacao de cobranca sandbox, com txid FW e UUID validos.
- Destinos BB fixos e permitidos; nenhuma URL arbitraria ou redirecionamento.
- Validacao TLS do servidor sempre ativa; limite de corpo e timeout.
- Valor decimal validado; expiracao fixa de 300 segundos.
- Credenciais BB, PFX e senha guardados nos segredos do projeto Vercel.
- Logs sem tokens, senha, chave privada ou conteudo de pagamento.
- Worker continua verificando chave, txid, valor e recebimentos antes de liberar internet.
- Transporte explicitamente configurado; nenhuma troca silenciosa para producao.
- Banco e esquema existentes preservados; mesmo txid em toda retomada.
- Rota Mercado Pago existente preservada.

## Validacao e ativacao
Implementar e testar contrato/autenticacao/mTLS/idempotencia/erros.
Publicar somente no projeto Vercel de homologacao e conectar o Worker de homologacao.
Gerar Pix de teste, verificar vencimento de 5 minutos e confirmar que a escola responde normalmente.
O aceite desta proposta nao ativa cobrancas reais nem autoriza alterar Seven Pedidos.
