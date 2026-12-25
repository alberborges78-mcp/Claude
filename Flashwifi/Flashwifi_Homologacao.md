# FlashWi-fi | Homologação

O Worker serve o portal da pasta `portal` e processa cobranças Pix pela Orders API. O agente Python roda em uma máquina dedicada ou mantida ligada na rede administrativa e consulta a fila por HTTPS. O roteador autentica o dispositivo pelo MAC cadastrado após o Pix confirmado.

## Cloudflare e Mercado Pago

Em 09/11/2026, o Worker `flashwifi-api-homologacao` foi publicado no painel do Cloudflare, versão `14456ef4`, com `DB` vinculado a `flashwifi-db-preview`. Endereço de teste: https://flashwifi-api-homologacao.alberborges78.workers.dev/. O portal, `/healthz` e `/plans` foram verificados. Nesta publicação pelo painel, os dois arquivos estáticos do portal foram incluídos no módulo do Worker. A configuração Wrangler no projeto continua usando a pasta `portal`. Ainda faltam os Secrets de homologação, o webhook do Mercado Pago e o teste de liberação no aparelho.

1. O D1 de teste `flashwifi-db-preview` foi criado no Cloudflare, inicializado com `schema-preview.sql` e `checkout-windows.sql` e associado pelo ID em `wrangler.preview.toml`. O Worker ativo e o D1 de produção são recursos separados.
2. A migração `payment-reconciliation.sql` foi aplicada no `flashwifi-db-preview`, e a reconciliação foi publicada no Worker de homologação na versão `46240f4a`. O portal recuperou o Pix de teste de R$ 5,00 já creditado, exibiu o comprovante e, após nova consulta, o D1 mostrou pagamento confirmado, acesso pendente e uma única tarefa na fila. Em novos bancos de teste, aplicar a migração uma vez depois do schema inicial. Para publicar pelo Wrangler, usar `npx wrangler deploy --config wrangler.preview.toml`. A migração e a publicação de produção são etapas separadas.
3. No Worker de homologação, configurar os Secrets `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` e `FLASH_DEVICE_TOKEN`. Usar as credenciais de teste da aplicação Mercado Pago e configurar o tópico Orders para `https://ORIGEM-DE-HOMOLOGACAO/webhooks/mercadopago`. Usar o mesmo valor de `FLASH_DEVICE_TOKEN` no agente.
4. Conferir `/healthz` e `/plans`. Executar o fluxo de teste no portal com o comprador de teste indicado pelo Mercado Pago. Conferir QR Code, status, fila, comprovante e retentativas. A notificação no celular do administrador depende da configuração do app Mercado Pago.

## Área administrativa de planos

O endereço do editor é `/admin/`, com usuário `admin` e senha exclusiva por ambiente. O painel fica indisponível até que o secret `FLASH_ADMIN_PASSWORD` esteja configurado. Use uma senha aleatória de pelo menos 24 caracteres ASCII imprimíveis, sem espaços, e mantenha o valor fora do repositório.

Para ativar em homologação, aplique `plan-admin.sql` uma única vez ao D1 `flashwifi-db-preview`, antes de publicar o Worker. O comando a partir da pasta do projeto é `npx wrangler d1 execute flashwifi-db-preview --remote --config wrangler.preview.toml --file plan-admin.sql`. Se o ambiente já recebeu a migração, confira a coluna com `PRAGMA table_info(plans)`.

Cadastre o secret do Worker de homologação e publique o Worker com os arquivos da pasta `portal`. Entre em `/admin/` e confirme que as alterações aparecem em `/plans`. Mudanças de preço e duração valem para novos pedidos. Pedidos já criados mantêm o valor e a duração gravados.

`node --test worker.test.mjs` verifica a proteção da área, a edição e a preservação de pedidos existentes usando SQLite em memória.

## MikroTik RB750r2

1. Exportar a configuração sem segredos e guardar o backup fora desta pasta. Verificar o Hotspot `hotspot-flash` e o perfil `perfil-flash`. Fazer a primeira validação com um cliente de teste em `bridge-clientes`.
2. Configurar o REST do RouterOS por HTTPS somente na rede administrativa, com certificado confiável pelo agente e usuário dedicado com os menores privilégios que permitam ler e gerenciar os usuários do Hotspot. Conferir firewall, endereço de escuta e bloqueio de acesso pela WAN e rede dos clientes.
3. Habilitar o método de login `mac` no perfil do Hotspot e definir uma senha local em `mac-auth-password`, igual à variável `FLASH_HOTSPOT_MAC_PASSWORD` do agente. Manter os métodos existentes necessários e manter o trial desabilitado. O agente cria o usuário pelo MAC com `limit-uptime` e remove o acesso no vencimento enquanto está em execução.
4. Copiar o conteúdo de `hotspot/login.html` para o diretório HTML ativo do perfil depois de substituir `PORTAL_FLASHWIFI` pelo host HTTPS do ambiente. Preservar uma cópia da página anterior. Configurar o Walled Garden com o host do portal e validar num telefone se o Pix via app bancário precisa de dados móveis. Evitar liberar domínios genéricos ou a internet inteira.
5. Configurar no ambiente do agente `FLASH_WORKER_URL`, `FLASH_DEVICE_TOKEN`, `FLASH_ROUTER_URL`, `FLASH_ROUTER_USER`, `FLASH_ROUTER_PASSWORD` e `FLASH_HOTSPOT_MAC_PASSWORD`. Opcionalmente usar `FLASH_ROUTER_CA_FILE` com a CA local. Rodar `python hotspot-agent.py` com reinício automático no host escolhido e relógio sincronizado.
6. Validar DHCP, bloqueio geral antes de pagar, separação da administração, Pix aprovado, autenticação MAC, reconexão, vencimento, queda e retorno do agente. Se o agente parar, o roteador ainda aplica o limite cumulativo de uso. A retirada por relógio depende do agente rodando. A janela de dois minutos é aplicada no servidor à criação da cobrança. O Walled Garden mantém o portal acessível para recuperar Pix e comprovante.

## Grandstream GWN7760E

1. Identificar o IP do AP e a versão de firmware em uma rede de bancada. Alimentar via PoE compatível. Fazer backup caso já tenha configuração.
2. Criar o SSID aberto `FlashWi-fi`, ligar o uplink à rede de clientes (`ether3`, `ether4` ou `ether5`) e usar o MikroTik para DHCP e portal cativo. No Grandstream, usar modo de ponte e desabilitar o portal do AP para esse SSID.
3. Ativar isolamento entre clientes e restringir a interface de gerenciamento a uma rede administrativa ou VLAN de gerenciamento validada. Testar com dois aparelhos que a rede de clientes não alcança o painel do AP nem a rede administrativa.
4. Homologar a compra em Android e iOS, incluindo a volta do aplicativo bancário para o portal e a autenticação automática depois do pagamento. Testar o caso de o aparelho usar MAC aleatório por rede.

## Testes locais

- `node --test worker.test.mjs` com Node 24 ou posterior.
- `python hotspot-agent.test.py`.
- `node --check portal/portal.js`.

O agente, o AP e o ambiente Cloudflare precisam passar pelo teste físico e pelo teste com a aplicação Mercado Pago antes da abertura do SSID aos clientes.
