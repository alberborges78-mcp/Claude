# FlashWiFi · Modo Evento no painel de homologação

14/12/2026

[Abrir painel de homologação](https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/) → **Modo Evento** → **Meus eventos, contratos e recebimentos**. O [acesso direto ao cadastro](https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/cadastro/) solicita o mesmo login administrativo.

## Mudanças

- O cadastro reaproveita os formulários, a identidade visual e as regras de moeda de `event-preview`. Registra nome do evento, contratante, local, início e fim do serviço no horário de Belém, cortesia ou valor contratado e forma de pagamento nos eventos com valor.
- O D1 exclusivo `flashwifi-eventos-hml-1214` armazena os eventos, as emissões de contrato e os recebimentos. Cada recebimento positivo gera um recibo com o valor lançado e o saldo daquele momento. O banco impede recebimentos acima do saldo e duplicidade ao repetir a mesma operação.
- A área **Contratos e recibos** gera os downloads `CONTRATO-<NOME CONTRATANTE>.pdf` e `RECIBO-<EVENTO>.pdf` a partir dos dados gravados. O relatório exibe duas métricas, **Recebido** e **Saldo a receber**.
- A publicação foi feita exclusivamente no Worker `flashwifi-eventos-hml-1214`, versão `a8a8e284-1fe8-4df8-97f9-032fe400dce4`. A ponte existente já encaminhava as novas rotas com autenticação, por isso o Worker principal do painel dispensou republicação. O código do WhatsApp e os controles de rede foram preservados. Nenhuma configuração de banda ou equipamento foi alterada.
- A consulta de acesso manual inicialmente retornou HTTP 500 nos endpoints com e sem paginação. A inspeção do D1 `flashwifi-db-preview` confirmou que a tabela e seus índices estavam ausentes. A migração existente `manual-access.sql` foi aplicada somente a esse banco de homologação.

## Testes executados

| Fluxo | Resultado observado |
|---|---|
| Login e isolamento | O login admin abriu o painel e permitiu navegar pelo menu Modo Evento. O cadastro sem login retornou HTTP 401. A mesma rota no Worker público dos convidados retornou HTTP 404. |
| Cortesia | `HML Cortesia 175924` foi gravado sem cobrança. Após recarregar, o cadastro continuou disponível e sem opção de lançar recebimento. |
| Evento com valor | `HML Evento São João 175924` foi gravado por R$ 1.200,00, com Pix como forma de pagamento. O teste registrou R$ 450,00 e conferiu ambos os eventos após recarregar e em outro perfil do Chromium. |
| PDFs | Foram baixados `CONTRATO-João Homologação 175924.pdf` e `RECIBO-HML Evento São João 175924.pdf`. Foram conferidos os nomes, o cabeçalho e o fim dos PDFs, o contratante, a cortesia, o valor e o saldo no recibo e a igualdade dos arquivos após recarga. As cópias do teste estão em `.wrangler/event-admin-hml-pdfs/`. |
| Recebimentos | O relatório apresentou somente recebido e saldo. A prova acrescentou R$ 450,00 a **Recebido** e R$ 750,00 a **Saldo a receber**. |
| Navegação final em homologação | Chromium a 1366 px e 390 px. Foi possível acessar o menu, alternar cortesia, recuperar os registros em perfis novos e baixar os mesmos PDFs, byte a byte. |
| Pix em homologação | A consulta de planos respondeu HTTP 200. Um pedido vazio, sem chave de idempotência, respondeu HTTP 400 com `invalid_idempotency_key`. |
| Acesso manual em homologação | Após a migração, a consulta paginada autenticada respondeu HTTP 200 e devolveu uma lista válida. O acesso sem login respondeu HTTP 401. A operação vazia foi rejeitada com HTTP 400. |
| Regressões locais | 79 testes automatizados passaram. O conjunto cobre login do admin e ponte de eventos, criação e confirmação do Pix com provedores simulados, concessão e encerramento de acesso manual com roteador simulado, fila e WhatsApp simulados, validação de datas e pagamentos concorrentes. |

## Pendências

- Cadastro aberto de convidados para a próxima etapa. O cadastro administrativo desta entrega é comercial e o fluxo de convidados continua com o mecanismo de convite existente.
- A regressão remota de Pix usa uma requisição inválida e a de acesso manual usa consulta e validação. Confirmação bancária real, concessão física de acesso, envio real de WhatsApp e nova medição de banda ficaram fora desta prova.
- Sem publicação em produção.
