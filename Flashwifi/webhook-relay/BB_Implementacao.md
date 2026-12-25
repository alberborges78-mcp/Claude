# Ponte BB — plano de execução

Objetivo: permitir que o Worker de homologação consulte/crie Pix por uma função Node exclusiva do FlashWiFi na Vercel.
Especificação: BB_Plano_Ponte_Homologacao.md, aprovada por Alber com “prossiga”.

1. Criar `lib/bb-client.mjs` e `api/bb-pix.mjs`: POST autenticado, sandbox explícito, destinos BB fixos, GET/PUT por txid, 300 segundos, HTTPS com PFX para Pix. Testar autenticação, limites, redirecionamentos, timeout e erros sem segredos.
2. Adaptar `worker.js` com transporte `relay` explícito. Preservar modo direto, normalização, expiração, fila e idempotência. Testar as duas opções e falhas de configuração sem fallback.
3. Salvar no projeto Windows; configurar somente o projeto Vercel flashwifi-webhook-hml. A senha do PFX entra numa janela local e segue por stdin ao CLI, sem ser exibida ou gravada no código.
4. Publicar Vercel de homologação, testar acesso não autenticado e consulta autenticada, depois ativar no Worker de homologação. Gerar/retomar um Pix no sandbox e conferir expiração e ausência de liberação indevida.

Restrições: Seven Pedidos, produção FlashWiFi, DNS e MikroTik sem mudanças. Sem esquema novo, sem cobrança real, sem destinos arbitrários ou TLS desabilitado. Sem instalação de dependências no projeto.

Revisão: segredo ausente, corpo excessivo, txid inválido, quantidade incorreta, upstream redirecionando, timeout e resposta não JSON. Todas devem falhar sem confirmar pagamento.

Progresso: implementação em andamento; nenhuma ponte publicada ainda.
