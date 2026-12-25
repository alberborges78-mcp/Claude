# Checkpoint — implantação Portal Eventos configurável HML
23/12/2026 — autorizado por Alber nesta conversa.

## Concluído
- Validador local de isolamento OK. Preflight remoto autenticado comprovou D1 específicos de Eventos (4eb5d268-6309-44c4-ab25-0fa270b08623) e coordenador HML (5ab15dac-6a0d-49a3-9d99-8b2d6e66167b), três service bindings corretos, secrets obrigatórios presentes e 12 sessões anteriores fechadas.
- Backups exportados e restaurados em SQLite memória, comparando todas as tabelas de aplicação (excluído somente _cf_KV, interno do D1): C:\Users\Alecrim\FlashWiFi-HML-Backups\portal-config-1798059532925. Hashes em preflight.json. Script PowerShell impedido pela política de execução; substituído por script Node sem alteração da política.
- Migração portal-settings.sql aplicada APENAS ao D1 de Eventos HML; confirmação da existência de event_portal_settings.
- Dry-run com manifesto previews-isolados/wrangler.eventos.portal-config.toml aprovado; EVENT_OPEN_BIND_ORIGIN mantido como secret original (sem rotacionar), cadastro sem OTP habilitado, ZapZap desativado no fluxo HML.
- Worker Eventos HML publicado: versão anterior 3ae421d7-f6d7-465a-b71a-6766c7f7e7f9; nova a600b576-f7ce-43a2-b835-8a27550ce872, 100% do tráfego confirmado. D1 e secrets comprovados na versão em tráfego.
- Coordenador HML mantido na versão 00b1c2a8-8114-4c5f-9c1f-9fd7371f61ac; flags atuais corretas, healthz HTTP 200; não redeployado porque a alteração é no Worker Eventos. Admin anônimo responde 401.
- RB750r2 RouterOS 7.21.4 confirmada pelo HTTPS com pin. VLAN80 sem sessões ativas; perfil-bancada original permanece atribuído.
- Instalados em nova pasta inativa flash/hotspot-eventos-config-hml: login.html 379 bytes, rlogin.html 480 bytes, api.json 183 bytes. Conteúdo lido e comparado com candidato local, atribuições dos Hotspots conferidas inalteradas. Não houve troca de perfil nem alteração de regras.
- Ponte local continua escutando 10.88.10.199:443.

## Bloqueio para ensaio físico
- Coordenador HML em modo paid, revision 0, busy 0. Nenhum evento publicado e vigente na janela atual; GET público /convidados/ retorna 404. Há 5 eventos com state active histórico, mas nenhum elegível no período.
- Credencial admin HML não está disponível na configuração local consultada; rota administrativa sem autenticação 401.
- Inventário revela regras antigas de WhatsApp, WAN por IPs de aparelhos e restrições inter-VLAN. Necessário separar exceções antigas do novo fluxo, validar rota mínima para ponte e API, e perfil dedicado. Não habilitar MAC login nem acesso WAN genérico.
- Próximo: abrir https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/cadastro/ como admin HML, criar evento cortesia de bancada válido, configurar portal e autorizar/ativar a modalidade Eventos exclusivamente nessa HML pelo painel; depois concluir perfil/rules VLAN80 e teste físico. Não alterar perfil-flash ou Worker/D1 de produção.
- Não houve deploy em Production, nem alteração de D1 Pago, do perfil-flash ou do coordenador HML. A única alteração no RouterOS foi criação de pasta candidata inativa e seus três arquivos.
