# FlashWiFi · Correção da guarda e da recuperação pós-reboot

A guarda continua a atuar como contenção offline. Reabilitar diretamente com base no diário permitiria ignorar uma revogação decidida durante a indisponibilidade. A decisão de relogin permanece com o executor após confirmação D1, permit novo, vínculo físico presente, relógio confiável e diário íntegro.

## Contrato revisado

- **Boot.** O primeiro ciclo saudável ocorre depois da quarentena. Trata-se de um requisito do relogin. O ensaio precisa medir o período anterior ao scheduler com um canário isolado. Um firewall persistente externo continua necessário para conter a bancada desde a energização.
- **Prazo.** O executor conserva expires_at da identidade original e aplica o tempo restante menos a margem preexistente de 3 s. Confere NTP, idade do heartbeat, relógio do backend e janela do permit. Sem confirmação de relógio ou permit, a conta de reboot continua desabilitada.
- **Journal.** A suspeita de erro não concede acesso. Em recuperação, applyGrant relê o registro exato e mantém o claim anterior até o permit. Reconfere a linha existente antes da mutação física e exige que continue presente em applied e confirmed. Revoking, revoked e fw80-deny continuam impedindo grant. O primeiro grant continua escrevendo prepared antes de provisionar.
- **Concorrência.** A guarda publica o ID interno da conta antes da leitura e o limpa ao fim. O executor publica a pendência antes de validar que a mesma conta não está sendo examinada por uma guarda em execução. Se a guarda começar depois da checagem, a pendência já está disponível para a leitura. As verificações de relógio, identidade e prazo continuam necessárias. Depois do login, falha de guarda ou de persistência em applied desativa a conta e remove a sessão exata no bloco de erro.
- **Comunicação.** Um recover sem permit emitido pode voltar ao estado central anterior quando o lease vence, desde que a sessão já tenha sido aplicada e o prazo original esteja vigente. Para permit já emitido, permanece o corte no vencimento do lease. Uma resposta perdida após o commit de ACK é recuperável pelo claim persistido. Com sessão presente e íntegra, o executor reenvia ACK sem reset ou login.
- **Capacidade.** Com diário e guarda saudáveis no limiar de 512, a manutenção continua bloqueando novas admissões. Só entra em recuperação a conta de Evento existente, com linha de diário existente e mesmo ID. Corrupção ou ausência continua levando à política de bloqueio e reconciliação do executor.

## Artefatos e retorno

Os originais que passaram pelo parser estão em `routeros/bancada-final/`. A cópia pré-mudança dos arquivos alterados e dos RSC foi preservada em `backups/recuperacao-reboot-20261222/`. Os novos RSC abaixo são cópias sanitizadas para parser. Seus blocos contêm placeholders onde aplicáveis. Para instalação futura autorizada, usar a fonte revisada da guarda e a saída revisada do builder do edge. O standalone fica reservado à validação de sintaxe nesta bancada.

| Novo arquivo | SHA-256 |
|---|---|
| edge.dry-run.rsc | `379d16a447f58d8ed2b46f70421b162db253bac5f2eabe3e5cc3f38a1361c1fc` |
| guard.dry-run.rsc | `168b5f53b8e56c0fac119582cf56639908ac23afe0a38425ddf1ddf0c50a2e0e` |
| standalone.dry-run.rsc | `d279d103982f317054a2a32a056f34e4517fba7050cdc8af0321bf6277907925` |

[Diretório do lote](routeros/bancada-recuperacao-reboot) · [Manifesto SHA-256](routeros/bancada-recuperacao-reboot/SHA256SUMS.txt)

A mudança central usa a tabela e o trigger da migração 002 existente. Nenhum SQL de esquema foi alterado. O trigger continua excluindo o permit ao sair de granting. O retorno do software deve restaurar versões compatíveis do Worker e do executor após drenar e registrar a fila. Preservar journal e tombstones. O plano físico de retorno permanece aplicável. [Rollback final](PLANO_ROLLBACK_FINAL_ROUTEROS.md)

## Aceite físico do lote novo

1. Com o RB isolado e gestão acessível, sob a autorização específica já exigida pelo plano 10B, conferir os hashes do novo lote e aplicar o dry-run **somente aos arquivos sanitizados**. Registrar a saída de cada arquivo e o firmware. A evidência de execução de produção do HML exige origem, versão e IDs dos bancos descartáveis conferidos antes do fetch. [Plano 10B](PLANO_EXECUCAO_ETAPA_10B_ROUTEROS.md)
2. Com dois convidados sintéticos, iniciar gravação no canário antes do reboot. Manter ambos no mesmo MAC/IP de teste. Em uma sessão válida, observar desativação da conta e ausência de tráfego antes do permit. Depois da recuperação, exigir exatamente uma sessão com o vencimento original. Repetir com a segunda sessão expirada e com revogação confirmada. Ambas devem ficar bloqueadas.
3. Ensaiar diário ausente, malformado e de identidade divergente em cópias descartáveis. Exigir zero relogin, nenhuma reconstrução do registro a partir da conta órfã e eventual tratamento de corte pela fila. Confirmar que outro modo nunca recebe alteração de conta.
4. Descartar a resposta de recover, interromper WAN antes da autorização e manter a sessão dentro do prazo original. Após expirar o lease sem permit, restabelecer WAN. A nova recuperação deve usar a referência persistida e o prazo original. Repetir com permit emitido e sem ACK e exigir revogação ao vencer o lease. Perder somente a resposta de um ACK já confirmado e repetir a consulta, verificando ausência de duplicidade e de reset de contador enquanto a sessão já estiver presente.
5. Desativar a fonte NTP em cenário autorizado e simular hora discrepante ainda acima do piso de epoch. Exigir ausência de grant até a confiança voltar. Exercitar o overlap entre a guarda e o relogin de uma conta. Se ambos encontrarem a mesma conta, esperar adiamento ou corte seguro e uma nova tentativa em ciclo livre. Verificar a conta, a sessão, o claim mascarado e o tráfego do segundo convidado.
6. Atingir 512 em cópia descartável. Confirmar fila de manutenção, preservação dos registros, reabilitação de conta journalizada existente e bloqueio de novas admissões. Medir o atraso no RB750r2. Interromper se algum telefone alcançar o canário antes do permit válido, se ocorrer sessão duplicada ou se um tombstone for revertido. Isolar a VLAN e seguir o retorno seletivo no plano 10B.

Os logs da suíte verificam o modelo, contratos textuais e SQLite local. A troca de estado entre o RouterOS e o D1, bem como perda de energia e cadência de scheduler, continuam sendo observações da bancada.
