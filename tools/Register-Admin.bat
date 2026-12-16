@echo off
setlocal enabledelayedexpansion
rem ---------------------------------------------------------------
rem Registers the 32-bit ActiveX controls that ONITPMS.exe needs.
rem RUN AS ADMINISTRATOR (right-click -> Run as administrator).
rem Only needed once per PC.
rem ---------------------------------------------------------------
net session >nul 2>&1
if errorlevel 1 (
  echo This script must be run as Administrator.
  pause
  exit /b 1
)

set SUP=%~dp0..\ONIT1\Support
set RS=%SystemRoot%\SysWOW64\regsvr32.exe
set LOG=%~dp0register.log
echo Registering from %SUP% > "%LOG%"

for %%F in (
  Header.ocx MenuHeader.ocx THREED32.OCX
  pvFntSel.ocx PVDayView8.ocx pvtreex.ocx pvTime.ocx pvdtb80.ocx pvdt80.ocx pvText.ocx
  PVCalendar.ocx pvCurr.ocx pvxplore8.ocx pvbutton.ocx pvMask.ocx pvDateEdit.ocx
  pvprgbar.ocx pvNum.ocx PVCombo.ocx PVOutlookBar.ocx PVList.ocx PVTaskPad.ocx
  Crystl32.OCX crviewer.dll craxdrt.dll craxddt.dll cpeaut32.dll
  MSDATGRD.OCX MSSTDFMT.DLL
) do (
  "%RS%" /s "%SUP%\%%F"
  echo %%F exit=!errorlevel! >> "%LOG%"
)

echo Done. See %LOG%
pause
