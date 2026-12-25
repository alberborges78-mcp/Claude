# Implementação — Cadastro de convidados sem OTP externo

**Projeto:** FlashWiFi Eventos  
**Data:** 23/12/2026  
**Estado:** especificação técnica aprovada; implementação ainda não iniciada/publicada.  
**Escopo:** somente código e testes locais HML. Nenhum deploy, D1 remoto, secret, binding, Worker comercial ou MikroTik.

## Decisões de produto aprovadas
- Formulário obrigatório: nome, celular e e-mail.
- Acesso não depende de código por WhatsApp nem confirmação prévia de e-mail.
- Após validação local do cadastro, consentimentos e vínculo de dispositivo/evento, o motor compartilhado recebe pedido idempotente de concessão.
- Confirmação de e-mail é posterior, por link/token de uso único com expiração e hash persistido; nunca é requisito para navegar.
- Checkbox de marketing opcional, desmarcado por padrão.
- WhatsApp não participa do fluxo de autorização. Integração ZapZap permanece desabilitada no fluxo de convidados.
- Registrar consentimento de serviço (base/finalidade, versão dos termos, data/hora) separado de consentimento de marketing (finalidade, versão, data/hora, origem). Não condicionar acesso ao marketing.
- Permitir revogação/descadastro de marketing e registrar data/hora/origem. Não apagar registro de auditoria do consentimento anterior.
- E-mail informado não deve ser rotulado como verificado.

## Arquitetura e requisitos
1. Preservar motor único Pago/Eventos e todas as validações existentes de evento ativo, janela, MAC/IP, VLAN, dispositivo, sessão única, idempotência, fila, ACK e revogação.
2. Remover OTP WhatsApp como dependência do fluxo de convidados, sem remover ou quebrar utilitários ZapZap usados por outros fluxos.
3. Adicionar cadastro de convidado com email normalizado e validação sintática razoável; celular obrigatório em formato E.164 Brasil.
4. Adicionar ao schema de convidados campos para email, email_tag HMAC (não usar email em texto em logs), email_verified_at, marketing_consent, marketing_consent_at, marketing_consent_version, marketing_consent_source. Criar índices/deduplicação apenas após confirmar regra de negócio; não impor unicidade global de e-mail porque familiares podem compartilhar endereço.
5. Manter celular e e-mail em repouso somente onde necessários para prestação/contato autorizado. Nunca registrar PII em logs, URL ou mensagem de erro.
6. Criar fluxo de confirmação posterior do e-mail: token aleatório de alta entropia, armazenar somente hash, uso único, expiração, rate limit e vinculação ao convidado/evento. Token não concede nem revoga acesso. Reenvio invalidará token anterior. Não enviar até existir provedor de e-mail configurado e testável em HML; sem fallback para WhatsApp.
7. Painel de convidados deve exibir nome, celular, e-mail mascarado, situação de verificação e consentimento de marketing; filtros/exportação respeitando perfis e finalidade.
8. Para marketing futuro, usar somente contatos com consentimento explícito vigente; permitir descadastro simples em cada comunicação e sincronizar supressão.
9. Atualizar termos/aviso de privacidade, explicar controlador, finalidade, retenção, direitos e canal de contato. Não inventar dados do controlador; reutilizar dados oficiais já cadastrados ou deixar pendência explícita.
10. Migration aditiva e reversível; backup e validação local antes de qualquer execução remota. Não migrar D1 remoto nesta fase.

## Testes obrigatórios
- Formulário exige nome, telefone, e-mail e aceite de serviço.
- Marketing opcional começa false; recusa marketing não bloqueia acesso.
- Cadastro sem rede externa/WhatsApp consegue chegar ao fluxo de concessão.
- Convidado com e-mail não verificado pode navegar.
- E-mail inválido é rejeitado.
- Tokens de confirmação: expiração, uso único, replay, reenvio, rate limit e vínculo correto.
- PII não aparece em logs, URL, erro ou telemetria.
- Repetição do POST não cria sessões/concessões duplicadas.
- Evento pausado/encerrado não aceita novo cadastro.
- Revogação do evento não afeta sessões Pago ou outro evento.
- ZapZap não é chamado em nenhum caminho do fluxo simplificado.
- Suite completa e regressão Pago/Eventos.

## Critérios de aceite
- Testes unitários e integração locais aprovados.
- Migração local testada em banco descartável e rollback testado.
- Relatório de diff, arquivos alterados, riscos e comandos de homologação produzido.
- Nenhum deploy ou alteração remota sem autorização específica posterior.
- Primeiro teste físico em RB750r2 somente após a revisão do diff e snapshot/isolamento da bancada.

## Ordem de execução
A. Backup local dos arquivos-alvo e inventário de schema/rotas.  
B. Implementar migração aditiva e serviço de cadastro sem OTP.  
C. Implementar captura de email e consentimentos separados.  
D. Implementar estado de verificação posterior (sem envio real até provedor HML).  
E. Atualizar painel de convidados e textos de privacidade.  
F. Testes focados, regressão completa, inspeção do diff e relatório.  
G. Homologação HML controlada sem WhatsApp.  
H. Só então solicitar autorização para deploy HML e teste físico.

## Arquivos identificados na inspeção inicial
- `event-preview/nuvem/convidados.mjs`
- `event-preview/nuvem/convidados.sql`
- `event-preview/nuvem/convidados-portal.html`
- `event-preview/nuvem/convidados-admin.html`
- `event-preview/nuvem/convidados.test.mjs`
- `event-preview/nuvem/worker-web.mjs` e `worker.mjs` (roteamento)
- `event-preview/nuvem/wrangler.homologacao.toml` e manifestos isolados HML

## Risco conhecido do código atual
O fluxo atual condiciona o prosseguimento do convidado à flag ZapZap e ao envio do código. Quando `send=false`, retorna `bound_no_send` e não cria a sessão. Não basta desligar a flag; é necessária uma nova transição segura de cadastro para concessão, preservando todos os guards do motor.
