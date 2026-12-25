@echo off
setlocal
set "FLASHWIFI_MEDIDOR_SCRIPT=%~dp0TESTAR_BANDA_BANCADA.mjs"
set "FLASHWIFI_MEDIDOR_ALVO=10.88.80.99"
set "FLASHWIFI_MEDIDOR_MODO=--bancada"
if /i "%~1"=="--iphone" set "FLASHWIFI_MEDIDOR_ALVO=10.88.80.98"
if /i "%~1"=="--iphone" set "FLASHWIFI_MEDIDOR_MODO=--iphone"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $rule='FlashWiFi-Bancada-48880'; $me=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent()); if(-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){Write-Error 'Abra este arquivo como administrador.'}; if(Get-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue){Write-Error 'Ja existe uma regra do medidor. Confira o teste anterior.'}; $node=(Get-Command node.exe).Source; New-NetFirewallRule -Name $rule -DisplayName 'FlashWiFi bancada medidor temporario' -Direction Inbound -Action Allow -Protocol TCP -LocalAddress 10.88.10.199 -LocalPort 48880 -RemoteAddress $env:FLASHWIFI_MEDIDOR_ALVO -InterfaceAlias Ethernet -Program $node | Out-Null; try { & $node $env:FLASHWIFI_MEDIDOR_SCRIPT $env:FLASHWIFI_MEDIDOR_MODO; if($LASTEXITCODE -ne 0){exit $LASTEXITCODE} } finally { Remove-NetFirewallRule -Name $rule -ErrorAction Continue; Write-Host 'Excecao do medidor encerrada.' }"
if errorlevel 1 pause
