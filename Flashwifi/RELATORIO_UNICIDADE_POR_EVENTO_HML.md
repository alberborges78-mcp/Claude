# FlashWiFi — unicidade de cadastro por evento na HML

23/12/2026, UTC−03. Alteração preparada no workspace para o Worker e o D1 `flashwifi-eventos-hml-1214`. O D1 HML foi consultado exclusivamente por SELECTs de esquema e contagens agregadas. A versão observada foi `dd139cf9-5366-4eca-94d3-42c6a44fd73f` com 100% do tráfego.

## Diagnóstico inicial

| Componente | Estado encontrado |
| --- | --- |
| Reserva da obra | O Severino listou uma sessão anterior expirada e zero operações. A abertura regular concedeu uma nova sessão própria para esta tarefa. Nenhuma sessão alheia foi assumida. |
| D1 Eventos HML | UUID `4eb5d268-6309-44c4-ab25-0fa270b08623`. O cadastro sem OTP tinha chave por `access_id`, índice administrativo `(event,access_id)` e unicidade em `(event,sid,epoch)`. Já havia `email_tag`, mas sem índice único por evento. Faltavam `phone_tag` e um campo de MAC de cadastro. |
| Sessões e fluxo legado | O índice `event_cloud_device_client_open` protege sessões não fechadas por dispositivo e MAC. Ele não limita o histórico de inscrições de um evento. `event_open_codes` já armazena HMAC de telefone e restringe evento com telefone, MAC e SID no fluxo OTP. |
| Registros existentes | Um cadastro sem OTP e uma sessão correspondente ainda aberta no momento da leitura. Três registros históricos em `event_open_guests`, todos com código histórico ligado por `event` e `access_id`. O único cadastro sem OTP ainda tinha telefone completo no campo de consentimento histórico. Nenhum grupo duplicado de e-mail normalizado, `email_tag`, MAC ou telefone completo histórico apareceu entre os cadastros sem OTP. Nenhum cadastro sem OTP estava órfão de sessão. Valores pessoais ficaram fora da saída. |
| Recuperação e interface | A recuperação anterior dependia do SID. Após troca de contexto do navegador, um aparelho com prova válida podia ver o formulário e só encontrar um bloqueio depois de enviar. O formulário publicado anteriormente já havia removido marketing, mas o backend ainda aceitava opt-in por requisição direta. |
| HMAC | Confirmada apenas a presença nominal de `EVENT_PORTAL_HMAC` e `EVENT_OPEN_BIND_KEY` no Worker Eventos HML. A implementação existente usa Web Crypto HMAC-SHA-256. O e-mail passa por normalização de caixa e espaços antes do cálculo do `email_tag`. |

## Arquivos examinados

- Fluxo de cadastro, validação, sessão, bridge e autoridade de fila em `event-preview/nuvem/`. [Cadastro](event-preview/nuvem/convidados.mjs) · [Ponte HTTPS](event-preview/nuvem/vinculo-bancada.mjs) · [Edge privado](event-preview/nuvem/shared-edge.mjs) · [Recover](event-preview/nuvem/recuperacao-eventos.mjs) · [Fila](event-preview/nuvem/fila.mjs)
- Migrações existentes, vínculos de sessão e código da assinatura. [Cadastro sem OTP](event-preview/nuvem/convidados-sem-otp.sql) · [Cadastro legado](event-preview/nuvem/convidados.sql) · [Sessões de Evento](event-preview/nuvem/eventos.sql) · [HMAC](event-preview/nuvem/portal-nuvem.mjs)
- Superfície pública, fluxo privado, testes e evolução anterior da interface. [Portal](event-preview/nuvem/convidados-portal.html) · [Worker Eventos](event-preview/nuvem/worker-web.mjs) · [Testes](event-preview/nuvem/convidados.test.mjs) · [Ajuste de marketing](RELATORIO_AJUSTE_REMOVER_ACEITE_MARKETING_HML.md)

## Implementado

A migração incremental adiciona `phone_tag` e `device_mac`. Os índices únicos são `event_open_reg_event_phone(event,phone_tag)`, `event_open_reg_event_email(event,email_tag)` e `event_open_reg_event_mac(event,device_mac)`. Telefone e MAC usam índices parciais para tolerar registros históricos sem a informação. A trigger de inserção exige os dois valores novos e confere a correspondência do MAC com a sessão do mesmo evento. O backfill de MAC usa a sessão associada. O backfill de telefone utiliza somente um HMAC já existente quando houver um código confiavelmente ligado àquele cadastro. O nome fica livre para repetição. [Migração 003](event-preview/nuvem/convidados-unicidade-003.sql)

O cadastro verifica SID, telefone, e-mail e MAC dentro do `INSERT … SELECT` que cria a sessão. A sessão e o cadastro são escritos no mesmo `D1.batch()`. Os índices protegem a unicidade por evento no banco e a falha do lote desfaz a sessão. Conflitos de telefone ou e-mail, assim como impedimentos de admissão, recebem a mesma resposta genérica. Os registros legados de OTP concluído também são considerados quando há MAC ou tag de telefone vinculados ao acesso. A disponibilidade da janela, a exclusividade entre eventos simultâneos no mesmo equipamento e as regras de sessões abertas continuam fazendo parte da admissão. [Transação de cadastro](./event-preview/nuvem/convidados.mjs#L290) · [Transações D1](https://developers.cloudflare.com/d1/observability/find-expensive-queries/)

O `phone_tag` é HMAC-SHA-256 do telefone brasileiro em formato canônico `+55…`, com o evento e o domínio `phone` dentro da mensagem autenticada. O segredo persistente reutilizado é `EVENT_PORTAL_HMAC`. O formato é compatível com o HMAC histórico de OTP. O `email_tag` mantém a mesma chave, normalização, escopo `registration-email` e formato. O telefone completo não é gravado em novas estruturas nem em novos consentimentos. A inscrição nova guarda máscara e HMAC. Um telefone completo que já exista no campo histórico de marketing pode ser comparado para admissão no mesmo evento. Ao retirar um consentimento histórico, o fluxo apaga esse valor completo como antes e conserva a proteção pela tag, quando a fonte canônica estiver disponível. O formulário mantém o aceite de acesso obrigatório e não oferece marketing. Requisições antigas que ainda enviam `marketing: true` não criam consentimento novo. [Normalização](./event-preview/nuvem/convidados.mjs#L94) · [Retirada histórica](./event-preview/nuvem/convidados.mjs#L186) · [Portal](event-preview/nuvem/convidados-portal.html)

Para recuperação, o SID assinado continua consultando a solicitação própria. Um navegador com SID novo precisa apresentar prova válida do bridge, vinculada ao evento, à época e ao novo SID. O MAC usado para recuperar vem da prova do MikroTik. O caminho de recuperação devolve somente `waiting`, `active`, `closing` ou `closed`, sem transferir o cadastro para o novo SID e sem expor consentimento, identificadores de acesso ou dados pessoais. O botão **Atualizar** consulta o estado e mantém o formulário oculto quando existe solicitação. Se a prova curta expirar, a interface volta à confirmação do aparelho. Uma inscrição pendente continua esperando o ACK para aparecer como ativa. A recuperação nunca cria nova concessão. [Recuperação](./event-preview/nuvem/convidados.mjs#L244) · [Atualização no portal](./event-preview/nuvem/convidados-portal.html#L101)

### Arquivos modificados e adicionados

| Arquivo | Alteração |
| --- | --- |
| `event-preview/nuvem/convidados.mjs` | Validação, transação de inscrição, HMAC, recuperação e preservação da retirada histórica. |
| `event-preview/nuvem/convidados-portal.html` | Mensagem genérica, prova preservada durante consulta e botão Atualizar nos estados pertinentes. |
| `event-preview/nuvem/shared-edge.mjs` | Prontidão exige as colunas novas. |
| `event-preview/nuvem/convidados.test.mjs` | Regressão dos fluxos atuais e cinco testes novos de unicidade, concorrência, migração/reversão e interface. |
| `event-preview/nuvem/convidados-unicidade-003.sql` | Migração nova. SHA-256 `b80c0a4c80a29c177846010eae1e755fbce6d91e7492c2235753397e1ff77f19`. |
| `event-preview/nuvem/rollback-convidados-unicidade-003.sql` | Reversão funcional. SHA-256 `465d2356ae2081a46171bdae57ee18258b076d3679e4534d66c569285080f113`. |

As cinco fontes existentes examinadas com potencial de alteração foram copiadas antes da edição para `backups/unicidade-evento-hml-antes-20261223-224630/`, preservando seus caminhos relativos. Os hashes foram comparados na cópia. `convidados-sem-otp.sql` ficou idêntico ao backup. Os manifestos, o Worker Pago e os artefatos RouterOS ficaram fora da alteração.

## Testado

- `npm.cmd test` aprovado com **244 testes Node** e **13 testes Python**. O teste dedicado de modalidade passou separadamente. Total **258 verificações aprovadas**. O agente Python emitiu um `ResourceWarning` conhecido de HTTP 400 simulado e passou.
- Na suíte de convidados, **64 aprovados**. Cobertura de telefone em formatos diferentes, e-mail com caixa e espaços, mesmo MAC com os dois contatos trocados, todos distintos com mesmo nome, reuso separado de telefone/e-mail/MAC em outro evento e envios simultâneos com o mesmo telefone ou o mesmo e-mail. Os casos concorrentes deixaram um cadastro e uma única sessão.
- Recuperação pendente e ativa com SID original e com prova de outro navegador associada ao mesmo MAC. Prova de outro SID foi recusada. Ausência de prova e mero conhecimento dos contatos não recuperaram a solicitação. O JavaScript do botão Atualizar foi exercitado em DOM simulado. 
- A migração conservou um cadastro mascarado sem atribuir telefone por inferência. Foram verificadas as três restrições únicas, preservação de registros e tags no rollback repetido, e integridade referencial. Uma falha de gravação do cadastro reverteu a sessão no SQLite descartável.
- Regressões de cadastro sem OTP/ZapZap, marketing, confirmação de e-mail, isolamento de Pago, Pix e acesso manual passaram. O teste de marketing confirmou que um opt-in enviado pela API é ignorado no cadastro novo e que a retirada de consentimento histórico continua funcionando. Não houve chamadas a provedores reais nos testes.

## Homologado

Nenhuma homologação física nesta entrega. Os testes exercitaram SQLite descartável, respostas de bridge simuladas e handlers locais. O esquema, os índices e a reserva operacional foram conferidos por leitura.

## Pendente

1. **Histórico sem telefone recuperável.** Se o cadastro antigo tem só máscara e nenhum HMAC ligado, seu `phone_tag` permanece nulo. A unicidade de e-mail e MAC continua aplicável. A máscara não fornece evidência suficiente para bloquear um telefone. Mesmo MAC privado pode mudar, por isso a prova de aparelho não substitui as chaves de contato.
2. **Segredo persistente.** A troca de `EVENT_PORTAL_HMAC` afeta tags e tokens já emitidos. Qualquer rotação exige plano de compatibilidade para contatos históricos. A inspeção confirmou o nome do segredo e não verificou seu valor.
3. **Janela de aplicação.** A leitura encontrou uma solicitação aberta. Antes de qualquer publicação ou migração futura autorizada, confirmar reserva, alvo pelo UUID, versão ativa, contagens, duplicidades normalizadas, formato dos tags ligados, coerência de MAC e estado das sessões. Drenar em janela aprovada, suspender novas inscrições durante a transição e guardar backup restaurável do D1 HML. Se houver conflitos históricos, interromper o lote e preservar as linhas para decisão explícita.
4. **Ordem futura.** Testar primeiro em cópia descartável do esquema, aplicar só a migração 003 ao D1 Eventos HML em mecanismo transacional, conferir os três índices, a trigger e as contagens. Publicar apenas o Worker Eventos HML em operação autorizada. A trigger recusa inscrições do Worker anterior que não enviem as chaves novas, por isso a janela com admissão suspensa é necessária. Após validar o caminho HML e o executor em sua própria janela de aceite, repetir as provas com dois aparelhos na VLAN 80. [Migração de D1](https://developers.cloudflare.com/workers/wrangler/commands/d1/)
5. **Reversão.** Suspender novas inscrições e guardar o estado atual. Coordenar a reversão da versão HML com o SQL de rollback, que remove os três índices e a trigger e preserva colunas, tags, sessões e cadastros. O Worker anterior volta a admitir conforme as regras antigas. Novas duplicidades podem surgir depois da reversão. Para reaplicar, auditar conflitos, preencher os MACs e tags recuperáveis que faltarem e recriar os índices e a trigger. As colunas permanecem e o lote completo de `ALTER TABLE` deve ser aplicado uma única vez. [Rollback](event-preview/nuvem/rollback-convidados-unicidade-003.sql)

Nenhum deploy, migração remota, importação ou ativação RouterOS, alteração de firewall ou mudança de modalidade foi executado.
