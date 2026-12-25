# FlashWiFi Eventos | Cadastro sem OTP

23/12/2026 · Implementação local e validação automatizada

## Resultado

O cadastro de convidados sem OTP está implementado localmente. O caminho novo não chama ZapZap, não depende de e-mail verificado e não altera o motor de concessão do Pago. O acesso só é liberado depois da confirmação do MikroTik via ACK `applied`.

A flag `EVENT_OPEN_ENABLE_REGISTRATION` continua ausente dos manifestos. Portanto, a funcionalidade permanece desligada nos ambientes atuais até configuração e implantação HML autorizadas.

## Fluxo implementado

- Formulário obrigatório: nome, celular brasileiro e e-mail.
- Aceite de uso dos dados para administrar o acesso obrigatório; marketing separado, opcional e desmarcado.
- Vínculo criptográfico entre sessão, evento, época e aparelho. A ponte HTTPS observa a conexão direta e confirma IP/MAC no DHCP e no Hotspot. A tupla IP/MAC é cifrada no token de prova e não aparece na URL de retorno.
- No modo coordenado, a página pública e a troca de desafio passam pela origem da ponte; o cadastro segue pelo gateway HML em `/fluxo-evento/<evento>/request`, binding privado `EventGuest` e guarda de modalidade. POST público direto permanece bloqueado.
- Um lote no D1 Eventos cria a sessão `pending` e o cadastro vinculado. Repetições da mesma sessão/época recuperam o registro, sem criar segunda concessão.
- O executor compartilhado aplica a concessão; o portal só mostra acesso liberado após ACK do MikroTik. Pausa impede novas entradas e preserva sessões ativas; encerramento revoga somente as sessões daquele evento.
- E-mail permanece com `email_verified_at = NULL`; a navegação não depende da confirmação.
- Quando a flag nova está ligada, a rota antiga de OTP fica bloqueada para esse fluxo. Com a flag ausente, o piloto legado continua isolado e seus testes seguem aprovados.

## Dados e privacidade

- E-mail normalizado é armazenado para futura confirmação e acompanhado de HMAC por evento; não há unicidade global de e-mail.
- Telefone completo em E.164 só é guardado quando há aceite de marketing. Sem esse aceite, permanece apenas a máscara para consulta.
- Finalidade, versão, origem e data/hora dos aceites de serviço e marketing são registradas separadamente.
- Retirada de marketing remove o número dessa finalidade e registra a retirada, sem apagar o histórico do aceite.
- Painel autenticado lista nome, contatos mascarados, situação de verificação, marketing vigente e estado da sessão, com paginação por evento.
- Aviso de privacidade informa o uso dos dados e deixa explícitas as pendências de identificação do controlador, retenção e canal de direitos. Esses dados oficiais precisam ser definidos antes de uso público.

## Confirmação posterior de e-mail

As funções internas foram implementadas e testadas com dados sintéticos. O token tem 256 bits aleatórios; apenas SHA-256 é persistido. Há vínculo ao cadastro/e-mail, validade de 15 minutos, uso único, invalidação por reemissão, limite de três emissões por hora e intervalo mínimo de 60 segundos. A confirmação altera somente o estado do e-mail.

Não há envio, provedor, link funcional nem rota pública de confirmação. Essa integração fica para quando existir provedor HML configurado. Não é necessária para liberar a navegação.

## Prontidão da modalidade

`shared-edge.mjs` foi ajustado para reconhecer o cadastro sem OTP quando a flag própria estiver ligada. Nesse caso, a prontidão não exige configuração ZapZap. Continua exigindo identidade RouterBOARD, origem correta, modo exclusivo, configuração de vínculo, schema das duas tabelas novas, tabela de permits, ausência de sessões de outro dispositivo e fila pronta. O caminho legado conserva sua checagem própria quando o cadastro novo está desligado.

O teste de prontidão confirma que o modo pode avançar sem credenciais ZapZap e que a ausência da migration nova bloqueia a ativação. `previews-isolados/test_isolamento.py` agora inclui as duas tabelas no schema isolado e verifica a separação dos bancos.

## Arquivos alterados ou criados

| Arquivo | Alteração |
| --- | --- |
| `event-preview/nuvem/convidados.mjs` | Cadastro sem OTP, prova separada do piloto, admissão atômica, retirada, tokens internos e consulta mascarada. |
| `event-preview/nuvem/convidados-sem-otp.sql` | Migration aditiva de cadastros/consentimentos e tokens de confirmação. |
| `event-preview/nuvem/convidados-portal.html` | Formulário, estados de sessão, retirada de marketing e aviso de privacidade. |
| `event-preview/nuvem/convidados-admin.html` | Listagem paginada e mascarada, com retirada auditada. |
| `event-preview/nuvem/worker-web.mjs` | Exposição restrita do portal e endpoint autenticado da prova. |
| `event-preview/nuvem/shared-edge.mjs` | Prontidão compatível com cadastro sem OTP, preservando as guardas do executor. |
| `event-preview/nuvem/convidados.test.mjs` | 58 testes de convidados, piloto, cadastro, tokens, fila e prontidão. |
| `previews-isolados/test_isolamento.py` | Inclui e valida a migration no schema de Eventos. |
| `RELATORIO_IMPLEMENTACAO_CADASTRO_EVENTOS_SEM_OTP.md` | Este registro técnico. |

Backup dos arquivos originais: `backups/eventos-sem-otp-before-20261223-155804`, incluindo cópias originais de `shared-edge.mjs` e `previews-isolados/test_isolamento.py`.

## Validação

- `npm.cmd test`: código 0.
- Node.js: 233 testes aprovados, zero falhas.
- Suíte específica de convidados: 58 aprovados, zero falhas.
- Agente Python: 2 aprovados.
- Perfis HML: 2 aprovados.
- Isolamento de previews: 9 aprovados.
- Total: **246 verificações aprovadas**.
- `node --check` nos módulos alterados: aprovado.
- Scripts JavaScript embutidos nos dois HTML: sintaxe aprovada.
- Compilação Python e verificação de espaços finais: aprovadas.
- Migration, reaplicação, falha induzida de lote, rollback SQLite, `integrity_check` e `foreign_key_check`: aprovados em banco descartável.

O teste coordenado simula a identidade da RB750r2, a ponte e o ACK. Não equivale a teste físico na bancada.

## Configuração necessária para HML

O perfil integrado usa `previews-isolados/wrangler.eventos.toml` e `previews-isolados/wrangler.hml.toml`. Hoje, o perfil de Eventos tem `EVENT_SINGLE_ENABLE=false` em `[previews.vars]`; a origem da ponte também não está replicada ali. A nova flag e o segredo de vínculo ainda não foram configurados.

Para ativar somente o Preview HML, o plano é:

1. **Worker Eventos:** em `[previews.vars]`, definir `FLASH_MODE_CONTROL=exclusive`, `EVENT_SHARED_EDGE=true`, `FLASH_DEVICE_ID_SOURCE=routerboard`, `EVENT_SINGLE_ENABLE=true`, `EVENT_SINGLE_ORIGIN=https://bancada-flashwifi.sevenservicos-ap.com.br`, `EVENT_OPEN_BIND_ORIGIN` com a mesma origem, `EVENT_OPEN_ENABLE_REGISTRATION=true` e `EVENT_OPEN_ENABLE_ZAPZAP=false`. O caminho novo não usa o sender.
2. **Secrets do Worker Eventos:** garantir o mesmo `EVENT_DEVICE_ID` da RB nos dois Workers, `EVENT_PORTAL_HMAC` existente e um novo `EVENT_OPEN_BIND_KEY` forte, diferente do HMAC. A chave nova também precisa ser configurada como `FLASHWIFI_OPEN_BIND_KEY` no processo da ponte.
3. **Worker coordenador HML:** conferir `FLASH_MODE_CONTROL=exclusive`, `FLASH_DEVICE_ID_SOURCE=routerboard`, `EVENT_SINGLE_ORIGIN`, `FLASH_GUEST_VERIFY_RECOVERY=v1` e os bindings já previstos de `EVENTS_ADMIN`, `EVENTS_EDGE` e `EVENTS_GUEST`.
4. **Ponte local:** iniciar `vinculo-bancada.mjs` em modo `createBenchPortal`, com `FLASHWIFI_OPEN_PORTAL_HOST`, `FLASHWIFI_OPEN_PORTAL_ADDRESS`, `FLASHWIFI_OPEN_CERT_DIR`, credencial RouterOS somente leitura e a mesma `FLASHWIFI_OPEN_BIND_KEY`. Assim ela serve `/convidados/` e `/confirmar` na origem HTTPS da bancada.
5. Aplicar `convidados-sem-otp.sql` somente no D1 `flashwifi-eventos-hml-1214`, depois publicar os Workers HML e testar a RB750r2 com dois celulares.

As variáveis e secrets acima ainda não foram alterados. Nenhum valor secreto deve ser enviado pelo chat.

## Pendências antes de uso público

- Fazer o teste físico HML: vínculo DHCP/Hotspot, cadastro sem WhatsApp, liberação após ACK, pausa e encerramento.
- Configurar provedor de e-mail HML quando a confirmação posterior for ativada.
- Definir controlador, prazo de retenção e canal de direitos antes de abrir o cadastro ao público.

Nenhuma publicação, migration remota, alteração de secret/binding, configuração Cloudflare, mudança de RouterOS ou ação em produção foi executada. O motor Pago e os executores RSC permaneceram intactos.


## Continuação — preparação da ativação HML (23/12/2026, 16:37)

### Configuração local preparada

- previews-isolados/wrangler.eventos.toml atualizado para o fluxo sem OTP no Worker persistente de Eventos HML:
  - EVENT_SINGLE_ENABLE=true;
  - EVENT_SHARED_EDGE=true;
  - EVENT_SINGLE_ENABLE_ZAPZAP=false;
  - EVENT_OPEN_ENABLE_ZAPZAP=false;
  - EVENT_OPEN_ENABLE_REGISTRATION=true;
  - EVENT_OPEN_BIND_ORIGIN igual à origem HTTPS da ponte;
  - secrets requeridos: EVENT_DEVICE_ID, EVENT_PORTAL_HMAC e EVENT_OPEN_BIND_KEY.
- O bloco [previews.vars] continua com Eventos desativado. Preview Base não foi ativado; a mudança se aplica ao alvo HML persistente.
- previews-isolados/validate.py atualizado para validar o novo contrato.
- previews-isolados/preflight-hml.ps1 atualizado para conferir as duas novas tabelas e a nova chave, sem exigir credenciais ZapZap.
- Backup pré-alteração dos quatro arquivos em backups/eventos-hml-activation-before-20261223-1645, com SHA-256 registrado no terminal local.

### Validação após a preparação

- python -B previews-isolados/validate.py: aprovado.
- Build local dos dois Workers: Eventos (23 fontes, 224.612 bytes) e coordenador (12 fontes, 193.830 bytes).
- Wrangler 4.177.0 dry-run dos dois alvos: aprovado. O dry-run de Eventos exibiu os bindings e as flags novas; o coordenador preservou D1 e os três service bindings HML.
- npm.cmd test: 233 testes Node + 2 testes do agente + 2 testes de perfis + 9 testes de isolamento, todos aprovados (246 no total).
- Suíte específica de convidados: 58 aprovados, zero falhas.
- git diff --check restrito aos arquivos FlashWiFi alterados: aprovado. A verificação irrestrita do repositório detecta whitespace preexistente em pedido_escolar/, fora do escopo desta obra.

### Bloqueios remotos restantes

Nenhuma migration remota, secret, variável publicada ou deploy foi executado.

- Wrangler 4.177.0 está em cache local, mas a autenticação OAuth anterior expirou. A tentativa de login OAuth amplo foi encerrada antes da aprovação; nenhum acesso adicional foi concedido.
- O token CLOUDFLARE_API_TOKEN não está presente no processo nem no .env. É necessário um token de API com escopo mínimo, restrito à conta FlashWiFi: Account Settings Read, Workers Scripts Read/Edit e D1 Read/Edit. Não enviar o valor pelo chat; armazenar localmente no .env (já ignorado pelo Git) ou no ambiente do processo.
- O perfil gerenciado do Severino consulta apenas flashwifi-api-homologacao; a tentativa de planejar a migration pelo cadastro atual retornou MIGRACAO_OU_BANCO_INVALIDO, e a validação gerenciada do Worker retornou CONFIGURACAO_WRANGLER_ALTERADA. A execução manual via Wrangler permanece dependente de autenticação e do procedimento de autorização externa da obra.
- O EVENT_DEVICE_ID atual dos dois Workers e sua correspondência com o serial real da RB750r2 ainda precisam ser comprovados sem revelar o valor secreto.
- A chave EVENT_OPEN_BIND_KEY ainda não foi criada nem instalada na ponte e no Worker.

### Próximo passo

Após disponibilizar o token de API de escopo mínimo localmente e a autorização externa de uso único para HML, executar preflight com exportação e restauração dos dois D1, conferir bindings/segredos por nome, confirmar a identidade RouterBOARD, aplicar somente convidados-sem-otp.sql em flashwifi-eventos-hml-1214, instalar a chave nova nos dois lados da ponte, publicar primeiro Eventos e depois o coordenador HML, e executar smoke tests autenticados. Production, o D1 Pago e os executores físicos permanecem fora do escopo.

