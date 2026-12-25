param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$WranglerArgs
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env'
if (!(Test-Path -LiteralPath $envFile)) { throw 'Arquivo .env não encontrado.' }

$r2Token = $null
foreach ($line in Get-Content -LiteralPath $envFile) {
  $trimmed = $line.Trim()
  if (!$trimmed -or $trimmed.StartsWith('#')) { continue }
  $separator = $trimmed.IndexOf('=')
  if ($separator -lt 1) { continue }
  $key = $trimmed.Substring(0, $separator).Trim()
  if ($key -ne 'CLOUDFLARE_R2_API_TOKEN') { continue }
  $r2Token = $trimmed.Substring($separator + 1).Trim()
  if ($r2Token.Length -ge 2) {
    if (($r2Token.StartsWith('"') -and $r2Token.EndsWith('"')) -or
        ($r2Token.StartsWith("'") -and $r2Token.EndsWith("'"))) {
      $r2Token = $r2Token.Substring(1, $r2Token.Length - 2)
    }
  }
}
if ([string]::IsNullOrWhiteSpace($r2Token)) {
  throw 'CLOUDFLARE_R2_API_TOKEN ausente ou vazio no .env.'
}
if (!$WranglerArgs -or $WranglerArgs.Count -eq 0) {
  throw 'Informe os argumentos do Wrangler. Ex.: r2 bucket list'
}

$env:CLOUDFLARE_API_TOKEN = $r2Token
Set-Location -LiteralPath $root
& npx.cmd wrangler @WranglerArgs
$exitCode = $LASTEXITCODE
Remove-Variable r2Token -ErrorAction SilentlyContinue
if ($exitCode -ne 0) { exit $exitCode }
exit 0
