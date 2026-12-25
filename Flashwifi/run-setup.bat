@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul 2>&1

echo.
echo ============================================================
echo FlashWifi - Configuracao MikroTik (Homologacao)
echo ============================================================
echo.

:: Carrega variaveis do .env ignorando comentarios e linhas vazias
for /f "usebackq tokens=1,* delims==" %%a in (".env") do (
    set "key=%%a"
    if not "!key:~0,1!"=="#" (
        if not "%%a"=="" (
            set "%%a=%%b"
        )
    )
)

:: Executa o script Python repassando argumentos
python mikrotik-setup.py %*

echo.
pause
endlocal