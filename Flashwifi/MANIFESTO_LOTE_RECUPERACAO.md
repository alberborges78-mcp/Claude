# FlashWiFi · Manifesto do lote de recuperação pós-reboot

Verificação local em 22/12/2026. O diretório de entrega é `routeros/bancada-recuperacao-reboot`.

| Arquivo | Bytes | SHA-256 verificado |
|---|---:|---|
| edge.dry-run.rsc | 41 986 | `379d16a447f58d8ed2b46f70421b162db253bac5f2eabe3e5cc3f38a1361c1fc` |
| guard.dry-run.rsc | 4 313 | `168b5f53b8e56c0fac119582cf56639908ac23afe0a38425ddf1ddf0c50a2e0e` |
| standalone.dry-run.rsc | 35 817 | `d279d103982f317054a2a32a056f34e4517fba7050cdc8af0321bf6277907925` |

Conferi os três hashes contra SHA256SUMS.txt. Também reconstruí em memória o envelope de parser, com fim de linha LF, e comparei cada arquivo byte a byte. As fontes foram `buildEdgeHml()` em `routeros/edge-eventos-hml.mjs`, `routeros/flashwifi-event-guard.rsc` e `event-preview/nuvem/executor-bancada.rsc`. Nenhum arquivo foi sobrescrito. [Somas registradas](routeros/bancada-recuperacao-reboot/SHA256SUMS.txt)

## Identidade das fontes locais

| Fonte | SHA-256 dos bytes no workspace |
|---|---|
| routeros/edge-eventos-hml.mjs | `5291262306a25a37f1a48fa59fd2aa016d3bad77f53c5ef0461a2294d0d250f7` |
| event-preview/nuvem/executor-bancada.rsc | `f334e6e0aa12f962aa7f322beae47a842b67c3b781bb5c8f919f895d03468184` |
| worker-hml.mjs | `f3a4b190ffb029b4433fc23c0682e952780f5b3641465258e373fe833ffc4ffc` |
| worker.js | `329ef1102139f0895fcff781eda324bdab57f231ffd71befbe248ab7433b9543` |
| event-preview/nuvem/worker-web.mjs | `c8682264c13a1a162508c2015066215307ed1e0290bcca14cd5c306d590d4212` |
| event-preview/nuvem/shared-edge.mjs | `6e7083422b0cdd6afca83115cacd795ab0a102aba93e24acbf307786bb57c1ac` |
| event-preview/nuvem/worker.mjs | `d5e671cdddea48019759730a6385dc70c3d5c67193c3f01915f70169113f7bdb` |
| event-preview/nuvem/fila.mjs | `8aee0f78dd2cac454abca035dfacee83fd4c1804f1550527374cee99cd1ab886` |
| event-preview/nuvem/recuperacao-routeros-002.sql | `7db2cf33e60c84006dbbd5ebbf18c8404cb0b614d651a4f2caa41fc2f063e859` |

Esses hashes identificam a revisão local. Para comparar com o Worker publicado, é necessário vincular os IDs das versões ativas ao build correspondente e verificar os bindings das mesmas versões. A saída do builder preserva o corpo de recuperação do executor comum e adapta as rotas, a origem e a credencial de autoridade. O novo fluxo mantém a fila em manutenção no teto, permite recuperar conta existente e preserva o claim anterior até receber o permit. [Checkpoint HML](CHECKPOINT_10B2_HML.md)
