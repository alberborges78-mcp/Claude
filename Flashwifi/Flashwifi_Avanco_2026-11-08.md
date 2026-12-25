# FlashWi-fi — Registro de avanço

**Data:** 08/11/2026  
**Projeto:** Implantação de Wi-Fi com portal cativo e pagamento via PIX  
**Domínio planejado:** `sevenservicos-ap.com.br`

## 1. Objetivo

Implantar uma rede Wi-Fi comercial com portal cativo, pré-acesso limitado ao portal e checkout, pagamento via PIX Mercado Pago e liberação automática do tempo comprado somente após confirmação real do pagamento por webhook/API.

Planos previstos:
- 1 hora — R$ 5,00
- 2 horas — R$ 13,00
- 4 horas — R$ 25,00

Os preços devem permanecer editáveis.

## 2. Equipamentos e arquitetura

- Roteador: MikroTik RB750r2 hEX lite.
- Access point: Grandstream GWN7760E (ainda não integrado/configurado na última verificação).
- RouterOS: 7.21.4 long-term.
- Portal, API de pagamento e webhook devem ficar em servidor externo. A RB750r2 será responsável por roteamento, DHCP, Hotspot e controle de acesso; não hospedar nela o sistema completo.
- Não conectar clientes ao AP antes da conclusão dos testes do portal, Hotspot e pagamento.

## 3. Configuração MikroTik já aplicada e documentada

### Interfaces e redes

- `ether1`: WAN via DHCP.
- `ether2`: rede administrativa `10.88.10.1/24`, DHCP pool `10.88.10.100-10.88.10.199`.
- `bridge-clientes`: bridge com `ether3`, `ether4`, `ether5`.
- Rede de clientes: `10.88.50.1/24`, DHCP pool `10.88.50.20-10.88.50.250`.
- Identity: `FLASH-WIFI`.
- Interface list `FLASH-WAN`: `ether1`.
- Interface list `FLASH-LAN`: `ether2` e `bridge-clientes`.

### WAN e conectividade

- WAN obteve IP `192.168.1.152/24`, gateway `192.168.1.254`.
- Link negociado a 100 Mbps full duplex.
- Testes anteriores: ping para `8.8.8.8` e `google.com` com 0% de perda.
- Internet confirmada no computador administrativo.
- Gateway privado sugere NAT a montante (possível double NAT), sem impedir navegação de saída.

### DNS, NAT e firewall

- DNS: `1.1.1.1` e `8.8.8.8`; `allow-remote-requests=yes`.
- DHCP client em `ether1`, com rota padrão dinâmica.
- NAT masquerade de saída pela lista `FLASH-WAN`.
- Firewall input/forward configurado para conexões estabelecidas/relacionadas, descarte de inválidas, DHCP/DNS/ICMP necessários, administração via `ether2`, bloqueio de entrada WAN e proteção de encaminhamento.
- Regras dinâmicas do Hotspot aparecem no topo das chains; regras existentes foram consideradas coerentes na última revisão. Não limpar nem recriar regras sem inspeção.

### Hotspot

- Perfil: `perfil-flash`.
- `hotspot-address=10.88.50.1`.
- `dns-name=login.flashwifi`.
- `login-by=cookie,http-chap`.
- `use-radius=no`.
- Servidor: `hotspot-flash`, interface `bridge-clientes`, pool `pool-clientes`, perfil `perfil-flash`.
- Servidor estava habilitado e `proxy-status=running`.
- Diretório HTML informado pelo RouterOS: `flash/hotspot`.

### Limitações importantes

- Não aplicar `trial-uptime=2m` sem validar o comportamento: pode conceder dois minutos de internet geral, contrariando a exigência de pré-acesso restrito.
- Não configurar Walled Garden até conhecer os domínios reais do portal e checkout.
- Não confiar em comprovante/print de PIX. A liberação deve depender da confirmação do Mercado Pago via webhook/API.
- `ether2` deve permanecer exclusiva para administração, sem Hotspot ou restrição.
- Um único link WAN DHCP em `ether1`; sem failover ou balanceamento.

## 4. Domínio e preservação de serviços existentes

Domínio: `sevenservicos-ap.com.br`, registrado no Registro.br.

O usuário informou:
- Ainda não existe site publicado no domínio principal.
- Existe o subdomínio `pedidos.sevenservicos-ap.com.br`.
- **Esse subdomínio não pode ser alterado nem interrompido.**

Arquitetura DNS planejada:
- `wifi.sevenservicos-ap.com.br`: portal FlashWi-fi.
- `api-wifi.sevenservicos-ap.com.br`: API, caso seja necessário separar o endpoint.

Regras obrigatórias:
- Não trocar nameservers do domínio.
- Não modificar nem excluir registros DNS existentes.
- Preservar integralmente `pedidos.sevenservicos-ap.com.br`.
- Quando houver IP público estável da hospedagem, adicionar somente os registros específicos do FlashWi-fi.
- Conferir os registros atuais antes de qualquer alteração.

## 5. Hospedagem: decisão e impedimento atual

Foram comparadas:
- Oracle Cloud Always Free.
- Hostinger VPS KVM 1 (oferta discutida de R$ 29,99/mês, sujeita a contratação antecipada e renovação).

Estratégia preferida pelo usuário: tentar Oracle Cloud Always Free primeiro, evitando custo inicial; manter possibilidade de migrar posteriormente para VPS paga.

### Situação observada no cadastro Oracle

A aba do navegador foi lida e apresentou:
- Página: `https://signup.oraclecloud.com/`
- País/Território de faturamento selecionado: Brasil.
- Mensagem exibida: “No momento, as avaliações gratuitas não são fornecidas neste país.”

Conclusão:
- O fluxo de cadastro gratuito observado não está aceitando o Brasil naquele momento.
- Não orientar a selecionar país/endereço estrangeiro fictício nem criar conta duplicada.
- Não fazer upgrade ou contratação paga sem autorização explícita do usuário.
- A aba posterior indicava `https://cloud.oracle.com/?region=sa-saopaulo-1`, mas não foi confirmado se existe uma conta ativa ou se o painel está autenticado. Não presumir que a VPS foi criada.
- Próxima ação: verificar com segurança se o painel OCI está acessível e se há conta/tenancy existente, sem alterar recursos. Se não houver elegibilidade gratuita, avaliar alternativas gratuitas compatíveis com o Brasil ou pedir autorização para comparar opções pagas.

## 6. Próximas etapas técnicas

1. Resolver a disponibilidade/elegibilidade de hospedagem gratuita.
2. Definir servidor Linux e arquitetura compatível (ARM64 ou AMD64) conforme a hospedagem.
3. Criar VPS apenas após confirmação de elegibilidade e capacidade.
4. Configurar segurança básica: atualizações, firewall, SSH com chave, usuário sem privilégios administrativos para operação, backups e monitoramento.
5. Implantar portal e API em containers; selecionar banco de dados e estratégia de backup.
6. Configurar HTTPS para `wifi.sevenservicos-ap.com.br` e, se necessário, `api-wifi.sevenservicos-ap.com.br`.
7. Só então adicionar registros DNS específicos no Registro.br, preservando todos os demais.
8. Configurar Walled Garden no MikroTik com os domínios exatos do portal, checkout e recursos indispensáveis.
9. Implementar pré-acesso estritamente limitado ao portal/checkout, sem liberar navegação geral.
10. Integrar Mercado Pago em ambiente de testes; validar assinatura/origem do webhook, valor, status, identificador do pagamento e idempotência.
11. Criar mecanismo seguro para liberar o tempo adquirido no Hotspot.
12. Testar expiração, reconexão, troca de MAC e tentativas de abuso.
13. Configurar Grandstream GWN7760E e só liberar clientes após testes completos.

## 7. Instrução de retomada

Ao continuar, leia este arquivo e preserve as decisões já tomadas. O usuário prefere instruções objetivas, comandos curtos e um passo por vez. Evite verificações repetitivas quando o estado já estiver documentado. Não invente resultados nem anuncie sucesso sem confirmação.

**Ponto exato de retomada:** verificar o estado da sessão/painel Oracle em `cloud.oracle.com/?region=sa-saopaulo-1` e esclarecer se existe uma conta OCI ativa. O cadastro Always Free anterior exibiu bloqueio para Brasil. Não alterar o Registro.br, não mexer em `pedidos.sevenservicos-ap.com.br` e não conectar clientes ao AP.
