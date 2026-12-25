@echo off
setlocal
set "FLASHWIFI_MEDIDOR_SCRIPT=%~dp0INICIAR_PORTAL_HTTPS_BANCADA.mjs"
set "FLASHWIFI_PORTAL_MODO="
if /i "%~1"=="--whatsapp" set "FLASHWIFI_PORTAL_MODO=--whatsapp"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $rule='FlashWiFi-Bancada-48881'; $me=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent()); if(-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){Write-Error 'Abra este arquivo como administrador.'}; if(Get-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue){Write-Error 'Ja existe uma regra do portal. Confira o teste anterior.'}; $node=(Get-Command node.exe).Source; New-NetFirewallRule -Name $rule -DisplayName 'FlashWiFi bancada portal HTTPS temporario' -Direction Inbound -Action Allow -Protocol TCP -LocalAddress 10.88.10.199 -LocalPort 48881 -RemoteAddress 10.88.80.98 -InterfaceAlias Ethernet -Program $node | Out-Null; try { if($env:FLASHWIFI_PORTAL_MODO -eq '--whatsapp'){ & $node $env:FLASHWIFI_MEDIDOR_SCRIPT --whatsapp } else { & $node $env:FLASHWIFI_MEDIDOR_SCRIPT }; if($LASTEXITCODE -ne 0){exit $LASTEXITCODE} } finally { Remove-NetFirewallRule -Name $rule -ErrorAction Continue; Write-Host 'Excecao do portal encerrada.' }"
set "FLASHWIFI_EXIT=%errorlevel%"
if not "%FLASHWIFI_EXIT%"=="0" if not "%FLASHWIFI_PORTAL_MODO%"=="--whatsapp" pause
exit /b %FLASHWIFI_EXIT%
