# FlashWiFi Eventos HML ? consulta do portal cativo 24/12/2026

## Sintoma e evid?ncias
- Aparelho f?sico na VLAN 80, IP 10.88.80.95; portal exibia o t?tulo da cortesia vigente, mas "N?o foi poss?vel consultar o acesso".
- O HTML do Worker Eventos HML configurava data-api com a origem externa do coordenador HML. A VLAN possui conten??o pre-login, com exce??es condicionadas para o coordenador e ponte local permitida. A falha exata de transporte no aparelho n?o foi capturada; a depend?ncia externa era um ponto de falha evit?vel.
- Prova anterior: observa??o autenticada do IP/MAC no RouterOS e sess?o direta do Worker HML retornaram status bind. Nenhuma autoriza??o de navega??o ou cadastro foi criada por essas sondas.

## Corre??o exclusivamente local de bancada
- event-preview/nuvem/vinculo-bancada.mjs: para p?gina do evento coordenado, substitui a URL de RPC externa fixa por /fluxo-evento/{uuid}/ e restringe connect-src a self; encaminha exclusivamente POST session/state/request ? origem fixa do coordenador HML, com origem local conferida, limite de corpo de 4096 bytes, token de sess?o e sem repassar credenciais arbitr?rias. Preserva nonce, m?dia, v?nculo e o fluxo standalone anterior.
- Teste adicional em event-preview/nuvem/convidados.test.mjs valida reescrita, CSP, origem, token, m?todo e recusa de rota n?o permitida e IP externo.
- Backup pr?vio: backups/eventos-hml-20261224/ponte-consulta-local-before/.
- Processo antigo PID 24036 encerrado ap?s confer?ncia da identidade; novo PID 27080 escutando 10.88.10.199:443. Log .safety/ponte-hml-consulta-local-20261224.log.
- N?o houve deploy, muta??o do banco D1, altera??o do MikroTik, WAN, modo Pago, Production ou agendamentos de evento nesta rodada. Ponte ? solu??o de bancada, n?o substitui a arquitetura de produ??o.

## Verifica??es
- node --check: OK.
- convidados.test.mjs: 68/68.
- Su?te Node completa (comando expl?cito equivalente ao script test:node): 271/271, exit 0. Inclui regress?es Pago e Pix. Log .safety/ponte-hml-consulta-local-20261224-tests.log.
- Exerc?cio integrado do handler com cliente VLAN simulado e Worker HML real: HTML HTTP 200, URL relativa e CSP self; POST session HTTP 200, status bind, target local e token presente. N?o houve cadastro.
- Sonda TLS real do PC retorna 403, conforme a restri??o de entrada fora da VLAN 80.
- Homologa??o f?sica ainda depende de reabrir completamente o captive no aparelho. N?o adianta atualizar a consulta com HTML antigo. Confirmar bot?o, prova, formul?rio internacional, cadastro, acesso, revoga??o e exporta??o em rodada autorizada. Aviso de privacidade completo ainda depende dos dados de controlador, reten??o e canal de direitos.

## Homologa??o f?sica ? atualiza??o 15h48?15h51 (Bel?m)
- Operador confirmou abertura da tela de cadastro ap?s reabrir o captive. Imagem posterior: Cadastro recebido. Aguardando o MikroTik confirmar seu acesso.
- D1 HML Eventos, SELECT somente leitura para cd0fcccd-ce8e-4f96-9bc2-d7d02c1718c9: 1 sess?o pending, 1 cadastro, 1 telefone cifrado, 1 sem consentimento de marketing, claim_until NULL, nenhuma grava??o. A origem internacional do n?mero real n?o foi verificada sem ler PII; testes E.164 aprovados.
- RouterOS invent?rio HTTPS GET autenticado: tr?s schedulers comerciais ativos, flashwifi-eventos desabilitado (0 execu??es no scheduler), fw-hml-native-observe desabilitado, executor dedicado HML ausente. Regras finais de ida/retorno Eventos desabilitadas. Hotspot bancada: 0 sess?es ativas, IP de teste n?o ativo.
- Coordenador HML: lista de secrets indica FLASH_EVENT_RECOVERY_TOKEN, n?o FLASH_EVENT_QUEUE_TOKEN. Sem provisionamento ou altera??es.
- Cadastro f?sico aprovado; ACK, navega??o, revoga??o e CSV real pendentes. Pr?xima fase depende da autoriza??o espec?fica para instala??o e provisionamento do executor dedicado HML ap?s parser-only, com WAN inicialmente bloqueada. N?o habilitar scripts legados ou liberar firewall para mascarar o bloqueio.
