# Checkpoint FlashWiFi Eventos HML — continuidade Desktop Commander

Data: 23/12/2026
Projeto: C:\Users\Alecrim\Claude\Flashwifi

## Trabalho concluído nesta continuação
- Inspeção de arquitetura por Desktop Commander.
- Confirmado que o Worker Eventos usa EventGuest como Service Entrypoint e o coordenador possui service bindings EVENTS_ADMIN, EVENTS_EDGE e EVENTS_GUEST.
- Confirmado o fluxo de vínculo: serviço HTTPS local da bancada usa FLASHWIFI_OPEN_BIND_KEY e envia Bearer para EVENT_OPEN_BIND_KEY do Worker Eventos em /device/events/bind.
- Confirmado que o coordenador não precisa receber EVENT_OPEN_BIND_KEY para esse fluxo, pois a comunicação privada é via service binding.
- Migration event-preview/nuvem/convidados-sem-otp.sql aplicada somente ao D1 flashwifi-eventos-hml-1214 (ID 4eb5d268-6309-44c4-ab25-0fa270b08623).
- Wrangler reportou 3 queries, 8 rows written, database size 0.24 MB.
- Pós-verificação confirmou:
  - table event_open_registrations
  - index event_open_registration_admin
  - table event_open_email_confirmations
- PRAGMA foreign_keys retornou 1.
- Backup pré-migration preservado em backups/cloudflare-hml-pre-activation-20261223-170524:
  - flashwifi-eventos-hml-1214.sql
  - flashwifi-db-preview-coordinator.sql

## Bloqueio real encontrado para integração física
- EVENT_OPEN_BIND_KEY existe no Worker Eventos.
- O serviço HTTPS local de bancada é implementado por event-preview/nuvem/vinculo-bancada.mjs.
- O serviço exige:
  - FLASHWIFI_OPEN_BIND_KEY
  - FLASHWIFI_OPEN_ROUTER_USER
  - FLASHWIFI_OPEN_ROUTER_PASSWORD
  - configuração HTTPS/certificado (ou endpoint móvel já definido no código).
- Auditoria somente leitura de variáveis de ambiente User/Machine e processos locais não encontrou essas configurações nem processo vinculo-bancada ativo.
- Nenhum segredo foi lido ou exibido.
- Não foi possível provar que a chave do Worker coincide com a chave do serviço local.
- Nenhuma credencial RouterOS foi reutilizada nem qualquer serviço local iniciado.
- O usuário havia compartilhado anteriormente credenciais RouterOS em texto; recomendada rotação antes de configurar o serviço.

## Estado da publicação
- Migration D1 HML: CONCLUÍDA.
- Secret EVENT_OPEN_BIND_KEY no Worker Eventos: PRESENTE (valor não exposto).
- Serviço HTTPS da bancada: NÃO CONFIGURADO/SEM PROVA DE EXECUÇÃO.
- Deploy do Worker Eventos após a migration: NÃO EXECUTADO.
- Deploy do coordenador: NÃO EXECUTADO.
- Produção e D1 Pago: NÃO ALTERADOS.
- MikroTik/RouterOS: NÃO ALTERADO.

## Próxima sequência
1. Configurar de forma segura o serviço HTTPS local da bancada, com credencial RouterOS de leitura exclusiva e certificado/endpoint correto.
2. Criar uma chave exclusiva de vínculo e sincronizar o mesmo valor entre serviço local e Worker Eventos, sem transmitir pelo chat nem gravar em relatórios.
3. Validar o endpoint /device/events/bind com teste controlado e prova de identidade RouterBOARD.
4. Executar build + dry-run dos dois Workers com manifestos HML.
5. Publicar primeiro Eventos HML, depois coordenador HML, somente após preflight e backup confirmado.
6. Smoke test portal, cadastro nome/celular/e-mail, consentimento LGPD, encerramento de sessão e duas sessões concorrentes.
7. Teste físico em dois celulares e homologação final.

Não ativar Production, não alterar D1 Pago, não mexer no RouterOS sem plano separado e autorização específica.

## Continuação em 23/12/2026 — validação e preparação da ponte
- Testes automatizados executados:
  `node --test event-preview/nuvem/convidados.test.mjs event-preview/nuvem/fila.test.mjs event-preview/nuvem/admin-eventos.test.mjs`
  Resultado: 85 aprovados, 0 falhas.
- Validador local de bindings executado: OK. Confirmou isolamento dos D1 e bindings de serviço HML; não contata Cloudflare.
- Wrangler dry-run Eventos HML: OK, bundle 223.38 KiB (63.25 KiB gzip), binding EVENT_DB aponta para D1 Eventos HML correto.
- Wrangler dry-run Coordenador HML: OK, bundle 193.41 KiB (50.92 KiB gzip), bindings EVENTS_ADMIN/EventAdministration, EVENTS_EDGE/EventEdge e EVENTS_GUEST/EventGuest apontam para o Worker Eventos HML.
- Artefatos preservados em .safety/hml-continuacao-20261223/.
- Diagnóstico de rede:
  - IP local confirmado: 10.88.10.199.
  - DNS bancada-flashwifi.sevenservicos-ap.com.br resolve para 10.88.10.199.
  - HTTPS do MikroTik 10.88.10.1:443 acessível.
  - Certificado local válido para bancada-flashwifi.sevenservicos-ap.com.br, válido até 14/03/2027.
  - Porta local 443 sem listener no momento da verificação.
- Criado event-preview/nuvem/iniciar-vinculo-bancada.ps1:
  - pré-verifica DNS, IP, certificado, conectividade do MikroTik e porta 443;
  - solicita credenciais por entrada segura;
  - mantém variáveis apenas no processo, sem persistir segredos;
  - executa vinculo-bancada.mjs; Ctrl+C encerra.
  - Sintaxe PowerShell AST validada e verificação do certificado aprovada.
- A ponte ainda NÃO foi iniciada: faltam usuário/senha RouterOS exclusivos de leitura e a chave de vínculo coincidente com EVENT_OPEN_BIND_KEY no Worker.
- Nenhum deploy/secret change foi realizado nesta continuação.
- Production, D1 Pago e RouterOS permanecem sem alterações.

### Próximo passo operacional
1. Confirmar/rotacionar credencial RouterOS e criar usuário de leitura restrito ao inventário necessário.
2. Sincronizar a chave da ponte com EVENT_OPEN_BIND_KEY do Worker Eventos HML por canal seguro.
3. Iniciar o script de ponte e testar vínculo real do aparelho.
4. Só depois realizar preflight remoto completo, backup atualizado e solicitar autorização explícita para publicar os dois Workers HML.

## Continuação — credencial RouterOS e ponte local (23/12/2026)
- WebFig do RouterOS foi lido pela aba do Chrome; RouterBOARD identificada como RB750r2, RouterOS 7.21.4.
- Auditoria inicial dos usuários/grupos feita por HTTPS REST somente GET.
- Criado grupo dedicado `flashwifi-event-read`, política efetiva: `read,api,rest-api` (RouterOS aplica negações implícitas para políticas não concedidas).
- Criado usuário `flashwifi-event-read`, associado exclusivamente ao grupo acima.
- Senha aleatória forte gerada localmente e guardada somente em `.env`; nunca exibida no chat ou logs.
- Teste autenticado com a credencial nova aprovado para os dois endpoints GET necessários:
  - /rest/ip/hotspot/host
  - /rest/ip/dhcp-server/lease
- Sem operações de escrita no RouterOS durante o teste. O usuário dedicado não tem política write, policy, winbox, ssh, web, password, sensitive ou reboot.
- Gerada nova chave de vínculo aleatória de 48 bytes; secret `EVENT_OPEN_BIND_KEY` atualizado somente no Worker `flashwifi-eventos-hml-1214` com Wrangler. Mesmo valor salvo como `FLASHWIFI_OPEN_BIND_KEY` no .env local. Valor não registrado em checkpoint.
- Serviço local `event-preview/nuvem/vinculo-bancada.mjs` iniciado com PID 24888, escutando em 10.88.10.199:443.
- TLS validado com certificado autorizado para `bancada-flashwifi.sevenservicos-ap.com.br`; resposta HTTP 403 no teste local é esperada porque a rota exige origem IP da VLAN 80.
- Secret list do Worker Eventos HML confirma presença de EVENT_OPEN_BIND_KEY e EVENT_OPEN_BIND_ORIGIN; valores não expostos.
- Não foi feito deploy manual dos Workers nem alteração em Production, D1 Pago ou regras do RouterOS.
- Próxima validação: conectar celular de teste à SSID/VLAN 80 da bancada, acessar portal convidado e executar fluxo de confirmação/vínculo; validar leitura host+lease, desafio, prova e sessão.
