[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string]$BackupDirectory,
    [Parameter(Mandatory)]
    [string]$Wrangler
)

$ErrorActionPreference = 'Stop'
if (-not $env:CLOUDFLARE_API_TOKEN) {
    throw 'Execute este script no terminal que já tem CLOUDFLARE_API_TOKEN no ambiente.'
}

$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$wranglerBin = (Resolve-Path -LiteralPath $Wrangler).Path
$python = (Get-Command python -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$backupRoot = (Resolve-Path -LiteralPath $BackupDirectory).Path
$projectPrefix = $project.TrimEnd('\') + '\'
if ($backupRoot -eq $project -or $backupRoot.StartsWith($projectPrefix, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Use um diretório de backups protegido fora do workspace.'
}
$account = '25d568322ce00fab6da4e52ba223f66f'
$apiRoot = "https://api.cloudflare.com/client/v4/accounts/$account"
$headers = @{ Authorization = 'Bearer ' + $env:CLOUDFLARE_API_TOKEN }
$profiles = @(
    @{
        Key = 'eventos'
        Worker = 'flashwifi-eventos-hml-1214'
        Config = 'wrangler.eventos.toml'
        Database = '4eb5d268-6309-44c4-ab25-0fa270b08623'
        DatabaseName = 'flashwifi-eventos-hml-1214'
        D1Binding = 'EVENT_DB'
        RequiredSecrets = 'EVENT_DEVICE_ID','EVENT_PORTAL_HMAC','EVENT_OPEN_BIND_KEY'
        RequiredTables = 'event_admin_records','event_cloud_events','event_cloud_sessions','event_open_admissions','event_open_codes','event_open_guests','event_open_registrations','event_open_email_confirmations'
    },
    @{
        Key = 'coordenador'
        Worker = 'flashwifi-api-homologacao'
        Config = 'wrangler.hml.toml'
        Database = '5ab15dac-6a0d-49a3-9d99-8b2d6e66167b'
        DatabaseName = 'flashwifi-db-preview'
        D1Binding = 'DB'
        RequiredSecrets = 'EVENT_DEVICE_ID','FLASH_ADMIN_PASSWORD','FLASH_DEVICE_TOKEN','FLASH_EVENT_RECOVERY_TOKEN'
        RequiredTables = 'device_queue','manual_access','orders','payments','access_grants'
    }
)

function Read-HmlCloudflare {
    param([string]$Path, [string]$Sql)
    $request = @{
        Uri = $apiRoot + $Path
        Headers = $headers
        Method = 'Get'
        MaximumRedirection = 0
        TimeoutSec = 30
    }
    if ($Sql) {
        $request.Method = 'Post'
        $request.ContentType = 'application/json'
        $request.Body = @{ sql = $Sql } | ConvertTo-Json -Compress
    }
    try {
        $response = Invoke-RestMethod @request
    } catch {
        $status = $_.Exception.Response.StatusCode
        throw "Cloudflare recusou a consulta $Path (HTTP $status)."
    }
    if (-not $response.success) { throw "Consulta Cloudflare falhou em $Path." }
    return $response.result
}

function Read-HmlRows {
    param([string]$Database, [string]$Sql)
    # This helper is used only with the static SELECT statements in this file.
    $result = Read-HmlCloudflare "/d1/database/$Database/query" $Sql
    if (@($result).Count -ne 1 -or -not $result.success) { throw "SELECT falhou no D1 $Database." }
    return $result.results
}

$evidence = foreach ($profile in $profiles) {
    $scriptPath = '/workers/scripts/' + $profile.Worker
    $deployments = Read-HmlCloudflare "$scriptPath/deployments?per_page=1"
    $active = @($deployments.deployments)[0]
    if (-not $active.id -or -not $active.versions) { throw "Deployment ativo ausente para $($profile.Worker)." }
    $versions = foreach ($version in $active.versions) {
        $detail = Read-HmlCloudflare "$scriptPath/versions/$($version.version_id)"
        $bindings = $detail.resources.bindings
        if (-not $bindings) { $bindings = $detail.bindings }
        $seenD1 = @($bindings | Where-Object { $_.type -eq 'd1' })
        if ($seenD1.Count -ne 1 -or $seenD1[0].name -ne $profile.D1Binding -or
            $profile.Database -notin @($seenD1[0].id, $seenD1[0].database_id)) {
            throw "O D1 em tráfego difere do destino HML autorizado para $($profile.Worker)."
        }
        if ($profile.Key -eq 'coordenador') {
            $entrypoints = @{ EVENTS_ADMIN = 'EventAdministration'; EVENTS_EDGE = 'EventEdge'; EVENTS_GUEST = 'EventGuest' }
            foreach ($name in $entrypoints.Keys) {
                $service = @($bindings | Where-Object { $_.name -eq $name -and $_.type -eq 'service' })
                if ($service.Count -ne 1 -or $service[0].service -ne 'flashwifi-eventos-hml-1214' -or
                    $service[0].entrypoint -ne $entrypoints[$name] -or
                    $service[0].environment -notin @($null, '', 'production')) {
                    throw "O serviço $name em tráfego difere do destino HML esperado."
                }
            }
        }
        [ordered]@{ id = $version.version_id; traffic = $version.percentage }
    }

    $db = Read-HmlCloudflare "/d1/database/$($profile.Database)"
    if ($db.uuid -ne $profile.Database -or $db.name -ne $profile.DatabaseName) {
        throw "Identidade D1 divergente para $($profile.Worker)."
    }
    $secrets = @(Read-HmlCloudflare "$scriptPath/secrets" | ForEach-Object { $_.name })
    $schema = @(Read-HmlRows $profile.Database "SELECT type,name FROM sqlite_master WHERE type IN ('table','trigger') AND name NOT LIKE 'sqlite_%' ORDER BY type,name")
    $tables = @($schema | Where-Object { $_.type -eq 'table' } | ForEach-Object { $_.name })
    $baseMissing = @($profile.RequiredTables | Where-Object { $_ -notin $tables })
    $state = [ordered]@{}
    if ($baseMissing.Count -eq 0 -and $profile.Key -eq 'eventos') {
        $state['sessions'] = @(Read-HmlRows $profile.Database 'SELECT state,COUNT(*) AS total FROM event_cloud_sessions GROUP BY state ORDER BY state')
        $state['migration002'] = @(Read-HmlRows $profile.Database @"
SELECT name, CASE WHEN name='event_cloud_close_admissions'
  THEN (instr(sql,'last_result IS NULL')>0) ELSE NULL END AS revised_close
FROM sqlite_master
WHERE name IN ('event_cloud_grant_permits','event_cloud_clear_permit','event_cloud_close_admissions') ORDER BY name
"@)
        if ('event_guest_verify_receiver' -in $tables) {
            $state['receiverInitialized'] = (Read-HmlRows $profile.Database 'SELECT COUNT(*) AS total FROM event_guest_verify_receiver WHERE singleton=1').total -eq 1
        }
    }
    if ($baseMissing.Count -eq 0 -and $profile.Key -eq 'coordenador') {
        $state['queue'] = @(Read-HmlRows $profile.Database 'SELECT status,COUNT(*) AS total FROM device_queue GROUP BY status ORDER BY status')
        $state['manual'] = @(Read-HmlRows $profile.Database "SELECT status,COUNT(*) AS total FROM manual_access WHERE status IN ('granting','active','revoking') GROUP BY status ORDER BY status")
        if ('flash_mode' -in $tables) {
            $state['mode'] = Read-HmlRows $profile.Database 'SELECT mode,revision,busy FROM flash_mode WHERE id=1'
        }
    }
    [ordered]@{
        profile = $profile.Key
        worker = $profile.Worker
        deployment = $active.id
        versions = @($versions)
        database = $profile.Database
        schema = $schema
        requiredBaseTablesMissing = $baseMissing
        existingRequiredSecrets = @($profile.RequiredSecrets | Where-Object { $_ -in $secrets })
        missingRequiredSecrets = @($profile.RequiredSecrets | Where-Object { $_ -notin $secrets })
        state = $state
    }
}

$run = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + ([guid]::NewGuid()).ToString('N').Substring(0, 8)
$destination = Join-Path $backupRoot "flashwifi-hml-$run"
New-Item -Path $destination -ItemType Directory | Out-Null
$previousMetrics = $env:WRANGLER_SEND_METRICS
$previousLog = $env:WRANGLER_LOG_PATH
$previousAccount = $env:CLOUDFLARE_ACCOUNT_ID
$previousDotEnv = $env:CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV
try {
    $env:WRANGLER_SEND_METRICS = 'false'
    $env:WRANGLER_LOG_PATH = Join-Path $destination 'wrangler-export.log'
    $env:CLOUDFLARE_ACCOUNT_ID = $account
    $env:CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = 'false'
    foreach ($profile in $profiles) {
        $output = Join-Path $destination ($profile.Key + '.sql')
        $config = Join-Path $PSScriptRoot $profile.Config
        & node $wranglerBin d1 export $profile.Database --config $config --remote --output $output | Out-Null
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $output -PathType Leaf) -or
            (Get-Item -LiteralPath $output).Length -eq 0) {
            throw "Backup falhou para $($profile.Key). Preserve o diretório da tentativa."
        }
        $record = $evidence | Where-Object { $_.profile -eq $profile.Key }
        $record['backupSha256'] = (Get-FileHash -LiteralPath $output -Algorithm SHA256).Hash
        $record['backupBytes'] = (Get-Item -LiteralPath $output).Length
    }
    foreach ($record in $evidence) {
        $output = Join-Path $destination ($record.profile + '.sql')
        $tableNames = @($record.schema | Where-Object { $_.type -eq 'table' } | ForEach-Object { $_.name })
        & $python -B (Join-Path $PSScriptRoot 'check-d1-export.py') $output @tableNames
        if ($LASTEXITCODE -ne 0) {
            throw "O backup de $($record.profile) falhou na restauração local. Preserve os dumps para diagnóstico."
        }
        $record['backupRestoredInMemory'] = $true
    }
} finally {
    $env:WRANGLER_SEND_METRICS = $previousMetrics
    $env:WRANGLER_LOG_PATH = $previousLog
    $env:CLOUDFLARE_ACCOUNT_ID = $previousAccount
    $env:CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = $previousDotEnv
}

$summary = [ordered]@{
    createdUtc = [DateTime]::UtcNow.ToString('o')
    backupSession = "flashwifi-hml-$run"
    databaseWrites = 0
    workerChanges = 0
    workers = @($evidence)
}
$json = ConvertTo-Json -InputObject $summary -Depth 9
$json | Set-Content -LiteralPath (Join-Path $destination 'resumo-sanitizado.json') -Encoding utf8
$json
