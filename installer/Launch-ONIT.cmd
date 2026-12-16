@echo off
rem Sussex PMS launcher: puts Support DLLs on PATH, points the app at this folder's Readypay.mdb, starts the app.
set "ONIT=%~dp0"
if "%ONIT:~-1%"=="\" set "ONIT=%ONIT:~0,-1%"
set "PATH=%ONIT%\Support;%PATH%"
set "K=HKCU\Software\VB and VBA Program Settings\ONITPMS\Settings"
reg add "%K%" /v Path /t REG_SZ /d "%ONIT%" /f >nul 2>&1
reg add "%K%" /v EXEPath /t REG_SZ /d "%ONIT%" /f >nul 2>&1
reg add "%K%" /v UseSQLServer /t REG_SZ /d 0 /f >nul 2>&1
reg add "%K%" /v Configured /t REG_SZ /d 1 /f >nul 2>&1
reg add "%K%" /v DateFormat /t REG_SZ /d "dd/MM/yyyy" /f >nul 2>&1
cd /d "%ONIT%"
start "" "%ONIT%\ONITPMS.exe"
