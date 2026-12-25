# FlashWi-fi — Registro de evolução
**Atualizado em:** 08/11/2026  
**Ambiente:** Oracle Cloud Infrastructure (OCI), região Brasil Leste (São Paulo)

## 1. Objetivo

Preparar uma VM na Oracle Cloud para hospedar os componentes de portal cativo e integração de pagamentos PIX do projeto FlashWi-fi. O MikroTik continuará responsável por roteamento, DHCP e Hotspot.

## 2. Infraestrutura Oracle Cloud

### Conta e região
- Conta OCI criada e acessível.
- Região ativa: **Brasil Leste (São Paulo)**.
- Compartimento utilizado: `alberborges78 (root)`.
- A conta está em período de avaliação; após o trial, considerar apenas recursos Always Free.
- **Ainda não existe VM criada.**
- Não realizar Upgrade nem criar recursos que indiquem cobrança sem aprovação.

### VCN
- **Nome:** `vcn-flashwifi`
- **CIDR IPv4:** `10.0.0.0/24`
- **DNS Resolver:** `vcn-flashwifi`
- **DNS domain:** `vcnflashwifi.oraclevcn.com`
- **Estado:** criada.

### Internet Gateway
- **Nome:** `igw-flashwifi`
- **Estado:** Available
- **Estado registrado:** criado em 09/11/2026 às 00:50:54 UTC.
- Associado à VCN `vcn-flashwifi`.

### Route Table
- **Nome:** `rt-flashwifi`
- **Estado:** Available
- **Quantidade de regras:** 1
- Regra confirmada:
  - Destination: `0.0.0.0/0`
  - Target Type: `Internet Gateway`
  - Target: `igw-flashwifi`
  - Route Type: `Static`
  - Description: `Saida internet FlashWiFi`

A tabela padrão `Default Route Table for vcn-flashwifi` permanece existente, com zero regras. A sub-rede criada foi associada explicitamente à `rt-flashwifi`.

### Sub-rede pública
- **Nome:** `flashwifisub`
- **OCID:** `ocid1.subnet.oc1.sa-saopaulo-1.aaaaaaaaxgixf4lzaxakczcer75awotkdalrzg7l555ba6xi6k7iqatgsf4q`
- **CIDR IPv4:** `10.0.0.0/25`
- **Tipo:** Regional
- **Acesso:** Public Subnet
- **DNS domain:** `flashwifisub.vcnflashwifi.oraclevcn.com`
- **DHCP Options:** `Default DHCP Options for vcn-flashwifi`
- **Route Table:** `rt-flashwifi`
- **Estado:** criada; detalhes conferidos na página Subnet Information.

## 3. Próximo passo pendente

**Verificar a Security List associada à sub-rede antes de criar a VM.**

Na página da sub-rede:
1. Abrir **Security Lists**.
2. Abrir `Default Security List for vcn-flashwifi`.
3. Conferir e registrar as regras de **Ingress Rules** e **Egress Rules**.

Critérios para a configuração:
- SSH TCP 22: restringir a origem ao IP público administrativo sempre que possível; evitar `0.0.0.0/0` para SSH.
- HTTP TCP 80 e HTTPS TCP 443: permitir conforme a necessidade de acesso público ao portal/API.
- Saída: permitir o tráfego necessário para atualizações do sistema, DNS, HTTPS e comunicação com os serviços externos.
- Não abrir portas adicionais sem necessidade.

Depois da revisão das regras, avançar para a criação da VM somente após conferir forma, imagem, armazenamento, custo estimado e atribuição de IPv4 público.

## 4. Parâmetros planejados para a VM (ainda não criada)

Configuração anteriormente planejada, sujeita à disponibilidade e confirmação de elegibilidade Always Free:
- Nome: `flashwifi-server`
- Shape: `VM.Standard.A1.Flex`
- Recursos pretendidos: 2 OCPU e 12 GB RAM
- Imagem: Ubuntu 24.04 Minimal, arquitetura aarch64
- Boot volume padrão: aproximadamente 46,6 GB
- VNIC: associada à sub-rede pública `flashwifisub`
- IPv4 público: necessário para acesso externo ao portal/API
- Chave SSH: foi gerada no formulário anterior; preservar a chave privada em local seguro. Não compartilhar a chave privada no chat.

**Atenção:** a forma A1 e a capacidade Always Free não estão garantidas até a criação efetiva. Não aceitar cobrança ou fazer upgrade para contornar indisponibilidade.

## 5. Projeto FlashWi-fi — componentes já configurados fora da Oracle

### MikroTik RB750r2
- RouterOS 7.21.4 long-term.
- WAN em `ether1`, DHCP.
- Administração isolada em `ether2`, IP `10.88.10.1/24`.
- Clientes em `bridge-clientes`, com `ether3`, `ether4` e `ether5`, IP `10.88.50.1/24`.
- DHCP separado para administração e clientes.
- DNS configurado com `1.1.1.1` e `8.8.8.8`.
- NAT masquerade pela WAN.
- Firewall básico de input/forward configurado.
- Internet e resolução DNS testadas com sucesso no PC administrativo.
- Hotspot `hotspot-flash` criado em `bridge-clientes`, perfil `perfil-flash`, endereço `10.88.50.1`, DNS name `login.flashwifi`.
- Portal personalizado, usuário de teste e integração PIX ainda não implementados.
- AP Grandstream GWN7760E ainda não integrado.

### Planos comerciais previstos
- 1 hora: R$ 5
- 2 horas: R$ 13
- 4 horas: R$ 25

A liberação do acesso deverá ocorrer somente após confirmação real do pagamento via integração Mercado Pago (webhook/API), nunca com base apenas em comprovante enviado pelo cliente.

## 6. Domínio — restrição importante

Domínio: `sevenservicos-ap.com.br`.

- Preservar integralmente `pedidos.sevenservicos-ap.com.br`.
- Planejamento de subdomínios:
  - `wifi.sevenservicos-ap.com.br` — portal
  - `api-wifi.sevenservicos-ap.com.br` — API, se necessário
- Não trocar nameservers nem alterar registros existentes.
- Só adicionar registros DNS do FlashWi-fi quando houver IP público/hospedagem prontos e após conferir a zona atual.

## 7. Regras de continuidade

- Não afirmar que a VM existe: ela ainda não foi criada.
- Não criar recursos pagos, fazer Upgrade ou aceitar custos inesperados.
- Não compartilhar chave privada SSH, senhas, tokens ou credenciais.
- Não alterar o domínio `pedidos`.
- Não conectar clientes ao AP antes de concluir Hotspot, portal e testes.
- Antes de anunciar qualquer etapa como concluída, conferir o estado real no console.

## 8. Retomada — Worker Cloudflare e Mercado Pago (09/11/2026)

### Estado verificado

- Worker: `flashwifi-api`.
- Deployment ativo visto no painel: `da766475` (`Ready`, 100%). Esse deployment foi preservado.
- O código ativo observado no Quick Edit contém `/healthz`, `/device/ping`, `/device/queue` e `/device/ack`; ainda não contém rotas do Mercado Pago.
- Binding de produção: D1 `DB` → `flashwifi-db`.
- O Preview Base também está ligado ao mesmo D1 `flashwifi-db`. Portanto, **não executar no Preview rotas que criem pedidos, confirmem pagamentos ou processem ACKs**, pois elas gravariam no D1 usado pela produção.
- A tentativa de abrir `/healthz` no painel Preview retornou `No matching Zone`; não houve resposta válida da rota.
- A estrutura D1 foi consultada com `SELECT` em `sqlite_master`. Nenhuma escrita ou alteração de schema foi feita.
- Nenhum Access Token ou segredo de webhook foi copiado para o chat ou adicionado ao código.
- Nenhum código foi colado/salvo no Cloudflare e nenhum deploy foi feito.

### Schema D1 observado (sem dados de clientes)

```sql
CREATE TABLE plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL,
  client_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT,
  FOREIGN KEY (plan_id) REFERENCES plans(id)
);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL UNIQUE,
  provider_payment_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  amount_cents INTEGER NOT NULL,
  confirmed_at TEXT,
  FOREIGN KEY (order_id) REFERENCES orders(id)
);

CREATE TABLE device_queue (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  device_id TEXT NOT NULL DEFAULT 'FLASH-WIFI',
  client_id TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  claimed_at TEXT,
  claim_token TEXT,
  acknowledged_at TEXT,
  result TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  FOREIGN KEY (order_id) REFERENCES orders(id),
  CHECK (duration_seconds > 0),
  CHECK (status IN ('pending', 'claimed', 'completed', 'failed'))
);

CREATE TABLE access_grants (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  client_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  FOREIGN KEY (order_id) REFERENCES orders(id)
);

CREATE TABLE webhook_events (
  id TEXT PRIMARY KEY,
  provider_event_id TEXT NOT NULL UNIQUE,
  processed_at TEXT
);
```

### Rascunho local criado

- `worker.js` na pasta do projeto é uma cópia do código observado, com rotas propostas para criar/retomar Pix via Orders API, consultar estado local, validar assinatura HMAC do webhook, consultar a Order no Mercado Pago, enfileirar acesso apenas após `processed/accredited`, e confirmar `access_grants` no ACK bem-sucedido com `INSERT OR IGNORE`.
- `payments.provider_payment_id` foi reaproveitado no rascunho para guardar o ID da Order do Mercado Pago, sem adicionar coluna.
- `Flashwifi_MercadoPago_Orders_Draft.md` documenta as rotas propostas, bindings necessários e limites atuais.
- `node --check worker.js` passou. Isso valida somente a sintaxe JavaScript; o comportamento ainda não foi testado.
- A integração local ainda precisa de revisão antes de ser aplicada ao editor Cloudflare.

### Próximas etapas — não publicar

1. Criar um D1 **separado para teste**, por exemplo `flashwifi-db-preview`, sem dados de produção. Recriar nele somente as tabelas acima e dados de planos de teste.
2. Em **Workers & Pages → flashwifi-api → Settings → Bindings → Previews Base**, apontar o binding `DB` para o banco de teste. Conferir visualmente que o valor não é `flashwifi-db`.
3. Resolver a URL Preview (`No matching Zone`) e confirmar que `/healthz` responde no Preview.
4. Configurar diretamente na seção Preview do Cloudflare, sem enviar valores pelo chat:
   - Secret `MP_ACCESS_TOKEN` de teste do Mercado Pago.
   - Secret `MP_WEBHOOK_SECRET` de teste.
   - Variável `PAYMENT_PORTAL_ORIGIN` com a origem final HTTPS do portal.
5. Revisar o rascunho local com o contrato real do portal; então aplicar apenas no Preview.
6. Testar criação e retomada idempotente do Pix; QR Code/copia e cola; assinatura de webhook válida e inválida; confirmação via consulta à Orders API; pagamento não confirmado; fila concluída e falha; ACK repetido sem duplicar/estender o acesso.
7. Confirmar que nenhuma chamada de teste gravou no D1 de produção. **Não publicar nem alterar DNS, domínio `pedidos`, MikroTik ou AP sem nova etapa explícita.**

### Comando de retomada em outro chat

> Leia `Flashwifi_Evolucao_2026-11-08.md`, `Flashwifi_Checkpoint_MercadoPago_2026-11-09.md`, `worker.js` e `Flashwifi_MercadoPago_Orders_Draft.md`. Continue do estado Cloudflare registrado na seção 8: deployment `da766475` permanece ativo; nenhum código foi aplicado ao Cloudflare; Preview Base ainda aponta para o D1 de produção `flashwifi-db` e retornou `No matching Zone`. Não executar rotas com escrita enquanto Preview não usar um D1 separado. A próxima etapa é criar/ligar o D1 de teste e validar a URL Preview. Não publicar, não alterar o banco de produção, não inserir credenciais no chat, não mudar DNS nem conectar o AP.
