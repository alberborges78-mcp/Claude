# FlashWi-Fi --- Registro de implantação

**Última atualização:** 08/11/2026\
**Projeto:** venda de acesso à internet via PIX, com portal cativo\
**Equipamentos:** MikroTik RB750r2 hEX lite + Grandstream GWN7760E

------------------------------------------------------------------------

## 1. Objetivo

Implantar uma rede Wi-Fi pública/comercial chamada **FlashWi-fi**, com
portal cativo e venda de períodos de acesso pagos por PIX via Mercado
Pago.

O MikroTik controla a rede, DHCP, Hotspot e tempo de acesso. A
confirmação do pagamento deve ocorrer por integração real com
API/webhook do Mercado Pago. Não liberar acesso com base em captura de
tela ou comprovante enviado pelo cliente.

## 2. Requisitos definidos

-   Uma única conexão WAN pela `ether1`, recebida por DHCP, para aceitar
    provedores/modems que entreguem endereço automaticamente.
-   Sem failover e sem balanceamento.
-   `ether2`: rede administrativa exclusiva, sem Hotspot e sem
    restrições de navegação.
-   `ether3`, `ether4` e `ether5`: rede de clientes, destinada ao
    Grandstream principal e a futuros APs/equipamentos.
-   SSID: `FlashWi-fi` (com hífen e acento).
-   Wi-Fi aberto, sem senha, com portal cativo.
-   Antes de pagar, o cliente deve conseguir acessar somente o portal e
    os serviços estritamente necessários para iniciar/concluir o
    pagamento. Não deve receber dois minutos de navegação geral.
-   Após confirmação do PIX, liberar automaticamente o período comprado.
-   Se não houver pagamento em até 2 minutos, bloquear o acesso de
    pré-autenticação, com medidas para reduzir abuso por reconexão/troca
    de MAC.
-   Tabela inicial:
    -   1 hora: R\$ 5,00
    -   2 horas: R\$ 13,00
    -   4 horas: R\$ 25,00
-   Preços devem ser editáveis pelo administrador.
-   Notificação de pagamento no celular do administrador. O Mercado Pago
    pode notificar pelo próprio aplicativo; WhatsApp/SMS pode exigir
    integração/provedor adicional.
-   Não conectar clientes ao AP antes de concluir as regras, portal e
    testes.

## 3. Limitações de arquitetura

A RB750r2 tem recursos muito limitados: arquitetura MIPS, CPU 850 MHz,
64 MB RAM e 16 MB de armazenamento (cerca de 3,9 MB livres na
verificação inicial). Ela é adequada para roteamento, DHCP, Hotspot e
controle de tempo, mas não para hospedar com segurança um sistema
completo de vendas, banco de dados, API e webhook de pagamentos.

A arquitetura prevista é: 1. MikroTik: WAN, redes, DHCP, Hotspot,
firewall e liberação/expiração dos usuários. 2. Portal de vendas:
hospedado em serviço externo ou servidor auxiliar. 3. Integração Mercado
Pago: criação/cobrança PIX e validação de pagamento via webhook/API. 4.
Após confirmação válida, o serviço auxiliar solicita ao MikroTik a
criação/liberação do usuário Hotspot com o tempo comprado.

Não armazenar tokens, senhas ou chaves no histórico Markdown. Não
compartilhar credenciais no chat.

## 4. Equipamentos e estado inicial

### MikroTik

-   Modelo: RB750r2 hEX lite.
-   RouterOS: 7.21.4 long-term.
-   CPU: MIPS 24Kc V7.4, 850 MHz.
-   RAM: 64 MB.
-   Armazenamento: 16 MB.
-   Firmware reportado: current 3.36; upgrade 7.21.4.
-   Identidade configurada: `FLASH-WIFI`.

### Access point

-   Grandstream GWN7760E.
-   Equipamento novo, ainda não configurado durante esta etapa.
-   Não conectar clientes até o Hotspot e o portal estarem testados.

## 5. Configuração aplicada no MikroTik

### Interfaces e redes

-   `ether1`: WAN via DHCP.
-   `ether2`: administração.
-   `bridge-clientes`: bridge de clientes, com `ether3`, `ether4` e
    `ether5`.
-   IP administrativo: `10.88.10.1/24` em `ether2`.
-   IP dos clientes: `10.88.50.1/24` em `bridge-clientes`.
-   Lista `FLASH-WAN`: `ether1`.
-   Lista `FLASH-LAN`: `ether2` e `bridge-clientes`.

### DHCP

-   Pool administrativo: `10.88.10.100-10.88.10.199`.
-   Pool clientes: `10.88.50.20-10.88.50.250`.
-   Servidor `dhcp-admin` na `ether2`.
-   Servidor `dhcp-clientes` na `bridge-clientes`.
-   DNS configurado no roteador: `1.1.1.1` e `8.8.8.8`, com
    `allow-remote-requests=yes`.
-   WAN DHCP client em `ether1`, `add-default-route=yes`,
    `use-peer-dns=no`.

### WAN confirmada

O DHCP da WAN recebeu: - IP: `192.168.1.152/24` - Gateway:
`192.168.1.254` - DHCP server: `192.168.1.254` - Link: 100 Mbps full
duplex.

Testes executados com sucesso: - `ping 8.8.8.8 count=5`: 5 recebidos, 0%
perda. - `ping google.com count=5`: resolução DNS e 5 respostas, 0%
perda. - Rota padrão dinâmica ativa: `0.0.0.0/0` via `192.168.1.254`,
distância 1.

A internet no computador administrativo foi confirmada pelo usuário como
funcionando normalmente. A WAN está atrás de um gateway privado
`192.168.1.254` (possível double NAT), o que não impede o uso normal de
saída, mas deve ser considerado para acesso remoto de entrada.

### Firewall e NAT

As regras de firewall originais foram substituídas por regras próprias
durante a configuração inicial.

Regras estáticas presentes: - input: established/related/untracked
accept; invalid drop; ICMP accept; DHCP WAN/admin/clientes; DNS UDP/TCP
vindo da LAN; administração liberada na `ether2`; bloqueio de input
vindo da WAN; bloqueio final do restante. - forward:
established/related/untracked accept; invalid drop; LAN para WAN accept;
bloqueio de novas conexões originadas da WAN que não sejam dstnat. -
NAT: masquerade saindo pela lista `FLASH-WAN`.

Depois da criação do Hotspot, o MikroTik inseriu regras dinâmicas de
Hotspot no início das chains. A saída consultada mostrou: - regras
dinâmicas de forward `hs-unauth` e `hs-unauth-to`; - regras dinâmicas de
input e cadeias `hs-input`; - regras dinâmicas de NAT para
redirecionamento DNS e portal; - regra NAT estática `FLASH NAT`
preservada.

**Atenção:** preservar a ordem das regras. Não limpar firewall/NAT nem
executar scripts de reset. A regra estática `FLASH LAN INTERNET` aceita
LAN para WAN, mas o Hotspot injeta suas regras dinâmicas antes dela para
tratar clientes não autenticados.

## 6. Hotspot já criado

Perfil: - Nome: `perfil-flash` - `hotspot-address=10.88.50.1` -
`dns-name=login.flashwifi` - `login-by=cookie,http-chap` -
`use-radius=no` - diretório HTML indicado pelo RouterOS:
`flash/hotspot`.

Servidor: - Nome: `hotspot-flash` - Interface: `bridge-clientes` - Pool:
`pool-clientes` - Perfil: `perfil-flash` - Criado habilitado
(`disabled=no`).

A consulta `/ip hotspot print detail` mostrou o servidor sem flags `I`
(invalid) ou `X` (disabled), com `proxy-status="running"`.

Ainda não foi criado usuário de teste nem página personalizada. Ainda
não há integração de pagamento.

## 7. Último ponto confirmado

O usuário pediu uma pausa e solicitou registrar o andamento em Markdown.
A implantação deve continuar a partir do estado acima.

O assistente havia pedido anteriormente o endereço do portal de
pagamento/domínio para montar as exceções de Walled Garden. O usuário
ainda não informou domínio nem URL. Se ainda não houver domínio, decidir
hospedagem/portal externo antes de configurar permissões definitivas do
Walled Garden.

## 8. Próximas etapas --- ordem recomendada

1.  **Definir hospedagem e URL do portal** (domínio HTTPS ou serviço
    externo). Não inventar domínio.
2.  Configurar Walled Garden para liberar somente os domínios/endpoints
    estritamente necessários do portal e do fluxo de pagamento.
    Confirmar quais hosts o checkout/PIX realmente utiliza; evitar
    liberar domínios genéricos amplos.
3.  Definir a política de pré-autenticação de 2 minutos sem navegação
    geral. Não usar `trial-uptime=2m` se isso conceder internet geral.
    Implementar controle de sessão/tempo com serviço auxiliar e regras
    apropriadas.
4.  Personalizar página Hotspot (`login.html`) e fluxo de seleção dos
    planos.
5.  Configurar usuários/perfis de tempo para 1h, 2h e 4h, com expiração
    e limites coerentes.
6.  Integrar portal com Mercado Pago: gerar cobrança PIX, receber
    webhook, consultar API para confirmar status pago e só então liberar
    o acesso. Implementar idempotência para não liberar duas vezes a
    mesma cobrança.
7.  Criar integração segura com MikroTik (API ou método controlado), sem
    expor credenciais no navegador e sem colocar token do Mercado Pago
    no roteador.
8.  Configurar notificação ao administrador após confirmação de
    pagamento.
9.  Configurar o Grandstream GWN7760E com SSID `FlashWi-fi`, ligado à
    rede de clientes.
10. Testar com dispositivo de teste: DHCP, portal, bloqueio
    pré-pagamento, PIX aprovado, liberação pelo tempo contratado,
    expiração, tentativa de reconexão e isolamento da administração.
11. Somente após testes, disponibilizar aos clientes.

## 9. Regras de trabalho para continuar

-   Responder em português brasileiro, de forma direta.
-   Fornecer comandos curtos, prontos para copiar, preferencialmente um
    passo por vez.
-   Evitar consultas repetitivas e comandos apenas para "ver" estado que
    já está comprovado.
-   Não alterar o que já funciona sem necessidade.
-   Não pedir senhas, tokens, chaves privadas ou credenciais.
-   Não afirmar que uma ação foi concluída sem evidência.
-   Não conectar clientes antes dos testes.
-   Não prometer que todo o sistema de pagamentos pode rodar dentro da
    RB750r2.
-   Ao retomar, ler este arquivo e continuar do item 7/8, sem refazer as
    etapas já concluídas.

## 10. Comando para retomar em um novo chat

Cole o texto abaixo junto com este arquivo:

> Vamos continuar a implantação do FlashWi-fi a partir do arquivo
> `Flashwifi_Implantacao.md`. Leia o histórico técnico e o estado atual
> antes de orientar. Seja direto: comandos curtos, um passo por vez, sem
> verificações repetitivas. Preserve a configuração existente. O próximo
> ponto é definir hospedagem/URL do portal e então configurar Walled
> Garden, pré-acesso limitado, planos e integração PIX Mercado Pago. Não
> conecte clientes ainda.
