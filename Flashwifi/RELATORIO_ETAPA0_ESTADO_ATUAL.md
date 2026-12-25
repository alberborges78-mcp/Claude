# FlashWiFi — Relatório Etapa 0: fotografia do estado atual

**Data:** 23/12/2026, UTC−03  
**Projeto:** `C:\Users\Alecrim\Claude\Flashwifi`  
**Escopo:** somente leitura operacional, mais inicialização reversível da ponte HTTPS local da bancada.  
**Produção:** nenhuma alteração.

## Resumo

A bancada RB750r2 está acessível e mantém o Hotspot `hotspot-bancada` associado ao perfil `perfil-eventos-config-hml`. Os três executores comerciais continuam habilitados e apontam para o Worker de produção. O executor HML dedicado continua não instalado/ativado.

O evento de cortesia anterior expirou. O Worker Eventos HML retorna HTTP 404 em `/convidados/` porque não há evento vigente. A ponte HTTPS local estava parada; foi iniciada manualmente como processo temporário e o listener TCP 48881 foi confirmado. A rota local devolveu HTTP 403 quando testada a partir do próprio PC, comportamento esperado porque o handler aceita somente origens da VLAN 80.

## Evidências encontradas

### MikroTik
- Modelo RB750r2 / hEX lite, RouterOS 7.21.4 long-term, arquitetura mipsbe.
- Flash livre observado: 3.833.856 bytes.
- Hotspot Pago `hotspot-flash` continua em `bridge-clientes`, perfil `perfil-flash`.
- Hotspot HML `hotspot-bancada` continua em `vlan80-bancada`, perfil `perfil-eventos-config-hml`.
- Perfil HML usa diretório `flash/hotspot-eventos-config-hml`, `login-by` vazio e gateway 10.88.80.1.
- Arquivos de portal presentes: login.html (379 bytes), rlogin.html (480 bytes), api.json (183 bytes).
- Perfil alternativo `perfil-vinculo-nativo-hml` também existe, com login-by HTTPS, mas não está atribuído ao hotspot-bancada.
- Última consulta: zero leases DHCP da bancada, zero hosts Hotspot e zero sessões ativas.
- Não houve escrita no RouterOS nesta etapa.

### Firewall / isolamento
- Regras dedicadas de ponte, API/SNI e isolamento da VLAN 80 estão presentes.
- As regras finais de WAN do novo fluxo Eventos permanecem desabilitadas.
- Existem regras históricas de pilotos para IPs específicos da VLAN 80. As regras de isolamento gerais da VLAN 80 estão habilitadas e aparecem antes dessas exceções antigas na listagem obtida; não se alterou nem se removeu nenhuma delas.
- Não iniciar teste de navegação geral nem liberar WAN. Durante a prova física, observar IP atribuído para evitar confusão com regras históricas de pilotos.

### Scripts e schedulers
- `flashwifi-edge`: habilitado, intervalo 5s, destino produção.
- `flashwifi-manual`: habilitado, intervalo 10s, destino produção.
- `flashwifi-telemetry`: habilitado, intervalo 30s, destino produção.
- `flashwifi-eventos`: desabilitado, legado.
- `fw-hml-native-observe`: desabilitado.
- Nenhum executor dedicado de Eventos HML ativo.
- Nenhum script/scheduler foi alterado.

### Cloudflare / evento
- O último checkpoint indica Worker Eventos HML versão `c71bf680-f03b-4f2b-9cc1-4d20e6ce0ac7`.
- GET público de `https://flashwifi-eventos-hml-1214.alberborges78.workers.dev/convidados/` retornou HTTP 404.
- O evento anterior `HML FLASHWIFI BANCADA 23-12` tinha janela 18h–21h de 23/12/2026 e expirou. Não foi criado nem alterado evento nesta etapa.

### Ponte HTTPS local
- Inicializado processo temporário executando `node --env-file=.env event-preview/nuvem/vinculo-bancada.mjs`.
- PID do processo: 18136.
- Listener TCP confirmado em 10.88.10.199:48881.
- Teste HTTPS a partir do próprio PC para `/convidados/` retornou 403, esperado porque o handler restringe a origem à VLAN 80.
- Certificado e chave locais presentes; variáveis de configuração de host/address não definidas, então o script usou endpoint padrão `bancada-flashwifi.sevenservicos-ap.com.br:48881`.
- A ponte depende do PC Arte ligado e do processo permanecer em execução. Ainda não foi comprovada a requisição originada por celular na VLAN 80.

## Classificação

### Implementado
- Inventário somente leitura da RB, Hotspot, perfis, arquivos, regras, scripts e schedulers.
- Ponte HTTPS local iniciada em modo de vínculo da bancada.

### Testado
- REST HTTPS autenticado e validação do certificado da RB.
- Listener TCP 48881 local.
- Worker público responde 404 por ausência de evento vigente.
- Handler local rejeita origem do PC com HTTP 403.

### Homologado
- Nenhuma homologação física nova nesta etapa.

### Pendente
1. Criar/publicar um novo evento cortesia HML com janela vigente pelo painel administrativo.
2. Confirmar URL/porta do portal e correspondência entre o link nos arquivos do Hotspot e o listener local 48881.
3. Conectar celular ao SSID FLASHWIFI BANCADA e conferir IP/MAC/lease/host.
4. Provar que o celular consegue alcançar a ponte e que o fluxo abre o portal HML.
5. Confirmar visual, formulário sem OTP e prova de vínculo.
6. Corrigir os bloqueios do executor HML em etapa separada, sem importação/ativação.

## Alterações operacionais

- Nenhuma escrita no MikroTik, Cloudflare, D1 ou firewall.
- Nenhuma mudança de modalidade.
- Nenhum deploy.
- Nenhuma sessão, regra ou arquivo de produção alterado.
- Única ação operacional: iniciado processo local temporário da ponte HTTPS na porta 48881 (PID 18136). Pode ser encerrado pelo operador quando não estiver em uso; não encerrar durante o teste físico.

## Próximo passo

No painel HML, cadastrar/publicar novo evento cortesia com janela vigente. Depois conectar o celular à FLASHWIFI BANCADA e testar a tela. Antes do teste, confirmar se o captive portal instalado aponta para a ponte em 48881; não presumir que a rota 443 e a porta 48881 são intercambiáveis.

## Aditivo — continuidade da Etapa 0 (mesma sessão)

- Confirmado que os arquivos instalados no Hotspot direcionam para `https://bancada-flashwifi.sevenservicos-ap.com.br/convidados/` sem porta explícita, portanto utilizam HTTPS TCP 443.
- O script `event-preview/nuvem/vinculo-bancada.mjs` inicialmente subiu no endpoint padrão da prova anterior, porta 48881. Essa porta não correspondia ao URL dos arquivos de captive portal.
- O processo inicial PID 18136 foi encerrado. A ponte foi reiniciada com configuração explícita de hostname, endereço 10.88.10.199 e certificado local, agora escutando em TCP 443 (processo PID 21068).
- Teste TLS/HTTPS local para o hostname e porta 443 retornou HTTP 403. O 403 é esperado porque a requisição foi originada pelo próprio PC e o handler aceita apenas IPs de clientes da VLAN 80. A negociação TLS e o listener foram comprovados; a requisição originada do celular ainda não.
- A porta 48881 não é mais o listener ativo deste teste.
- A URL pública do Worker Eventos HML continua HTTP 404 porque não há evento vigente. O evento de teste anterior expirou e foi preservado.
- Não houve escrita no MikroTik, Cloudflare, D1, firewall ou alteração de modalidade. Nenhum arquivo do portal foi alterado.
- Próximo bloqueio para a prova física: criar/publicar pelo painel HML um novo evento cortesia com janela vigente; então conectar o celular ao SSID FLASHWIFI BANCADA e observar o captive portal. A navegação WAN continua bloqueada.
