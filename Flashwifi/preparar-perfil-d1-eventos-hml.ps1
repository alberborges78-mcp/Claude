$ErrorActionPreference='Stop'
$config=Join-Path $env:APPDATA 'Severino-MCP/cloudflare.json'
$root='C:\Users\Alecrim\Claude\Flashwifi'
$backup=Join-Path $root 'backups\cloudflare-admin-before-eventos-d1-20261223.json'
if (!(Test-Path -LiteralPath $config -PathType Leaf)) { throw 'CONFIG_ADMIN_NAO_ENCONTRADA' }
if (Test-Path -LiteralPath $backup) { throw 'BACKUP_JA_EXISTE' }
$raw=Get-Content -Raw -LiteralPath $config
$data=$raw | ConvertFrom-Json
$p=$data.obras.flashwifi.homologacao
if (!$p -or $p.worker -ne 'flashwifi-api-homologacao') { throw 'PERFIL_FLASHWIFI_HML_DIVERGENTE' }
if ($p.bancos.eventos) { throw 'BANCO_EVENTOS_JA_CADASTRADO_CONFERIR' }
if ($p.bancos.coordenador.id -ne '5ab15dac-6a0d-49a3-9d99-8b2d6e66167b') { throw 'BANCO_COORDENADOR_DIVERGENTE' }
Copy-Item -LiteralPath $config -Destination $backup
$before=(Get-FileHash -LiteralPath $config -Algorithm SHA256).Hash
$p.bancos | Add-Member -NotePropertyName eventos -NotePropertyValue ([pscustomobject]@{
  nome='flashwifi-eventos-hml-1214'
  id='4eb5d268-6309-44c4-ab25-0fa270b08623'
})
$json=$data | ConvertTo-Json -Depth 30
$tmp=$config+'.tmp-'+[guid]::NewGuid().ToString('N')
[IO.File]::WriteAllText($tmp,$json,[Text.UTF8Encoding]::new($false))
Move-Item -LiteralPath $tmp -Destination $config -Force
$check=Get-Content -Raw -LiteralPath $config | ConvertFrom-Json
if ($check.obras.flashwifi.homologacao.bancos.eventos.id -ne '4eb5d268-6309-44c4-ab25-0fa270b08623') { Copy-Item -LiteralPath $backup -Destination $config -Force; throw 'VERIFICACAO_CONFIG_FALHOU_ROLLBACK_EXECUTADO' }
[pscustomobject]@{
 status='OK'
 backup=$backup
 backupSha256=(Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash
 configSha256=(Get-FileHash -LiteralPath $config -Algorithm SHA256).Hash
 worker=$check.obras.flashwifi.homologacao.worker
 bancoEventos=$check.obras.flashwifi.homologacao.bancos.eventos.nome
 bancoEventosId=$check.obras.flashwifi.homologacao.bancos.eventos.id
 escritasHabilitadas=$check.obras.flashwifi.homologacao.escritasHabilitadas
} | ConvertTo-Json -Depth 5