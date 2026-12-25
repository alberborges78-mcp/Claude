# FlashWiFi · Paridade do Modo Evento em homologação

14/12/2026

## Versões e acesso

| Ambiente | Versão consultada ou publicada |
| --- | --- |
| [Admin de produção](https://wifi.sevenservicos-ap.com.br/admin/) | `flashwifi-api` · `08f3fc39-e56b-4904-9963-b5a918ef0354` |
| [Admin de homologação](https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/) | `flashwifi-api-homologacao` · `25692ba0-bc36-4016-a5b7-80d3d7b2d6d5` |
| [Modo Evento integrado](https://flashwifi-api-homologacao.alberborges78.workers.dev/admin/events/) | `flashwifi-eventos-hml-1214` · `18fdbde0-3291-467c-8230-56f102a40abd` · 100% do tráfego |

A referência de produção foi obtida por GET autenticado do HTML de `/admin/`. O HTML coincidiu com o painel do workspace ao normalizar os nonces e as terminações de linha e remover o marcador do menu de homologação. SHA-256 de referência `c567cb6580346861ddb7b631cffd1924d035eb8bf18e386085dab4810c3cb86f`. A consulta de produção se limitou ao documento do painel e à versão ativa.

A entrega segue [RELATORIO_HML_EVENTOS_ADMIN.md](RELATORIO_HML_EVENTOS_ADMIN.md), [HOMOLOGACAO_BANCADA_1213.md](HOMOLOGACAO_BANCADA_1213.md) e [ETAPA_04_REVISAO_01.md](ETAPA_04_REVISAO_01.md).

## Integração

- O menu principal acompanha as páginas de controles, cadastro, documentos e recebimentos. A navegação mantém Visão geral, Clientes e acessos, Vendas e financeiro e Editar planos. A ponte privada do admin continua exigindo o login existente.
- O contrato revisado usa as 31 cláusulas da etapa 04. A emissão registra a identificação das duas partes, local, horários de Belém para montagem, operação e desmontagem, equipamentos, condições de pagamento, cláusulas de clima e velocidade e campos de assinatura das partes e de duas testemunhas.
- A emissão fixa os dados do contrato e o total recebido naquele momento. Contratos anteriores continuam disponíveis. Os downloads mantêm `CONTRATO-<NOME CONTRATANTE>.pdf` e `RECIBO-<EVENTO>.pdf`. O relatório exibe **Recebido** e **Saldo a receber**.
- A publicação usou o Worker exclusivo de eventos em homologação e preservou seus 15 vínculos. A migração aditiva criou a tabela de contratos revisados no D1 `flashwifi-eventos-hml-1214`. Antes e depois da migração havia dois eventos, um contrato anterior e um recibo. Produção, o Worker principal do admin de homologação e o fluxo de WhatsApp foram preservados.

## Testes executados

| Ambiente | Prova | Resultado observado |
| --- | --- | --- |
| Produção em leitura | GET autenticado do HTML do painel e consulta da versão ativa | HTTP 200. HTML correspondente ao painel do workspace após normalização. Versão de produção conferida antes e depois da publicação de homologação. |
| Chromium local com base fictícia | Login admin, navegação pelos menus existentes e Modo Evento, controles e cadastro. Desktop a 1366 px e celular emulado a 390 px | Abas existentes, página de planos e controles acessíveis. Menu e telas de eventos conferidos nas duas larguras, sem erros JavaScript. |
| Chromium local com base fictícia | Registro de uma cortesia e de um evento de R$ 1.200,00 em Pix com encerramento após a meia-noite | Ambos disponíveis após recarga e em um segundo perfil. Cortesia sem opção de recebimento. |
| Chromium local com base fictícia | Recebimento parcial de R$ 450,00 | Relatório exibiu R$ 450,00 recebidos e R$ 750,00 a receber. Consulta paginada de acesso manual e consulta de planos retornaram HTTP 200 na mesma instância. |
| Chromium local e validação de PDF | Dois contratos e um recibo, nomes exatos e segunda via após recarga | Os arquivos foram idênticos byte a byte após recarga. Leitura estrita em pypdf e renderização em PDFium confirmaram dois contratos A4 de quatro páginas com as 31 cláusulas e assinaturas e um recibo A4 de uma página. |
| Suítes locais | Worker, portal, modelo de eventos, fila, cadastro e contratos | 73 testes passaram. A cobertura inclui autenticação e ponte privada, Pix com provedores simulados, WhatsApp simulado, compatibilidade com documentos anteriores, concorrência de recebimentos e saldo do contrato na emissão. |
| Homologação publicada | GET sem credencial e consulta da versão implantada | Admin e rotas privadas retornaram 401. A rota comercial no Worker público do convidado retornou 404. O portal do convidado retornou 200 com o mesmo HTML de antes, após normalizar o nonce. |

[Relatório em desktop](.wrangler/paridade-final-local/recebimentos-desktop.png) · [Relatório no celular](.wrangler/paridade-final-local/recebimentos-celular.png) · [Páginas renderizadas do contrato e recibo](.wrangler/paridade-final-local/paginas-contrato-recibo.png) · [Log dos 73 testes](.wrangler/paridade-regressao.log)

## Pendências

A confirmação autenticada no painel remoto de homologação ficou pendente. A credencial disponível para conferência retornou HTTP 401 nesse ambiente. O fluxo de ponta a ponta foi exercitado localmente com dados fictícios e a versão publicada foi conferida pelas consultas remotas acima. Os cadastros da prova local ficaram na base descartável.

O cadastro aberto de convidados fica para a próxima etapa. Esta rodada usou simulações para Pix e WhatsApp e ficou restrita ao painel e aos documentos, sem ações físicas de bancada.
