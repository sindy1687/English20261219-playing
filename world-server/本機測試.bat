@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo 請先安裝 Node.js 22 以上：https://nodejs.org & pause & exit /b)
if not exist node_modules call npm install --no-fund --no-audit
start "" "http://127.0.0.1:2567/world/?dev=player1&ch=wizard"
start "" "http://127.0.0.1:2567/world/?dev=player2&ch=knight"
node index.js --dev
pause
