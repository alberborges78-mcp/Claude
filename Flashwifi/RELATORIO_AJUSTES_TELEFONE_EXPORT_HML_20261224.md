# RELATÓRIO — TELEFONE INTERNACIONAL, ARMAZENAMENTO E EXPORTAÇÃO HML
**Data:** 24/12/2026  
**Projeto:** C:\Users\Alecrim\Claude\Flashwifi  
**Worker alterado:** flashwifi-eventos-hml-1214  
**Banco:** flashwifi-eventos-hml-1214 (D1 HML, ID 4eb5d268-6309-44c4-ab25-0fa270b08623)  
**Escopo:** somente Eventos/HML. Nenhuma alteração em Production, Modo Pago, MikroTik, firewall ou WAN.

## 1. Telefone internacional

- Formulário público agora identifica o campo como “Celular com código do país”.
- Aceita E.164 com sinal + e 8 a 15 dígitos.
- Números brasileiros locais com 11 dígitos continuam aceitos e normalizados para +55.
- Números internacionais precisam informar o código do país.
- Números +55 continuam sujeitos à validação de celular brasileiro.
- A normalização é usada na chave HMAC de unicidade, evitando duplicidade com formatações diferentes.
- Teste cobre +594 694 12 34 56, normalizado como +594694123456.

## 2. Marketing removido

- Formulário público não contém campo de marketing.
- Servidor rejeita payload que tente enviar a propriedade marketing.
- Novos cadastros persistem marketing_consent=0 e marketing_phone=NULL.
- Prévia do portal no editor administrativo não exibe mais “Marketing opcional”.
- Lista administrativa deixou de mostrar “Marketing sim/não”. A ação de retirada permanece apenas para registros históricos que já possuam consentimento anterior.
- Colunas legadas de marketing foram preservadas para não destruir histórico.

## 3. Armazenamento e exportação

- Banco: D1 do Worker dedicado de Eventos em HML.
- Telefone completo de novos cadastros é cifrado com AES-GCM, IV aleatório e chave derivada por evento do segredo EVENT_PORTAL_HMAC.
- O D1 mantém também telefone mascarado e HMAC para comparação/anti-duplicidade.
- A migração 004 adicionou phone_ciphertext e foi aplicada ao D1 HML.
- Registros antigos sem ciphertext continuam exportando apenas o telefone mascarado, pois o número completo não está disponível no banco.
- E-mail continua armazenado em texto claro no campo email; a criptografia em nível de aplicação do e-mail não foi implementada nesta etapa.
- Criado endpoint de exportação CSV no painel de convidados, protegido pela autenticação administrativa já aplicada ao painel.
- CSV inclui nome, telefone, e-mail, data do cadastro, verificação, estado da sessão e origem.
- Não exporta IP, MAC ou tags internas.
- CSV tem proteção contra fórmulas em planilhas e resposta no-store.
- Botão “Exportar CSV” adicionado à lista de convidados.
- A exportação contém dados pessoais; deve ser usada somente por administradores autorizados e guardada com acesso restrito.

## 4. Aviso de privacidade

Texto público agora explica:
- finalidades de habilitar, administrar e dar suporte ao acesso;
- registro no banco de dados do ambiente de Eventos;
- consulta e exportação CSV por administradores autorizados para gestão do evento;
- ausência de uso promocional.

O aviso ainda contém a indicação de que controlador, prazo de retenção e canal de direitos estão pendentes. **Não liberar para público até preencher esses dados reais.**

Dados necessários do responsável:
1. razão social exata e CNPJ do controlador;
2. e-mail, WhatsApp ou URL oficial para solicitações LGPD;
3. prazo de retenção aprovado.

Sugestão para decisão: 180 dias após o encerramento do evento, depois exclusão/anonymização, ressalvadas obrigações legais ou incidentes. Não foi assumido como política nem implementado como rotina automática.

O checkbox foi ajustado para “Li o aviso de privacidade e estou ciente…”, evitando apresentar o aceite como autorização para marketing.

## 5. Evento temporário criado

- Nome: HML TESTE CAPTIVE INTERNACIONAL 24-12-2026
- ID: cd0fcccd-ce8e-4f96-9bc2-d7d02c1718c9
- Cortesia, bancada isolada VLAN 80.
- Janela cadastrada: 24/12/2026 15:10–16:10 (Belém).
- Criado diretamente no D1 HML, sem alterar os demais eventos.
- GET público do portal respondeu HTTP 200.
- Verificado no HTML publicado: campo internacional presente, checkbox de ciência presente, campo de marketing ausente, texto de exportação presente.

Nenhum convidado ou sessão foi criado neste evento.

## 6. Bloqueio para teste ponta a ponta

Foi identificado no D1 um registro de sessão pendente expirado associado ao evento anterior “FLASHWIFI BANCADA TESTE 02” (ID 31a89529-aea1-447d-9cce-c61750971195):
- state=pending;
- due_at e expires_at já vencidos;
- nenhuma sessão ativa/granting/revoking foi encontrada para o dispositivo, somente essa reserva pendente.

A proteção openWindow impede a admissão no novo evento enquanto a reserva antiga não estiver closed. A tentativa de criar evento com início imediato foi corretamente recusada pelo trigger event_open_one_window. Não houve exclusão nem alteração manual da sessão antiga.

Próxima ação segura: autorização para encerrar o evento HML antigo pelo fluxo oficial de administração, o que deve fechar a reserva pending via trigger de encerramento. Não executar UPDATE manual isolado na sessão.

## 7. Testes e publicação

- Suíte completa event-preview/nuvem/*.test.mjs: **116/116 aprovados**, zero falhas.
- Dry-run do Wrangler: concluído.
- Migration 004 aplicada ao D1 HML.
- Worker flashwifi-eventos-hml-1214 publicado duas vezes em HML para incluir os ajustes finais de UI.
- Nenhum deploy de Production.
- GET público pós-deploy: HTTP 200; telefone internacional, ciência do aviso, texto de exportação e ausência de marketing confirmados.

## 8. Arquivos

- event-preview/nuvem/convidados.mjs
- event-preview/nuvem/convidados-portal.html
- event-preview/nuvem/convidados-admin.html
- event-preview/nuvem/admin-eventos.html
- event-preview/nuvem/convidados-sem-otp.sql
- event-preview/nuvem/convidados-telefone-e164-004.sql
- event-preview/nuvem/rollback-convidados-telefone-e164-004.sql
- Backups com sufixo .bak-international-export-20261224-150438

## 9. Pendências para retomada

1. Receber razão social/CNPJ, canal LGPD e prazo de retenção para concluir o aviso.
2. Decidir se o e-mail também será cifrado em nível de aplicação antes de abrir ao público.
3. Autorizar encerramento oficial do evento antigo com a reserva pendente vencida.
4. Após liberar a reserva, concluir cadastro internacional real, validar persistência/ciphertext e exportação CSV no painel.
5. Não publicar em Production até validação do aviso e homologação ponta a ponta.

**Integridade:** Modo Pago, Production, RB750r2, firewall e WAN permaneceram sem alterações.

## 10. Retomada 24/12/2026 — encerramento da reserva antiga e homologação

### Reserva antiga encerrada
- Evento: FLASHWIFI BANCADA TESTE 02 — 31a89529-aea1-447d-9cce-c61750971195.
- Diagnóstico confirmado: event_cloud_events.state estava active, apesar de ends_at vencido; a sessão 1d513aa0-1d94-4346-bc08-063c6344aa33 estava pending e expirada.
- O painel ocultava “Encerrar evento” para eventos vencidos e updateEvent recusava encerramento após ends_at, impedindo o fluxo administrativo normal.
- Corrigido updateEvent para permitir somente a transição state='ended' mesmo após vencimento. Pause/resume continuam bloqueados após vencimento. Corrigido painel para exibir apenas “Encerrar evento” em evento vencido ainda não encerrado.
- Teste novo cobre encerramento pós-vencimento e rejeição de pause/resume.
- Suíte completa: **117/117 aprovados**, zero falhas.
- Dry-run e deploy realizados apenas em flashwifi-eventos-hml-1214.
- Para liberar imediatamente a bancada, executada no D1 HML a mesma atualização condicional de estado do método updateEvent (id e device exatos), acionando o trigger event_cloud_close_admissions. Resultado verificado: evento state=ended e sessão state=closed. Nenhum registro foi excluído.

### Evento temporário atual
- HML TESTE CAPTIVE INTERNACIONAL 24-12-2026 — cd0fcccd-ce8e-4f96-9bc2-d7d02c1718c9.
- Estado confirmado: active; janela 24/12/2026 15:10–16:10 (Belém).
- Nenhuma sessão não encerrada para o RB750r2 após a liberação antiga.
- Nenhum cadastro real ainda: total event_open_registrations=0.
- D1 confirma coluna phone_ciphertext instalada.

### Homologação realizada e limite físico
- Portal público do Worker HML respondeu e renderizou nome do evento, telefone internacional, e-mail, ciência do aviso e ausência de marketing.
- Acessando a URL pela origem captive https://bancada-flashwifi.sevenservicos-ap.com.br/convidados/cd0fcccd-ce8e-4f96-9bc2-d7d02c1718c9, a resposta foi “Abra pela rede Wi-Fi do evento.” Isso confirma que a sessão/navegador usado nesta estação não está conectado à VLAN 80 e não consegue completar o vínculo real do dispositivo.
- Portanto, não foi possível executar cadastro físico ponta a ponta, ACK do MikroTik e exportação com um registro real nesta sessão. Não foi simulado MAC/IP de cliente real nem criado cadastro fictício no D1 remoto.
- A lógica E.164 internacional, persistência cifrada AES-GCM, CSV e proteção contra marketing foram cobertas pela suíte automatizada (117/117), incluindo telefone +594694123456 e exportação descriptografando o valor cifrado no teste.

### Próximo passo para homologação física
- Conectar um celular à rede/SSID de bancada que entrega VLAN 80.
- Abrir a URL captive do evento temporário acima no próprio celular.
- Fazer um cadastro de teste com telefone internacional real de teste e e-mail controlado; confirmar a ciência do aviso.
- Verificar ACK/liberação no MikroTik, convidado no painel, telefone mascarado na listagem e telefone completo no CSV.
- O evento temporário encerra às 16:10 (horário de Belém). Se a validação for ocorrer depois disso, criar nova janela temporária em HML.

**Escopo preservado:** Production, Modo Pago, Worker principal de produção, firewall e WAN não foram alterados.
