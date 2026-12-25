[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$hostName = 'bancada-flashwifi.sevenservicos-ap.com.br'
$localAddress = '10.88.10.199'
$certDir = Join-Path $env:LOCALAPPDATA 'FlashWiFi\AcmeBancada'
$certFile = Join-Path $certDir 'portal-fullchain.pem'
$keyFile = Join-Path $certDir 'portal-key.pem'
$entry = Join-Path $PSScriptRoot 'vinculo-bancada.mjs'

function ConvertFrom-SecureInput([Security.SecureString]$Value) {
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

try {
    foreach ($file in @($certFile, $keyFile, $entry)) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
            throw "Arquivo necessário ausente: $file"
        }
    }

    $dns = @(Resolve-DnsName $hostName -Type A -ErrorAction Stop |
        Where-Object { $_.IPAddress } | ForEach-Object { $_.IPAddress })
    if ($localAddress -notin $dns) { throw 'O DNS da bancada não aponta para este computador.' }

    $local = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
        Where-Object { $_.IPAddress -eq $localAddress -and $_.AddressState -eq 'Preferred' })
    if ($local.Count -ne 1) { throw 'O endereço local da bancada não está ativo.' }

    $listener = @(Get-NetTCPConnection -State Listen -LocalPort 443 -ErrorAction SilentlyContinue)
    if ($listener.Count) { throw 'A porta TCP 443 já está ocupada. Nenhum processo foi encerrado.' }

    $router = Test-NetConnection 10.88.10.1 -Port 443 -InformationLevel Quiet
    if (-not $router) { throw 'O HTTPS do MikroTik da bancada não está acessível.' }

    $certCheck = & node -e "const fs=require('fs'),{X509Certificate}=require('crypto');const c=new X509Certificate(fs.readFileSync(process.argv[1]));if(!c.checkHost(process.argv[2],{subject:'never',wildcards:false})||Date.now()<Date.parse(c.validFrom)||Date.now()>=Date.parse(c.validTo))process.exit(2)" $certFile $hostName
    if ($LASTEXITCODE -ne 0) { throw 'O certificado HTTPS não é válido para o host da bancada.' }

    Write-Host 'Pré-verificações OK. As credenciais serão usadas somente neste processo e não serão gravadas em arquivo.'
    $routerUserSecure = Read-Host 'Usuário RouterOS exclusivo de leitura' -AsSecureString
    $routerPasswordSecure = Read-Host 'Senha RouterOS' -AsSecureString
    $bindKeySecure = Read-Host 'Chave de vínculo (deve coincidir com EVENT_OPEN_BIND_KEY no Worker Eventos HML)' -AsSecureString

    $routerUser = ConvertFrom-SecureInput $routerUserSecure
    $routerPassword = ConvertFrom-SecureInput $routerPasswordSecure
    $bindKey = ConvertFrom-SecureInput $bindKeySecure

    if ([string]::IsNullOrWhiteSpace($routerUser) -or [string]::IsNullOrWhiteSpace($routerPassword)) {
        throw 'Credencial RouterOS incompleta.'
    }
    if ($bindKey -notmatch '^[A-Za-z0-9_-]{32,128}$') {
        throw 'A chave deve conter entre 32 e 128 caracteres: letras, números, hífen ou sublinhado.'
    }

    $env:FLASHWIFI_OPEN_ROUTER_USER = $routerUser
    $env:FLASHWIFI_OPEN_ROUTER_PASSWORD = $routerPassword
    $env:FLASHWIFI_OPEN_BIND_KEY = $bindKey
    $env:FLASHWIFI_OPEN_PORTAL_HOST = $hostName
    $env:FLASHWIFI_OPEN_PORTAL_ADDRESS = $localAddress
    $env:FLASHWIFI_OPEN_CERT_DIR = $certDir

    Write-Host 'Iniciando serviço HTTPS de vínculo na porta 443. Ctrl+C encerra o serviço.'
    & node $entry
    if ($LASTEXITCODE -ne 0) { throw "Serviço encerrado com código $LASTEXITCODE." }
}
finally {
    foreach ($name in @(
        'FLASHWIFI_OPEN_ROUTER_USER',
        'FLASHWIFI_OPEN_ROUTER_PASSWORD',
        'FLASHWIFI_OPEN_BIND_KEY',
        'FLASHWIFI_OPEN_PORTAL_HOST',
        'FLASHWIFI_OPEN_PORTAL_ADDRESS',
        'FLASHWIFI_OPEN_CERT_DIR'
    )) {
        Remove-Item "Env:$name" -ErrorAction SilentlyContinue
    }
    $routerPassword = $null
    $bindKey = $null
    $routerUser = $null
    $routerPasswordSecure = $null
    $bindKeySecure = $null
    $routerUserSecure = $null
}
