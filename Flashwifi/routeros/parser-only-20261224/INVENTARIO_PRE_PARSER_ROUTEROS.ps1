$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Alecrim\Claude\Flashwifi'
$log = Join-Path $root 'RELATORIO_INVENTARIO_PRE_PARSER_ROUTEROS_20261224.txt'
Set-Location $root
$routerUser = $null
$routerPassword = $null
$secure = $null
$ptr = [IntPtr]::Zero
try {
    $routerUser = Read-Host 'Usuário RouterOS (conta somente leitura)'
    if ([string]::IsNullOrWhiteSpace($routerUser)) { throw 'Usuário vazio.' }
    $secure = Read-Host 'Senha RouterOS (entrada oculta)' -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    $routerPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    $env:FLASH_ROUTER_URL = 'https://10.88.10.1'
    $env:FLASH_ROUTER_USER = $routerUser
    $env:FLASH_ROUTER_PASSWORD = $routerPassword
    @('INVENTÁRIO PRÉ-PARSER ROUTEROS','Data: ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'),'Alvo fixo: https://10.88.10.1','Somente GET; nenhuma gravação no MikroTik.') | Set-Content -LiteralPath $log -Encoding UTF8
    '--- IDENTIDADE / PORTAL / FIREWALL ---' | Tee-Object -FilePath $log -Append
    & node .\previews-isolados\inventario-portal-router-config.mjs 2>&1 | Tee-Object -FilePath $log -Append
    if ($LASTEXITCODE -ne 0) { throw 'Inventário de identidade/portal falhou.' }
    '--- EXECUTOR / SCHEDULERS / ISOLAMENTO ---' | Tee-Object -FilePath $log -Append
    & node .\previews-isolados\inventario-executor-hml-portal.mjs 2>&1 | Tee-Object -FilePath $log -Append
    if ($LASTEXITCODE -ne 0) { throw 'Inventário de executor falhou.' }
    'RESULTADO: inventários somente leitura concluídos.' | Tee-Object -FilePath $log -Append
}
catch {
    ('ERRO: ' + $_.Exception.Message) | Tee-Object -FilePath $log -Append
    throw
}
finally {
    Remove-Item Env:FLASH_ROUTER_URL,Env:FLASH_ROUTER_USER,Env:FLASH_ROUTER_PASSWORD -ErrorAction SilentlyContinue
    if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
    $routerPassword = $null
    $secure = $null
    $routerUser = $null
}
