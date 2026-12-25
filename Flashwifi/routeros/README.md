# FlashWiFi RouterOS

## Fontes nativos capturados

Os arquivos `*.template.rsc` são cópias sanitizadas dos scripts lidos diretamente do RB750r2 em 21/12/2026. Os segredos foram substituídos por placeholders. Nenhum template deve ser importado diretamente.

- `flashwifi-edge.template.rsc`: executor comercial, scheduler de 5 segundos.
- `flashwifi-manual.template.rsc`: fila de concessões e revogações manuais, scheduler de 10 segundos.
- `flashwifi-telemetry.template.rsc`: coleta de telemetria, scheduler de 30 segundos.

## Estado observado no equipamento

- Identidade: FLASH-WIFI.
- Hardware: RB750r2 / hEX lite.
- RouterOS: 7.21.4 long-term.
- Hotspot comercial: hotspot-flash / perfil-flash.
- Os três schedulers acima estavam habilitados.
- O executor comercial já é nativo no RouterOS. O agente Python local não deve ser tratado como prova de que está ativo.
- As consultas realizadas foram GET; nenhum script, scheduler, perfil, usuário ou regra foi alterado no roteador.

## Segurança prioritária

Os três scripts ativos contêm credenciais Bearer em texto no código RouterOS. A auditoria somente leitura de 21/12/2026 encontrou fingerprints diferentes nos scripts edge, manual e telemetria; o token do `.env` local também não corresponde. Os scripts edge e manual também contêm a senha de autenticação MAC. Não registrar valores secretos em relatórios, commits, tickets ou mensagens.

A rotação exige compatibilidade temporária com todos os tokens legados. O Worker local foi ajustado para aceitar uma lista separada por vírgulas em `FLASH_DEVICE_TOKEN_PREVIOUS`, além do token novo em `FLASH_DEVICE_TOKEN`. A compatibilidade multi-token foi publicada em produção na versão 5d456c12-8d23-447c-a38b-56b9cbc51eb1. Em 21/12/2026, `wrangler secret list` passou a listar `FLASH_DEVICE_TOKEN_PREVIOUS`; isso confirma a existência do secret, mas não comprova que seu conteúdo contém corretamente os três tokens legados. A autenticação individual dos três tokens ainda precisa ser homologada. A telemetria calcula `client_key` por HMAC. Para preservar a identidade histórica, `FLASH_TELEMETRY_HMAC_KEY` deve ser configurada com a chave HMAC atualmente usada antes de alterar o token do dispositivo. Atualizar os três scripts nativos para o token novo, testar as rotas de cada um e só então remover a lista de tokens anteriores. A senha MAC também deve ser trocada separadamente e de forma coordenada no perfil Hotspot e nos scripts edge e manual. Não fazer rotação parcial.

## Limites desta cópia

- Captura dos três códigos ativos e sanitização dos segredos concluídas.
- Não houve análise formal de equivalência entre scripts ativos e templates além da substituição unívoca dos valores secretos.
- Não houve importação, alteração, deploy ou teste de tráfego.
- Os testes locais validam invariantes textuais, não substituem parser RouterOS nem homologação no RB.

## Próxima etapa

1. Revisar tratamento de ACK incerto, conta parcialmente criada, cookie MAC, conflitos de usuário e expiração.
2. Criar testes de regressão para cada correção nos templates.
3. Comparar os templates com o estado ativo antes de cada alteração.
4. Rotacionar as credenciais operacionais em janela autorizada.
5. Homologar com um MAC de bancada e confirmar corte, reconexão, trial e preservação de acessos manuais.

## Migração de credenciais com múltiplos tokens legados

- Auditoria somente leitura em 21/12/2026 consultou os três scripts ativos diretamente no RouterOS. Os fingerprints SHA-256 abreviados foram diferentes entre edge, manual e telemetria. Nenhum token foi exibido e nenhuma chamada foi feita ao Worker.
- A variável local `FLASH_DEVICE_TOKEN` não corresponde ao token extraído dos scripts RouterOS. Ela pertence ao agente Python local e não é fonte confiável para rotacionar os scripts nativos.
- A autorização anterior do Worker aceitava apenas um token legado em `FLASH_DEVICE_TOKEN_PREVIOUS`, insuficiente para uma transição coordenada se os três scripts tiverem credenciais diferentes.
- `worker.js` agora aceita `FLASH_DEVICE_TOKEN_PREVIOUS` como lista separada por vírgulas, além do token atual em `FLASH_DEVICE_TOKEN`. Espaços e entradas vazias são ignorados; o token atual duplicado na lista não altera a autorização.
- `worker.test.mjs` cobre três tokens legados simultâneos, espaços, entradas vazias, token atual duplicado, token desconhecido e ausência de credencial.
- Estado confirmado em 21/12/2026: compatibilidade multi-token publicada no Worker de produção `flashwifi-api`, versão `5d456c12-8d23-447c-a38b-56b9cbc51eb1`, 100% do tráfego. `FLASH_DEVICE_TOKEN_PREVIOUS` não consta na lista de secrets, portanto os tokens legados ainda não estão habilitados.
- A configuração do secret deve preservar exatamente os tokens legados encontrados, separados por vírgulas, sem espaços ou quebras de linha adicionados pelo editor. Depois de atualizar os três scripts para o token novo e testar cada rota, remover a lista legada.
- A auditoria confirmou divergência entre as três credenciais; portanto, não se deve presumir que todos os scripts estejam autenticando atualmente. É necessário testar individualmente `/device/ping` por cada script após a publicação da compatibilidade.
- Suíte completa após a alteração: 102 testes Node.js + 2 testes Python = **104 aprovados, 0 falhas**.
- Nesta etapa de auditoria, nenhuma secret foi alterada e nenhum script foi escrito no MikroTik. O deploy multi-token ja havia sido realizado anteriormente e foi confirmado na versao 5d456c12-8d23-447c-a38b-56b9cbc51eb1.
## Verificação pós-publicação e segredos configurados

- Status do Worker consultado novamente: `flashwifi-api`, versão `5d456c12-8d23-447c-a38b-56b9cbc51eb1`, 100% do tráfego.
- Suíte repetida em 21/12/2026: Node.js **102 aprovados, 0 falhas**; agente Python **2 aprovados, 0 falhas**; processo completo terminou com exit code 0.
- `wrangler secret list` foi executado somente para listar nomes, sem ler valores. Secrets presentes: `BB_APP_KEY`, `BB_CLIENT_ID`, `BB_CLIENT_SECRET`, `BB_RELAY_SECRET`, `FLASH_ADMIN_PASSWORD`, `FLASH_DEVICE_TOKEN`, `MP_ACCESS_TOKEN`.
- `FLASH_DEVICE_TOKEN_PREVIOUS` e `FLASH_TELEMETRY_HMAC_KEY` não constam na lista de secrets de produção.
- Consequência: a compatibilidade multi-token está publicada no código, mas não aceita ainda os três tokens RouterOS divergentes. A telemetria continua usando `FLASH_DEVICE_TOKEN` como fallback de HMAC. A rotação do token sem fixar primeiro `FLASH_TELEMETRY_HMAC_KEY` pode alterar `client_key` e fragmentar a identidade histórica dos clientes.
- Próxima ação exige autorização explícita para gravar secrets de produção. Antes disso, preparar uma operação local controlada que leia os três tokens no RouterOS, componha a lista somente em memória e a envie diretamente ao Wrangler sem imprimir, salvar ou devolver valores. Obter e preservar a chave HMAC atualmente efetiva de `FLASH_DEVICE_TOKEN` sem revelá-la também é pré-requisito.
- Nenhum secret foi gravado e nenhum script/perfil/scheduler foi alterado no MikroTik durante esta verificação.

## Candidato HML: recuperação de eventos após reinício (22/12/2026)

### Revisão estrutural posterior

O pacote local agora tem duas funções agendadas de Evento no mesmo proprietário RouterOS. `flashwifi-event-guard.rsc` é a guarda offline e `executor-bancada.rsc` ou o RSC gerado por `buildEdgeHml()` é o executor de rede. Instale apenas uma variante de executor na futura bancada autorizada. A guarda deve registrar seu heartbeat antes de qualquer concessão, inclusive após reinício. O candidato exige perfil `fw80-evento-final`, Hotspot `hotspot-bancada`, NTP sincronizado e ausência de cookie ou login automático nesse Hotspot. Drene contas do executor anterior antes da troca.

A autoridade D1 permite redescobrir a reserva inicial, prioriza cortes e emite uma permissão breve com nonce antes do login nativo. Conta criada em Evento começa desativada. O executor integrado espera um placeholder adicional `__FLASH_EVENT_RECOVERY_TOKEN__` correspondente à capacidade `FLASH_EVENT_RECOVERY_TOKEN` no Worker HML. A modalidade standalone já usa o token exclusivo `EVENT_DEVICE_KEY`. Nenhum valor ou configuração foi aplicado nesta revisão.

O candidato entra em manutenção revogatória com 512 registros de diário/quarentena, guarda ausente ou anomalias no diário. Capacidade é um critério conservador de entrada e deve ser medido em bancada. Nenhum tombstone é expurgado. A migração local `event-preview/nuvem/recuperacao-routeros-002.sql` é necessária em bases de Evento existentes antes de ativar a versão correspondente do Worker. O plano final e o relatório estrutural descrevem requisitos, critérios e limites do pacote.

### Descrição da entrega anterior

- Fonte standalone: `event-preview/nuvem/executor-bancada.rsc`. O builder `routeros/edge-eventos-hml.mjs` reutiliza o provisionamento, a consulta e o ACK compartilhados, com transporte coordenado HML. O caminho isolado permanece `/device/events/recover`; o edge usa `POST /device/recover?source=event`, restrito à origem HML, autenticação e admissão em modo Evento (nunca Pago/drenagem).
- Diário sem credenciais: entradas estáticas em address-list com namespace `fw80-journal-<id>`, uma lista por operação para evitar colisões de IP reutilizado com tombstones antigos. Não conectar esse namespace a regras de firewall. Comentário JSON posicional versionado (máximo 255 caracteres): versão, ID, evento, MAC, IP, prazo absoluto, claim, fase. Fases prepared, applied, confirmed, revoking, revoked. A fase confirmed evita ACK repetido em toda execução. Não há expurgo automático.
- O código relê e compara o diário após cada transição. Antes de qualquer criação/relogin, confirma identidade, DHCP/host e prazo. Senha recuperada somente da conta Hotspot existente com leitura efetiva `/ip/hotspot/user/get ... password`; ausência, máscara ou erro de acesso abortam sem expor conteúdo. Script e scheduler precisam de política sensitive além das permissões já existentes. Validar essa leitura em bancada sem imprimir a senha. Se já houver sessão física válida, não faz login nem reset.
- Reinício sem sessão física: obter claim de recuperação somente com cliente presente. Reusar a conta, resetar contadores, aplicar tempo restante e confirmar sessão; o vencimento original é aplicado também pela limpeza local. Tombstone precede o corte; uma revogação interrompida é retomada offline, sem restaurar acesso. A seleção de recuperação é circular e limitada a uma tentativa por ciclo. O guard impede execução duplicada do edge e concorrência com o executor legado.
- Pré-requisito de instalação: drenar eventos antigos pelo executor anterior e comprovar ausência de contas `flash-event:event80-*` não registradas; não usar este candidato para migrar contas sem diário. Não instalar os dois executores simultaneamente. A lista deve permanecer estática e sem timeout. Preservar a cópia de rollback original. Não apagar tombstones nem restaurar D1 antigo isoladamente.
- Limitações: suíte local e testes textuais não são parser real RouterOS. O readback confirma visibilidade da configuração, não garante flush atômico em perda súbita de energia; validar reboot normal e corte de energia em bancada. Confirmar limite de comentário, serialização JSON, list names, política sensitive, contador, ausência de cookie automático e expiração offline no firmware 7.21.4. Medir uso de memória/armazenamento e latência com muitos tombstones antes da produção. Validar relógio confiável após boot; o código rejeita epoch claramente inválido, mas não prova sincronismo NTP. Nenhum RSC importado ou publicado.
