# Auditoria Carlos 02 • 13/12/2026, 11h55 (Belém)

## Resultado na demonstração 62960

Consulta SQLite em modo somente leitura, por identificador do evento após conferir ocorrência única do nome solicitado. Agendado para 19/12/2026 das 18h às 23h59. Pix com vencimento em 18/12/2026. Contratado R$ 1.500,00, recebido R$ 500,00, saldo R$ 1.000,00. Situação parcial conferida no relatório filtrado. O único movimento, de 13/12 às 10h33, corresponde aos R$ 500,00. A consulta não comprova liquidação bancária.

A auditoria anterior registrou revisão 5 sem os dois documentos. Na revisão 8 foram encontrados os seguintes documentos de 13/12/2026.

| Documento | Estado | Páginas | Bytes | Prefixo SHA-256 |
|---|---|---:|---:|---|
| FW-2026-0001 V1 | Emitido | 4 | 17443 | 94799c6e07de |
| REC-2026-0001 | Recebimento parcial | 1 | 3255 | 37cd5bf8df05 |

Os dados do evento e do contratante coincidem nas cópias documentais. Os valores da versão emitida coincidem com o cadastro. O recibo está vinculado ao movimento do evento e indica “sem emissão contratual”. Não há referência direta ao contrato no movimento nem outro pagamento no contrato. Preservada a indicação original, sem reemissão, associação retroativa ou dupla contagem. Nenhum termo registrado. Integridade de arquivo não comprova assinatura.

## Alterações e validação

- Em event-preview/contracts/core.mjs e controller.mjs, o download usa RECIBO-{nome do evento}.pdf e CONTRATO-{nome do contratante}.pdf com os dados da emissão ou prévia. Preserva acentos em NFC, remove caracteres inválidos no Windows e limita o comprimento. Na impressão, o título sugere o nome. O diálogo do sistema pode alterá-lo.
- Compilações normal e compartilhada de contracts/build.mjs atualizadas em event-preview/ui.mjs e event-preview/integracao03/ui.mjs. Sem alterar o gerador do conteúdo PDF.
- Testes novos em event-preview/contracts/pdfname.test.mjs e event-preview/integracao03/pdfnames.py. Passaram 18/18 testes Node, cinco downloads em Chromium descartável com verificação do título de impressão, testes entre perfis e reinício, e seis rotinas de regressão anterior. Evidências em event-preview/evidencias-carlos02/ (testes, nomes, profiles, legado e conferencia em TXT).
- Backup privado de fontes e SQLite em C:\Users\Alecrim\Backups\Flashwifi\Carlos02_1797173378655. Cópia do banco conferida byte a byte. Após confirmar portas e ausência de participantes, reiniciada apenas a instância de laboratório 62960/62961 com o mesmo diretório. PID 23624 substituído por 27144. Reabrir por ABRIR_CONTRATOS.cmd na raiz. A chave temporária anterior expirou.
- Após reinício, integrity_check OK, revisão 8 preservada. Em Chromium na própria 62960, conferidos ambos os nomes e bytes das segundas vias contra os originais, os dois SHA-256 completos, cabeçalhos e finais dos PDFs. SHA-256 do SQLite antes e depois idêntico, 169daba7541ea95f6c5488101214052e8c105d8d90dfc78cfac63e328a38de98. Nenhuma alteração financeira, envio ou deploy.
