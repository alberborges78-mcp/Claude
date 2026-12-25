# RELATÓRIO DE AUDITORIA — FORMULÁRIO CAPTIVE EVENTOS HML
**Data:** 24/12/2026  
**Projeto:** C:\Users\Alecrim\Claude\Flashwifi  
**Worker:** flashwifi-eventos-hml-1214  
**Coordenador:** flashwifi-api-homologacao  
**Evento inspecionado:** HML Evento São João 175924  
**ID:** d2d67b68-47f6-4a92-a650-cd003e901aed  
**Escopo:** somente leitura, análise de código e testes automatizados. Sem cadastro real, alteração de evento ou deploy.

## 1. Resultado executivo

O formulário e as regras de cadastro estão implementados e cobertos por testes automatizados. O teste funcional real de cadastro não foi executado porque o evento inspecionado está programado para 15/01/2027 20:00 a 16/01/2027 01:00 (horário de Belém) e, portanto, ainda não está disponível.

O endpoint coordenado de sessão respondeu HTTP 200 com `{"status":"scheduled"}`. Não foi criado participante, sessão ou registro de cadastro nesta verificação.

## 2. Formulário público observado

GET público:
`https://flashwifi-eventos-hml-1214.alberborges78.workers.dev/convidados/d2d67b68-47f6-4a92-a650-cd003e901aed`

Resultado:
- HTTP 200; HTML 9.530 bytes.
- Formulário `#register` presente.
- Campos obrigatórios:
  - Nome: required, minlength 2, maxlength 100, autocomplete name.
  - Celular com DDD: type tel, required, maxlength 22, autocomplete tel.
  - E-mail: type email, required, maxlength 254, autocomplete email.
  - Aceite de uso dos dados para habilitar/administrar acesso Wi-Fi: checkbox required.
- Não existe campo de marketing no formulário público atual.
- A UI não oferece consentimento promocional; o código persiste marketing_consent=0 por padrão.
- O formulário começa oculto até a consulta do estado do evento/dispositivo.
- Estados e mensagens de UI incluem bind, register, waiting, closing, active, paused, closed, scheduled, disabled, limited, invalid_form e error.
- O navegador armazena token/prova em sessionStorage, com chave por evento. A prova recebida via fragmento é removida do endereço com history.replaceState.

## 3. Validação no servidor e proteções

Inspeção de `event-preview/nuvem/convidados.mjs`:
- Nome normalizado e validado (2 a 100 caracteres, bloqueia controles e caracteres de marcação).
- Telefone normalizado e validado para celular brasileiro com DDD.
- E-mail normalizado em minúsculas e validado quanto a tamanho e formato.
- Aceite de termos obrigatório.
- Prova criptográfica vinculada à sessão, evento, época e aparelho; prova expira em até 300 segundos.
- POST exige origem correta e contexto same-origin no fluxo dedicado; no modo coordenado o Worker encaminha ao coordenador com origem do portal validada.
- Cadastro só é aceito quando evento está ativo e dentro da janela de início/fim.
- Verifica vínculo do aparelho e evita duplicidade por sessão, MAC, e-mail e telefone.
- Cadastro cria sessão em estado pending e registro do convidado; não declara acesso liberado até confirmação/ACK do executor.
- Respostas de estado distinguem waiting, active, closing e closed.

## 4. Testes automatizados

Executado no computador Arte:
`node --test .\event-preview\nuvem\convidados.test.mjs`

Resultado: **67/67 aprovados, zero falhas**.

A suíte inclui:
- validação de campos inválidos;
- aceite obrigatório;
- prova vinculada ao aparelho/sessão;
- idempotência de submissões repetidas;
- prevenção de duplicidade por telefone, e-mail e MAC;
- cadastro coordenado sem OTP;
- espera por ACK antes de declarar acesso ativo;
- isolamento Eventos/Pago;
- comportamento de pausa, encerramento e revogação;
- mascaramento de telefone/e-mail no endpoint de listagem;
- carrossel público e CSP.

## 5. Painel de convidados: comportamento identificado no código

Endpoint GET `/admin/events/convidados/lista?evento={id}`:
- combina registros do cadastro novo e registros legados;
- retorna no máximo 50 convidados por página, com cursor `depois`;
- mascara telefone e e-mail;
- informa verificação de e-mail, consentimento de marketing e estado da sessão;
- distingue cadastro (registration=1) do fluxo legado.

A inspeção visual runtime da página de convidados não foi concluída: a ferramenta de automação do navegador recusou a execução por falta de créditos. Nenhuma ação de escrita foi tentada no painel.

## 6. Bloqueio encontrado para uso público

O aviso de privacidade atualmente renderizado contém expressamente:
"Identificação do controlador, prazo de retenção e canal para exercer direitos de acesso, correção e exclusão estão pendentes de confirmação para o uso público."

Isso é um **bloqueio para lançamento público**, não para continuar testes internos HML. Não inventar controlador, prazo de retenção ou contato. Antes de abrir o serviço a convidados reais, definir:
1. nome empresarial/legal do controlador;
2. prazo ou critério de retenção dos dados;
3. canal oficial para solicitações LGPD (e-mail, telefone ou URL);
4. texto final do aviso e da finalidade do tratamento.

## 7. Próximo passo para teste funcional real

O evento São João está futuro. Para testar o envio do formulário, persistência no D1 HML, criação pending, ACK e painel sem alterar eventos já cadastrados, recomenda-se criar um **novo evento temporário de homologação**, separado e claramente identificado, com janela curta e futura no momento do teste. Preservar todos os eventos existentes e o histórico. O cadastro de teste deve usar dados fictícios controlados, não dados de terceiros.

A criação desse evento altera o D1 HML e o estado de eventos. Não foi feita nesta auditoria; aguarda autorização específica.

## 8. Integridade e segurança

- Nenhum cadastro submetido.
- Nenhuma sessão criada.
- Nenhum evento criado ou alterado.
- Nenhum registro removido.
- Nenhuma migration ou deploy.
- Nenhuma alteração em D1/R2/Worker de Production.
- Nenhuma alteração no Modo Pago, MikroTik, firewall ou WAN.
- Sessão Severino atual aberta para a obra FlashWiFi; sem operações coordenadas pendentes no encerramento desta auditoria.

## 9. Próxima ação

Solicitar autorização para criar um evento HML temporário e isolado, apenas para testar o formulário ponta a ponta. Em paralelo, recolher os dados legais de privacidade antes de qualquer lançamento público.

**Conclusão:** formulário tecnicamente consistente em código e testes; cadastro real aguarda janela ativa HML. O aviso LGPD contém campos pendentes que precisam ser definidos antes de uso público.
