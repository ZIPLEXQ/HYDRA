@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Комната партии Player's Grimoire: сервер + туннель Cloudflare
where node >nul 2>nul || (echo Нужен Node.js: https://nodejs.org & pause & exit /b)
set "CF=cloudflared"
where cloudflared >nul 2>nul || set "CF=%ProgramFiles(x86)%\cloudflared\cloudflared.exe"
if not exist "%CF%" where cloudflared >nul 2>nul || (echo cloudflared не найден: установите командой  winget install Cloudflare.cloudflared  или запустите  ngrok http 7777 & goto run)
start "Туннель комнаты" cmd /k ""%CF%" tunnel --url http://localhost:7777"
:run
node room-server.js --port 7777
pause
