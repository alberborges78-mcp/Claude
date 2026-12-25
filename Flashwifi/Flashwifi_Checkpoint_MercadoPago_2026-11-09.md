# Flashwifi — checkpoint da integração Mercado Pago

**Data:** 09/11/2026  
**Objetivo:** implementar pagamentos Pix via Mercado Pago no Worker Cloudflare, preservando a confirmação do pagamento e evitando liberar acesso indevido ou duplicado.

## Regras funcionais definidas

1. Pagamento não confirmado não cria autorização.
2. Pagamento confirmado muda o pedido para um estado de pagamento confirmado e acesso pendente.
3. Fila concluída confirma a autorização.
4. Falha na fila mantém o pagamento confirmado e deixa o acesso pendente de recuperação/intervenção.
5. ACK repetido não duplica autorização nem tempo de acesso.

## O que foi verificado

- O Worker `flashwifi-api` está no painel Cloudflare Quick Edit.
- Deployment ativo observado: `da766475`.
- Há um rascunho não publicado no editor. O rascunho observado usa a antiga Payments API (`/v1/payments`); não publicar sem revisar/migrar.
- Binding D1 `DB` e tabela existente foram inspecionados anteriormente. Não alterar o schema do banco sem necessidade e sem revisão.
- O workspace do projeto contém registros Markdown, mas não contém o `worker.js` do Worker.
- O rascunho anterior adiciona criação de pagamento Pix, webhook e verificações de fila/ACK. Não houve teste ponta a ponta nem publicação.
- Nenhuma credencial do Mercado Pago foi copiada para o chat ou gravada neste arquivo.
- Nenhum AP foi conectado.

## Direção técnica

Usar a Checkout Transparente **Orders API** para Pix: criar a order com `POST /v1/orders`, idempotência por pedido, devolver QR Code/Pix copia e cola, receber webhook do tópico Order, validar `x-signature` HMAC e consultar a order antes de marcar o pagamento como confirmado. O webhook não deve ser a única fonte de verdade sem validação da order junto ao Mercado Pago.

Documentação oficial consultada:

- Pix via Orders API: <https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/websites/pix>
- Notificações opcionais e validação da assinatura: <https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/optional-notifications>
- Credenciais de teste: <https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/resources/credentials>

## Estado desta sessão

- O usuário autorizou a implementação.
- Não houve alteração no Worker nem publicação nesta etapa.
- O controle do navegador falhou ao tentar retomar a inspeção do Cloudflare porque não conseguiu determinar com segurança a URL ativa. A automação do navegador foi encerrada conforme as instruções do skill.
- A aba do Mercado Pago estava em uma etapa de verificação de login; nenhum código de verificação foi solicitado, lido ou inserido.

## Próximas ações para retomar

1. Disponibilizar o código atual do Worker sem segredos em `worker.js` neste workspace, ou abrir o painel Cloudflare no editor do Worker quando o controle do navegador puder ser retomado.
2. Revisar o código e migrar o draft para Orders API, preservando a lógica de pagamentos confirmados, fila pendente de acesso e idempotência.
3. Configurar no Cloudflare Preview os Secrets de teste do Mercado Pago. Não enviar valores pelo chat.
4. Testar somente em Preview: criação da order, retorno Pix, webhook com assinatura válida/inválida, confirmação de pagamento, fila concluída/falha e ACK repetido.
5. Só publicar após a verificação do fluxo de teste. Não conectar o AP até o portal e a integração completa estarem testados.

## Importante

- Não marcar o pedido como `failed` apenas porque o provisionamento do MikroTik falhou.
- Não liberar acesso com base em comprovante enviado pelo usuário.
- Não expor Access Token no navegador/portal e não registrar segredos em arquivos Markdown.
- Não publicar o rascunho atual sem migrá-lo e revisar o fluxo completo.
