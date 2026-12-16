@echo off
setlocal
rem Copies one of the databases from DB\ to ONIT1\Readypay.mdb (the name the app expects).
rem   Use-Database.bat 49   -> DB\Readypay_49companies.mdb
rem   Use-Database.bat 50   -> DB\Readypay_50companies_with_050.mdb  (has company 050 SUSSEX COLLEGE)
rem Close ONIT PMS first. An existing ONIT1\Readypay.mdb is saved as Readypay.mdb.bak.
set DB=%~dp0..\DB
set TARGET=%~dp0..\ONIT1\Readypay.mdb
if "%1"=="49" set SRC=%DB%\Readypay_49companies.mdb
if "%1"=="50" set SRC=%DB%\Readypay_50companies_with_050.mdb
if not defined SRC (
  echo Usage: Use-Database.bat 49 ^| 50
  exit /b 1
)
tasklist /fi "imagename eq ONITPMS.exe" | find /i "ONITPMS.exe" >nul && (
  echo Please close ONITPMS.exe first.
  exit /b 1
)
if exist "%TARGET%" copy /y "%TARGET%" "%TARGET%.bak" >nul
copy /y "%SRC%" "%TARGET%"
if exist "%~dp0..\ONIT1\Readypay.ldb" del "%~dp0..\ONIT1\Readypay.ldb"
echo Now using %SRC%
