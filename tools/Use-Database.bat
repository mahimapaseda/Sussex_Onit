@echo off
setlocal
rem Copies the master database DB\Readypay.mdb to ONIT1\Readypay.mdb (the name the app expects).
rem   Use-Database.bat        -> DB\Readypay.mdb (master, 50 companies incl. 050 SUSSEX COLLEGE)
rem   Use-Database.bat 49     -> archive\old-databases\Readypay_49companies.mdb (older copy, companies 001-049)
rem Close ONIT PMS first. An existing ONIT1\Readypay.mdb is saved as Readypay.mdb.bak.
set SRC=%~dp0..\DB\Readypay.mdb
if "%1"=="49" set SRC=%~dp0..\archive\old-databases\Readypay_49companies.mdb
set TARGET=%~dp0..\ONIT1\Readypay.mdb
if not exist "%SRC%" (
  echo %SRC% not found. If you cloned with Git LFS missing, run: git lfs pull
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
