@echo off
setlocal
title FlashWiFi - WhatsApp da bancada
echo Iniciando o portal WhatsApp da bancada...
call "%~dp0ABRIR_PORTAL_HTTPS_BANCADA.cmd" --whatsapp
set "FLASHWIFI_RESULT=%errorlevel%"
echo.
echo Inicializador encerrado com codigo %FLASHWIFI_RESULT%.
echo Se apareceu um erro acima, anote apenas a mensagem, sem senhas ou codigos.
pause
exit /b %FLASHWIFI_RESULT%
