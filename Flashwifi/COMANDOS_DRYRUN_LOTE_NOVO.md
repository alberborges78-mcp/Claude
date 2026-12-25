# FlashWiFi · Dry-run do lote revisado no RouterOS 7.21.4

Roteiro para Alber em janela autorizada. Os três arquivos deste lote diferem dos que passaram no parser na rodada anterior. Cada comando abaixo é futuro e deve ser executado individualmente apenas na bancada confirmada.

## 1. Verificar o lote no Windows

Executar da raiz da obra. Os arquivos ficam em routeros/bancada-recuperacao-reboot. O comando só lê os arquivos.

~~~powershell
$lot = 'routeros/bancada-recuperacao-reboot'
$expectedFiles = @('edge.dry-run.rsc', 'guard.dry-run.rsc', 'standalone.dry-run.rsc')
$seen = @()
foreach ($row in Get-Content -LiteralPath (Join-Path $lot 'SHA256SUMS.txt')) {
    if ($row -notmatch '^([0-9a-fA-F]{64})  ([a-z]+[.]dry-run[.]rsc)$') {
        throw "Linha inválida no manifesto"
    }
    $expected = $Matches[1]
    $filename = $Matches[2]
    if ($filename -notin $expectedFiles -or $filename -in $seen) {
        throw "Nome inesperado ou repetido"
    }
    $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $lot $filename)).Hash
    if ($actual -ne $expected) { throw "Hash divergente em $filename" }
    $seen += $filename
    "$filename $actual"
}
if ($seen.Count -ne 3) { throw 'O manifesto precisa conter os três arquivos' }
~~~

## 2. Transferir e conferir no WinBox

Após autorização específica, registrar identidade e versão do RB. Em Files, evitar sobreposição com o lote histórico. Usar a raiz de Files somente quando os nomes estiverem livres. Se houver colisão, preservar o lote anterior em pasta com outro nome ou carregar o lote novo em pasta separada e ajustar file-name. Confirmar os tamanhos de 41 986, 4 313 e 35 817 bytes para edge, guarda e standalone. Se possível, baixar em pasta Windows separada e comparar os hashes dos bytes transferidos. Guardar a saída com os IDs dos artefatos.

~~~routeros
/system/identity/print
/system/resource/print
/file/print proplist=name,size where name~"^(guard|edge|standalone)[.]dry-run[.]rsc"
/system/script/print count-only
/system/scheduler/print count-only
/ip/firewall/filter/print count-only
~~~

## 3. Validar o parser

No terminal, digitar /import, incluir um espaço, consultar a conclusão sem pressionar Enter e limpar a linha. Confirmar file-name, verbose e dry-run para a versão instalada. Sob autorização para as invocações, passar apenas uma linha de cada vez. Nenhum arquivo com credencial preenchida deve passar por verbose.

~~~routeros
/import file-name=guard.dry-run.rsc verbose=yes dry-run
/import file-name=edge.dry-run.rsc verbose=yes dry-run
/import file-name=standalone.dry-run.rsc verbose=yes dry-run
~~~

Registrar por arquivo a hora UTC, a versão, o SHA-256, a saída e o resultado. Interromper em erro, colisão de nomes, divergência de bytes ou ausência de dry-run. Conferir novamente as contagens de scripts, schedulers e regras, usando os comandos da etapa 2. A validação se limita à sintaxe. O standalone participa do parser e o edge é a variante prevista para o ensaio funcional. [Import RouterOS](https://manual.mikrotik.com/docs/cli-reference/import/)
