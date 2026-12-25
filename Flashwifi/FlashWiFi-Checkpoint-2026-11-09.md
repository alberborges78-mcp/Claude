# FlashWi-fi | Checkpoint de 09/11/2026

**Estado:** homologação em andamento. O Pix de teste já foi recuperado pela Orders API, com comprovante e uma tarefa na fila. A liberação e o vencimento no celular ainda precisam de teste físico.

## O que foi implementado e validado

| Frente | Resultado |
|---|---|
| Portal e API | Worker `flashwifi-api-homologacao` publicado com portal, planos, QR Code Pix, copia e cola e comprovante. `/healthz` e `/plans` responderam. O binding `DB` aponta para `flashwifi-db-preview`. |
| Mercado Pago | Aplicação **FlashWi-fi**, **Checkout Transparente → API de Orders**. O Access Token de teste atualizado resolveu o HTTP 403 da criação da cobrança. O webhook foi configurado em **Teste**, no evento **Order (Mercado Pago)**. |
| Reconciliação | A migração `payment-reconciliation.sql` foi aplicada no D1 de homologação e a versão de código `46240f4a` foi publicada. Enquanto o cliente acompanha um pedido pendente, o Worker consulta a Orders API no máximo uma vez a cada 30 segundos por pedido. Os 9 testes locais passaram. |
| Comprovante e fila | A Orders API confirmou um Pix de teste de **R$ 5,00** como `processed/accredited`. O portal recuperou o pagamento sem depender do webhook e mostrou o comprovante. No D1, o pedido ficou em `paid_access_pending`, com exatamente uma tarefa `pending`. Esse pedido usou um **MAC simulado**. |
| Agente e MikroTik | O computador autenticou no Worker em `/device/ping` como `FLASH-WIFI`. A conta `flashwifi-agent` leu o perfil do Hotspot pela API REST em HTTPS e recebeu HTTP 200. O processo do agente ainda precisa ser iniciado e validado no computador administrativo. |
| Rede e Hotspot | A administração está na `ether2` e a rede de clientes na `bridge-clientes`. Foram aplicadas regras IPv4 e IPv6 de bloqueio de clientes para a administração. A API REST por HTTP retornou 403 e os serviços das portas 8728 e 8729 foram desativados. O `hotspot-flash` usa o `perfil-flash`, com MAC, Cookie e HTTP CHAP ativos e Trial desligado. |
| Grandstream | O **GWN7660E** está ligado na `ether3` e recebeu **`10.88.50.250`** por DHCP. O portal cativo abriu no celular e o painel do Grandstream foi acessado usando o usuário temporário `flashwifi-bancada`, preparado com limite de 15 minutos de uso. A rede `FlashWi-fi-Bancada` foi criada no painel, mas o celular ainda não a encontrou. |

## Ponto exato para retomar

1. **Fazer o SSID aparecer.** No Grandstream, abrir **SSIDs → FlashWi-fi-Bancada → Device Membership**. Verificar se o GWN7660E está associado, se o SSID está habilitado e visível e se as mudanças foram salvas e aplicadas. O Wi-Fi de fábrica continua sendo o caminho de administração usado na bancada.
2. **Conectar um celular à rede de bancada.** Manter o celular na tela inicial do portal cativo, sem login manual, e identificar no MikroTik o MAC usado pelo aparelho nessa rede. O pedido já na fila tem MAC simulado e não serve como prova de liberação física.
3. **Preparar o portal no Hotspot.** Conferir o diretório HTML ativo e guardar uma cópia da página atual antes de instalar `hotspot/login.html`. Apontar o portal para a origem HTTPS de homologação e configurar o Walled Garden só com os hosts necessários. Testar que o celular consegue carregar o portal antes de pagar e que a navegação geral permanece bloqueada.
4. **Ligar o agente em bancada.** No computador da rede administrativa, configurar o endereço do Worker, o token do dispositivo, a conta REST, o certificado público e a senha MAC do perfil. Rodar `hotspot-agent.py` e validar a criação do usuário, a confirmação da tarefa, a conexão e o encerramento no vencimento. Separar o pedido simulado do pedido físico para que o teste seja inequívoco.
5. **Gerar um pedido de homologação para o MAC real.** Usar as credenciais de teste do Mercado Pago e validar o fluxo de Pix aprovado → comprovante → tarefa única → acesso no celular → expiração. Incluir reconexão, isolamento da administração e reinício do agente no teste de bancada.
6. **Fechar as pendências antes da produção.** Verificar a entrega e a validação da assinatura do webhook. Simulações antigas chegaram ao Worker e receberam HTTP 401. Após atualizar a assinatura, as novas tentativas ainda não puderam ser confirmadas nos logs. A reconciliação já confirmou um pagamento sem webhook em homologação. Depois do teste físico, retirar o acesso temporário, definir o SSID final e validar o isolamento do gerenciamento do Grandstream.

## Referências para retomar

- Pasta do projeto no Windows: `C:\Users\Alecrim\Claude\Flashwifi`
- [Portal FlashWi-fi de homologação](https://flashwifi-api-homologacao.alberborges78.workers.dev/)
- [WebFig do MikroTik](http://10.88.10.1/webfig/)
- Arquivos principais: `Flashwifi_Homologacao.md`, `worker.js`, `portal/portal.js`, `hotspot/login.html`, `hotspot-agent.py`, `payment-reconciliation.sql` e `flashwifi-local-ca.crt`.
- O token do agente foi configurado no Cloudflare e validado no PowerShell. Se a janela for fechada, será preciso recuperar o valor guardado pelo operador ou gerar e cadastrar um novo antes de iniciar o agente.
- Os valores dos tokens e das senhas ficam fora deste checkpoint. A abertura do Wi-Fi ao público e a publicação em produção dependem da homologação física e da aprovação do Alber.
