[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string]$Wrangler
)

$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$wranglerBin = (Resolve-Path -LiteralPath $Wrangler).Path
$drive = 'Q','R','S','T','U' | Where-Object {
    -not (Get-PSDrive -Name $_ -ErrorAction SilentlyContinue) -and
    -not (Test-Path -LiteralPath "${_}:\")
} | Select-Object -First 1
if (-not $drive) { throw 'Nenhuma letra livre para mapear o workspace.' }

$envNames = 'WRANGLER_SEND_METRICS','WRANGLER_HIDE_BANNER','WRANGLER_LOG_PATH','CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV'
$previousEnvironment = @{}
foreach ($name in $envNames) {
    $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

subst.exe "${drive}:" $project
if ($LASTEXITCODE -ne 0) { throw 'Falha ao mapear o workspace.' }
try {
    $env:WRANGLER_SEND_METRICS = 'false'
    $env:WRANGLER_HIDE_BANNER = 'true'
    $env:CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = 'false'
    $env:WRANGLER_LOG_PATH = Join-Path $project '.safety/hml-final-wrangler.log'
    Push-Location "${drive}:\"
    try {
        $profiles = [ordered]@{ eventos = 'wrangler.eventos.toml'; coordenador = 'wrangler.hml.toml' }
        foreach ($profile in $profiles.GetEnumerator()) {
            $output = Join-Path $project ('.safety/hml-final-dry-run/' + $profile.Key)
            $config = 'previews-isolados/' + $profile.Value
            & node $wranglerBin deploy --config $config --dry-run --outdir $output
            if ($LASTEXITCODE -ne 0) { throw "Dry-run falhou para $($profile.Key)." }
        }
    } finally {
        Pop-Location
    }
} finally {
    subst.exe "${drive}:" /D
    $unmapped = $LASTEXITCODE -eq 0
    foreach ($name in $envNames) {
        [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process')
    }
    if (-not $unmapped) { throw "Falha ao remover o mapeamento ${drive}:." }
}
