@echo off
rem Sussex PMS Web - starts the local payroll web app and opens the browser.
set "HERE=%~dp0"
if "%HERE:~-1%"=="\" set "HERE=%HERE:~0,-1%"
set "PAYROLL_DB_PATH=%HERE%\data\payroll.db"
set "PORT=3000"
set "HOSTNAME=127.0.0.1"
set "NODE_ENV=production"
cd /d "%HERE%\app"
start "" "http://localhost:%PORT%/login"
"%HERE%\node.exe" --no-warnings server.js
