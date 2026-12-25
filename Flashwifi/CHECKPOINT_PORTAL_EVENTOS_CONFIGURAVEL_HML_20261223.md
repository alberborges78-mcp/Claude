# Checkpoint — Portal configurável FlashWiFi Eventos HML
Data: 23/12/2026
Ambiente: local, Desktop Commander / Arte. Não publicado.

## Implementado localmente
- Meus eventos: ação Configurar portal por evento, editor com prévia responsiva, salvar e restaurar padrão.
- Título, marca/anfitrião, boas-vindas, tema, cores, botão, logo HTTPS controlada, informações adicionais de privacidade e contato.
- API administrativa GET/POST em /admin/events/cadastro/{id}/portal, utilizando as proteções existentes.
- Migração aditiva portal-settings.sql (event_portal_settings), testada em SQLite em memória. Ainda não aplicada ao D1 HML.
- Renderização pública de convidados com validação e escape, CSP, contraste do botão. Cadastro sem OTP, aceite obrigatório para acesso e marketing opcional preservados.
- Candidato local do captive portal em event-preview/nuvem/hotspot-eventos-config-hml: login.html, rlogin.html e api.json direcionam à ponte bancada-flashwifi.sevenservicos-ap.com.br/convidados/. Arquivos originais preservados. Não importado no RouterOS.

## Evidências
- npm test: 234 Node + 13 Python, todos aprovados, código de saída 0.
- Novo teste inclui isolamento A/B, persistência, tentativa de origem inválida, rejeição de cores/URLs inválidas, escape de XSS, CSP e restauração.
- Playwright local com API simulada: editor 1366px e 390px aprovados; salva, atualiza prévia, restaura padrão, sem erros de console e sem overflow.
- Backups de originais e imagens da prévia: backups/portal-config-local-1798059058486.
- Log: backups/portal-config-regressao-final-20261223.log.

## Pendências e limites
- Logo por URL (PNG/JPG/WebP somente no host wifi.sevenservicos-ap.com.br); upload não implementado. Carregamento de imagem antes da autorização precisa ser validado fisicamente, pois o captive pode bloquear a origem.
- Não houve migração remota, deploy, alteração de perfil/arquivos no MikroTik nem teste físico de liberação.
- Antes de publicar: validar origem da ponte e bindings, backup D1 HML, aplicar migração aditiva exclusivamente HML, dry-run, autorizar publicação e aplicar candidato em perfil exclusivo da VLAN 80. Testar e reverter conforme necessário.
- Modo Pago, worker e D1 Pago e Production intactos.

