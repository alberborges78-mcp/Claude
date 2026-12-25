# FlashWiFi Eventos — Portal configurável e correção do captive portal
Data: 23/12/2026
Ambiente: HML / RB750r2 / VLAN 80
Estado: investigação concluída; implementação local planejada; nenhum deploy ou alteração RouterOS nesta etapa.

## Diagnóstico confirmado
- O template público atual é `event-preview/nuvem/convidados-portal.html`.
- O HTML tem marca FlashWiFi, cores, mensagens, textos LGPD e campos fixos no próprio arquivo.
- O handler `createOpenGuests` em `convidados.mjs` injeta somente o nome do evento, URL da API e origem. Não há configuração visual por evento.
- O admin atual `admin-eventos.html` cadastra dados comerciais/operacionais do evento; não oferece editor do portal.
- Os registros do evento ficam em `event_admin_records` (id, name, client, place, starts, ends, method, total). Evitar alterar essa tabela com colunas posicionais: o INSERT atual usa VALUES e seria frágil.
- O diretório do captive portal de bancada é `event-preview/nuvem/hotspot-bancada-hml`.
  - `login.html` redireciona automaticamente para https://vai.sevenservicos-ap.com.br/.
  - `api.json` também aponta para esse endereço.
  - `rlogin.html` tem apenas fallback de redirecionamento.
- Portanto, a tela que o usuário vê na VLAN 80 não é ainda o novo portal de cadastro configurável.
- O perfil RouterOS identificado anteriormente é `perfil-bancada`, com `login-by` vazio. Não mexer no perfil Pago nem em perfis compartilhados.

## Escopo de configuração recomendado por evento
Persistir em tabela separada `event_portal_settings`, chaveada por event_id:
- Identidade: título exibido, nome do anfitrião/organização, texto de boas-vindas.
- Aparência: cor principal, cor de destaque, tema claro/escuro, URL de logo (HTTPS; domínio permitido), sem aceitar HTML/CSS livre.
- Conteúdo: texto do botão, instrução curta, aviso de privacidade e contato do controlador.
- Cadastro: nome, celular e e-mail obrigatórios; aceite de tratamento para acesso obrigatório; marketing opcional e desmarcado por padrão.
- Autenticação: confirmação de e-mail permanece posterior ao cadastro e não bloqueia a navegação, pois o convidado pode não ter internet antes da liberação.
- Campos técnicos de MAC/IP/desafio nunca aparecem no formulário.
- Defaults preservam a identidade FlashWiFi atual. Evento pode sobrescrever seus próprios dados, sem afetar outros eventos.
- Validar tamanho, caracteres, cores hexadecimais e URL HTTPS. Escapar texto no servidor; não permitir HTML/CSS fornecidos pelo operador.

## Implementação em etapas
1. Migração aditiva D1: criar `event_portal_settings` com FK para evento, campos limitados e timestamps. Sem alterar `event_admin_records`.
2. API administrativa autenticada: GET/PUT das configurações por evento; validar origem, UUID, limites e campos permitidos. Proteger alterações com as mesmas condições de sessão/admin já aplicadas no painel.
3. Interface no painel de eventos: ação "Configurar portal" em cada evento, editor com pré-visualização responsiva e botão salvar; permitir restaurar padrão.
4. Renderização pública: ler configuração do evento e injetar apenas valores validados no template, usando placeholders dedicados e escape; CSS dinâmico limitado a variáveis CSS validadas.
5. Testes: isolamento entre eventos, defaults, entradas maliciosas, URL/logo, preview, formulário obrigatório, marketing opcional, CSP, regressão cadastro e estado de sessão.
6. Captive portal VLAN 80: substituir redirecionamento genérico por fluxo de entrada adequado ao RouterOS, testar compatibilidade de login/captive detection e fluxo de desafio. Só depois aplicar em perfil exclusivo HML.

## Critérios de aceite
- Configuração salva para Evento A não muda Evento B nem Modo Pago.
- Portal público mostra marca/textos/cores do evento e permanece responsivo.
- Formulário coleta nome, celular e e-mail; cadastro e vínculo continuam funcionando.
- E-mail não é exigido para liberar a navegação; confirmação posterior.
- Marketing opcional, sem caixa pré-marcada.
- Captive portal não mostra página genérica nem redireciona para fluxo errado.
- Nenhum deploy em Production e nenhuma mudança no Worker Pago.

## Segurança / preservação
- Não incluir tokens, senhas, chaves ou dados pessoais neste documento.
- Nenhum segredo alterado nesta etapa.
- Nenhum deploy realizado.
- Nenhuma configuração RouterOS alterada.
- Modo Pago e D1 Pago preservados.
