# Tarefa Codex — integrar recuperação pós-reinicialização no executor RouterOS HML

## Objetivo
Integrar o protocolo privado já implementado localmente em `event-preview/nuvem/fila.mjs` e `worker.mjs` ao executor candidato RouterOS, para que uma reinicialização não deixe uma sessão física divergente do D1 e uma sessão ainda válida possa ser restaurada com segurança.

## Limites
- Trabalhar somente na cópia local HML.
- Não tocar em produção, secrets, migrations remotas, deploy, RB750r2, Grandstream, pagamentos ou WhatsApp.
- Preservar integralmente o fluxo Pago e as rotinas manual/telemetria.
- Não importar nenhum RSC no MikroTik.
- Não criar arquivo local com senha Hotspot em texto puro.
- Não substituir o backup `executor-bancada.rsc.before-ack-recovery-20261222`.

## Contrato backend já implementado
- `POST /device/events/recover`, autenticado pelo token exclusivo do dispositivo.
- Body limitado a 512 bytes: `{ "id": "...", "claim": "..." }`.
- Para `granting` com lease ainda válido, devolve o mesmo job se o claim enviado for o claim atual ou o `last_claim` anterior. Isso permite recuperar uma resposta perdida após a reserva.
- Para sessão `active`, exige `last_result='applied'`, claim anterior correspondente, prazo ainda válido e evento em `active` ou `paused`. Emite um novo claim de recuperação, muda a sessão para `granting` e mantém o vencimento original.
- Apenas um claim por dispositivo fica aberto por vez.
- Encerramento/expiração/lease vencido levam ao fluxo normal de revogação.
- ACK de grant é aceito para evento `active` ou `paused`. O trigger existente move grants em trânsito para `revoking` ao pausar/encerrar, e sessões ativas para `revoking` ao encerrar.
- Repetir a chamada de recuperação com o claim anterior recupera o mesmo claim se a resposta inicial se perdeu.
- Rotas já cobertas por testes locais em `event-preview/nuvem/fila.test.mjs`.

## Implementação RouterOS exigida
1. Criar diário persistente sem senha no `/ip/firewall/address-list`, em lista estática dedicada, sem timeout. Uma entrada por ID, com versão, ID, evento, MAC, IP, expires_at, claim e fase. Usar comentário compacto e validado, respeitando limite do RouterOS.
2. Fases mínimas: `prepared`, `applied`, `revoking`, `revoked`.
3. Antes de criar usuário Hotspot, persistir e reler o registro `prepared`. Não criar conta se o diário não puder ser confirmado.
4. Após grant, atualizar claim/fase antes do ACK. Se ACK ficar incerto, preservar usuário e sessão.
5. Em cada ciclo, antes de pedir nova fila, percorrer registros `prepared/applied`. Só tentar recuperação se o aparelho estiver presente e a associação DHCP/Hotspot confirmar o mesmo MAC/IP registrados. Não consumir lease de recuperação se o cliente não estiver presente.
6. Para `prepared/applied` sem sessão ativa local, chamar `/device/events/recover` com ID e claim persistidos. Validar rigorosamente todos os campos retornados contra o diário antes de executar qualquer efeito.
7. Se houver usuário existente, validar propriedade, servidor, perfil, MAC, IP, comentário e estado. Ler a senha somente do registro Hotspot usando `/ip/hotspot/user/get <id> password`; não a gravar em arquivo, comentário, log ou resposta. Isso exige política `sensitive` além de leitura. Registrar essa dependência na documentação e criar preflight que detecte falha de permissão sem expor a senha.
8. Se a sessão ativa correspondente já existir, não resetar contadores nem fazer novo login. Apenas repetir o ACK vigente.
9. Se o usuário existe mas não há sessão ativa, confirmar host e lease, ler a senha, executar `/ip/hotspot/user/reset-counters`, ajustar `limit-uptime` para `expires_at - now`, efetuar login e confirmar exatamente uma sessão. O vencimento absoluto continua obrigatório e a rotina de expiração deve remover a conta no prazo.
10. Se o diário indicar `revoking/revoked`, bloquear qualquer grant atrasado.
11. Para revoke, persistir `revoking` antes de desabilitar/remover usuário ou sessão. Verificar corte e ausência de conta; depois persistir `revoked` e enviar ACK. Se cair em qualquer etapa, a repetição deve continuar o revoke sem recriar acesso.
12. Rotina local de expiração também deve escrever tombstone antes de remover uma conta.
13. Diário corrompido, duplicado, identidade divergente, IP/MAC alterado ou falta de permissão devem falhar fechados e gerar log sem segredo. Não apagar contas protegidas.
14. Não expurgar tombstones nesta entrega. A política de retenção só poderá ser criada depois de definir a janela de replay e o tratamento de restauração de backup do D1.

## Testes de aceitação
- Crash depois de gravar `prepared`, depois de criar usuário, depois de login, antes do ACK e depois do ACK.
- Reboot com D1 em `granting`: recupera o claim atual; se o claim expirou, não regranta e deixa a fila emitir revoke.
- Reboot com D1 em `active`: obtém novo claim de recuperação, reloga com a senha existente, reseta contador, aplica apenas tempo restante e confirma o ACK.
- Evento pausado: sessão ativa pode ser recuperada; evento encerrado: apenas revoke.
- Resposta perdida do endpoint `recover`: repetir com claim anterior retorna o mesmo claim de recuperação.
- Revoke: crash antes do corte, depois do corte e depois do tombstone final; sempre converge para removido.
- Grant atrasado após tombstone nunca recria conta.
- Sem DHCP/host presente, não reservar recovery claim.
- Sem política `sensitive`, não conceder ACK falso nem apagar conta.
- Dois executores não podem executar simultaneamente. Preservar o guard de job atual e comprovar.
- Prazo absoluto nunca é estendido. O tempo restante é recalculado do vencimento original.
- Testes textuais do builder, teste de modelo e suíte completa `npm.cmd test`.

## Arquivos que podem exigir alteração
- `event-preview/nuvem/executor-bancada.rsc`
- `routeros/edge-eventos-hml.mjs`
- `routeros/flashwifi-edge.test.mjs`
- `routeros/event-journal-model.mjs`
- `routeros/event-journal-model.test.mjs`
- `routeros/README.md`
- Relatórios/checkpoints locais.

## Critérios de entrega
- Mostrar diff completo dos arquivos alterados.
- Relatar testes com contagem e exit code.
- Distinguir simulação/modelo, validação estática e parser RouterOS real. Não afirmar homologação no RB sem executar no firmware 7.21.4 em bancada.
- Nenhuma alteração remota.
