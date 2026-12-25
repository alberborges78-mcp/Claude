$ErrorActionPreference = 'Stop'
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$node = (Get-Command node -CommandType Application).Source
$inventory = Join-Path $PSScriptRoot 'inventario-prelogin-vlan80.mjs'

function Read-SecretText([System.Security.SecureString]$secret) {
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    try {
        [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
        $secret.Dispose()
    }
}

@{
    username = Read-SecretText (Read-Host 'Usuario de gestao do MikroTik' -AsSecureString)
    password = Read-SecretText (Read-Host 'Senha de gestao do MikroTik' -AsSecureString)
} | ConvertTo-Json -Compress | & $node $inventory

if ($LASTEXITCODE -ne 0) {
    throw 'Falha na leitura HTTPS do inventario da VLAN 80.'
}
