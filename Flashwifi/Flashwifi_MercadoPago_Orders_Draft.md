# FlashWi-fi — rascunho local Orders API

**Data:** 09/11/2026  
**Estado:** rascunho local; ainda não aplicado ao Worker Cloudflare.

## Arquivos

- `worker.js`: cópia local do código observado no Quick Edit, acrescida de rotas Pix usando a Orders API.
- Nenhuma migração SQL foi criada. A implementação usa as tabelas atuais `plans`, `orders`, `payments`, `device_queue`, `access_grants` e `webhook_events`.

## Contratos de rota propostos

- `POST /payments/orders`: cria ou retoma uma cobrança Pix. Exige `Idempotency-Key` UUID v4, `plan_id`, `client_id` e `payer_email`. O preço e a duração vêm de `plans`, nunca do cliente.
- `GET /payments/status?order_id=...`: retorna os estados locais do pedido, pagamento e acesso.
- `POST /webhooks/mercadopago?type=order&data.id=...`: valida `x-signature`, consulta a Order na API do Mercado Pago e só então confirma o pagamento e insere uma tarefa na fila.
- `GET /device/queue` e `POST /device/ack`: preservam a autenticação existente. ACK concluído cria `access_grants` com `INSERT OR IGNORE`, impedindo que repetição estenda o acesso.

## Bindings esperados

- `MP_ACCESS_TOKEN`: Access Token de teste como Secret do Worker.
- `MP_WEBHOOK_SECRET`: assinatura secreta de Webhooks como Secret do Worker.
- `PAYMENT_PORTAL_ORIGIN`: origem HTTPS exata do portal, como variável do Worker.
- `FLASH_DEVICE_TOKEN`: binding já usado pelos endpoints do dispositivo.
- `DB`: binding D1 já observado.

O `payments.provider_payment_id` guarda o **ID da order do Mercado Pago** para permitir retomar a resposta Pix sem adicionar coluna. O nome da coluna é legado; o código local usa o campo apenas no servidor.

## Limites desta etapa

- Não publique nem cole o código em produção.
- A tela Preview do Cloudflare retornou `No matching Zone` ao tentar `/healthz`; assim, o endpoint não pôde ser validado nela.
- Em Settings > Bindings > Previews Base, `DB` aponta para o mesmo `flashwifi-db` da produção. Não executei rotas que gravam dados nesse Preview.
- `node --check worker.js` passou; isso valida apenas a sintaxe JavaScript, não o comportamento do Worker.
- Não executei rotas de criação/webhook/ACK e não fiz gravações no D1. A consulta da estrutura usou apenas `SELECT` em `sqlite_master`.
- Ainda falta confirmar a origem final do portal e validar estes contratos com o portal cliente antes de usar a rota de cobrança.

## Fontes técnicas

- Pix com Orders API: <https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/websites/pix>
- Notificações e assinatura HMAC: <https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/notifications>
- Estados de Order: <https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-management/status/order-status>
