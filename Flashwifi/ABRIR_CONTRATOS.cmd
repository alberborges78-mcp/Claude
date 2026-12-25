@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title FlashWiFi - Contratos e Recebimentos
set "DEBUG="
set "PWDEBUG="
"C:\Python314\python.exe" -E -P -B -u "event-preview\integracao03\abrir04.py" %*
if errorlevel 1 (
 echo Confira RELATORIO_04_CORRECAO.md. Para escolher o navegador use --chrome ou --edge.
 if "%~1"=="" pause
 exit /b 1
)
exit /b 0
