# FLASHWIFI — PLANO DE CONTINUIDADE DA OBRA
## Modo Eventos configurável, captive portal e executor HML

**Data:** 23/12/2026  
**Projeto:** `C:\Users\Alecrim\Claude\Flashwifi`  
**Ambiente de trabalho:** HML, RB750r2, RouterOS 7.21.4, VLAN 80  
**Arquivo-base de contexto:** `CHECKPOINT_MESTRE_FLASHWIFI_EVENTOS_2026-12-23.md`  
**Auditoria do executor:** `RELATORIO_AUDITORIA_ETAPA2_EXECUTOR_HML.md`  
**Estado deste plano:** aprovado como roteiro de trabalho; não autoriza importação, ativação, deploy ou mudanças críticas.

---

## 1. Objetivo da continuidade

Concluir a construção e homologação do **Modo Eventos da FlashWiFi**, com portal cativo configurável por evento, cadastro de convidados sem OTP/ZapZap, identificação confiável do aparelho e autorização de navegação controlada pelo MikroTik.

O foco imediato é voltar ao **teste do captive portal na rede FLASHWIFI BANCADA**. O executor nativo é uma dependência para a liberação real de internet, mas não deve paralisar os testes visuais e de fluxo que podem ser realizados com segurança.

## 2. Regras que não mudam

- Trabalhar exclusivamente na homologação e na bancada VLAN 80.
- Não modificar o Modo Pago, o Worker de produção, o D1 de produção, o perfil `perfil-flash` nem os executores comerciais.
- Não redirecionar executores de produção para HML.
- Não habilitar navegação WAN genérica.
- Não apagar histórico, dados, sessões ou configurações existentes.
- Fazer backup antes de qualquer alteração.
- Para toda mudança no RouterOS, manter inventário, plano de rollback e verificação posterior.
- Não considerar teste simulado, compilação ou dry-run local como homologação física.
- Não importar, ativar scripts, alterar regras críticas, mudar modalidade operacional ou fazer deploy sem autorização explícita do responsável.
- Nunca registrar tokens, senhas, chaves, dados pessoais de convidados ou conteúdo sensível nos relatórios.

## 3. Estado conhecido no último checkpoint

### Portal e painel

- Editor de portal por evento implementado no Worker Eventos HML.
- Configuração individual por evento: título, marca/anfitrião, boas-vindas, tema, cores, logomarca por URL HTTPS, texto do botão e informações de privacidade/contato.
- Pré-visualização responsiva, validações, escape de HTML e persistência em `event_portal_settings` no D1 exclusivo de Eventos HML.
- Cadastro planejado sem OTP: nome, celular, e-mail e aceite obrigatório para acesso; marketing opcional.
- Worker Eventos HML publicado. A última versão anotada no checkpoint é `c71bf680-f03b-4f2b-9cc1-4d20e6ce0ac7`.
- Painel HML possui controle de modalidade com transição protegida. O estado registrado no checkpoint era Eventos ativo, revisão 2. Deve ser revalidado antes de qualquer operação.
- O evento cortesia anterior tinha prazo definido em 23/12/2026; não presumir que continua vigente. Criar novo evento de teste pelo painel, se necessário, após conferir o estado atual.

### MikroTik e captive portal

- RB750r2, RouterOS 7.21.4.
- SSID de bancada: FLASHWIFI BANCADA.
- Interface: `vlan80-bancada`; Hotspot: `hotspot-bancada`; rede: `10.88.80.0/24`; gateway anotado: `10.88.80.1`.
- Perfil dedicado anteriormente associado: `perfil-eventos-config-hml`.
- Pasta de arquivos: `flash/hotspot-eventos-config-hml`.
- Arquivos instalados: `login.html`, `rlogin.html` e `api.json`.
- Ponte HTTPS da bancada: `bancada-flashwifi.sevenservicos-ap.com.br`, encaminhada ao PC Arte em `10.88.10.199:443`. Disponibilidade atual precisa ser verificada.
- As regras de WAN final permaneceram bloqueadas intencionalmente.
- O último checkpoint registrou zero hosts e zero sessões, mas esse estado é antigo e deve ser consultado novamente.

### Executor HML

- O lote local foi preparado com executor, guarda e rollback exclusivos para Eventos HML.
- A auditoria reproduziu 253 verificações locais, confirmou seis hashes e confirmou dry-run local do coordenador.
- **Parecer atual: REPROVADO para importação ou ativação do lote existente.**
- Bloqueio 1: rollback pode deixar sessões ativas se falhar a gravação da quarentena após desagendar a guarda.
- Bloqueio 2: o filtro `authorized=$authorized` usa nome reservado do RouterOS e não garante distinguir corretamente o estado pré e pós-login.
- Parser da RB750r2 e homologação física ainda não foram comprovados.
- Não importar nem ativar os artefatos atuais. Corrigir, testar e auditar um novo lote primeiro.

## 4. Plano de execução por etapas

### ETAPA 0 — Retomada e fotografia do estado atual (somente leitura)

1. Ler este plano, o checkpoint mestre, a auditoria da Etapa 2 e o plano do executor.
2. Verificar conexão do Desktop Commander e acesso à pasta do projeto.
3. Verificar, sem escrita: estado do Worker Eventos HML, modalidade, evento vigente, sessões, disponibilidade da ponte HTTPS e estado atual da VLAN 80.
4. Na RB, consultar somente leitura: identidade, versão, recursos, Hotspot, perfil atribuído, arquivos, hosts, sessões, scripts, schedulers e regras relevantes da VLAN 80.
5. Confirmar que os três executores comerciais continuam intactos e apontando para produção.
6. Não repetir migrações, deploys, instalação de arquivos ou script de ativação.
7. Registrar divergências entre estado real e checkpoints.

**Aceite:** fotografia atual documentada, sem alterações operacionais.

### ETAPA 1 — Retomar o teste do captive portal (prioridade imediata)

1. Confirmar que existe evento HML vigente e publicado. Se não existir, preparar o cadastro de um novo evento cortesia pelo painel, mas não alterar modalidade sem autorização.
2. Confirmar que a ponte HTTPS está online e que o certificado é válido.
3. Com o celular conectado à rede FLASHWIFI BANCADA, verificar abertura automática do captive portal.
4. Conferir título, marca, mensagem, cores, logomarca, texto do botão e responsividade.
5. Conferir a presença dos campos nome, celular e e-mail, o aceite obrigatório e a opção de marketing desmarcada por padrão.
6. Confirmar que não existe etapa de OTP ou envio ZapZap.
7. Ao tocar em CONECTAR À INTERNET, observar a resposta do portal e os pedidos de rede. Ainda não declarar navegação aprovada.
8. Conferir no MikroTik a correspondência real entre DHCP lease, MAC/IP e host do Hotspot. Não confiar em MAC/IP enviado pelo navegador como prova.
9. Se houver falha, localizar a camada exata: captive portal, DNS, DHCP, TLS, ponte, Worker, API ou prova do dispositivo. Corrigir primeiro a causa; não abrir a WAN inteira para contornar.
10. Registrar telas/estados e resultados sem coletar dados pessoais desnecessários.

**Aceite:** portal abre corretamente, personalização é exibida, formulário e fluxo sem OTP são confirmados e o aparelho é identificado por evidência do MikroTik. A navegação pode continuar bloqueada até o executor estar aprovado.

### ETAPA 2 — Corrigir o executor HML reprovado

Trabalhar localmente primeiro, sem importar ou ativar na RB.

**2A. Corrigir o rollback**
- Redesenhar a ordem de corte para que uma falha de persistência/quarentena não deixe a guarda desativada e sessões autorizadas residuais.
- Tratar erro por conta/por sessão, continuar o processamento dos demais itens e registrar falha explícita.
- Implementar verificação posterior de cada ação: quarentena, conta desabilitada, sessão encerrada e resultado do corte.
- Garantir que a guarda continue ativa até que o mecanismo alternativo de corte esteja efetivamente pronto e verificado.
- Definir comportamento seguro se o próprio RouterOS estiver sem flash, sem permissão ou com objetos divergentes.
- Garantir idempotência e repetição segura. Não remover histórico nem apagar objetos de quarentena.

**2B. Corrigir a identificação Hotspot**
- Remover a ambiguidade do identificador local `authorized`.
- Usar variáveis locais com nomes não reservados e comparação explícita, sem depender de resolução ambígua de propriedades dentro de `where`.
- Provar com casos distintos o host antes do login e depois do login, cruzando MAC, IP, lease DHCP e estado de autorização real retornado pelo RouterOS.
- Não presumir que uma sintaxe válida localmente seja válida no RouterOS.

**2C. Regressão e novo lote**
- Acrescentar testes de falha ao gravar quarentena, falha parcial, falta de flash, permissão negada, múltiplas sessões e repetição de rollback.
- Acrescentar testes do host não autorizado, host autorizado, MAC/IP divergente, lease expirado e sessão removida.
- Reexecutar toda a suíte existente, incluindo regressão do Modo Pago e isolamento das filas.
- Gerar novamente os seis artefatos, manifesto SHA256, dry-run local e plano de rollback.
- Comparar o novo lote com o reprovado e explicar cada diferença.

**Aceite:** nenhum bloqueio crítico/alto aberto; testes reproduzíveis; hashes novos; relatório de auditoria atualizado. Ainda não é autorização de importação.

### ETAPA 3 — Parser e preparação de janela na RB750r2

Somente após revisão do novo relatório e autorização explícita.

1. Fazer novo inventário e backup da RB.
2. Confirmar espaço, memória, versão, NTP, certificado, permissões e ausência de colisões.
3. Transferir apenas arquivos inertes de parser, sem segredos.
4. Executar exclusivamente `dry-run` com `verbose=yes`, após confirmar a sintaxe disponível no RouterOS 7.21.4.
5. Conferir logs, contagem de objetos e ausência de alteração de configuração.
6. Se houver qualquer erro, parar e corrigir localmente. Não importar fonte ativa.

**Aceite:** parser da RB conclui sem erro e a configuração permanece inalterada.

### ETAPA 4 — Importação controlada e ativação HML

Exige autorização explícita separada.

1. Provisionar segredos exclusivos HML pelo canal seguro, sem exibi-los ou registrá-los em relatório.
2. Confirmar que fila/ACK e recovery/permit usam credenciais separadas e que nenhuma é aceita como credencial comercial.
3. Importar scripts com nomes e namespaces exclusivos da bancada, inicialmente sem schedulers ativos.
4. Conferir proprietário, permissões mínimas, conteúdo, hashes e escopo.
5. Criar schedulers desabilitados; validar intervalos e concorrência.
6. Ativar primeiro a guarda, comprovar heartbeat e comportamento offline.
7. Ativar o executor apenas em janela autorizada, mantendo a WAN final bloqueada.
8. Observar fila, ACK, journal, concessão e revogação com aparelho de teste.

**Aceite:** executor e guarda HML operam somente no hotspot-bancada; executores Pago permanecem inalterados.

### ETAPA 5 — Liberação de navegação e homologação física

Exige autorização específica para regras críticas de firewall/WAN.

1. Habilitar somente regras necessárias a convidados autorizados, com origem, destino, interface e estado de conexão estritamente limitados.
2. Nunca habilitar WAN genérica.
3. Testar cadastro sem OTP em Android e iPhone.
4. Provar identidade do aparelho pelo MikroTik, concessão e sessão.
5. Testar dois aparelhos simultâneos.
6. Validar navegação real, expiração, encerramento pelo painel e revogação.
7. Simular indisponibilidade da ponte, perda de ACK, timeout, reboot e relógio dessincronizado.
8. Confirmar zero sessões próprias, fila reconciliada e evento encerrado.
9. Validar retorno auditado ao modo Pago da HML, sem tocar na produção.
10. Confirmar operação e contingência sem depender permanentemente do PC Arte.

**Aceite:** fluxo completo homologado em aparelhos reais, com evidências e sem regressão do Pago.

## 5. Papéis e fluxo de trabalho

- **Codex Desktop:** executor principal no workspace local; inspeciona, implementa, testa, gera artefatos e relatórios.
- **ChatGPT:** arquitetura, revisão independente, fiscalização dos relatórios, identificação de riscos e definição da próxima etapa.
- **Desktop Commander:** acesso direto ao computador para leitura/verificação de arquivos e operações locais autorizadas; não deve competir com o Codex editando simultaneamente os mesmos arquivos.
- **Severino:** governança e controle de sessão da obra.

Trabalhar uma etapa por vez. O Codex deve sempre gerar um relatório Markdown no caminho exato especificado na instrução. O ChatGPT tentará ler o relatório diretamente do diretório pelo Desktop Commander; não pedir ao usuário que envie o arquivo se o acesso estiver disponível.

### Relatórios obrigatórios

Cada etapa deve gerar relatório próprio, por exemplo:
- `RELATORIO_ETAPA0_ESTADO_ATUAL.md`
- `RELATORIO_ETAPA1_CAPTIVE_PORTAL.md`
- `RELATORIO_CORRECOES_EXECUTOR_HML.md`
- `RELATORIO_AUDITORIA_NOVO_LOTE_HML.md`
- `RELATORIO_PARSER_RB750R2.md`
- `RELATORIO_HOMOLOGACAO_EVENTOS_HML.md`

Todo relatório deve separar **Implementado**, **Testado**, **Homologado** e **Pendente**, indicar arquivos e linhas, comandos executados, evidências, hashes quando aplicável, riscos, alterações operacionais realizadas e próximo passo. Se nada foi alterado operacionalmente, declarar isso expressamente.

## 6. Ponto exato de retomada

A próxima ação é executar a **ETAPA 0, somente leitura**, e em seguida retomar a **ETAPA 1, captive portal**, com o celular na rede FLASHWIFI BANCADA.

Não iniciar agora a correção do executor nem qualquer alteração RouterOS antes de confirmar a tela e o estado atual da bancada. A correção do executor é a etapa seguinte, em paralelo lógico, mas não deve interromper a validação visual do portal.

## 7. Critério de conclusão da obra

A obra só poderá ser considerada concluída quando:
- Portal configurável por evento estiver funcional e responsivo.
- Cadastro sem OTP estiver homologado.
- Identificação MAC/IP estiver comprovada no MikroTik.
- Executor e guarda HML estiverem validados na RB750r2.
- Navegação for liberada apenas após autorização válida.
- Android e iPhone e dois dispositivos simultâneos forem testados.
- Encerramento e revogação pelo painel forem comprovados.
- Produção Pago permanecer sem alteração e passar por regressão.
- Documentação, backups, hashes e rollback estiverem atualizados.

**Resumo executivo:** primeiro voltar ao captive portal e validar o que o convidado vê e faz; depois corrigir o executor reprovado; então validar parser, importar/ativar com autorização e concluir a navegação real. Não inverter essa ordem.
