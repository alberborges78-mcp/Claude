# Relatório Codex — recuperação pós-reinicialização RouterOS HML
Data: 22/12/2026
Obra: FlashWiFi — C:\Users\Alecrim\Claude\Flashwifi
Status: IMPLEMENTAÇÃO LOCAL CANDIDATA; TESTES LOCAIS APROVADOS; HOMOLOGAÇÃO FÍSICA PENDENTE.

## Escopo e preservação
- Especificação: CODEX_RECUPERACAO_REINICIO_ROUTEROS.md.
- Alterações exclusivamente nos arquivos locais; nenhuma conexão com MikroTik, Grandstream, Cloudflare, D1 remoto, pagamentos ou WhatsApp; nenhum deploy, import, commit ou push. Backup anterior `executor-bancada.rsc.before-ack-recovery-20261222` não foi sobrescrito. Severino informou criação de backup a cada edição.
- O Git disponível na pasta pertence ao diretório pai; Flashwifi aparece como pasta não rastreada. Não foi usado git stage/commit. O diff abaixo foi reconstruído do conteúdo anterior às edições e conteúdo final, normalizando CRLF/LF; não é autorização de aplicação.

## Alterações
1. Executor standalone e unificado: diário de concessão em configuração estática address-list com namespace fw80-journal-<id>. Comentário JSON posicional, versionado, máximo 255 caracteres; identidade, prazo e claim, sem senha. Listas distintas por ID acomodam reuso do IP e tombstones permanentes.
2. Fases: prepared antes de criação, applied após sessão física, confirmed depois do ACK válido (ID + estado), revoking antes de corte e revoked após ausência de conta/sessão. Releitura da gravação, identidade exata e tombstones impedem grant atrasado.
3. Recover: cliente presente e associação MAC/IP via DHCP e host, sem conflito; leitura de senha da conta existente com verificação sensitive sem registro do valor. Se já ativo, não resetar nem logar de novo; confirmar ACK. Se inativo, reset-counters e limit-uptime pelo restante do prazo original. Revalidar vínculo e prazo antes de login. Varredura circular com uma tentativa de recuperação por ciclo.
4. Revogação e expiração: tombstone precede corte; retomada de revogação local mesmo offline. Conta/sessão divergente não é removida por inferência. Diário inválido suspende novas operações; a limpeza continua nas outras entradas válidas antes de suspender. Tombstones não são expurgados.
5. Rota integrada POST /device/recover?source=event: autenticação, origem HML, binding privado e admissão exclusiva em Evento; sem recovery durante Pago ou drenagem. Corrigido replay de claim válido em evento pausado para sessões previamente aplicadas.
6. Builder preserva provisionamento, fila e ACK compartilhados com Pago; o guard do job original continua e há proteção contra o executor legado simultâneo. Rotinas manual e telemetria não foram editadas.
7. Documentação atualizada em routeros/README.md.

## Evidências
- Suíte inicial seletiva: 112/112. Primeira suíte inteira: 194/195 Node, falha pela ausência de compartilhamento do provisionamento; corrigida antes da repetição.
- Comando final: npm.cmd test, executado na pasta da obra por Desktop Commander, exit code 0.
- Node: 195 pass, 0 fail; agente Python: 2/2; perfis HML: 2/2; TOTAL 199/199. O agente emitiu ResourceWarning de limpeza de um HTTPError fictício no teste, sem falha.
- Log: RELATORIO_TESTES_RECUPERACAO_ROUTEROS_20261222.log.
- Diff completo textual: DIFF_RECUPERACAO_ROUTEROS_20261222.diff.
- Testes incluem invariantes do builder, perda de ACK, reboot simulado nos pontos prepared/user/login/antes e depois do ACK, revogação interrompida, identidade divergente, prazo restante, ausência de presença/sensitive em modelo, replay de recuperação pausada, transporte HML restrito, isolamento do Pago e regressão comercial. Modelo e validação textual não executam interpretador RouterOS.

## Riscos e condições para homologar (NÃO executar sem autorização)
- Drenar eventos antigos pelo executor anterior antes de carregar o candidato. Contas sem diário não têm identidade evento/claim recuperável; o candidato bloqueia novas operações se as encontrar. Jamais instalar dois schedulers de evento. Validar perfil fw80-evento-final (shared-users=1, add-mac-cookie=no), política sensitive efetiva e relógio sincronizado só com leitura sem exibir segredo.
- Validar parser real do RouterOS 7.21.4, comportamento dos argumentos de funções, serialização JSON, limite do comentário, estado estático sem timeout, reuso de IP, persistência de configuração em reboot normal E perda súbita de alimentação. Readback não garante flush atômico. Confirmar remoção/contadores reais e impedir que cookies ou login automático bypass o protocolo.
- Testar crash em cada fronteira e comparar diário, conta Hotspot, sessão física e D1; verificar grant perdido, ACK perdido, pause, término, TTL vencido, revoke atrasado, conflito DHCP/MAC/IP, ausência de cliente e ausência de sensitive. Verificar que regras existentes nunca referenciem fw80-journal-*.
- Medir tempo dos ciclos, uso de armazenamento/RAM com tombstones crescentes e impacto da recuperação antes de homologar. O simulador de latência legado cobre ciclos ordinários, não prova o custo real de recuperação nem a durabilidade física. Não purgar tombstones sem definir janela de replay/rollback do D1.
- Validar migrações locais e remotas necessárias antes de publicar; nenhuma migration remota foi executada.

## Próxima etapa
Auditoria independente do diff, seguida de autorização específica para teste isolado de bancada. Somente depois da homologação física avaliar publicação e janela de implantação.
