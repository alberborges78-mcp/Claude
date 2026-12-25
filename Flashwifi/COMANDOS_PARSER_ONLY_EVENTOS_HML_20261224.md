# FlashWiFi Eventos HML — pacote parser-only RouterOS 7.21.4

**Autorização:** já concedida pelo operador para validação exclusivamente sintática.  
**Alvo:** RB750r2 (hEX lite), RouterOS 7.21.4, bancada dedicada.  
**Endereço de gestão:** `https://10.88.10.1/webfig/`  
**Escopo:** inventário somente leitura, upload dos três arquivos inertes e `/import ... verbose=yes dry-run`.  
**Proibido nesta etapa:** import simples, instalação de scripts, criação/ativação de schedulers, alteração de firewall/VLAN/DHCP/Hotspot/WAN, execução de rollback, alteração de secrets, D1 ou Cloudflare.

## 1. Arquivos exatos

Pasta local:
`C:\Users\Alecrim\Claude\Flashwifi\routeros\parser-only-20261224\`

| Arquivo | Tamanho | SHA-256 |
|---|---:|---|
| `fw80-eventos-hml.dry-run.rsc` | 30.458 bytes | `8a0dd1f5259f4d41de2754f1a501a24fc664b5b8bc856e8ba98a3092b98cae29` |
| `fw80-eventos-hml-guard.dry-run.rsc` | 4.685 bytes | `0faf4f3644248b841ab1560a808a3be14e749cb03df3329136247c851c403f7b` |
| `fw80-eventos-hml-rollback.dry-run.rsc` | 3.623 bytes | `031770133b3a46e8c86857388e891b8aa24de0012645200373f6f2c3674acc89` |

Os três arquivos começam com um bloco `if (false)` de parse-only e não possuem credenciais reais. Não usar arquivos do lote antigo nem renomear estes artefatos.

## 2. Inventário inicial (antes de upload/import)

O script auxiliar `INVENTARIO_PRE_PARSER_ROUTEROS.ps1` solicita usuário e senha de leitura no terminal, com senha oculta. Ele executa dois coletores locais já existentes, que fazem somente GET HTTPS com CA e fingerprint fixados, e salvam uma saída sanitizada em:
`C:\Users\Alecrim\Claude\Flashwifi\RELATORIO_INVENTARIO_PRE_PARSER_ROUTEROS_20261224.txt`

Executar no PowerShell do computador Arte:
```powershell
Set-Location 'C:\Users\Alecrim\Claude\Flashwifi\routeros\parser-only-20261224'
.\INVENTARIO_PRE_PARSER_ROUTEROS.ps1
```

Não enviar usuário ou senha pelo chat. O script não grava credenciais e limpa as variáveis de ambiente ao terminar. Se houver erro TLS, 401, ou falha de inventário, parar.

## 3. Confirmar suporte do parser no equipamento

No terminal autenticado do RouterOS, consultar a ajuda/completar de `/import` sem pressionar Enter para executar comando. Confirmar que `file-name`, `verbose` e `dry-run` aparecem. Se `dry-run` não estiver disponível, parar. Não substituir por import normal.

A documentação MikroTik informa que `dry-run` com `verbose=yes` verifica somente a sintaxe e não altera a configuração; ambos devem ser usados juntos.

## 4. Upload no WinBox / WebFig

1. Abrir **Files**.
2. Conferir se já existem arquivos com esses nomes. Se houver colisão, não sobrescrever: parar e informar.
3. Fazer Upload dos três arquivos exatos da pasta local acima, mantendo os nomes.
4. Conferir no RouterOS nome e tamanho:
```routeros
/file/print proplist=name,size where name~"^fw80-eventos-hml"
/system/script/print count-only
/system/scheduler/print count-only
/ip/firewall/filter/print count-only
```
Os arquivos não terminam em `.auto.rsc`; upload não deve executar/importar o conteúdo automaticamente.

## 5. Executar um dry-run por vez

Primeiro, somente após identidade e firmware confirmados, executar cada linha individualmente:
```routeros
/import file-name=fw80-eventos-hml-guard.dry-run.rsc verbose=yes dry-run
/import file-name=fw80-eventos-hml.dry-run.rsc verbose=yes dry-run
/import file-name=fw80-eventos-hml-rollback.dry-run.rsc verbose=yes dry-run
```

Para cada arquivo, registrar:
- hora local e UTC;
- nome e tamanho;
- saída completa;
- mensagem final do RouterOS;
- ocorrência de qualquer erro.

Resultado esperado por arquivo: `No syntax errors found in the import file`.

## 6. Inventário final e critério de aceite

Repetir os mesmos comandos de contagem da seção 4 e comparar com o inventário inicial. Confirmar que:
- nenhum script novo foi instalado;
- nenhum scheduler foi criado/ativado;
- contagem de regras de firewall não mudou;
- nenhuma conta ou sessão Hotspot foi criada/removida;
- nenhuma VLAN, DHCP, rota, firewall, WAN ou configuração foi alterada.

**Aprovação parser-only:** três arquivos aceitos sem erro e inventário final idêntico ao inicial. Qualquer erro, divergência de hash/tamanho, identidade/firmware diferente ou ausência de `dry-run` implica parar imediatamente.

## 7. Depois do parser

Parser aprovado não significa executor homologado. Ainda ficam pendentes revisão de permissões, instalação com schedulers desabilitados, ensaio de rollback, provisionamento de tokens exclusivos HML, manutenção oficial da fila, nova cortesia vigente, testes físicos Android/iPhone e revogação. Cada fase exige suas próprias condições e aprovações. WAN continua bloqueada.
