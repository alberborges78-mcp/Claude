

## Continuação — auditoria de compatibilidade dos dados existentes (23/12/2026)

O backup foi importado novamente em SQLite descartável para verificar conflitos antes de qualquer aplicação remota. Resultado:
- Registros existentes em `event_open_registrations`: 1.
- `email_tag` nulo/vazio: 0.
- Grupos duplicados por (event,email_tag): 0.
- Grupos duplicados por (event,access_id): 0.
- Registros sem sessão correspondente: 0.
- Registros sem MAC correspondente: 0.
- Registros sem código telefônico correspondente: 1.
- Após backfill simulado, `phone_tag` nulo: 1; `device_mac` nulo: 0.
- `PRAGMA integrity_check`: `ok`.

Interpretação: o único cadastro é histórico e não possui registro de código telefônico associado. A migração preserva esse registro com `phone_tag=NULL`; o índice parcial de telefone não o inclui. O trigger é somente BEFORE INSERT, exigindo identidade para novos cadastros, sem invalidar a linha histórica. O código atual de cadastro já grava `phone_tag` e `device_mac` explicitamente. O teste dedicado em `convidados.test.mjs` também cobre preservação de registro histórico e bloqueio de duplicidades.

A checagem foi somente em cópia SQLite local. Nenhuma consulta adicional de escrita ou alteração foi feita no D1 remoto.

### Bloqueio de planejamento permanece
A ferramenta controlada de planejamento continua sem aceitar o par (banco Eventos HML, migração 003). Não foi executada migração por Wrangler nem por caminho alternativo. A próxima ação segura é corrigir a allowlist/registro do planejador Severino para esse banco dedicado e arquivo exato, mantendo a exigência de autorização externa de uso único.
