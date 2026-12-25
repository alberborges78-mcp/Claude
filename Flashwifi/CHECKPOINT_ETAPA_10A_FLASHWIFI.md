# Checkpoint FlashWiFi · Etapa 10A

**Prontidão 10B — preparação local concluída. Parser e instalação aguardam liberação operacional.**

| Verificação | Resultado |
|---|---|
| Documentação | Cinco documentos obrigatórios lidos. A fiscalização de origem registra 220/220 e parecer aprovado com ressalvas para bancada isolada. |
| Gestão RouterOS | HTTPS no endereço conhecido respondeu 401 pelo cliente com CA e certificado fixado. Inventário autenticado aguarda acesso. O firmware 7.21.4 e o RB750r2 constam do registro histórico de 21/12/2026. |
| Separação HML | Serviços, entrypoints e identificadores D1 revisados nos manifestos. Deploy efetivo, cron, destinos externos e isolamento físico ainda precisam ser comprovados. |
| 002 e rollback | Dois testes direcionados passaram em SQLite local com código 0. Foram verificados preservação de sessões, regras de transição, retorno lógico e integridade referencial. A reaplicação integral sobre a tabela auxiliar preservada requer base pré-002 ou plano específico. |
| Artefatos | Os três arquivos coincidem byte a byte com as fontes sanitizadas, incluindo o resultado do builder. Delimitadores passaram na checagem estática. A disponibilidade do parser no equipamento permanece a verificar. |
| Contenção | Roteiro preparado para isolamento externo da porta/segmento WAN e bloqueio desde antes da energização, com canário segregado para medir a janela de boot. |
| Severino | As duas interfaces recusaram a abertura porque a chamada exige aprovação sob a política `never`. As consultas de estado retornaram sessões e operações vazias. Não houve reserva própria a encerrar. |

## SHA-256 conferido

| Arquivo em routeros/bancada-final | Bytes | SHA-256 |
|---|---:|---|
| edge.dry-run.rsc | 40 263 | `AE6EC8FBC87C0B77BEDD64631A363942638039557D24EE1D4234C42AA6298743` |
| guard.dry-run.rsc | 4 192 | `87B006FEC5D3B15D5C50D95F17AB05F719477A644C78908A1BE7258DC7C3E3BF` |
| standalone.dry-run.rsc | 34 094 | `D24978A2B7D75E08BABE2C7782D4BB9FB8F497640C762ADB2ACC981212CC822B` |

## Participação de Alber e autorizações

1. **Inventário 10A.** Alber deve confirmar fisicamente qual RB responde pela gestão e se existe tráfego de produção. Pode abrir uma sessão de leitura autenticada ou intermediar a consulta protegida e entregar a saída sanitizada. A leitura já está autorizada. Senha, token e conteúdo dos scripts permanecem no canal protegido.
2. **Isolamento 10B.** Alber deve disponibilizar os dois celulares, a rede separada, acesso local de recuperação, o gateway de contenção, o destino-canário e a referência de horário. O responsável por Cloudflare deve comprovar os recursos HML efetivos por metadados autenticados. Sem essas provas, o candidato não deve fazer fetch no host HML fixo.
3. **Parser 10B.** A transferência dos arquivos ao RB e cada rodada com `import … verbose=yes dry-run` exigem autorização específica. O primeiro passo no RB autenticado é conferir a opção pela ajuda, sem executar importação.
4. **Instalação controlada.** Backup no RB, alterações no gateway ou RouterOS, cadastro e habilitação de scripts/schedulers e mudanças de perfil exigem autorização posterior na bancada isolada. Alber executa ou acompanha as ações físicas e mantém acesso cabeado. Qualquer deploy, migration e configuração de credencial dedicada no HML descartável exigem autorização própria.
5. **Testes de falha e retorno.** WAN desconectada, reboot, corte de alimentação e restauração no RB dependem de janela autorizada e participação física de Alber. Rollback remoto e restauração de banco exigem confirmação do escopo, drenagem e preservação do histórico.

Ações efetivas desta rodada se limitaram ao GET sem credencial ao endpoint RouterOS conhecido, às consultas de status dos conectores e às verificações/escritas locais dos documentos. [Inventário](RELATORIO_INVENTARIO_BANCADA_ROUTEROS.md) · [Comandos e contingência](COMANDOS_HOMOLOGACAO_ROUTEROS.md).
