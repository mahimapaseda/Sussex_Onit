@echo off
rem Starts ONIT PMS with the Crystal Reports support DLLs on PATH.
set ONIT=%~dp0..\ONIT1
set PATH=%ONIT%\Support;%PATH%
if not exist "%ONIT%\ONITPMS.exe" (
  echo ONITPMS.exe not found in %ONIT%
  pause
  exit /b 1
)
if not exist "%ONIT%\Readypay.mdb" (
  echo No Readypay.mdb in %ONIT%.
  echo Run tools\Use-Database.bat first, or point the app's "Configure Database" dialog to a folder that contains Readypay.mdb.
)
cd /d "%ONIT%"
start "" "%ONIT%\ONITPMS.exe"
