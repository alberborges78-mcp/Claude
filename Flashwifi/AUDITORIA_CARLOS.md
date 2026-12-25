# FlashWiFi · Auditoria do aniversário de 50 anos de C***

Consulta de 13/12/2026, iniciada às 10h37, horário de Belém (UTC−03). Laboratório local 127.0.0.1, porta 62960, processo 23624. Identificadores pessoais, telefone, local exato e dados de acesso omitidos.

## Conclusão

**Não houve divergência financeira** entre o esperado, o registro persistido e o Relatório de recebimentos. A única pendência documental identificada foi a ausência de contrato e de recibo vinculado à entrada na base consultada. O valor contratado no cadastro não comprova emissão ou assinatura de contrato.

## Cadastro e contratante

- Um único evento corresponde ao título informado. O mesmo identificador foi usado na comparação entre cadastro, valores, histórico e telas.
- Tipo Aniversário, situação Agendado, início automático. Em 19/12/2026, das 18h00 às 23h59 em America/Belem. Duração de 5 h 59 min. O relatório mostra a mesma data.
- O nome do contratante está preenchido e coincide com o histórico financeiro e a linha do relatório. Há um telefone cadastrado com 11 dígitos. Não foi verificada a titularidade.
- Local, rede, equipamento e ponto de acesso preenchidos. Termos, consentimento e mensagem presentes. Sem logomarca, mídias de carrossel ou observações internas. Nenhum participante associado no momento da consulta.

## Conciliação por evento

| Item | Cadastro e histórico | Relatório filtrado |
|---|---:|---:|
| Valor contratado | R$ 1.500,00 | R$ 1.500,00 |
| Entrada e total recebido | R$ 500,00 | R$ 500,00 |
| Saldo calculado | R$ 1.000,00 | R$ 1.000,00 |
| Vencimento | 18/12/2026 | 18/12/2026 |
| Situação financeira | Parcial | Parcial |

O cálculo em centavos foi 150.000 − 50.000 = 100.000. Os três cards e a única linha filtrada coincidem. O evento aparece em Somente devedores e Parciais, sem ocorrência em Quitados ou Vencidos. Não é cortesia. O vencimento antecede o evento em um dia e ainda não havia passado na data da consulta. Saldo em aberto não indica atraso neste caso.

A forma Pix consta do registro atual e da auditoria financeira. A tabela de recebimentos não possui coluna específica para a forma de pagamento. O valor recebido representa o lançamento local. Não houve consulta bancária ou confirmação externa da liquidação do Pix.

## Contrato e comprovantes

A lista de contratos persistida estava vazia. A tela Contratos filtrada pelo evento exibiu zero registros e a linha de recebimentos ofereceu a ação Gerar contrato. Não foram encontrados rascunho, versão emitida, aditivo ou termo associado. O lançamento da entrada não tem referência a contrato nem arquivo de recibo. Se havia expectativa de documento salvo, essa expectativa não se confirmou neste laboratório. Nenhuma ação de emissão foi acionada.

## Persistência e auditoria

- Consulta SQLite em modo somente leitura, com mode=ro e query_only, nas tabelas demo e shared_books. A revisão 5 coincide entre a coluna de controle e o conteúdo salvo. A verificação rápida de integridade retornou OK.
- 13/12/2026 às 10h33min43s — cadastro salvo. O equipamento registrado na auditoria coincide com o cadastro.
- No mesmo segundo, às 10h33min43,167s — uma alteração financeira, de preço indefinido e zero recebido para R$ 1.500,00 e R$ 500,00. Diferença positiva de R$ 500,00. O estado posterior coincide integralmente com os valores atuais. Não há outro lançamento vinculado. O horário é do registro local.
- A tela Auditoria exibiu duas linhas, cadastro salvo e pagamento atualizado. A segunda apresentou Pix, valores e vencimento compatíveis. Não há evidência de duplicação da entrada.
- As telas foram consultadas em sessão isolada, com requisições limitadas à leitura local e à consulta books. O SHA-256 do arquivo SQLite permaneceu idêntico antes e depois da conferência pelo navegador. A persistência foi confirmada diretamente no arquivo, sem reiniciar o serviço.

Nenhuma correção aplicada. Não foram alterados código ou registros. O único arquivo produzido foi este relatório.
